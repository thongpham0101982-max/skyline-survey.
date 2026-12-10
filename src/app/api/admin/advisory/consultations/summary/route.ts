import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { getDefaultAcademicYear } from "@/lib/academicYear"
import { getAdvisoryDeploymentConfig } from "@/lib/advisory/deployment-config"

export const dynamic = "force-dynamic"

function jsonResponse(data: any, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

export async function GET(req: Request) {
  try {
    const session = await auth()
    if (!session) return jsonResponse({ error: "Chưa đăng nhập" }, 401)

    const { searchParams } = new URL(req.url)
    const campusId = searchParams.get("campusId") || ""
    let academicYearId = searchParams.get("academicYearId") || ""
    const classId = searchParams.get("classId") || ""
    const status = searchParams.get("status") || "ALL" // ALL | CONSULTED | NOT_CONSULTED
    const search = (searchParams.get("search") || "").trim()
    const gradesParam = (searchParams.get("grades") || searchParams.get("grade") || "").trim()
    const explicitGrades = gradesParam
      ? gradesParam.split(",").map(g => g.trim().replace(/^[kK]/, "")).filter(Boolean)
      : []

    function resolveGrade(grade?: string | null, className?: string | null): string {
      if (grade && !isNaN(Number(grade))) return String(Number(grade))
      if (className) {
        const match = className.match(/^(\d+)/)
        if (match) return String(Number(match[1]))
      }
      return ""
    }

    // 1. Lấy Năm học mặc định nếu chưa truyền
    if (!academicYearId) {
      const activeYear = await getDefaultAcademicYear(prisma)
      if (activeYear) {
        academicYearId = activeYear.id
      }
    }

    // 1b. Áp dụng cấu hình khối triển khai (AdvisoryDeploymentConfig) từ CSDL
    const deployCfg = await getAdvisoryDeploymentConfig(academicYearId || "DEFAULT").catch(() => null)
    const deployedGrades = deployCfg?.deployedGrades || []
    const selectedGrades =
      explicitGrades.length > 0
        ? deployedGrades.length > 0
          ? explicitGrades.filter(g => deployedGrades.includes(g))
          : explicitGrades
        : deployedGrades

    // 2. Chuẩn bị tìm kiếm đa trường (Tên HS, Mã HS, Tên Lớp, Tên GVCN)
    let matchingClassIds: string[] = []
    let homeroomTeacherIds: string[] = []
    let homeroomClassNames: string[] = []

    if (search) {
      // Tìm giáo viên khớp tên, email hoặc SĐT
      const matchedTeachers = await prisma.teacher.findMany({
        where: {
          OR: [
            { teacherName: { contains: search } },
            { email: { contains: search } },
            { phone: { contains: search } }
          ]
        },
        select: { id: true, homeroomClass: true }
      }).catch(() => [])

      if (matchedTeachers.length > 0) {
        homeroomTeacherIds = matchedTeachers.map(t => t.id)
        homeroomClassNames = matchedTeachers.map(t => t.homeroomClass).filter(Boolean) as string[]

        const assignments = await prisma.teacherClassAssignment.findMany({
          where: { teacherId: { in: homeroomTeacherIds } },
          select: { classId: true }
        }).catch(() => [])
        matchingClassIds = assignments.map(a => a.classId)
      }
    }

    // Thiết lập điều kiện lọc học sinh (loại trừ Mầm non theo chuẩn phân hệ Cố vấn học tập)
    const classConditions: any = {
      NOT: [
        { level: "Mam non" },
        { level: "Mầm non" },
        { level: "MAM_NON" },
        { level: "Preschool" },
        { level: "PRESCHOOL" },
        { className: { contains: "Mầm" } },
        { className: { contains: "mầm" } },
        { className: { contains: "Mam" } },
        { className: { contains: "mam" } },
        { grade: "MAM" },
        { grade: "CHOI" },
        { grade: "LA" },
        { grade: "NHA_TRE" },
        { grade: "MAM_NON" }
      ]
    }

    if (campusId) {
      classConditions.campusId = campusId
    }

    const whereStudent: any = {
      status: "ACTIVE",
      class: classConditions
    }

    if (academicYearId) {
      whereStudent.academicYearId = academicYearId
    }

    if (classId) {
      whereStudent.classId = classId
    }

    if (search) {
      whereStudent.OR = [
        { studentName: { contains: search } },
        { studentCode: { contains: search } },
        { class: { className: { contains: search } } },
        ...(matchingClassIds.length > 0 ? [{ classId: { in: matchingClassIds } }] : []),
        ...(homeroomTeacherIds.length > 0 ? [{ class: { homeroomTeacherId: { in: homeroomTeacherIds } } }] : []),
        ...(homeroomClassNames.length > 0 ? [{ class: { className: { in: homeroomClassNames } } }] : [])
      ]
    }

    const rawStudents = await prisma.student.findMany({
      where: whereStudent,
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        gender: true,
        dateOfBirth: true,
        academicYearId: true,
        classId: true,
        class: {
          select: {
            id: true,
            className: true,
            level: true,
            grade: true,
            homeroomTeacherId: true,
            campus: { select: { id: true, campusName: true, campusCode: true } }
          }
        }
      },
      orderBy: { studentName: "asc" }
    })

    // Lọc loại trừ thêm ở tầng JS để đảm bảo 100% không sót Mầm non
    const nonPreschoolStudents = rawStudents.filter(st => {
      const clsName = (st.class?.className || "").toLowerCase()
      const lvl = (st.class?.level || "").toLowerCase()
      const grd = (st.class?.grade || "").toLowerCase()
      const isMamNon = lvl.includes("mầm") || lvl.includes("mam") || lvl.includes("preschool") ||
                       clsName.includes("mầm") || clsName.includes("mam") ||
                       ["mam", "choi", "la", "nha_tre", "mam_non"].includes(grd)
      return !isMamNon
    })

    // Thu thập toàn bộ danh sách Khối có trong dữ liệu
    const availableGradesSet = new Set<string>()
    nonPreschoolStudents.forEach(st => {
      const g = resolveGrade(st.class?.grade, st.class?.className)
      if (g) availableGradesSet.add(g)
    })
    const availableGrades = Array.from(availableGradesSet).sort((a, b) => Number(a) - Number(b))

    // Lọc theo Quy mô các Khối áp dụng (nếu người dùng có tùy chọn)
    const students = selectedGrades.length > 0
      ? nonPreschoolStudents.filter(st => {
          const g = resolveGrade(st.class?.grade, st.class?.className)
          return selectedGrades.includes(g)
        })
      : nonPreschoolStudents

    const studentCodes = students.map(s => s.studentCode).filter(Boolean)

    // Lấy toàn bộ các ID học sinh (kể cả ID ở năm học trước) có cùng studentCode để tránh mất dữ liệu liên năm
    const relatedStudentRecords = await prisma.student.findMany({
      where: { studentCode: { in: studentCodes } },
      select: { id: true, studentCode: true }
    }).catch(() => [])

    const allStudentIds = Array.from(new Set([
      ...students.map(s => s.id),
      ...relatedStudentRecords.map(s => s.id)
    ]))

    const studentIdToCodeMap: Record<string, string> = {}
    relatedStudentRecords.forEach(s => {
      studentIdToCodeMap[s.id] = s.studentCode
    })
    students.forEach(s => {
      studentIdToCodeMap[s.id] = s.studentCode
    })

    // 3. Lấy toàn bộ nhật ký tham vấn của các học sinh này trong năm học được chọn
    let consultationLogs: any[] = []
    if (allStudentIds.length > 0) {
      try {
        const rawConsultationLogs = await prisma.academicConsultationLog.findMany({
          where: {
            studentId: { in: allStudentIds },
            ...(academicYearId ? { academicYearId } : {})
          },
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                studentName: true
              }
            },
            teacher: {
              select: {
                id: true,
                teacherName: true,
                email: true,
                phone: true
              }
            }
          },
          orderBy: { meetingDate: "desc" }
        })

        // Lọc loại trừ triệt để các log trao đổi nhận xét điểm số kỳ khảo sát (GradePeriod)
        // để hoàn trả lại dữ liệu Nhật ký tư vấn Cố vấn học tập chuẩn xác 100%
        consultationLogs = rawConsultationLogs.filter(log => {
          const notes = (log.notes || "").toLowerCase()
          const content = (log.content || "").toLowerCase()
          const isGradeExchange = notes.includes("[gradeperiod:") || 
                                 notes.includes("trao đổi giữa gvcn và phhs về kết quả khảo sát") ||
                                 (content.startsWith("ý kiến gvcn:") && notes.includes("khảo sát"))
          return !isGradeExchange
        })
      } catch (err) {
        console.error("Lỗi lấy AcademicConsultationLog:", err)
      }
    }

    // 4. Nhóm nhật ký tư vấn theo studentCode và studentId
    const studentCodeToLogsMap: Record<string, any[]> = {}
    const studentIdToLogsMap: Record<string, any[]> = {}

    consultationLogs.forEach(log => {
      if (!studentIdToLogsMap[log.studentId]) {
        studentIdToLogsMap[log.studentId] = []
      }
      studentIdToLogsMap[log.studentId].push(log)

      const code = log.student?.studentCode || studentIdToCodeMap[log.studentId]
      if (code) {
        if (!studentCodeToLogsMap[code]) {
          studentCodeToLogsMap[code] = []
        }
        studentCodeToLogsMap[code].push(log)
      }
    })

    // 5. Lấy thông tin GVCN
    const teachers = await prisma.teacher.findMany({
      select: {
        id: true,
        teacherName: true,
        email: true,
        phone: true,
        homeroomClass: true
      }
    }).catch(() => [])

    const teacherMap: Record<string, any> = {}
    teachers.forEach(t => {
      teacherMap[t.id] = t
      if (t.homeroomClass) {
        teacherMap[t.homeroomClass] = t
      }
    })

    const classIds = Array.from(new Set(students.map(s => s.class?.id).filter(Boolean))) as string[]
    const classAssignments = await prisma.teacherClassAssignment.findMany({
      where: { classId: { in: classIds } },
      include: { teacher: true }
    }).catch(() => [])

    const classAssignmentMap: Record<string, any[]> = {}
    classAssignments.forEach(ca => {
      if (!classAssignmentMap[ca.classId]) classAssignmentMap[ca.classId] = []
      classAssignmentMap[ca.classId].push(ca)
    })

    // 6. Xây dựng danh sách học sinh kèm chi tiết tư vấn
    const studentRows = students.map(st => {
      const logs = (st.studentCode ? studentCodeToLogsMap[st.studentCode] : null) || studentIdToLogsMap[st.id] || []
      const isConsulted = logs.length > 0
      const sessionCount = logs.length
      const latestLog = logs[0] || null

      return {
        id: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        gender: st.gender || "—",
        dateOfBirth: st.dateOfBirth,
        classId: st.classId || st.class?.id || "",
        gradeLevel: resolveGrade(st.class?.grade, st.class?.className) ? `Khối ${resolveGrade(st.class?.grade, st.class?.className)}` : (st.class?.grade || "Khối"),
        className: st.class?.className || "Chưa xếp lớp",
        campusId: st.class?.campus?.id || "",
        campusName: st.class?.campus?.campusName || "Chưa xác định",
        campusCode: st.class?.campus?.campusCode || "CS",
        isConsulted,
        sessionCount,
        latestMeetingDate: latestLog ? latestLog.meetingDate : null,
        latestCounselor: latestLog?.teacher?.teacherName || null,
        logs: logs.map(l => ({
          id: l.id,
          meetingDate: l.meetingDate,
          content: l.content,
          difficulties: l.difficulties,
          nextActions: l.nextActions,
          deadline: l.deadline,
          notes: l.notes,
          studentReflection: l.studentReflection,
          teacherName: l.teacher?.teacherName || "Giáo viên Cố vấn",
          teacherEmail: l.teacher?.email || "",
          teacherPhone: l.teacher?.phone || ""
        }))
      }
    })

    // 7. Nhóm theo Lớp để tính toán thống kê
    const classGroupMap: Record<string, any> = {}

    studentRows.forEach(st => {
      const cId = st.classId || st.className
      if (!classGroupMap[cId]) {
        const matchingCls = st.classId ? students.find(s => s.class?.id === st.classId)?.class : null
        let gvcnName = ""
        let gvcnPhone = ""
        let gvcnEmail = ""

        // Cách 1: homeroomTeacherId từ Class
        if (matchingCls?.homeroomTeacherId && teacherMap[matchingCls.homeroomTeacherId]) {
          const t = teacherMap[matchingCls.homeroomTeacherId]
          gvcnName = t.teacherName
          gvcnPhone = t.phone || ""
          gvcnEmail = t.email || ""
        }

        // Cách 2: Phân công TeacherClassAssignment
        if (!gvcnName && classAssignmentMap[cId] && classAssignmentMap[cId].length > 0) {
          const gAss = classAssignmentMap[cId].find((ca: any) => ca.roleInClass === "GVCN" || ca.roleInClass === "HOMEROOM") || classAssignmentMap[cId][0]
          if (gAss?.teacher) {
            gvcnName = gAss.teacher.teacherName || ""
            gvcnPhone = gAss.teacher.phone || ""
            gvcnEmail = gAss.teacher.email || ""
          }
        }

        // Cách 3: homeroomClass trong Teacher
        if (!gvcnName && teacherMap[st.className]) {
          const t = teacherMap[st.className]
          gvcnName = t.teacherName
          gvcnPhone = t.phone || ""
          gvcnEmail = t.email || ""
        }

        classGroupMap[cId] = {
          classId: cId,
          className: st.className,
          gradeLevel: st.gradeLevel,
          campusId: st.campusId,
          campusName: st.campusName,
          campusCode: st.campusCode,
          homeroomTeacherName: gvcnName || "Chưa phân công",
          homeroomTeacherPhone: gvcnPhone,
          homeroomTeacherEmail: gvcnEmail,
          totalStudents: 0,
          consultedCount: 0,
          unconsultedCount: 0,
          consultedPercent: 0,
          totalSessions: 0,
          students: []
        }
      }

      const clsGroup = classGroupMap[cId]
      clsGroup.totalStudents += 1
      if (st.isConsulted) {
        clsGroup.consultedCount += 1
      } else {
        clsGroup.unconsultedCount += 1
      }
      clsGroup.totalSessions += st.sessionCount
      clsGroup.students.push(st)
    })

    // Tính % hoàn thành tư vấn cho từng lớp và sắp xếp tự nhiên theo cơ sở và tên lớp
    const classList = Object.values(classGroupMap).map((cls: any) => {
      cls.consultedPercent = cls.totalStudents > 0
        ? Math.round((cls.consultedCount / cls.totalStudents) * 1000) / 10
        : 0
      return cls
    }).sort((a: any, b: any) => {
      // Sắp xếp theo campusName, sau đó tên lớp theo Natural Sort (1.1, 1.2, ..., 10.1, 11.1)
      if (a.campusName !== b.campusName) return a.campusName.localeCompare(b.campusName, "vi", { numeric: true })
      return a.className.localeCompare(b.className, "vi", { numeric: true })
    })

    // Lọc theo trạng thái tư vấn nếu người dùng chọn
    let filteredClasses = classList
    let filteredStudents = studentRows

    if (status === "CONSULTED") {
      filteredClasses = classList.filter(c => c.consultedCount > 0)
      filteredStudents = studentRows.filter(s => s.isConsulted)
    } else if (status === "NOT_CONSULTED") {
      // Chưa có lượt tư vấn nào (0%)
      filteredClasses = classList.filter(c => c.consultedCount === 0)
      filteredStudents = studentRows.filter(s => !s.isConsulted)
    } else if (status === "UNFINISHED") {
      // Còn học sinh chưa hoàn thành tư vấn (< 100%)
      filteredClasses = classList.filter(c => c.unconsultedCount > 0)
      filteredStudents = studentRows.filter(s => !s.isConsulted)
    } else if (status === "COMPLETED") {
      // Đã hoàn thành 100%
      filteredClasses = classList.filter(c => c.totalStudents > 0 && c.unconsultedCount === 0)
      filteredStudents = studentRows.filter(s => s.isConsulted)
    }

    // 8. Thống kê KPI tổng quan toàn trường / cơ sở
    const totalStudents = students.length
    const totalConsulted = studentRows.filter(s => s.isConsulted).length
    const totalUnconsulted = totalStudents - totalConsulted
    const totalSessions = studentRows.reduce((sum, s) => sum + s.sessionCount, 0)
    const overallPercent = totalStudents > 0 ? Math.round((totalConsulted / totalStudents) * 1000) / 10 : 0

    return jsonResponse({
      metrics: {
        totalStudents,
        totalConsulted,
        totalUnconsulted,
        consultedPercent: overallPercent,
        totalSessions,
        totalClasses: classList.length
      },
      availableGrades,
      appliedGrades: selectedGrades,
      classes: filteredClasses,
      students: filteredStudents
    })
  } catch (error: any) {
    console.error("Lỗi GET /api/admin/advisory/consultations/summary:", error)
    return jsonResponse({ error: error.message || "Lỗi máy chủ nội bộ" }, 500)
  }
}
