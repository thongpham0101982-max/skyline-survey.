import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { sendEmail } from "@/lib/mail"
import { assertActiveTeachers, getActiveTeacherIdSet } from "@/lib/active-teacher-guard"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const action = searchParams.get("action")
  const academicYearId = searchParams.get("academicYearId")

  if (!academicYearId) {
    return NextResponse.json({ error: "Missing academicYearId" }, { status: 400 })
  }

  try {
    const userRole = (session.user as any)?.role || ""
    const isGDCS = ["GDCS", "GĐ_CS", "GIAO_VU_CS", "GĐCS"].includes(userRole)
    const isKTDBCL = ["ADMIN", "KT_DBCL", "KTDBCL"].includes(userRole)

    // 1. Action: getConfigs
    if (action === "getConfigs") {
      const configs = await prisma.learningSupportOutcomeConfig.findMany({
        where: { academicYearId },
        orderBy: { createdAt: "desc" }
      })
      return NextResponse.json(configs)
    }

    // 2. Action: getTargets
    if (action === "getTargets") {
      // For teachers: filter to only targets relevant to this teacher
      // For admin/GDCS/KTDBCL: return all targets
      const callerTeacher = (!isGDCS && !isKTDBCL)
        ? await prisma.teacher.findUnique({
            where: { userId: session.user.id },
            include: { departmentRel: true }
          })
        : null

      const [
        periods,
        allClasses,
        allTeachers,
        allTeachingAssignments,
        rawTargets
      ] = await Promise.all([
        prisma.inputAssessmentPeriod.findMany({
          where: { academicYearId },
          select: { id: true }
        }),
        prisma.class.findMany({
          where: { academicYearId, status: "ACTIVE" },
          include: {
            campus: { select: { id: true, campusName: true } },
            teachers: { include: { teacher: { select: { id: true, teacherName: true } } } }
          }
        }),
        prisma.teacher.findMany({
          select: { id: true, teacherName: true }
        }),
        prisma.teachingAssignment.findMany({
          where: { academicYearId },
          include: {
            teacher: { select: { id: true, teacherName: true } },
            subject: { select: { id: true, subjectName: true } }
          }
        }),
        prisma.learningSupportTarget.findMany({
          where: { academicYearId },
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                studentName: true,
                gender: true,
                classId: true,
                class: {
                  select: {
                    id: true,
                    className: true,
                    classCode: true,
                    grade: true,
                    homeroomTeacherId: true,
                    campusId: true,
                    campus: { select: { campusName: true } }
                  }
                }
              }
            },
            assignments: {
              include: {
                teacher: { select: { id: true, teacherName: true } },
                subject: { select: { id: true, subjectName: true } }
              }
            },
            evaluations: true,
            createdBy: {
              select: {
                id: true,
                teacherName: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        })
      ])

      const teacherByIdMap = new Map(allTeachers.map(t => [t.id, t]))
      const classByIdMap = new Map(allClasses.map(c => [c.id, c]))
      const periodIds = periods.map(p => p.id)

      const [inputStudents, preschoolStudents, systemStudents] = await Promise.all([
        prisma.inputAssessmentStudent.findMany({
          where: {
            periodId: periodIds.length > 0 ? { in: periodIds } : undefined,
            OR: [
              { admissionResult: { contains: "cam kết" } },
              { admissionResult: { contains: "Cam kết" } },
              { directorNote: { contains: "Môn cam kết" } },
              { directorNote: { contains: "Mon cam ket" } },
              { directorNote: { contains: "cam kết" } },
              { directorNote: { contains: "Cam kết" } }
            ]
          },
          include: {
            enrollmentClass: { include: { campus: true } }
          }
        }),
        prisma.preschoolInputAssessmentStudent.findMany({
          where: {
            periodId: periodIds.length > 0 ? { in: periodIds } : undefined,
            OR: [
              { admissionResult: { contains: "cam kết" } },
              { admissionResult: { contains: "Cam kết" } },
              { directorNote: { contains: "Môn cam kết" } },
              { directorNote: { contains: "Mon cam ket" } },
              { directorNote: { contains: "cam kết" } },
              { directorNote: { contains: "Cam kết" } }
            ]
          },
          include: {
            enrollmentClass: { include: { campus: true } }
          }
        }),
        prisma.student.findMany({
          where: {
            academicYearId,
            status: { not: "TRANSFERRED_OUT" }
          },
          select: {
            id: true,
            studentCode: true,
            studentName: true,
            gender: true,
            classId: true,
            class: {
              select: {
                id: true,
                className: true,
                classCode: true,
                grade: true,
                homeroomTeacherId: true,
                campusId: true,
                campus: { select: { campusName: true } }
              }
            }
          }
        })
      ])

      const cleanString = (str: any) => {
        if (!str) return ""
        return String(str).toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/\s+/g, "")
      }

      const parseCommittedSubjects = (note: any, resultStr?: any, className?: string, gradeStr?: string) => {
        const text = `${note || ""} ${resultStr || ""}`.trim()
        if (!text) return []

        const isPrimary = Boolean(
          (className && /^[1-5][._\s]|lớp\s*[1-5]/i.test(className)) ||
          (gradeStr && /^(khối\s*)?[1-5]$/i.test(gradeStr))
        )

        const match = text.match(/(?:Môn cam kết|Mon cam ket|Cam kết|Môn kiểm tra lại):\s*\[?([^\]\r\n]+)\]?/i)
        let rawSubs: string[] = []
        if (match && match[1]) {
          rawSubs = match[1].split(/[,;]/).map((s: any) => s.trim()).filter(Boolean)
        } else {
          if (/Anh|English|ESL/i.test(text)) rawSubs.push("Tiếng Anh")
          if (/Toán|Math/i.test(text)) rawSubs.push("Toán")
          if (/Tiếng Việt|TN-XH|Tự nhiên/i.test(text)) rawSubs.push("Tiếng Việt")
          else if (/Ngữ văn|Literature|Văn/i.test(text)) rawSubs.push(isPrimary ? "Tiếng Việt" : "Ngữ Văn")
          if (/Tâm lý|Psychology/i.test(text)) rawSubs.push("Tâm lý")
        }

        const lowerNote = String(text).toLowerCase()
        if (lowerNote.includes("tâm lý") || lowerNote.includes("tam ly") || lowerNote.includes("tâm lí") || lowerNote.includes("psychology")) {
          if (lowerNote.includes("cam kết") || lowerNote.includes("theo dõi") || lowerNote.includes("tư vấn") || lowerNote.includes("lưu ý") || lowerNote.includes("hỗ trợ")) {
            if (!rawSubs.some(s => /tâm lý|tam ly|psychology/i.test(s))) {
              rawSubs.push("Tâm lý")
            }
          }
        }

        const finalSubs: string[] = []
        rawSubs.forEach((s) => {
          const clean = s.trim().replace(/^môn\s+/i, "")
          const lower = clean.toLowerCase()
          if (lower.includes("anh") || lower.includes("english") || lower.includes("esl") || lower.includes("ept")) {
            if (!finalSubs.includes("Tiếng Anh")) finalSubs.push("Tiếng Anh")
          } else if (lower.includes("toán") || lower.includes("toan") || lower.includes("math")) {
            if (!finalSubs.includes("Toán")) finalSubs.push("Toán")
          } else if (lower.includes("tiếng việt") || lower.includes("tieng viet") || lower === "tv") {
            if (!finalSubs.includes("Tiếng Việt")) finalSubs.push("Tiếng Việt")
          } else if (lower.includes("ngữ văn") || lower.includes("ngu van") || lower.includes("literature") || lower === "văn" || lower.includes("văn")) {
            const correctSub = isPrimary ? "Tiếng Việt" : "Ngữ Văn"
            if (!finalSubs.includes(correctSub)) finalSubs.push(correctSub)
          } else if (lower.includes("tâm lý") || lower.includes("tam ly") || lower.includes("psychology")) {
            if (!finalSubs.includes("Tâm lý")) finalSubs.push("Tâm lý")
          } else {
            if (!finalSubs.includes(clean)) finalSubs.push(clean)
          }
        })
        return finalSubs
      }

      const isNonAcademicSubject = (subName: string) => {
        const lower = (subName || "").toLowerCase()
        return lower.includes("tâm lý") || lower.includes("tam ly") || lower.includes("tâm lí") || lower.includes("psychology") ||
               lower.includes("hướng nghiệp") || lower.includes("huong nghiep")
      }

      const matchTeachingSubject = (committedSub: string, assignSubName: string) => {
        const cLower = committedSub.toLowerCase()
        const aLower = (assignSubName || "").toLowerCase()
        if (cLower === "toán" && (aLower.includes("toán") || aLower.includes("toan") || aLower.includes("math"))) return true
        if (cLower === "tiếng việt" && (aLower.includes("tiếng việt") || aLower.includes("tieng viet") || aLower === "tv")) return true
        if (cLower === "ngữ văn" && (aLower.includes("ngữ văn") || aLower.includes("ngu van") || aLower === "văn" || aLower.includes("literature"))) return true
        if (cLower === "tiếng anh" && (aLower.includes("tiếng anh") || aLower.includes("tieng anh") || aLower === "anh" || aLower.includes("english") || aLower.includes("esl") || aLower.includes("ept"))) return true
        return aLower === cLower
      }

      const resolveClassTeachersAndAssignments = (classId: string | null | undefined, academicSubjects: string[]) => {
        if (!classId) return { gvcnTeachers: [], gvbmTeachers: [], assignments: [] }
        const cls = classByIdMap.get(classId)
        const gvcnMap = new Map<string, { id: string; teacherName: string; role: string }>()

        if (cls?.homeroomTeacherId) {
          const ids = cls.homeroomTeacherId.split(",").map(s => s.trim()).filter(Boolean)
          ids.forEach(tid => {
            const t = teacherByIdMap.get(tid)
            if (t) gvcnMap.set(t.id, { id: t.id, teacherName: t.teacherName, role: "GVCN" })
          })
        }
        if (cls?.teachers && cls.teachers.length > 0) {
          cls.teachers.forEach((ta: any) => {
            if (ta.teacher) {
              gvcnMap.set(ta.teacher.id, { id: ta.teacher.id, teacherName: ta.teacher.teacherName, role: "GVCN" })
            }
          })
        }

        const classTeaching = allTeachingAssignments.filter(ta => ta.classId === classId)
        const gvbmList: Array<{ id: string; teacherName: string; subjectId: string; subjectName: string; committedSubject: string; role: string }> = []

        academicSubjects.forEach(committedSub => {
          const matched = classTeaching.filter(ta => matchTeachingSubject(committedSub, ta.subject?.subjectName || ""))
          matched.forEach(ta => {
            if (ta.teacher) {
              const exists = gvbmList.some(g => g.id === ta.teacher.id && g.committedSubject === committedSub)
              if (!exists) {
                gvbmList.push({
                  id: ta.teacher.id,
                  teacherName: ta.teacher.teacherName,
                  subjectId: ta.subject?.id || "",
                  subjectName: ta.subject?.subjectName || committedSub,
                  committedSubject: committedSub,
                  role: "GVBM"
                })
              }
            }
          })
        })

        const gvcnTeachers = Array.from(gvcnMap.values())
        const combinedAssignments: any[] = []

        gvbmList.forEach(g => {
          combinedAssignments.push({
            id: `auto_gvbm_${classId}_${g.id}_${g.committedSubject}`,
            teacherId: g.id,
            role: "GVBM",
            committedSubject: g.committedSubject,
            teacher: { id: g.id, teacherName: g.teacherName },
            subject: { id: g.subjectId || g.committedSubject, subjectName: g.committedSubject }
          })
        })

        gvcnTeachers.forEach(gvcn => {
          combinedAssignments.push({
            id: `auto_gvcn_${classId}_${gvcn.id}`,
            teacherId: gvcn.id,
            role: "GVCN",
            committedSubject: academicSubjects.join(", "),
            teacher: { id: gvcn.id, teacherName: gvcn.teacherName },
            subject: { id: "GVCN", subjectName: academicSubjects.length > 0 ? `GVCN (${academicSubjects.join(", ")})` : "GVCN" }
          })
        })

        return {
          gvcnTeachers,
          gvbmTeachers: gvbmList,
          assignments: combinedAssignments
        }
      }

      // Build map of studentId -> entrance commitment record
      const entranceByStudentId = new Map<string, {
        student: any;
        assessment: any;
        allCommittedSubjects: string[];
        academicCommittedSubjects: string[];
        hasPsychCommitment: boolean;
      }>()

      const allEntranceRaw = [...inputStudents, ...preschoolStudents]
      allEntranceRaw.forEach((is: any) => {
        let matchingStudent = systemStudents.find(ss =>
          (ss.studentCode && is.studentCode && ss.studentCode.trim().toLowerCase() === is.studentCode.trim().toLowerCase()) ||
          (ss.studentCode && is.enrollmentCode && ss.studentCode.trim().toLowerCase() === is.enrollmentCode.trim().toLowerCase())
        )
        if (!matchingStudent) {
          matchingStudent = systemStudents.find(ss => {
            if (cleanString(ss.studentName) === cleanString(is.fullName)) {
              if (!is.grade) return true
              const ssGrade = ss.class?.grade || ss.class?.className?.match(/^(\d+)/)?.[1]
              const isCleanGrade = String(is.grade).replace(/\D/g, "")
              if (!ssGrade || !isCleanGrade) return true
              return ssGrade.toString() === isCleanGrade.toString()
            }
            return false
          })
        }

        if (!matchingStudent || !matchingStudent.classId) return
        const className = matchingStudent.class?.className || ""
        if (!className || className.toLowerCase().includes("chưa xếp")) return

        const allSubs = parseCommittedSubjects(is.directorNote, is.admissionResult, className, matchingStudent.class?.grade || "")
        const academicSubs = allSubs.filter(sub => !isNonAcademicSubject(sub))
        const hasPsych = allSubs.includes("Tâm lý") ||
          Boolean(is.directorNote && /tâm lý|tam ly|tâm lí|psychology/i.test(is.directorNote) && /cam kết|cam ket|theo dõi|lưu ý|yêu cầu/i.test(is.directorNote))

        if (!entranceByStudentId.has(matchingStudent.id)) {
          entranceByStudentId.set(matchingStudent.id, {
            student: matchingStudent,
            assessment: is,
            allCommittedSubjects: allSubs,
            academicCommittedSubjects: academicSubs,
            hasPsychCommitment: hasPsych
          })
        } else {
          const existing = entranceByStudentId.get(matchingStudent.id)!
          allSubs.forEach(s => {
            if (!existing.allCommittedSubjects.includes(s)) existing.allCommittedSubjects.push(s)
          })
          academicSubs.forEach(s => {
            if (!existing.academicCommittedSubjects.includes(s)) existing.academicCommittedSubjects.push(s)
          })
          if (hasPsych) existing.hasPsychCommitment = true
        }
      })

      // Process existing DB targets:
      // 1. Reclassify any target marked ACADEMIC whose reason is purely "Tâm lý" into PSYCHOLOGICAL;
      //    exclude any target whose reason is purely "Hướng nghiệp" from ACADEMIC support.
      // 2. Strip "Tâm lý" / "Hướng nghiệp" from multi-subject ACADEMIC target reasons.
      const normalizedDbTargets: any[] = []
      const existingAcademicByStudentId = new Set<string>()

      for (const t of rawTargets) {
        const entranceInfo = t.student?.id ? entranceByStudentId.get(t.student.id) : undefined
        const assessment = entranceInfo?.assessment || allEntranceRaw.find((a: any) => {
          if (a.studentCode && t.student?.studentCode && (a.studentCode === t.student.studentCode || a.enrollmentCode === t.student.studentCode)) {
            return true
          }
          return cleanString(a.fullName) === cleanString(t.student?.studentName)
        })

        const committedSubjects = entranceInfo?.allCommittedSubjects || (
          assessment ? parseCommittedSubjects(assessment.directorNote, assessment.admissionResult, t.student?.class?.className, t.student?.class?.grade || "") : []
        )
        const academicCommittedSubjects = committedSubjects.filter((s: string) => !isNonAcademicSubject(s))

        const hasPsychCommitment = committedSubjects.includes("Tâm lý") ||
          Boolean(t.notes && /cam kết/i.test(t.notes) && /tâm lý/i.test(t.notes)) ||
          Boolean(t.reason && /cam kết/i.test(t.reason) && /tâm lý/i.test(t.reason)) ||
          Boolean(assessment?.directorNote && /tâm lý|tam ly|tâm lí|psychology/i.test(assessment.directorNote) && /cam kết|cam ket|theo dõi|lưu ý|yêu cầu/i.test(assessment.directorNote))

        let effectiveSupportType = t.supportType
        let effectiveReason = t.reason || ""
        let effectiveSourceType = t.sourceType

        if (effectiveSupportType === "ACADEMIC") {
          const isAdmissionTarget =
            effectiveSourceType === "ADMISSION" ||
            Boolean(t.notes && t.notes.includes("Cam kết Khảo sát đầu vào"))
          const reasonParts = effectiveReason
            .split(/[,;]/)
            .map((s: string) => s.trim())
            .filter(Boolean)

          const isPsychPart = (p: string) => /tâm lý|tam ly|tâm lí|psychology/i.test(p)
          const isCareerPart = (p: string) => /hướng nghiệp|huong nghiep/i.test(p)

          // Always exclude Tâm lý from ACADEMIC; only exclude Hướng nghiệp on ADMISSION (CKĐV) targets.
          // BSTD targets proactively created by Career Guidance teachers (sourceType: GVBM/TEACHER) MUST be preserved.
          const keptReasonParts = reasonParts.filter((p: string) => {
            if (isPsychPart(p)) return false
            if (isAdmissionTarget && isCareerPart(p)) return false
            return true
          })
          const hasPsychReason = reasonParts.some(isPsychPart)
          const hasCareerReason = reasonParts.some(isCareerPart)

          if (keptReasonParts.length === 0) {
            if (hasPsychReason) {
              effectiveSupportType = "PSYCHOLOGICAL"
              if (effectiveSourceType === "TEACHER") effectiveSourceType = "TAM_LY"
            } else if (isAdmissionTarget && hasCareerReason) {
              // Exclude "Hướng nghiệp" only from Entrance Commitment (CKĐV / ADMISSION)
              continue
            }
          } else {
            effectiveReason = keptReasonParts.join(", ")
          }
        }

        if (effectiveSupportType === "ACADEMIC" && t.student?.id) {
          existingAcademicByStudentId.add(t.student.id)
        }

        const subjectsForRouting = effectiveSupportType === "ACADEMIC"
          ? (academicCommittedSubjects.length > 0
              ? academicCommittedSubjects
              : effectiveReason.split(/[,;]/).map((s: string) => s.trim()).filter((s: string) => s && !isNonAcademicSubject(s)))
          : []

        const routed = resolveClassTeachersAndAssignments(t.student?.classId, subjectsForRouting)

        // Merge DB assignments with auto-resolved GVCN & GVBM assignments
        const mergedAssignments = [...(t.assignments || [])]
        if (effectiveSupportType === "ACADEMIC") {
          routed.assignments.forEach((autoAssign: any) => {
            const alreadyIn = mergedAssignments.some((ma: any) =>
              ma.teacher?.id === autoAssign.teacher.id &&
              (ma.role === autoAssign.role || ma.subject?.subjectName === autoAssign.subject?.subjectName)
            )
            if (!alreadyIn) {
              mergedAssignments.push(autoAssign)
            }
          })
        }

        normalizedDbTargets.push({
          ...t,
          supportType: effectiveSupportType,
          sourceType: effectiveSourceType,
          reason: effectiveReason,
          assignments: mergedAssignments,
          gvcnTeachers: routed.gvcnTeachers,
          gvbmTeachers: routed.gvbmTeachers,
          commitmentSubjects: effectiveSupportType === "ACADEMIC" ? academicCommittedSubjects : committedSubjects,
          allCommitmentSubjects: committedSubjects,
          commitmentNote: (effectiveSupportType === "ACADEMIC" ? academicCommittedSubjects : committedSubjects).join(", "),
          assessmentDirectorNote: assessment?.directorNote || null,
          hasPsychCommitment
        })
      }

      // 3. Auto-generate ACADEMIC targets for all Entrance Commitment students (excluding Tâm lý)
      //    who do not yet have an ACADEMIC target in LearningSupportTarget, and route to GVCN & GVBM
      for (const [studentId, info] of Array.from(entranceByStudentId.entries())) {
        if (info.academicCommittedSubjects.length === 0) continue
        if (existingAcademicByStudentId.has(studentId)) continue

        const st = info.student
        const routed = resolveClassTeachersAndAssignments(st.classId, info.academicCommittedSubjects)
        const primaryCreator = routed.gvbmTeachers[0]
          ? { id: routed.gvbmTeachers[0].id, teacherName: routed.gvbmTeachers[0].teacherName }
          : (routed.gvcnTeachers[0] ? { id: routed.gvcnTeachers[0].id, teacherName: routed.gvcnTeachers[0].teacherName } : null)

        normalizedDbTargets.push({
          id: `admission_acad_${studentId}`,
          studentId: st.id,
          academicYearId,
          supportType: "ACADEMIC",
          sourceType: "ADMISSION",
          status: "ĐANG BỒI DƯỠNG",
          terminationStatus: "ACTIVE",
          reason: info.academicCommittedSubjects.join(", "),
          notes: info.assessment?.directorNote || info.assessment?.admissionResult || `Học sinh có Cam kết đầu vào: ${info.academicCommittedSubjects.join(", ")}`,
          startDate: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          createdById: primaryCreator?.id || null,
          createdBy: primaryCreator,
          student: st,
          assignments: routed.assignments,
          gvcnTeachers: routed.gvcnTeachers,
          gvbmTeachers: routed.gvbmTeachers,
          evaluations: [],
          commitmentSubjects: info.academicCommittedSubjects,
          allCommitmentSubjects: info.allCommittedSubjects,
          commitmentNote: info.academicCommittedSubjects.join(", "),
          assessmentDirectorNote: info.assessment?.directorNote || null,
          hasPsychCommitment: info.hasPsychCommitment,
          isAutoSyncedAdmission: true
        })
      }

      // 4. Filter for callerTeacher if request is from a Teacher
      let finalTargets = normalizedDbTargets
      if (callerTeacher) {
        const deptName = (callerTeacher.departmentRel?.name || "").toLowerCase()
        const deptCode = (callerTeacher.departmentRel?.code || "").toUpperCase()
        const teachesPsych = allTeachingAssignments.some(
          (ta) =>
            ta.teacherId === callerTeacher.id &&
            ((ta.subject?.subjectName || "").toLowerCase().includes("tâm lý") ||
              (ta.subject?.subjectName || "").toLowerCase().includes("tam ly"))
        )
        const callerIsPsychCounselor =
          deptCode.includes("TLHN") ||
          deptName.includes("tâm lý") ||
          deptName.includes("tlhn") ||
          deptName.includes("tham vấn") ||
          teachesPsych

        const myHomeroomClassIds = new Set(
          allClasses
            .filter(c =>
              c.homeroomTeacherId === callerTeacher.id ||
              (c.homeroomTeacherId && c.homeroomTeacherId.split(",").map(s => s.trim()).includes(callerTeacher.id)) ||
              (c.teachers && c.teachers.some((ta: any) => ta.teacherId === callerTeacher.id))
            )
            .map(c => c.id)
        )

        finalTargets = normalizedDbTargets.filter((t: any) => {
          const isCareerIntensive =
            t.supportType === "CAREER_INTENSIVE" ||
            t.sourceType === "HUONG_NGHIEP" ||
            (t.sourceType !== "ADMISSION" &&
              (t.reason || "").trim().toLowerCase().includes("hướng nghiệp"))

          // Sổ theo dõi Hướng nghiệp chuyên sâu chỉ dành cho GV Tâm lý / Tổ TLHN
          if (isCareerIntensive && !callerIsPsychCounselor) return false

          if (t.createdById === callerTeacher.id) return true
          if (t.assignments?.some((a: any) => a.teacherId === callerTeacher.id || a.teacher?.id === callerTeacher.id)) return true
          if (t.student?.classId && myHomeroomClassIds.has(t.student.classId)) return true
          return false
        })
      }

      return NextResponse.json(finalTargets)
    }

    // 3. Action: getAssignments
    if (action === "getAssignments") {
      const assignments = await prisma.learningSupportAssignment.findMany({
        where: { academicYearId },
        include: {
          teacher: { select: { id: true, teacherName: true } },
          target: {
            include: {
              student: { select: { id: true, studentName: true, studentCode: true } }
            }
          },
          subject: { select: { id: true, subjectName: true } }
        }
      })
      return NextResponse.json(assignments)
    }

    // 4. Action: getClassSyncCandidates
    if (action === "getClassSyncCandidates") {
      const classId = searchParams.get("classId")
      if (!classId) return NextResponse.json({ error: "Missing classId" }, { status: 400 })

      // Fetch all students in the class
      const students = await prisma.student.findMany({
        where: { classId, status: { not: "TRANSFERRED_OUT" } },
        select: {
          id: true,
          studentName: true,
          studentCode: true,
          gender: true
        }
      })

      // Fetch input assessments for these students
      const studentCodes = students.map(s => s.studentCode)
      const inputAssessments = await prisma.inputAssessmentStudent.findMany({
        where: {
          studentCode: { in: studentCodes }
        }
      })

      // Map candidates
      const candidates = students.map(s => {
        const assessment = inputAssessments.find(a => a.studentCode === s.studentCode)
        return {
          id: s.id,
          studentName: s.studentName,
          studentCode: s.studentCode,
          gender: s.gender,
          mathScore: (assessment as any)?.mathScore || null,
          literatureScore: (assessment as any)?.literatureScore || null,
          englishScore: (assessment as any)?.englishScore || null,
          mathTarget: (assessment as any)?.mathTarget || false,
          literatureTarget: (assessment as any)?.literatureTarget || false,
          englishTarget: (assessment as any)?.englishTarget || false,
          psychologyTarget: (assessment as any)?.psychologyTarget || false,
          notes: (assessment as any)?.note || ""
        }
      }).filter(c => c.mathTarget || c.literatureTarget || c.englishTarget || c.psychologyTarget)

      return NextResponse.json(candidates)
    }

                   // 4.5. Action: getCommitmentCandidates
    if (action === "getCommitmentCandidates") {
      const periods = await prisma.inputAssessmentPeriod.findMany({
        where: { academicYearId },
        select: { id: true }
      })
      const periodIds = periods.map(p => p.id)

      // Query all active classes for this academic year to strictly resolve class & grade
      const [allClasses, allTeachers, allTeachingAssignments] = await Promise.all([
        prisma.class.findMany({
          where: { academicYearId, status: "ACTIVE" },
          include: {
            campus: true,
            teachers: { include: { teacher: { select: { id: true, teacherName: true } } } }
          }
        }),
        prisma.teacher.findMany({
          select: { id: true, teacherName: true }
        }),
        prisma.teachingAssignment.findMany({
          where: { academicYearId },
          include: {
            teacher: { select: { id: true, teacherName: true } },
            subject: { select: { id: true, subjectName: true } }
          }
        })
      ])
      const teacherByIdMap = new Map(allTeachers.map(t => [t.id, t]))

      const resolveClassSupportTeachers = (cls: any, committedSubjects: string[]) => {
        if (!cls) return { gvcnName: "", gvcnTeachers: [], gvbmTeachers: [] }
        const gvcnMap = new Map<string, string>()
        if (cls.homeroomTeacherId) {
          cls.homeroomTeacherId.split(",").map((s: string) => s.trim()).filter(Boolean).forEach((tid: string) => {
            const t = teacherByIdMap.get(tid)
            if (t) gvcnMap.set(t.id, t.teacherName)
          })
        }
        if (cls.teachers && cls.teachers.length > 0) {
          cls.teachers.forEach((ta: any) => {
            if (ta.teacher) gvcnMap.set(ta.teacher.id, ta.teacher.teacherName)
          })
        }

        const classTeaching = allTeachingAssignments.filter(ta => ta.classId === cls.id)
        const gvbmTeachers: Array<{ id: string; teacherName: string; committedSubject: string; subjectName: string }> = []

        committedSubjects.forEach(cSub => {
          const cLower = cSub.toLowerCase()
          if (cLower.includes("tâm lý") || cLower.includes("tam ly") || cLower.includes("hướng nghiệp")) return
          const matched = classTeaching.filter(ta => {
            const aLower = (ta.subject?.subjectName || "").toLowerCase()
            if (cLower === "toán" && (aLower.includes("toán") || aLower.includes("toan") || aLower.includes("math"))) return true
            if (cLower === "tiếng việt" && (aLower.includes("tiếng việt") || aLower.includes("tieng viet") || aLower === "tv")) return true
            if (cLower === "ngữ văn" && (aLower.includes("ngữ văn") || aLower.includes("ngu van") || aLower === "văn" || aLower.includes("literature"))) return true
            if (cLower === "tiếng anh" && (aLower.includes("tiếng anh") || aLower.includes("tieng anh") || aLower === "anh" || aLower.includes("english") || aLower.includes("esl") || aLower.includes("ept"))) return true
            return aLower === cLower
          })
          matched.forEach(ta => {
            if (ta.teacher && !gvbmTeachers.some(g => g.id === ta.teacher.id && g.committedSubject === cSub)) {
              gvbmTeachers.push({
                id: ta.teacher.id,
                teacherName: ta.teacher.teacherName,
                committedSubject: cSub,
                subjectName: ta.subject?.subjectName || cSub
              })
            }
          })
        })

        const gvcnList = Array.from(gvcnMap.entries()).map(([id, teacherName]) => ({ id, teacherName }))
        return {
          gvcnName: gvcnList.map(g => g.teacherName).join(", "),
          gvcnTeachers: gvcnList,
          gvbmTeachers
        }
      }

      const inputStudents = await prisma.inputAssessmentStudent.findMany({
        where: {
          periodId: { in: periodIds },
          OR: [
            { admissionResult: { contains: "cam kết" } },
            { admissionResult: { contains: "Cam kết" } },
            { directorNote: { contains: "Môn cam kết" } },
            { directorNote: { contains: "Mon cam ket" } },
            { directorNote: { contains: "cam kết" } },
            { directorNote: { contains: "Cam kết" } }
          ]
        },
        include: {
          enrollmentClass: {
            include: {
              campus: true
            }
          }
        }
      })

      const preschoolStudents = await prisma.preschoolInputAssessmentStudent.findMany({
        where: {
          periodId: { in: periodIds },
          OR: [
            { admissionResult: { contains: "cam kết" } },
            { admissionResult: { contains: "Cam kết" } },
            { directorNote: { contains: "Môn cam kết" } },
            { directorNote: { contains: "Mon cam ket" } },
            { directorNote: { contains: "cam kết" } },
            { directorNote: { contains: "Cam kết" } }
          ]
        },
        include: {
          enrollmentClass: {
            include: {
              campus: true
            }
          }
        }
      })

      const allStudentCodes = [
        ...inputStudents.map(s => s.studentCode),
        ...inputStudents.map(s => s.enrollmentCode),
        ...preschoolStudents.map(s => s.studentCode),
        ...preschoolStudents.map(s => s.enrollmentCode)
      ].filter(Boolean)

      const allFullNames = [
        ...inputStudents.map(s => s.fullName),
        ...preschoolStudents.map(s => s.fullName)
      ].filter(Boolean)

      const systemStudents = await prisma.student.findMany({
        where: {
          OR: [
            { studentCode: { in: allStudentCodes } },
            { studentName: { in: allFullNames } }
          ],
          academicYearId,
          status: { not: "TRANSFERRED_OUT" }
        },
        include: {
          class: {
            include: {
              campus: true
            }
          },
          campus: true
        }
      })

      const cleanString = (str: string | null | undefined) => {
        if (!str) return ""
        return str.toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/\s+/g, "")
      }

      const parseCommittedSubjects = (note: string | null | undefined, resultStr?: string | null | undefined, className?: string, gradeStr?: string) => {
        const text = `${note || ""} ${resultStr || ""}`.trim()
        if (!text) return []
        
        let rawSubs: string[] = []
        const match = text.match(/(?:Môn cam kết|Mon cam ket|Cam kết|Môn kiểm tra lại):\s*\[?([^\]\r\n]+)\]?/i)
        if (match && match[1]) {
          rawSubs = match[1].split(/[,;]/).map((s) => s.trim()).filter(Boolean)
        }

        const isPrimary = (className && /^[1-5][._\s]|lớp\s*[1-5]/i.test(className)) ||
                          (gradeStr && /^(khối\s*)?[1-5]$/i.test(gradeStr))

        if (rawSubs.length === 0) {
          if (/Toán|Math/i.test(text)) rawSubs.push("Toán")
          if (/Tiếng Việt|TN-XH|Tự nhiên/i.test(text)) rawSubs.push("Tiếng Việt")
          else if (/Ngữ văn|Literature/i.test(text)) {
            rawSubs.push(isPrimary ? "Tiếng Việt" : "Ngữ Văn")
          } else if (/Văn/i.test(text)) {
            rawSubs.push(isPrimary ? "Tiếng Việt" : "Ngữ Văn")
          }
          if (/Anh|English|ESL/i.test(text)) {
            rawSubs.push("Tiếng Anh")
          }
          if (/Tâm lý|Psychology/i.test(text)) rawSubs.push("Tâm lý")
        }

        const finalSubs: string[] = []
        rawSubs.forEach((s) => {
          const clean = s.trim().replace(/^môn\s+/i, "")
          const lower = clean.toLowerCase()
          if (lower.includes("anh") || lower.includes("english") || lower.includes("esl")) {
            if (!finalSubs.includes("Tiếng Anh")) finalSubs.push("Tiếng Anh")
          } else if (lower.includes("toán") || lower.includes("toan") || lower.includes("math")) {
            if (!finalSubs.includes("Toán")) finalSubs.push("Toán")
          } else if (lower.includes("tiếng việt") || lower.includes("tieng viet") || lower === "tv") {
            if (!finalSubs.includes("Tiếng Việt")) finalSubs.push("Tiếng Việt")
          } else if (lower.includes("ngữ văn") || lower.includes("ngu van") || lower.includes("literature") || lower === "văn" || lower.includes("văn")) {
            const correctSub = isPrimary ? "Tiếng Việt" : "Ngữ Văn"
            if (!finalSubs.includes(correctSub)) finalSubs.push(correctSub)
          } else if (lower.includes("tâm lý") || lower.includes("tam ly") || lower.includes("psychology")) {
            if (!finalSubs.includes("Tâm lý")) finalSubs.push("Tâm lý")
          } else {
            if (!finalSubs.includes(clean)) finalSubs.push(clean)
          }
        })

        return finalSubs
      }

      const result = [
        ...inputStudents.map(is => {
          // Precise student matching: prioritize exact studentCode, and ensure grade alignment when matching by name
          let matchingStudent = systemStudents.find(ss => 
            (ss.studentCode && is.studentCode && ss.studentCode.trim().toLowerCase() === is.studentCode.trim().toLowerCase()) ||
            (ss.studentCode && is.enrollmentCode && ss.studentCode.trim().toLowerCase() === is.enrollmentCode.trim().toLowerCase())
          )

          if (!matchingStudent) {
            matchingStudent = systemStudents.find(ss => {
              if (cleanString(ss.studentName) === cleanString(is.fullName)) {
                if (!is.grade) return true
                const ssGrade = ss.class?.grade || ss.class?.className?.match(/^(\d+)/)?.[1]
                const isCleanGrade = is.grade.replace(/\D/g, "")
                if (!ssGrade || !isCleanGrade) return true
                return ssGrade.toString() === isCleanGrade.toString()
              }
              return false
            })
          }

          // Strictly resolve Class object from Quản lý lớp học (Class model)
          let resolvedClass = matchingStudent?.class || null

          if (!resolvedClass && is.enrollmentClass) {
            resolvedClass = is.enrollmentClass
          }

          if (!resolvedClass && is.enrollmentClassId) {
            resolvedClass = allClasses.find(c => c.id === is.enrollmentClassId || c.classCode === is.enrollmentClassId) || null
          }

          if (!resolvedClass && is.className && is.className !== "Chưa xếp lớp" && !is.className.toLowerCase().includes("chưa xếp")) {
            resolvedClass = allClasses.find(c => 
              c.className.toLowerCase() === is.className.toLowerCase() || 
              c.classCode.toLowerCase() === is.className.toLowerCase()
            ) || null
          }

          const resolvedClassName = resolvedClass ? resolvedClass.className : (is.className && is.className !== "Chưa xếp lớp" && !is.className.toLowerCase().includes("chưa xếp") ? is.className : "")

          // Extract standard Grade from Class model
          let resolvedGrade = ""
          if (resolvedClass) {
            if (resolvedClass.grade) {
              const cleanG = resolvedClass.grade.toString().trim()
              resolvedGrade = cleanG.startsWith("Khối") ? cleanG : `Khối ${cleanG}`
            } else if (resolvedClass.className.match(/^(\d+)/)) {
              resolvedGrade = `Khối ${resolvedClass.className.match(/^(\d+)/)[1]}`
            } else if (resolvedClass.level === "Mam non" || resolvedClass.className.toLowerCase().includes("mầm")) {
              resolvedGrade = "Mầm non"
            }
          }

          if (!resolvedGrade && resolvedClassName) {
            const match = resolvedClassName.match(/^(\d+)/)
            if (match) {
              resolvedGrade = `Khối ${match[1]}`
            } else if (resolvedClassName.toLowerCase().includes("mầm") || resolvedClassName.toLowerCase().includes("chồi") || resolvedClassName.toLowerCase().includes("lá")) {
              resolvedGrade = "Mầm non"
            }
          }

          const resolvedCampus = 
            resolvedClass?.campus?.campusName ||
            matchingStudent?.campus?.campusName ||
            is.registeredCampus ||
            is.admissionCampus ||
            ""

          // Resolve official Student Code according to Class/System
          const resolvedStudentCode = matchingStudent?.studentCode || is.enrollmentCode || is.studentCode || "-"

          const committedSubjects = parseCommittedSubjects(is.directorNote, is.admissionResult, resolvedClassName, resolvedGrade)
          const classFull = resolvedClass ? (allClasses.find(c => c.id === resolvedClass.id) || resolvedClass) : null
          const teacherInfo = resolveClassSupportTeachers(classFull, committedSubjects)

          return {
            id: is.id,
            studentCode: resolvedStudentCode,
            fullName: is.fullName,
            gender: is.gender,
            admissionResult: is.admissionResult,
            directorNote: is.directorNote,
            systemStudentId: matchingStudent?.id || null,
            className: resolvedClassName,
            grade: resolvedGrade,
            level: (function() {
              const num = parseInt((resolvedGrade || "").replace(/\D/g, ""), 10);
              if (num >= 1 && num <= 5) return "Tiểu học";
              if (num >= 6 && num <= 12) return "Trung học";
              if (resolvedGrade === "Mầm non" || (resolvedClassName || "").toLowerCase().includes("mầm")) return "Mầm non";
              return "Tiểu học";
            })(),
            campusName: resolvedCampus,
            committedSubjects,
            gvcnName: teacherInfo.gvcnName,
            gvcnTeachers: teacherInfo.gvcnTeachers,
            gvbmTeachers: teacherInfo.gvbmTeachers,
            mathScore: is.mathScore,
            literatureScore: is.literatureScore,
            writtenEnglishScore: is.writtenEnglishScore,
            oralEnglishScore: is.oralEnglishScore,
            psychologyScore: is.psychologyScore
          }
        }),
        ...preschoolStudents.map(ps => {
          let matchingStudent = systemStudents.find(ss => 
            (ss.studentCode && ps.studentCode && ss.studentCode.trim().toLowerCase() === ps.studentCode.trim().toLowerCase()) ||
            (ss.studentCode && ps.enrollmentCode && ss.studentCode.trim().toLowerCase() === ps.enrollmentCode.trim().toLowerCase())
          )

          if (!matchingStudent) {
            matchingStudent = systemStudents.find(ss => cleanString(ss.studentName) === cleanString(ps.fullName))
          }

          let resolvedClass = matchingStudent?.class || null

          if (!resolvedClass && ps.enrollmentClass) {
            resolvedClass = ps.enrollmentClass
          }

          if (!resolvedClass && ps.enrollmentClassId) {
            resolvedClass = allClasses.find(c => c.id === ps.enrollmentClassId || c.classCode === ps.enrollmentClassId) || null
          }

          const resolvedClassName = resolvedClass ? resolvedClass.className : ""

          let resolvedGrade = "Mầm non"
          if (resolvedClass) {
            if (resolvedClass.grade) {
              const cleanG = resolvedClass.grade.toString().trim()
              resolvedGrade = cleanG.startsWith("Khối") ? cleanG : `Khối ${cleanG}`
            } else if (resolvedClass.className.match(/^(\d+)/)) {
              resolvedGrade = `Khối ${resolvedClass.className.match(/^(\d+)/)[1]}`
            }
          }

          const resolvedCampus = 
            resolvedClass?.campus?.campusName ||
            matchingStudent?.campus?.campusName ||
            ps.admissionCampus ||
            ""

          const resolvedStudentCode = matchingStudent?.studentCode || ps.enrollmentCode || ps.studentCode || "-"

          const committedSubjects = parseCommittedSubjects(ps.directorNote, ps.admissionResult, resolvedClassName, resolvedGrade)
          const classFull = resolvedClass ? (allClasses.find(c => c.id === resolvedClass.id) || resolvedClass) : null
          const teacherInfo = resolveClassSupportTeachers(classFull, committedSubjects)

          return {
            id: ps.id,
            studentCode: resolvedStudentCode,
            fullName: ps.fullName,
            gender: ps.gender,
            admissionResult: ps.admissionResult,
            directorNote: ps.directorNote,
            systemStudentId: matchingStudent?.id || null,
            className: resolvedClassName,
            grade: resolvedGrade,
            level: "Mầm non",
            campusName: resolvedCampus,
            committedSubjects,
            gvcnName: teacherInfo.gvcnName,
            gvcnTeachers: teacherInfo.gvcnTeachers,
            gvbmTeachers: teacherInfo.gvbmTeachers,
            mathScore: null,
            literatureScore: null,
            writtenEnglishScore: null,
            oralEnglishScore: null,
            psychologyScore: null
          }
        })
      ]

      // Filter out any unassigned student records
      const filteredResult = result.filter(s => {
        const c = (s.className || "").trim().toLowerCase()
        return c !== "" && c !== "chưa xếp lớp" && !c.includes("chưa xếp") && c !== "null" && c !== "undefined"
      })

      return NextResponse.json(filteredResult)
    }

            // 4.7. Action: getCommitmentQLCMList
    if (action === "getCommitmentQLCMList") {
      const teachers = await prisma.teacher.findMany({
        where: {
          status: "ACTIVE",
          email: { not: null }
        },
        include: {
          campus: { select: { id: true, campusName: true, campusCode: true } },
          departmentRel: { select: { id: true, name: true, code: true } },
          departmentAssignments: {
            include: {
              department: { select: { id: true, name: true, code: true } }
            }
          }
        },
        orderBy: { teacherName: "asc" }
      })

      return NextResponse.json(teachers)
    }

    // 5. Action: getCommitment
    if (action === "getCommitment") {
      const studentId = searchParams.get("studentId")
      if (!studentId) return NextResponse.json({ error: "Missing studentId" }, { status: 400 })

      const commitment = await prisma.studentLearningCommitment.findFirst({
        where: { studentId, academicYearId }
      })

      // Also look up previous year's commitment for inheritance
      const previousCommitment = await prisma.studentLearningCommitment.findFirst({
        where: {
          studentId,
          academicYearId: { not: academicYearId }
        },
        orderBy: { createdAt: "desc" }
      })

      return NextResponse.json({ commitment, hasPrevious: !!previousCommitment, previousCommitment })
    }

    // 4.6. Action: getCommitmentTTCMList
    if (action === "getCommitmentTTCMList") {
      const teachers = await prisma.teacher.findMany({
        where: {
          status: "ACTIVE",
          OR: [
            { position: { in: ["TTCM", "Tổ trưởng", "TO_TRUONG", "Tổ trưởng CM", "BGH", "GDCS"] } },
            { departmentAssignments: { some: { position: { in: ["TTCM", "Tổ trưởng", "TO_TRUONG", "Tổ trưởng CM"] } } } }
          ]
        },
        include: {
          campus: { select: { id: true, campusName: true, campusCode: true } },
          departmentRel: { select: { id: true, name: true, code: true, blockCM: true } },
          mainSubjectRel: { select: { id: true, subjectName: true, subjectCode: true } },
          departmentAssignments: {
            include: {
              department: { select: { id: true, name: true, code: true, blockCM: true } }
            }
          }
        },
        orderBy: { teacherName: "asc" }
      })

      let ttcmList = teachers
      if (ttcmList.length === 0) {
        ttcmList = await prisma.teacher.findMany({
          where: { status: "ACTIVE" },
          include: {
            campus: { select: { id: true, campusName: true, campusCode: true } },
            departmentRel: { select: { id: true, name: true, code: true, blockCM: true } },
            mainSubjectRel: { select: { id: true, subjectName: true, subjectCode: true } },
            departmentAssignments: {
              include: {
                department: { select: { id: true, name: true, code: true, blockCM: true } }
              }
            }
          },
          orderBy: { teacherName: "asc" },
          take: 60
        })
      }

      return NextResponse.json(ttcmList)
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const { action, academicYearId } = body

    // academicYearId validation handled per action

    const userRole = (session.user as any)?.role || ""
    const isGDCS = ["GDCS", "GĐ_CS", "GIAO_VU_CS", "GĐCS"].includes(userRole)
    const isKTDBCL = ["ADMIN", "KT_DBCL", "KTDBCL"].includes(userRole)

    const ensureRealTargetId = async (rawId: string, yearId?: string) => {
      if (!rawId || !rawId.startsWith("admission_acad_")) return rawId
      const studentId = rawId.replace("admission_acad_", "")
      let resolvedYearId = yearId
      if (!resolvedYearId) {
        const st = await prisma.student.findUnique({ where: { id: studentId }, select: { academicYearId: true } })
        resolvedYearId = st?.academicYearId
      }
      if (!resolvedYearId) return rawId

      const existing = await prisma.learningSupportTarget.findUnique({
        where: {
          studentId_supportType_academicYearId: {
            studentId,
            supportType: "ACADEMIC",
            academicYearId: resolvedYearId
          }
        }
      })
      if (existing) return existing.id

      const created = await prisma.learningSupportTarget.create({
        data: {
          studentId,
          supportType: "ACADEMIC",
          sourceType: "ADMISSION",
          status: "ĐANG BỒI DƯỠNG",
          terminationStatus: "ACTIVE",
          reason: body.reason || "Môn cam kết Khảo sát đầu vào",
          notes: body.notes || "Đồng bộ tự động từ Cam kết Khảo sát đầu vào",
          academicYearId: resolvedYearId,
          startDate: new Date()
        }
      })
      return created.id
    }

    // 1. Action: saveConfig
    if (action === "saveConfig") {
      const { id, supportType, code, outcomeLabel, description } = body
      if (!supportType || !code || !outcomeLabel) {
        return NextResponse.json({ error: "Missing required config fields" }, { status: 400 })
      }

      if (id) {
        const updated = await prisma.learningSupportOutcomeConfig.update({
          where: { id },
          data: { supportType, code, outcomeLabel, description }
        })
        return NextResponse.json(updated)
      } else {
        const created = await prisma.learningSupportOutcomeConfig.create({
          data: { supportType, code, outcomeLabel, description, academicYearId }
        })
        return NextResponse.json(created)
      }
    }

// Action: deleteEvaluation (Xóa bản ghi đánh giá định kỳ)
    if (action === "deleteEvaluation") {
      const { id } = body
      if (!id) return NextResponse.json({ error: "Thiếu ID bản ghi đánh giá cần xóa" }, { status: 400 })

      const deleted = await prisma.learningSupportEvaluation.delete({
        where: { id }
      })
      return NextResponse.json({ success: true, deleted })
    }

    // 14. Action: terminateShortTermTarget (Kết thúc đề xuất hành động / hoàn thành theo dõi ngắn hạn)
    if (action === "terminateShortTermTarget") {
      const { id, outcome, notes } = body
      if (!id) return NextResponse.json({ error: "Thiếu ID học sinh cần kết thúc" }, { status: 400 })
      const realId = await ensureRealTargetId(id, academicYearId)

      const updated = await prisma.learningSupportTarget.update({
        where: { id: realId },
        data: {
          terminationStatus: "TERMINATED",
          status: "ĐÃ HOÀN THÀNH",
          endDate: new Date(),
          outcome: outcome || "Hoàn thành theo dõi ngắn hạn",
          notes: notes ? notes : undefined,
          terminationApprovedById: session.user.id,
          terminationApprovedAt: new Date()
        }
      })
      return NextResponse.json(updated)
    }

    // 15. Action: sendUrgentEmailToGVCN (Gửi email khẩn kết quả tuần/tháng đến GVCN kèm nội dung trao đổi GVCN & PHHS)
    if (action === "sendUrgentEmailToGVCN") {
      const { academicYearId, targetIds, periodName, periodType, urgencyNotes, phhsTopics, customMessage } = body
      if (!academicYearId) return NextResponse.json({ error: "Thiếu năm học" }, { status: 400 })

      const targets = await prisma.learningSupportTarget.findMany({
        where: {
          id: targetIds && targetIds.length > 0 ? { in: targetIds } : undefined,
          academicYearId
        },
        include: {
          student: {
            include: {
              class: {
                include: {
                  teachers: {
                    include: { teacher: { include: { user: { select: { email: true } } } } }
                  }
                }
              }
            }
          },
          evaluations: true,
          assignments: {
            include: {
              teacher: true,
              subject: true
            }
          }
        }
      })

      if (targets.length === 0) {
        return NextResponse.json({ error: "Không tìm thấy học sinh phù hợp để gửi thông báo" }, { status: 400 })
      }

      // Batch-fetch all homeroomTeacherIds in 1 query (eliminates N+1)
      const hrTeacherIds = Array.from(
        new Set(
          targets
            .map((t: any) => t.student?.class?.homeroomTeacherId)
            .filter((id: any): id is string => Boolean(id))
        )
      )
      const hrTeacherMap = new Map<string, { teacherName: string; email: string | null; user: { email: string | null } | null }>()
      if (hrTeacherIds.length > 0) {
        const hrTeachers = await prisma.teacher.findMany({
          where: { id: { in: hrTeacherIds } },
          select: { id: true, teacherName: true, email: true, user: { select: { email: true } } }
        })
        for (const ht of hrTeachers) {
          hrTeacherMap.set(ht.id, ht)
        }
      }

      // Group targets by Class / GVCN
      const classMap = new Map()

      for (const t of targets) {
        const cId = t.student?.classId || "UNKNOWN"
        const cName = t.student?.class?.className || "Lớp"
        
        let gvcnName = "Giáo viên Chủ nhiệm"
        let gvcnEmail = ""

        if (t.student?.class) {
          const homeroomTeacherId = t.student.class.homeroomTeacherId
          if (homeroomTeacherId) {
            const hTeacher = hrTeacherMap.get(homeroomTeacherId)
            if (hTeacher) {
              gvcnName = hTeacher.teacherName
              gvcnEmail = hTeacher.email || hTeacher.user?.email || ""
            }
          }

          if (!gvcnEmail && t.student.class.teachers?.length > 0) {
            const gvAssigned = t.student.class.teachers.find(ta => ta.roleInClass === "GVCN" || (ta.roleInClass && ta.roleInClass.includes("Chủ nhiệm"))) || t.student.class.teachers[0]
            if (gvAssigned?.teacher) {
              gvcnName = gvAssigned.teacher.teacherName
              gvcnEmail = gvAssigned.teacher.email || gvAssigned.teacher.user?.email || ""
            }
          }
        }

        if (!classMap.has(cId)) {
          classMap.set(cId, {
            classId: cId,
            className: cName,
            gvcnName,
            gvcnEmail,
            students: []
          })
        }

        const relevantEval = t.evaluations?.find(e => e.periodName === periodName) || t.evaluations?.[t.evaluations.length - 1]

        classMap.get(cId).students.push({
          targetId: t.id,
          studentName: t.student?.studentName,
          studentCode: t.student?.studentCode,
          supportType: t.supportType === "ACADEMIC" ? "Bồi dưỡng Văn hóa" : "Hỗ trợ Tâm lý",
          reason: t.reason || "Cần bồi dưỡng",
          trackingLevel: relevantEval?.trackingLevel || "Đang theo dõi",
          comment: relevantEval?.comment || "Chưa có nhận xét chi tiết",
          updatedStatus: relevantEval?.updatedStatus || t.status
        })
      }

      let sentCount = 0
      const results = []

      for (const [cId, group] of Array.from(classMap.entries())) {
        if (!group.gvcnEmail) {
          results.push({ class: group.className, gvcn: group.gvcnName, status: "SKIPPED_NO_EMAIL", message: "Không tìm thấy email GVCN" })
          continue
        }

        const studentRowsHtml = group.students.map((s, idx) => `
          <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
            <td style="padding: 10px 8px; text-align: center; color: #64748b; font-weight: bold;">${idx + 1}</td>
            <td style="padding: 10px 10px; font-weight: bold; color: #1e293b;">${s.studentName} <span style="font-size: 11px; color: #64748b; font-weight: normal;">(#${s.studentCode})</span></td>
            <td style="padding: 10px 10px; color: #003B3A; font-weight: 700;">${s.supportType} (${s.reason})</td>
            <td style="padding: 10px 10px; text-align: center;">
              <span style="display: inline-block; padding: 3px 8px; border-radius: 9999px; font-size: 11px; font-weight: 800; background-color: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0;">
                ${s.trackingLevel}
              </span>
            </td>
            <td style="padding: 10px 10px; font-size: 12px; color: #334155; line-height: 1.4;">${s.comment}</td>
          </tr>
        `).join("")

        const emailHtml = `
          <!DOCTYPE html>
          <html lang="vi">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Kết quả đánh giá & phối hợp học sinh</title>
          </head>
          <body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
              <tr>
                <td align="center" style="padding: 24px 12px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 680px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
                    
                    <!-- URGENT HEADER BANNER -->
                    <tr>
                      <td bgcolor="#9F1239" style="background-color: #9F1239; background: linear-gradient(135deg, #881337 0%, #BE123C 60%, #E11D48 100%); padding: 28px 24px; text-align: center; color: #FFFFFF;">
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                          <tr>
                            <td align="center" style="padding-bottom: 8px;">
                              <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.15); border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                                ⚡ PHỐI HỢP GVCN & PHHS • HỆ THỐNG GIÁO DỤC SKY-LINE
                              </span>
                            </td>
                          </tr>
                          <tr>
                            <td align="center">
                              <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.35; text-transform: uppercase;">
                                KẾT QUẢ ĐÁNH GIÁ & NỘI DUNG PHỐI HỢP (${periodName || "ĐỊNH KỲ"})
                              </h1>
                            </td>
                          </tr>
                          <tr>
                            <td align="center" style="padding-top: 6px;">
                              <div style="font-size: 13px; font-weight: 700; color: #FFE4E6; letter-spacing: 0.3px;">
                                LỚP ${group.className.toUpperCase()} • Kính gửi GVCN: ${group.gvcnName}
                              </div>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <!-- MAIN CONTENT -->
                    <tr>
                      <td style="padding: 28px 24px; color: #1E293B;">
                        <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                          Kính gửi Thầy/Cô ${group.gvcnName} (GVCN Lớp ${group.className}),
                        </p>
                        <p style="margin: 0 0 18px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                          Dưới đây là kết quả đánh giá tiến trình học tập / rèn luyện tâm lý định kỳ <strong>${periodName || "trong kỳ"}</strong> đối với các học sinh thuộc diện theo dõi, bồi dưỡng và phụ đạo trong lớp do Thầy/Cô chủ nhiệm:
                        </p>

                        <!-- STUDENT TABLE -->
                        <div style="border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden; margin-bottom: 20px;">
                          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse: collapse; text-align: left;">
                            <thead>
                              <tr bgcolor="#003B3A" style="background-color: #003B3A;">
                                <th style="padding: 10px 8px; text-align: center; width: 36px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">STT</th>
                                <th style="padding: 10px 10px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Học sinh</th>
                                <th style="padding: 10px 10px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Môn / Diện theo dõi</th>
                                <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Mức độ</th>
                                <th style="padding: 10px 10px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Nhận xét chi tiết</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${studentRowsHtml}
                            </tbody>
                          </table>
                        </div>

                        ${(urgencyNotes || phhsTopics || customMessage) ? `
                          <!-- URGENT COORDINATION BOX -->
                          <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#FFF1F2" style="background-color: #FFF1F2; border: 1px solid #FECDD3; border-left: 4px solid #E11D48; border-radius: 8px; margin: 20px 0;">
                            <tr>
                              <td style="padding: 16px 18px;">
                                <div style="font-size: 13px; font-weight: 800; color: #9F1239; text-transform: uppercase; margin-bottom: 6px;">
                                  📌 Nội dung cần GVCN phối hợp trao đổi với Phụ huynh học sinh (PHHS):
                                </div>
                                <div style="font-size: 13px; color: #881337; line-height: 1.6;">
                                  ${urgencyNotes ? `<div><strong>Lưu ý khẩn:</strong> ${urgencyNotes.replace(/\n/g, '<br/>')}</div>` : ''}
                                  ${phhsTopics ? `<div style="margin-top: 6px;"><strong>Nội dung trao đổi PHHS:</strong> ${phhsTopics.replace(/\n/g, '<br/>')}</div>` : ''}
                                  ${customMessage ? `<div style="margin-top: 6px;"><strong>Ý kiến GVBM / Ban Chuyên môn:</strong> ${customMessage.replace(/\n/g, '<br/>')}</div>` : ''}
                                </div>
                              </td>
                            </tr>
                          </table>
                        ` : ''}

                        <!-- BULLETPROOF CTA BUTTON -->
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 26px auto; border-collapse: separate;">
                          <tr>
                            <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                              <a href="https://skyline-survey.vercel.app/teacher/ho-tro-hoc-tap" target="_blank" style="display: inline-block; padding: 14px 32px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                                MỞ SỔ THEO DÕI & GHI NHẬN PHẢN HỒI &rarr;
                              </a>
                            </td>
                          </tr>
                        </table>

                      </td>
                    </tr>

                    <!-- OFFICIAL BRAND FOOTER -->
                    <tr>
                      <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
                        <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                          HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
                        </p>
                        <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                          BAN ĐÀO TẠO & KHẢO THÍ ĐẢM BẢO CHẤT LƯỢNG GIÁO DỤC
                        </p>
                        <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                          Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #FDE047; text-decoration: none; font-weight: 600;">ktdbcl@skylineschool.edu.vn</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
                        </p>
                        <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                          Email gửi tự động từ Sổ Theo dõi & Bồi dưỡng Phát triển Học sinh.
                        </p>
                      </td>
                    </tr>

                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `;

        try {
          await sendEmail({
            to: group.gvcnEmail,
            subject: `[Sky-line SMS - Bồi Dưỡng] Thông Báo Khẩn & Phối Hợp GVCN Lớp ${group.className} (${periodName || "Định kỳ"})`,
            html: emailHtml
          })
          sentCount++
          results.push({ class: group.className, gvcn: group.gvcnName, email: group.gvcnEmail, status: "SUCCESS" })
        } catch (mailErr) {
          results.push({ class: group.className, gvcn: group.gvcnName, email: group.gvcnEmail, status: "FAILED", error: mailErr.message })
        }
      }

      return NextResponse.json({
        success: true,
        sentCount,
        results
      })
    }

    // 16. Action: saveFeedbackGVCN_PHHS (Ghi nhận ý kiến GVCN, PHHS trong Sổ theo dõi Phát triển Học sinh)
    if (action === "saveFeedbackGVCN_PHHS") {
      const { studentId, targetId, academicYearId, feedbackGvcn, feedbackPhhs, followUpPlan, meetingDate } = body
      if (!studentId || !academicYearId) {
        return NextResponse.json({ error: "Thiếu thông tin học sinh hoặc năm học" }, { status: 400 })
      }

      const teacherObj = await prisma.teacher.findUnique({
        where: { userId: session.user.id }
      })
      const teacherId = teacherObj?.id || (await prisma.teacher.findFirst())?.id

      if (!teacherId) {
        return NextResponse.json({ error: "Không tìm thấy thông tin giáo viên thực hiện" }, { status: 400 })
      }

      const log = await prisma.academicConsultationLog.create({
        data: {
          studentId,
          teacherId,
          academicYearId,
          meetingDate: meetingDate ? new Date(meetingDate) : new Date(),
          content: feedbackGvcn ? `Ý KIẾN GVCN: ${feedbackGvcn}` : "Trao đổi định kỳ",
          difficulties: feedbackPhhs ? `Ý KIẾN PHHS: ${feedbackPhhs}` : null,
          nextActions: followUpPlan || "Tiếp tục phối hợp theo dõi",
          notes: targetId ? `[TargetId: ${targetId}]` : null,
          status: "COMPLETED"
        }
      })

      return NextResponse.json({ success: true, log })
    }

    // 17. Action: getFeedbackLogs
    if (action === "getFeedbackLogs") {
      const { studentId, academicYearId } = body
      if (!studentId) return NextResponse.json({ error: "Thiếu studentId" }, { status: 400 })

      const logs = await prisma.academicConsultationLog.findMany({
        where: {
          studentId,
          academicYearId: academicYearId || undefined
        },
        include: {
          teacher: { select: { teacherName: true } }
        },
        orderBy: { meetingDate: "desc" }
      })

      return NextResponse.json(logs)
    }


    // 13.5. Action: sendCommitmentEmailToQLCM
    if (action === "sendCommitmentEmailToQLCM") {
      const {
        campusName,
        recipients,
        customMessage,
        students,
        additionalCc
      } = body

      if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
        return NextResponse.json({ error: "Vui lòng chọn ít nhất một người nhận (QLCM Cơ sở)" }, { status: 400 })
      }

      if (!students || !Array.isArray(students) || students.length === 0) {
        return NextResponse.json({ error: "Không có danh sách học sinh cam kết để gửi" }, { status: 400 })
      }

      const year = await prisma.academicYear.findUnique({
        where: { id: academicYearId },
        select: { name: true }
      })
      const yearName = year?.name || currentSchoolYearLabel()

      let sentSuccessCount = 0
      const results: any[] = []

      for (const rec of recipients) {
        if (!rec.email || !rec.email.includes("@")) {
          results.push({ teacher: rec.teacherName, email: rec.email, status: "FAILED", error: "Email không hợp lệ" })
          continue
        }

        let relevantStudents = students
        if (campusName && campusName !== "ALL" && campusName !== "Tất cả") {
          const campusFiltered = students.filter((s: any) => 
            !s.campusName || s.campusName.includes(campusName) || (campusName.includes("CS") && s.campusName?.includes(campusName))
          )
          if (campusFiltered.length > 0) relevantStudents = campusFiltered
        }

        const proposedCount = relevantStudents.filter((s: any) => s.isProposed).length
        const notProposedCount = relevantStudents.length - proposedCount

        const studentRowsHtml = relevantStudents.map((s: any, idx: number) => {
          const isEven = idx % 2 === 1
          const rowBg = isEven ? "#f8fafc" : "#ffffff"

          const subLower = (s.subject || "").toLowerCase()
          let subBg = "#f1f5f9", subColor = "#334155", subBorder = "#cbd5e1"
          if (subLower.includes("anh")) {
            subBg = "#eff6ff"; subColor = "#1d4ed8"; subBorder = "#bfdbfe";
          } else if (subLower.includes("toán")) {
            subBg = "#fffbeb"; subColor = "#b45309"; subBorder = "#fde68a";
          } else if (subLower.includes("việt") || subLower.includes("văn")) {
            subBg = "#ecfdf5"; subColor = "#047857"; subBorder = "#a7f3d0";
          } else if (subLower.includes("lý") || subLower.includes("tâm")) {
            subBg = "#faf5ff"; subColor = "#7e22ce"; subBorder = "#e9d5ff";
          }

          const cName = s.campusName || "Sky-Line"
          let campusColor = "#009085"
          if (cName.includes("CS1")) campusColor = "#0284c7"
          else if (cName.includes("CS2")) campusColor = "#059669"
          else if (cName.includes("CS3")) campusColor = "#d97706"
          else if (cName.includes("CS4") || cName.includes("CS5")) campusColor = "#7c3aed"

          return `
            <tr style="border-bottom: 1px solid #e2e8f0; background-color: ${rowBg};">
              <td style="padding: 12px 8px; text-align: center; color: #64748b; font-weight: 700; font-size: 12px;">${idx + 1}</td>
              <td style="padding: 12px 10px; font-weight: 700; color: #0f172a; font-size: 13px;">${s.fullName}</td>
              <td style="padding: 12px 10px; text-align: center; font-family: Consolas, Monaco, monospace; color: #475569; font-size: 12px; font-weight: 600;">${s.studentCode || "-"}</td>
              <td style="padding: 12px 8px; text-align: center; color: #003B3A; font-weight: 700; font-size: 11px;">${s.level || (parseInt((s.grade || "").replace(/\D/g, ""), 10) <= 5 ? "Tiểu học" : "Trung học")}</td>
              <td style="padding: 12px 8px; text-align: center; color: #475569; font-weight: 700; font-size: 12px;">${s.grade || (s.className?.match(/^(\d+)/) ? "Khối " + s.className.match(/^(\d+)/)[1] : "-")}</td>
              <td style="padding: 12px 10px; text-align: center; color: #003B3A; font-weight: 800; font-size: 12px;">${s.className || "-"}</td>
              <td style="padding: 12px 10px; text-align: center; color: ${campusColor}; font-weight: 800; font-size: 12px;">${cName}</td>
              <td style="padding: 12px 10px; text-align: center;">
                <span style="display: inline-block; padding: 4px 10px; border-radius: 6px; background-color: ${subBg}; color: ${subColor}; border: 1px solid ${subBorder}; font-weight: 800; font-size: 11px;">
                  ${s.subject || "Môn cam kết"}
                </span>
              </td>
              <td style="padding: 12px 12px; font-size: 12px; color: #334155;">
                ${s.scores ? `<div style="font-weight: 700; color: #003B3A; margin-bottom: 3px; font-size: 11px;">${s.scores}</div>` : ''}
                <div style="color: #64748b; font-size: 11px; line-height: 1.4;">${s.note || '<span style="color:#94a3b8; font-style:italic;">Không có ghi chú</span>'}</div>
              </td>
              <td style="padding: 12px 10px; text-align: center;">
                <span style="display: inline-block; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 800; ${s.isProposed ? 'background-color: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;' : 'background-color: #fff1f2; color: #be123c; border: 1px solid #fecdd3;'}">
                  ${s.isProposed ? 'Đã đề xuất' : 'Chưa đề xuất'}
                </span>
              </td>
            </tr>
          `
        }).join("")

        const targetCampusTitle = campusName && campusName !== "ALL" && campusName !== "Tất cả" ? `CƠ SỞ ${campusName.toUpperCase()}` : "TOÀN HỆ THỐNG"

        const emailHtml = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Danh sách Học sinh diện Cam kết - ${targetCampusTitle}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
    <tr>
      <td align="center" style="padding: 24px 10px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 820px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
          
          <!-- HEADER BANNER -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; background: linear-gradient(135deg, #003B3A 0%, #005B58 60%, #00A19A 100%); padding: 30px 24px; text-align: center;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                <tr>
                  <td align="center" style="padding-bottom: 8px;">
                    <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                      <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="16" style="height: 16px; width: auto; vertical-align: middle; margin-right: 6px; display: inline-block; border: 0;" /><span style="vertical-align: middle;">HỆ THỐNG GIÁO DỤC SKY-LINE</span> • BAN ĐÀO TẠO & KHẢO THÍ
                    </span>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <h1 style="margin: 0; font-size: 21px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.35; text-transform: uppercase;">
                      DANH SÁCH HỌC SINH DIỆN CAM KẾT & THEO DÕI ĐẦU VÀO
                    </h1>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 6px;">
                    <div style="font-size: 15px; font-weight: 800; color: #FDE047; letter-spacing: 0.5px;">
                      ${targetCampusTitle}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 6px;">
                    <div style="font-size: 12.5px; font-weight: 600; color: #CCFBF1;">
                      Năm học: <strong>${yearName}</strong> • Quản trị Chất lượng Dạy & Học Cơ sở
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- GREETINGS -->
          <tr>
            <td style="padding: 28px 28px 10px 28px; color: #1E293B;">
              <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                Kính gửi Quý Thầy/Cô ${rec.teacherName} (Quản lý Chuyên môn Cơ sở / Ban Giám hiệu Cơ sở),
              </p>
              <p style="margin: 0; font-size: 14px; color: #475569; line-height: 1.6;">
                Ban Khảo thí & ĐBCL xin gửi danh sách tổng hợp học sinh thuộc diện <strong>Cam kết & Theo dõi khảo sát đầu vào</strong> tại Cơ sở do Thầy/Cô phụ trách. Kính đề nghị QLCM Cơ sở chỉ đạo Tổ chuyên môn và Giáo viên chủ nhiệm/bộ môn rà soát, theo dõi tiến độ và lập kế hoạch hỗ trợ kịp thời cho học sinh.
              </p>
            </td>
          </tr>

          ${customMessage ? `
          <!-- CUSTOM MESSAGE BOX -->
          <tr>
            <td style="padding: 10px 28px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F0FDFA" style="background-color: #F0FDFA; border-left: 4px solid #00A19A; border-radius: 8px; border: 1px solid #CCFBF1; border-left-width: 4px;">
                <tr>
                  <td style="padding: 14px 18px;">
                    <div style="font-size: 12px; font-weight: 800; color: #003B3A; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">
                      📌 Lời nhắn & Lưu ý từ Ban Khảo thí / BGH:
                    </div>
                    <div style="font-size: 13px; color: #134E4A; line-height: 1.6;">
                      ${customMessage.replace(/\n/g, '<br/>')}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ''}

          <!-- STATS SUMMARY CARDS -->
          <tr>
            <td style="padding: 12px 28px 20px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
                <tr>
                  <td width="32%" bgcolor="#F8FAFC" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #64748B; text-transform: uppercase;">Tổng lượt cam kết</div>
                    <div style="font-size: 22px; font-weight: 900; color: #003B3A; margin-top: 2px;">${relevantStudents.length}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" bgcolor="#ECFDF5" style="background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #047857; text-transform: uppercase;">Đã đề xuất hỗ trợ</div>
                    <div style="font-size: 22px; font-weight: 900; color: #059669; margin-top: 2px;">${proposedCount}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" bgcolor="#FFF1F2" style="background-color: #FFF1F2; border: 1px solid #FECDD3; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #BE123C; text-transform: uppercase;">Chưa đề xuất</div>
                    <div style="font-size: 22px; font-weight: 900; color: #E11D48; margin-top: 2px;">${notProposedCount}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- TABLE SECTION -->
          <tr>
            <td style="padding: 0 28px 24px 28px;">
              <div style="border: 1px solid #CBD5E1; border-radius: 10px; overflow: hidden;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; text-align: left; font-size: 12px;">
                  <thead>
                    <tr bgcolor="#003B3A" style="background-color: #003B3A;">
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 36px;">STT</th>
                      <th style="padding: 10px 10px; text-align: left; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase;">Họ và tên</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 70px;">Mã HS</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 75px;">Bậc học</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 65px;">Khối</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 85px;">Lớp</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 60px;">Cơ sở</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 105px;">Môn cam kết</th>
                      <th style="padding: 10px 12px; text-align: left; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase;">Khảo sát & Ghi chú</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 95px;">Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${studentRowsHtml}
                  </tbody>
                </table>
              </div>
            </td>
          </tr>

          <!-- BULLETPROOF CTA BUTTON -->
          <tr>
            <td style="padding: 0 28px 28px 28px; text-align: center;">
              <p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">
                Quý Thầy/Cô vui lòng truy cập Cổng Hỗ trợ học tập để theo dõi và chỉ đạo các tổ chuyên môn:
              </p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto; border-collapse: separate;">
                <tr>
                  <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                    <a href="https://skyline-survey.vercel.app/admin/ktdbcl/support" target="_blank" style="display: inline-block; padding: 14px 34px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                      TRUY CẬP HỆ THỐNG HỖ TRỢ HỌC TẬP &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- OFFICIAL BRAND FOOTER -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
              </p>
              <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                BAN ĐÀO TẠO & KHẢO THÍ ĐẢM BẢO CHẤT LƯỢNG GIÁO DỤC
              </p>
              <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #FDE047; text-decoration: none; font-weight: 600;">ktdbcl@skylineschool.edu.vn</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
              </p>
              <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                Email gửi tự động từ Hệ thống Khảo sát & ĐBCL Sky-Line. Vui lòng không phản hồi trực tiếp email này.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `;

        try {
          await sendEmail({
            to: rec.email,
            // cc removed per policy
            subject: `[Sky-line SMS] Danh sách Học sinh diện Cam kết & Theo dõi đầu vào - ${targetCampusTitle} (${yearName})`,
            html: emailHtml
          })
          sentSuccessCount++
          results.push({ teacher: rec.teacherName, email: rec.email, status: "SUCCESS", count: relevantStudents.length })
        } catch (mailErr: any) {
          console.error(`Failed to send commitment email to ${rec.email}:`, mailErr)
          results.push({ teacher: rec.teacherName, email: rec.email, status: "FAILED", error: mailErr.message })
        }
      }

      return NextResponse.json({
        success: true,
        sentCount: sentSuccessCount,
        totalRecipients: recipients.length,
        results
      })
    }

    // 2. Action: deleteConfig
    if (action === "deleteConfig") {
      const { id } = body
      if (!id) return NextResponse.json({ error: "Missing config ID" }, { status: 400 })
      await prisma.learningSupportOutcomeConfig.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    // 3. Action: saveTarget (includes edit & manual creation)
    if (action === "saveTarget") {
      const { id, studentId, supportType, sourceType, status, reason, notes, startDate } = body
      if (!studentId || !supportType || !sourceType) {
        return NextResponse.json({ error: "Missing required target fields" }, { status: 400 })
      }

      const teacher = await prisma.teacher.findUnique({
        where: { userId: session.user.id },
        include: { departmentRel: true }
      })

      // Enforce Psychology-Counselor-only access for Career Intensive Tracking
      const isCareerTargetReq =
        supportType === "CAREER_INTENSIVE" ||
        sourceType === "HUONG_NGHIEP" ||
        (sourceType !== "ADMISSION" &&
          String(reason || "").trim().toLowerCase().includes("hướng nghiệp"))

      if (isCareerTargetReq && teacher) {
        const userRole = (session.user as any)?.role || ""
        const isElevated = ["ADMIN", "KT_DBCL", "KTDBCL", "GDCS", "GĐ_CS", "GIAO_VU_CS", "GĐCS"].includes(userRole)
        if (!isElevated) {
          const dName = (teacher.departmentRel?.name || "").toLowerCase()
          const dCode = (teacher.departmentRel?.code || "").toUpperCase()
          const hasPsychAssign = await prisma.teachingAssignment.findFirst({
            where: {
              teacherId: teacher.id,
              subject: {
                OR: [
                  { subjectCode: "TLY" },
                  { subjectName: { contains: "Tâm lý" } },
                  { subjectName: { contains: "tâm lý" } }
                ]
              }
            },
            select: { id: true }
          })
          const isPsych =
            dCode.includes("TLHN") ||
            dName.includes("tâm lý") ||
            dName.includes("tlhn") ||
            dName.includes("tham vấn") ||
            Boolean(hasPsychAssign)
          if (!isPsych) {
            return NextResponse.json(
              { error: "Sổ theo dõi Hướng nghiệp chuyên sâu chỉ dành cho Giáo viên Tâm lý / Tổ TLHN." },
              { status: 403 }
            )
          }
        }
      }

      if (id) {
        const updated = await prisma.learningSupportTarget.update({
          where: { id },
          data: { status, reason, notes, startDate: startDate ? new Date(startDate) : undefined }
        })
        return NextResponse.json(updated)
      } else {
        // Check if unique target already exists
        const existing = await prisma.learningSupportTarget.findUnique({
          where: {
            studentId_supportType_academicYearId: {
              studentId,
              supportType,
              academicYearId
            }
          }
        })

        if (existing) {
          const updated = await prisma.learningSupportTarget.update({
            where: { id: existing.id },
            data: {
              status: status || "TIẾP TỤC THEO TUẦN",
              terminationStatus: "ACTIVE",
              reason: reason || existing.reason,
              notes: notes || existing.notes,
              createdById: existing.createdById || (teacher ? teacher.id : null),
              textbookId: body.textbookId !== undefined ? body.textbookId : existing.textbookId,
              chapterId: body.chapterId !== undefined ? body.chapterId : existing.chapterId,
              lessonId: body.lessonId !== undefined ? body.lessonId : existing.lessonId,
              academicTopic: body.academicTopic !== undefined ? body.academicTopic : existing.academicTopic
            }
          })
          if (teacher) {
            const existingAssign = await prisma.learningSupportAssignment.findFirst({
              where: {
                targetId: updated.id,
                teacherId: teacher.id
              }
            })
            if (!existingAssign) {
              await prisma.learningSupportAssignment.create({
                data: {
                  targetId: updated.id,
                  teacherId: teacher.id,
                  academicYearId: academicYearId || updated.academicYearId
                }
              })
            }
          }
          return NextResponse.json(updated)
        }

        const created = await prisma.learningSupportTarget.create({
          data: {
            studentId,
            supportType,
            sourceType,
            status,
            reason,
            notes,
            academicYearId,
            startDate: startDate ? new Date(startDate) : new Date(),
            terminationStatus: "ACTIVE",
            createdById: teacher ? teacher.id : null,
            textbookId: body.textbookId || null,
            chapterId: body.chapterId || null,
            lessonId: body.lessonId || null,
            academicTopic: body.academicTopic || null
          }
        })
        if (teacher) {
          const existingAssign = await prisma.learningSupportAssignment.findFirst({
            where: {
              targetId: created.id,
              teacherId: teacher.id
            }
          })
          if (!existingAssign) {
            await prisma.learningSupportAssignment.create({
              data: {
                targetId: created.id,
                teacherId: teacher.id,
                academicYearId: academicYearId || created.academicYearId
              }
            })
          }
        }
        return NextResponse.json(created)
      }
    }

    // 4. Action: deleteTarget (supports single id or array of ids for returning students)
    if (action === "deleteTarget") {
      const { id, ids } = body
      const targetIds = Array.isArray(ids) ? ids : (id ? [id] : [])
      if (targetIds.length === 0) return NextResponse.json({ error: "Missing target IDs" }, { status: 400 })

      await prisma.learningSupportTarget.deleteMany({
        where: { id: { in: targetIds } }
      })
      return NextResponse.json({ success: true, count: targetIds.length })
    }

    // 5. Action: syncAdmission (Bulk sync from input assessment)
    if (action === "syncAdmission") {
      const { candidates } = body // Array of candidate targets
      if (!Array.isArray(candidates)) return NextResponse.json({ error: "Candidates must be an array" }, { status: 400 })

      const createdTargets = []
      for (const cand of candidates) {
        try {
          const newTarget = await prisma.learningSupportTarget.create({
            data: {
              studentId: cand.studentId,
              supportType: cand.supportType, // "ACADEMIC" or "PSYCHOLOGICAL"
              sourceType: "ADMISSION",
              status: "TIẾP TỤC THEO TUẦN",
              reason: cand.reason,
              notes: cand.notes || "Đồng bộ tự động từ Khảo sát đầu vào",
              academicYearId,
              startDate: new Date(),
              terminationStatus: "ACTIVE"
            }
          })
          createdTargets.push(newTarget)
        } catch (e) {
          // Ignore duplicates (unique index will trigger error if studentId & supportType already registered for this year)
        }
      }
      return NextResponse.json({ success: true, count: createdTargets.length })
    }

    // 6. Action: saveAssignment
    if (action === "saveAssignment") {
      const { id, teacherId, targetId, subjectId, notes } = body
      if (!teacherId || !targetId) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
      }
      const activeCheck = await assertActiveTeachers([teacherId])
      if (!activeCheck.ok) {
        return NextResponse.json({ error: activeCheck.error }, { status: 400 })
      }

      if (id) {
        const updated = await prisma.learningSupportAssignment.update({
          where: { id },
          data: { teacherId, subjectId, notes }
        })
        return NextResponse.json(updated)
      } else {
        const created = await prisma.learningSupportAssignment.create({
          data: { teacherId, targetId, subjectId, notes, academicYearId }
        })
        return NextResponse.json(created)
      }
    }

    // Action: bulkApproveTargets
    if (action === "bulkApproveTargets") {
      const { targetIds, approve } = body
      if (!Array.isArray(targetIds)) return NextResponse.json({ error: "targetIds must be an array" }, { status: 400 })

      if (approve) {
        // Fetch all targets to check their createdById (include student to find classId)
        const targets = await prisma.learningSupportTarget.findMany({
          where: { id: { in: targetIds } },
          include: { student: true }
        })

        const existingAssigns = await prisma.learningSupportAssignment.findMany({
          where: { targetId: { in: targetIds } }
        });
        const existingAssignMap = new Set(existingAssigns.map(a => a.targetId));
        
        // Find psychology subject
        const psychSubject = await prisma.subject.findFirst({
          where: {
            OR: [
              { subjectName: { contains: "Tâm lý" } },
              { subjectName: { contains: "Tâm Lý" } },
              { subjectName: { contains: "tâm lý" } }
            ]
          }
        });

        const txOperations = [];
        for (const target of targets) {
          if (!existingAssignMap.has(target.id)) {
            if (target.supportType === "PSYCHOLOGICAL") {
              // Auto-assign to the psychology subject teacher (GVBM) of the student's class
              if (target.student?.classId && psychSubject) {
                const psychAssignment = await prisma.teachingAssignment.findFirst({
                  where: {
                    classId: target.student.classId,
                    subjectId: psychSubject.id,
                    academicYearId: target.academicYearId,
                    teacher: { status: "ACTIVE" }
                  }
                });

                if (psychAssignment) {
                  txOperations.push(prisma.learningSupportAssignment.create({
                    data: {
                      teacherId: psychAssignment.teacherId,
                      targetId: target.id,
                      academicYearId: target.academicYearId,
                      notes: "Tự động phân công cho GVBM giảng dạy môn Tâm lý của lớp"
                    }
                  }));
                }
              }
            } else if (target.createdById) {
              // Academic support: auto-assign to proposing teacher (only if still ACTIVE)
              const activeSet = await getActiveTeacherIdSet([target.createdById]);
              if (activeSet.has(target.createdById)) {
                txOperations.push(prisma.learningSupportAssignment.create({
                  data: {
                    teacherId: target.createdById,
                    targetId: target.id,
                    academicYearId: target.academicYearId,
                    notes: "Tự động phân công cho giáo viên đề xuất"
                  }
                }));
              }
            }
          }
          
          txOperations.push(prisma.learningSupportTarget.update({
            where: { id: target.id },
            data: { status: "ĐÃ DUYỆT" }
          }));
        }
        await prisma.$transaction(txOperations);
      } else {
        // Reject - update status
        await prisma.learningSupportTarget.updateMany({
          where: { id: { in: targetIds } },
          data: { status: "TỪ CHỐI", terminationStatus: "TERMINATED" }
        })
      }
      return NextResponse.json({ success: true })
    }

    // 7. Action: deleteAssignment
    if (action === "deleteAssignment") {
      const { id } = body
      if (!id) return NextResponse.json({ error: "Missing assignment ID" }, { status: 400 })
      await prisma.learningSupportAssignment.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    // 8. Action: requestTermination (Direct completion / refund without requiring admin approval)
    if (action === "requestTermination") {
      const { id, outcome, notes } = body
      if (!id) return NextResponse.json({ error: "Missing target ID" }, { status: 400 })
      const realId = await ensureRealTargetId(id, academicYearId)
      
      const updated = await prisma.learningSupportTarget.update({
        where: { id: realId },
        data: {
          terminationStatus: "TERMINATED",
          status: "KẾT THÚC BỒI DƯỠNG",
          outcome: outcome || "Hoàn thành bồi dưỡng",
          notes: notes || undefined,
          endDate: new Date(),
          terminationApprovedById: session?.user?.id,
          terminationApprovedAt: new Date()
        }
      })
      return NextResponse.json(updated)
    }

    // 9. Action: approveTermination (GĐCS/BGH approves completion)
    if (action === "approveTermination") {
      if (!isGDCS && !isKTDBCL) {
        return NextResponse.json({ error: "Chỉ Giám đốc Cơ sở (GĐCS) hoặc Ban KT&ĐBCL mới có quyền duyệt kết thúc" }, { status: 403 })
      }

      const { id, approve, outcome } = body
      if (!id) return NextResponse.json({ error: "Missing target ID" }, { status: 400 })
      const realId = await ensureRealTargetId(id, academicYearId)

      if (approve) {
        const updated = await prisma.learningSupportTarget.update({
          where: { id: realId },
          data: {
            terminationStatus: "TERMINATED",
            status: "KẾT THÚC BỒI DƯỠNG",
            endDate: new Date(),
            outcome: outcome || "Đã duyệt kết thúc",
            terminationApprovedById: session.user.id,
            terminationApprovedAt: new Date()
          }
        })
        return NextResponse.json(updated)
      } else {
        // Reject termination request, return to ACTIVE status
        const updated = await prisma.learningSupportTarget.update({
          where: { id: realId },
          data: {
            terminationStatus: "ACTIVE",
            outcome: null
          }
        })
        return NextResponse.json(updated)
      }
    }

    // 13. Action: sendMonthlyReminder
    if (action === "sendMonthlyReminder") {
      const { monthName, targetTeacherId, customMessage, deadlineDate } = body
      if (!monthName || !academicYearId) {
        return NextResponse.json({ error: "Thiếu thông tin tháng cần nhắc hoặc năm học" }, { status: 400 })
      }

      const yearObj = await prisma.academicYear.findUnique({
        where: { id: academicYearId }
      })
      const yearName = yearObj?.name || yearObj?.year || currentSchoolYearLabel()

      // Fetch active learning support targets
      const targets = await prisma.learningSupportTarget.findMany({
        where: {
          academicYearId,
          status: { notIn: ["ĐÃ KẾT THÚC", "TERMINATED"] },
          terminationStatus: { notIn: ["TERMINATED"] }
        },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              studentName: true,
              class: { select: { className: true } }
            }
          },
          assignments: {
            include: {
              teacher: {
                include: { user: { select: { email: true } } }
              },
              subject: { select: { subjectName: true } }
            }
          },
          createdBy: {
            include: { user: { select: { email: true } } }
          },
          evaluations: true
        }
      })

      // Identify pending evaluations for monthName
      const teacherMap = new Map<string, {
        teacherId: string;
        teacherName: string;
        email: string;
        pendingStudents: Array<{
          studentName: string;
          studentCode: string;
          className: string;
          subject: string;
          category: string;
        }>;
      }>()

      targets.forEach((t) => {
        const hasEval = (t.evaluations || []).some(
          (e: any) => e.periodName === monthName || (e.periodName && e.periodName.toLowerCase() === monthName.toLowerCase())
        )
        if (hasEval) return // Already evaluated in this month

        const isCommitment = t.sourceType === "ADMISSION" || (t.notes && t.notes.includes("Cam kết Khảo sát đầu vào"))
        const category = isCommitment ? "Cam kết đầu vào (CKĐV)" : "Bổ sung theo dõi (BSTD)"
        const subject = t.reason || (t.supportType === "ACADEMIC" ? "Văn hóa" : "Tâm lý")

        // Find teachers responsible
        const teachersToNotify: Array<{ id: string; name: string; email: string }> = []

        if (t.assignments && t.assignments.length > 0) {
          t.assignments.forEach((a: any) => {
            if (a.teacher) {
              const email = a.teacher.email || a.teacher.user?.email
              if (email) {
                teachersToNotify.push({
                  id: a.teacher.id,
                  name: a.teacher.teacherName || "Giáo viên",
                  email
                })
              }
            }
          })
        }

        if (teachersToNotify.length === 0 && t.createdBy) {
          const email = t.createdBy.email || t.createdBy.user?.email
          if (email) {
            teachersToNotify.push({
              id: t.createdBy.id,
              name: t.createdBy.teacherName || "Giáo viên",
              email
            })
          }
        }

        teachersToNotify.forEach(tch => {
          if (targetTeacherId && targetTeacherId !== "ALL" && tch.id !== targetTeacherId) {
            return
          }

          if (!teacherMap.has(tch.id)) {
            teacherMap.set(tch.id, {
              teacherId: tch.id,
              teacherName: tch.name,
              email: tch.email,
              pendingStudents: []
            })
          }

          const entry = teacherMap.get(tch.id)!
          if (!entry.pendingStudents.some(s => s.studentCode === t.student?.studentCode && s.subject === subject)) {
            entry.pendingStudents.push({
              studentName: t.student?.studentName || "N/A",
              studentCode: t.student?.studentCode || "N/A",
              className: t.student?.class?.className || "N/A",
              subject,
              category
            })
          }
        })
      })

      const recipientList = Array.from(teacherMap.values())
      if (recipientList.length === 0) {
        return NextResponse.json({
          success: true,
          message: `Tất cả giáo viên đã hoàn thành đánh giá cho ${monthName}`,
          sentCount: 0,
          recipients: []
        })
      }

      let sentSuccessCount = 0
      const results: any[] = []

      for (const rec of recipientList) {
        const studentRowsHtml = rec.pendingStudents.map((s, idx) => `
          <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
            <td style="padding: 10px 12px; text-align: center; color: #64748b; font-weight: bold;">${idx + 1}</td>
            <td style="padding: 10px 12px; font-weight: bold; color: #1e293b;">${s.studentName}</td>
            <td style="padding: 10px 12px; color: #475569;">${s.studentCode}</td>
            <td style="padding: 10px 12px; color: #003B3A; font-weight: bold;">${s.className}</td>
            <td style="padding: 10px 12px; color: #009085; font-weight: bold;">${s.subject}</td>
            <td style="padding: 10px 12px; font-size: 11px; color: #475569;">${s.category}</td>
          </tr>
        `).join("")

        const emailHtml = `
          <!DOCTYPE html>
          <html lang="vi">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Nhắc lịch đánh giá định kỳ ${monthName}</title>
          </head>
          <body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
              <tr>
                <td align="center" style="padding: 24px 12px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 660px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
                    
                    <!-- HEADER BANNER -->
                    <tr>
                      <td bgcolor="#003B3A" style="background-color: #003B3A; background: linear-gradient(135deg, #003B3A 0%, #005B58 60%, #00A19A 100%); padding: 30px 24px; text-align: center;">
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                          <tr>
                            <td align="center" style="padding-bottom: 8px;">
                              <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                                <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="16" style="height: 16px; width: auto; vertical-align: middle; margin-right: 6px; display: inline-block; border: 0;" /><span style="vertical-align: middle;">HỆ THỐNG GIÁO DỤC SKY-LINE</span> • BAN ĐÀO TẠO & KHẢO THÍ
                              </span>
                            </td>
                          </tr>
                          <tr>
                            <td align="center">
                              <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.35; text-transform: uppercase;">
                                NHẮC LỊCH ĐÁNH GIÁ ĐỊNH KỲ ${monthName.toUpperCase()}
                              </h1>
                            </td>
                          </tr>
                          <tr>
                            <td align="center" style="padding-top: 6px;">
                              <div style="font-size: 12.5px; font-weight: 600; color: #CCFBF1;">
                                Năm học: <strong>${yearName}</strong> • Phân hệ Phụ đạo & Bồi dưỡng Học sinh
                              </div>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <!-- MAIN CONTENT -->
                    <tr>
                      <td style="padding: 28px 24px; color: #1E293B;">
                        <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                          Kính gửi Thầy/Cô <strong>${rec.teacherName}</strong>,
                        </p>
                        <p style="margin: 0 0 16px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                          Ban Khảo thí & ĐBCL xin gửi thông báo nhắc lịch thực hiện đánh giá định kỳ <strong>${monthName}</strong> đối với các học sinh đang trong diện theo dõi, phụ đạo và bồi dưỡng do Thầy/Cô phụ trách.
                        </p>

                        ${customMessage ? `
                          <!-- NOTE BOX -->
                          <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F0FDFA" style="background-color: #F0FDFA; border-left: 4px solid #00A19A; border-radius: 8px; border: 1px solid #CCFBF1; border-left-width: 4px; margin: 16px 0;">
                            <tr>
                              <td style="padding: 12px 16px; font-size: 13px; color: #134E4A; line-height: 1.55;">
                                <strong style="color: #003B3A;">📌 Ghi chú từ Ban Khảo thí / Người gửi:</strong><br/>
                                ${customMessage.replace(/\n/g, '<br/>')}
                              </td>
                            </tr>
                          </table>
                        ` : ''}

                        ${deadlineDate ? `
                          <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#FEF2F2" style="background-color: #FEF2F2; border-left: 4px solid #DC2626; border-radius: 8px; margin: 16px 0;">
                            <tr>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #B91C1C;">
                                ⏰ Hạn chót hoàn thành đánh giá: ${deadlineDate}
                              </td>
                            </tr>
                          </table>
                        ` : ''}

                        <!-- TABLE -->
                        <div style="border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden; margin: 20px 0;">
                          <div style="background-color: #F8FAFC; padding: 10px 14px; font-size: 11px; font-weight: 800; text-transform: uppercase; color: #003B3A; border-bottom: 1px solid #E2E8F0; letter-spacing: 0.5px;">
                            Danh sách học sinh cần ghi nhận kết quả đánh giá ${monthName} (${rec.pendingStudents.length} học sinh)
                          </div>
                          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse: collapse; text-align: left;">
                            <thead>
                              <tr bgcolor="#003B3A" style="background-color: #003B3A;">
                                <th style="padding: 8px 12px; width: 32px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">TT</th>
                                <th style="padding: 8px 12px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Họ và tên</th>
                                <th style="padding: 8px 12px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Mã HS</th>
                                <th style="padding: 8px 12px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Lớp</th>
                                <th style="padding: 8px 12px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Môn / Nội dung</th>
                                <th style="padding: 8px 12px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase;">Đối tượng</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${studentRowsHtml}
                            </tbody>
                          </table>
                        </div>

                        <!-- BULLETPROOF CTA BUTTON -->
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 26px auto 16px auto; border-collapse: separate;">
                          <tr>
                            <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                              <a href="https://skyline-survey.vercel.app/teacher/ho-tro-hoc-tap" target="_blank" style="display: inline-block; padding: 14px 32px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                                TRUY CẬP SỔ THEO DÕI & GHI NHẬN ĐÁNH GIÁ &rarr;
                              </a>
                            </td>
                          </tr>
                        </table>

                      </td>
                    </tr>

                    <!-- OFFICIAL BRAND FOOTER -->
                    <tr>
                      <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
                        <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                          HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
                        </p>
                        <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                          BAN ĐÀO TẠO & KHẢO THÍ ĐẢM BẢO CHẤT LƯỢNG GIÁO DỤC
                        </p>
                        <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                          Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #FDE047; text-decoration: none; font-weight: 600;">ktdbcl@skylineschool.edu.vn</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
                        </p>
                        <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                          Email gửi tự động từ Hệ thống Khảo sát & ĐBCL Sky-Line. Vui lòng không phản hồi trực tiếp email này.
                        </p>
                      </td>
                    </tr>

                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `;

        try {
          await sendEmail({
            to: rec.email,
            subject: `[Sky-line SMS] Nhắc lịch đánh giá định kỳ ${monthName} - Phụ đạo, bồi dưỡng Học sinh`,
            html: emailHtml
          })
          sentSuccessCount++
          results.push({ teacher: rec.teacherName, email: rec.email, status: "SUCCESS", count: rec.pendingStudents.length })
        } catch (mailErr: any) {
          console.error(`Failed to send reminder email to ${rec.email}:`, mailErr)
          results.push({ teacher: rec.teacherName, email: rec.email, status: "FAILED", error: mailErr.message })
        }
      }

      return NextResponse.json({
        success: true,
        sentCount: sentSuccessCount,
        totalRecipients: recipientList.length,
        results
      })
    }

    // 10. Action: saveEvaluation (Teacher adds weekly/monthly evaluations)
    if (action === "saveEvaluation") {
      const { id, targetId: rawTargetId, periodType, periodName, trackingLevel, comment, updatedStatus } = body
      if (!rawTargetId || !periodType || !periodName || !trackingLevel || !comment) {
        return NextResponse.json({ error: "Missing evaluation fields" }, { status: 400 })
      }
      const targetId = await ensureRealTargetId(rawTargetId, academicYearId)

      if (id) {
        const updated = await prisma.learningSupportEvaluation.update({
          where: { id },
          data: { periodType, periodName, trackingLevel, comment, updatedStatus }
        })
        return NextResponse.json(updated)
      } else {
        // Also optionally update the target's current status if specified
        if (updatedStatus) {
          await prisma.learningSupportTarget.update({
            where: { id: targetId },
            data: { status: updatedStatus }
          })
        }

        const created = await prisma.learningSupportEvaluation.create({
          data: {
            targetId,
            evaluatorId: session.user.id,
            periodType,
            periodName,
            trackingLevel,
            comment,
            updatedStatus
          }
        })
        
        // Check if psychological evaluation or requested notification to notify GVCN
        try {
          const target = await prisma.learningSupportTarget.findUnique({
            where: { id: targetId },
            include: {
              student: {
                include: {
                  class: true,
                  campus: true
                }
              }
            }
          })

          const isPsych = target?.supportType === "PSYCHOLOGICAL" || 
            (target?.reason && target.reason.toLowerCase().includes("tâm lý")) ||
            body.isPsychological;

          if (isPsych && target?.student?.class) {
            const currentClass = target.student.class;
            let gvcnTeacher = null;

            if (currentClass.homeroomTeacherId) {
              gvcnTeacher = await prisma.teacher.findFirst({
                where: {
                  OR: [
                    { id: currentClass.homeroomTeacherId },
                    { id: { contains: currentClass.homeroomTeacherId } }
                  ]
                },
                include: { user: true }
              });
            }

            const evaluatorTeacher = await prisma.teacher.findUnique({
              where: { userId: session.user.id }
            });
            const evaluatorName = evaluatorTeacher?.teacherName || session.user?.name || "GVBM / Chuyên viên";
            const studentName = target.student.studentName;
            const studentCode = target.student.studentCode;
            const className = currentClass.className;

            // 1. In-App Notification to GVCN
            if (gvcnTeacher?.userId && gvcnTeacher.userId !== session.user.id) {
              await prisma.notification.create({
                data: {
                  userId: gvcnTeacher.userId,
                  title: "🔔 Tâm lý học đường: Lớp có Học sinh vừa được đánh giá tâm lý",
                  message: `Thầy/Cô ${evaluatorName} vừa hoàn thành đánh giá tâm lý cho học sinh ${studentName} (${studentCode}) lớp ${className}. Vui lòng truy cập để xem chi tiết kết quả.`,
                  link: "/teacher/ho-tro-hoc-tap"
                }
              });
            }

            // 2. Automated Email to GVCN
            const gvcnEmail = gvcnTeacher?.email || gvcnTeacher?.user?.email;
            if (gvcnEmail) {
              const emailSubject = `[Sky-Line Portal] GVBM vừa đánh giá tâm lý học sinh ${studentName} (Lớp ${className}) - Vui lòng truy cập`;
              const emailHtml = `
                <!DOCTYPE html>
                <html lang="vi">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <title>Thông báo đánh giá tâm lý học sinh</title>
                </head>
                <body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
                    <tr>
                      <td align="center" style="padding: 24px 12px;">
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 650px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
                          
                          <!-- HEADER BANNER -->
                          <tr>
                            <td bgcolor="#003B3A" style="background-color: #003B3A; background: linear-gradient(135deg, #003B3A 0%, #005B58 60%, #00A19A 100%); padding: 28px 24px; text-align: center;">
                              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                                <tr>
                                  <td align="center" style="padding-bottom: 8px;">
                                    <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                                      <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="16" style="height: 16px; width: auto; vertical-align: middle; margin-right: 6px; display: inline-block; border: 0;" /><span style="vertical-align: middle;">HỆ THỐNG GIÁO DỤC SKY-LINE</span> • TÂM LÝ HỌC ĐƯỜNG
                                    </span>
                                  </td>
                                </tr>
                                <tr>
                                  <td align="center">
                                    <h1 style="margin: 0; font-size: 20px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.35; text-transform: uppercase;">
                                      THÔNG BÁO ĐÁNH GIÁ TÂM LÝ MỚI
                                    </h1>
                                  </td>
                                </tr>
                                <tr>
                                  <td align="center" style="padding-top: 6px;">
                                    <div style="font-size: 12.5px; font-weight: 600; color: #CCFBF1;">
                                      HỌC SINH: ${studentName.toUpperCase()} • LỚP ${className}
                                    </div>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>

                          <!-- MAIN BODY -->
                          <tr>
                            <td style="padding: 28px 24px; color: #1E293B;">
                              <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                                Kính gửi Thầy/Cô Giáo viên Chủ nhiệm lớp ${className},
                              </p>
                              <p style="margin: 0 0 18px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                                Hệ thống ghi nhận <strong>${evaluatorName}</strong> vừa hoàn tất cập nhật <strong>Nhật ký đánh giá Tâm lý</strong> cho học sinh thuộc lớp của Thầy/Cô:
                              </p>

                              <!-- DETAILS TABLE -->
                              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; margin-bottom: 24px; font-size: 13.5px; border: 1px solid #E2E8F0; border-radius: 8px; overflow: hidden;">
                                <tr style="background-color: #F8FAFC;">
                                  <td width="35%" style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #475569;">Học sinh:</td>
                                  <td width="65%" style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #003B3A;">${studentName} (<span style="font-family: monospace; color: #00A19A;">${studentCode}</span>)</td>
                                </tr>
                                <tr>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #475569;">Lớp & Cơ sở:</td>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 600; color: #1E293B;">${className} - ${target.student.campus?.campusName || "Sky-Line"}</td>
                                </tr>
                                <tr style="background-color: #F8FAFC;">
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #475569;">Kỳ / Đợt đánh giá:</td>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; color: #1E293B;">${periodName} (${periodType === "WEEK" ? "Theo tuần" : "Theo tháng"})</td>
                                </tr>
                                <tr>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #475569;">Mức độ tiến bộ:</td>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0;">
                                    <span style="display: inline-block; padding: 2px 10px; background-color: #F0FDFA; color: #047857; border: 1px solid #CCFBF1; border-radius: 9999px; font-weight: 800; font-size: 12px;">${trackingLevel}</span>
                                  </td>
                                </tr>
                                <tr style="background-color: #F8FAFC;">
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; font-weight: 700; color: #475569;">Nhận xét / Đánh giá:</td>
                                  <td style="padding: 10px 14px; border-bottom: 1px solid #E2E8F0; color: #334155; font-style: italic; line-height: 1.5;">"${comment}"</td>
                                </tr>
                                <tr>
                                  <td style="padding: 10px 14px; font-weight: 700; color: #475569;">Người thực hiện:</td>
                                  <td style="padding: 10px 14px; font-weight: 700; color: #003B3A;">${evaluatorName}</td>
                                </tr>
                              </table>

                              <!-- BULLETPROOF CTA BUTTON -->
                              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 26px auto 16px auto; border-collapse: separate;">
                                <tr>
                                  <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                                    <a href="${process.env.NEXTAUTH_URL || 'https://skyline-survey.vercel.app'}/teacher/ho-tro-hoc-tap" target="_blank" style="display: inline-block; padding: 14px 34px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                                      XEM CHI TIẾT KẾT QUẢ ĐÁNH GIÁ &rarr;
                                    </a>
                                  </td>
                                </tr>
                              </table>

                            </td>
                          </tr>

                          <!-- OFFICIAL BRAND FOOTER -->
                          <tr>
                            <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
                              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                                HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
                              </p>
                              <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                                TỔ TƯ VẤN TÂM LÝ HỌC ĐƯỜNG & ĐẢM BẢO CHẤT LƯỢNG
                              </p>
                              <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                                Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #FDE047; text-decoration: none; font-weight: 600;">ktdbcl@skylineschool.edu.vn</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
                              </p>
                              <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                                Thông báo tự động từ Hệ thống Quản trị Khảo sát & Hỗ trợ Tâm lý Sky-Line. Vui lòng không trả lời trực tiếp email này.
                              </p>
                            </td>
                          </tr>

                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
              `;

              await sendEmail({
                from: "HỆ THỐNG TÂM LÝ HỌC ĐƯỜNG SKY-LINE",
                to: gvcnEmail,
                subject: emailSubject,
                html: emailHtml
              }).catch(err => console.error("Error sending psych email to GVCN:", err));
            }
          }
        } catch (notifErr) {
          console.error("Error triggering psych notification/email to GVCN:", notifErr);
        }

        return NextResponse.json(created)
      }
    }

    // 11. Action: saveCommitment (Create or overwrite commitment by year)
    if (action === "saveCommitment") {
      const { studentId, content, status } = body
      if (!studentId || !content) {
        return NextResponse.json({ error: "Missing commitment fields" }, { status: 400 })
      }

      const existing = await prisma.studentLearningCommitment.findFirst({
        where: { studentId, academicYearId }
      })

      if (existing) {
        const updated = await prisma.studentLearningCommitment.update({
          where: { id: existing.id },
          data: { content, status: status || "ACTIVE", teacherId: session.user.id, teacherName: session.user.name || "Teacher" }
        })
        return NextResponse.json(updated)
      } else {
        const created = await prisma.studentLearningCommitment.create({
          data: {
            studentId,
            academicYearId,
            content,
            status: status || "ACTIVE",
            teacherId: session.user.id,
            teacherName: session.user.name || "Teacher"
          }
        })
        return NextResponse.json(created)
      }
    }

    // 12. Action: inheritCommitment (Inherit commitment from previous year)
    if (action === "inheritCommitment") {
      const { studentId } = body
      if (!studentId) return NextResponse.json({ error: "Missing studentId" }, { status: 400 })

      const previousCommitment = await prisma.studentLearningCommitment.findFirst({
        where: {
          studentId,
          academicYearId: { not: academicYearId }
        },
        orderBy: { createdAt: "desc" }
      })

      if (!previousCommitment) {
        return NextResponse.json({ error: "Không tìm thấy cam kết năm học cũ để kế thừa" }, { status: 404 })
      }

      // Check if current commitment already exists
      const existing = await prisma.studentLearningCommitment.findFirst({
        where: { studentId, academicYearId }
      })

      if (existing) {
        return NextResponse.json({ error: "Cam kết cho năm học hiện tại đã tồn tại" }, { status: 400 })
      }

      const created = await prisma.studentLearningCommitment.create({
        data: {
          studentId,
          academicYearId,
          content: previousCommitment.content,
          status: "ACTIVE",
          teacherId: session.user.id,
          teacherName: session.user.name || "Teacher"
        }
      })

      return NextResponse.json(created)
    }

        // 13. Action: sendCommitmentEmailToTTCM
    if (action === "sendCommitmentEmailToTTCM") {
      const {
        subjectName,
        recipients,
        customMessage,
        students,
        additionalCc
      } = body

      if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
        return NextResponse.json({ error: "Vui lòng chọn ít nhất một người nhận (TTCM)" }, { status: 400 })
      }

      if (!students || !Array.isArray(students) || students.length === 0) {
        return NextResponse.json({ error: "Không có danh sách học sinh cam kết để gửi" }, { status: 400 })
      }

      const year = await prisma.academicYear.findUnique({
        where: { id: academicYearId },
        select: { name: true }
      })
      const yearName = year?.name || currentSchoolYearLabel()

      let sentSuccessCount = 0
      const results: any[] = []

      for (const rec of recipients) {
        if (!rec.email || !rec.email.includes("@")) {
          results.push({ teacher: rec.teacherName, email: rec.email, status: "FAILED", error: "Email không hợp lệ" })
          continue
        }

        // Determine relevant students: if subjectName is specified, filter by it; otherwise send all provided students
        let relevantStudents = students
        if (subjectName && subjectName !== "ALL" && subjectName !== "Tất cả") {
          const subFiltered = students.filter((s: any) => 
            !s.subject || s.subject === subjectName || (subjectName === "Tiếng Anh" && s.subject?.includes("Anh"))
          )
          if (subFiltered.length > 0) relevantStudents = subFiltered
        }

        const proposedCount = relevantStudents.filter((s: any) => s.isProposed).length
        const notProposedCount = relevantStudents.length - proposedCount

        const studentRowsHtml = relevantStudents.map((s: any, idx: number) => {
          const isEven = idx % 2 === 1
          const rowBg = isEven ? "#f8fafc" : "#ffffff"

          const subLower = (s.subject || "").toLowerCase()
          let subBg = "#f1f5f9", subColor = "#334155", subBorder = "#cbd5e1"
          if (subLower.includes("anh")) {
            subBg = "#eff6ff"; subColor = "#1d4ed8"; subBorder = "#bfdbfe";
          } else if (subLower.includes("toán")) {
            subBg = "#fffbeb"; subColor = "#b45309"; subBorder = "#fde68a";
          } else if (subLower.includes("việt") || subLower.includes("văn")) {
            subBg = "#ecfdf5"; subColor = "#047857"; subBorder = "#a7f3d0";
          } else if (subLower.includes("lý") || subLower.includes("tâm")) {
            subBg = "#faf5ff"; subColor = "#7e22ce"; subBorder = "#e9d5ff";
          }

          const cName = s.campusName || "Sky-Line"
          let campusColor = "#009085"
          if (cName.includes("CS1")) campusColor = "#0284c7"
          else if (cName.includes("CS2")) campusColor = "#059669"
          else if (cName.includes("CS3")) campusColor = "#d97706"
          else if (cName.includes("CS4") || cName.includes("CS5")) campusColor = "#7c3aed"

          return `
            <tr style="border-bottom: 1px solid #e2e8f0; background-color: ${rowBg};">
              <td style="padding: 12px 8px; text-align: center; color: #64748b; font-weight: 700; font-size: 12px;">${idx + 1}</td>
              <td style="padding: 12px 10px; font-weight: 700; color: #0f172a; font-size: 13px;">${s.fullName}</td>
              <td style="padding: 12px 10px; text-align: center; font-family: Consolas, Monaco, monospace; color: #475569; font-size: 12px; font-weight: 600;">${s.studentCode || "-"}</td>
              <td style="padding: 12px 8px; text-align: center; color: #003B3A; font-weight: 700; font-size: 11px;">${s.level || (parseInt((s.grade || "").replace(/\D/g, ""), 10) <= 5 ? "Tiểu học" : "Trung học")}</td>
              <td style="padding: 12px 8px; text-align: center; color: #475569; font-weight: 700; font-size: 12px;">${s.grade || (s.className?.match(/^(\d+)/) ? "Khối " + s.className.match(/^(\d+)/)[1] : "-")}</td>
              <td style="padding: 12px 10px; text-align: center; color: #003B3A; font-weight: 800; font-size: 12px;">${s.className || "-"}</td>
              <td style="padding: 12px 10px; text-align: center; color: ${campusColor}; font-weight: 800; font-size: 12px;">${cName}</td>
              <td style="padding: 12px 10px; text-align: center;">
                <span style="display: inline-block; padding: 4px 10px; border-radius: 6px; background-color: ${subBg}; color: ${subColor}; border: 1px solid ${subBorder}; font-weight: 800; font-size: 11px;">
                  ${s.subject || subjectName || "Môn cam kết"}
                </span>
              </td>
              <td style="padding: 12px 12px; font-size: 12px; color: #334155;">
                ${s.scores ? `<div style="font-weight: 700; color: #003B3A; margin-bottom: 3px; font-size: 11px;">${s.scores}</div>` : ''}
                <div style="color: #64748b; font-size: 11px; line-height: 1.4;">${s.note || '<span style="color:#94a3b8; font-style:italic;">Không có ghi chú</span>'}</div>
              </td>
              <td style="padding: 12px 10px; text-align: center;">
                <span style="display: inline-block; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 800; ${s.isProposed ? 'background-color: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;' : 'background-color: #fff1f2; color: #be123c; border: 1px solid #fecdd3;'}">
                  ${s.isProposed ? 'Đã đề xuất' : 'Chưa đề xuất'}
                </span>
              </td>
            </tr>
          `
        }).join("")

        const subTitle = subjectName && subjectName !== "ALL" && subjectName !== "Tất cả" ? `MÔN ${subjectName.toUpperCase()}` : "CÁC MÔN HỌC"

        const emailHtml = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Danh sách Học sinh diện Cam kết - ${subTitle}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
    <tr>
      <td align="center" style="padding: 24px 10px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 820px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
          
          <!-- HEADER BANNER -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; background: linear-gradient(135deg, #003B3A 0%, #005B58 60%, #00A19A 100%); padding: 30px 24px; text-align: center;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                <tr>
                  <td align="center" style="padding-bottom: 8px;">
                    <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                      <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="16" style="height: 16px; width: auto; vertical-align: middle; margin-right: 6px; display: inline-block; border: 0;" /><span style="vertical-align: middle;">HỆ THỐNG GIÁO DỤC SKY-LINE</span> • BAN ĐÀO TẠO & KHẢO THÍ
                    </span>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <h1 style="margin: 0; font-size: 21px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.35; text-transform: uppercase;">
                      DANH SÁCH HỌC SINH DIỆN CAM KẾT & THEO DÕI ĐẦU VÀO
                    </h1>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 6px;">
                    <div style="font-size: 15px; font-weight: 800; color: #FDE047; letter-spacing: 0.5px;">
                      ${subTitle}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 6px;">
                    <div style="font-size: 12.5px; font-weight: 600; color: #CCFBF1;">
                      Năm học: <strong>${yearName}</strong> • Kế hoạch Bồi dưỡng & Phụ đạo Học sinh
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- GREETINGS -->
          <tr>
            <td style="padding: 28px 28px 10px 28px; color: #1E293B;">
              <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                Kính gửi Thầy/Cô ${rec.teacherName} (Tổ trưởng Chuyên môn / Giáo viên phụ trách),
              </p>
              <p style="margin: 0; font-size: 14px; color: #475569; line-height: 1.6;">
                Ban Khảo thí & ĐBCL xin gửi danh sách học sinh thuộc diện <strong>Cam kết & Theo dõi khảo sát đầu vào</strong> đối với môn học do Thầy/Cô phụ trách. Kính đề nghị Tổ chuyên môn phối hợp cùng Giáo viên bộ môn theo dõi sát sao, rà soát và lập kế hoạch phụ đạo/bồi dưỡng phù hợp.
              </p>
            </td>
          </tr>

          ${customMessage ? `
          <!-- CUSTOM MESSAGE BOX -->
          <tr>
            <td style="padding: 10px 28px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F0FDFA" style="background-color: #F0FDFA; border-left: 4px solid #00A19A; border-radius: 8px; border: 1px solid #CCFBF1; border-left-width: 4px;">
                <tr>
                  <td style="padding: 14px 18px;">
                    <div style="font-size: 12px; font-weight: 800; color: #003B3A; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">
                      📌 Lời nhắn & Lưu ý từ Ban Khảo thí / BGH:
                    </div>
                    <div style="font-size: 13px; color: #134E4A; line-height: 1.6;">
                      ${customMessage.replace(/\n/g, '<br/>')}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ''}

          <!-- STATS SUMMARY CARDS -->
          <tr>
            <td style="padding: 12px 28px 20px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
                <tr>
                  <td width="32%" bgcolor="#F8FAFC" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #64748B; text-transform: uppercase;">Tổng lượt cam kết</div>
                    <div style="font-size: 22px; font-weight: 900; color: #003B3A; margin-top: 2px;">${relevantStudents.length}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" bgcolor="#ECFDF5" style="background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #047857; text-transform: uppercase;">Đã đề xuất hỗ trợ</div>
                    <div style="font-size: 22px; font-weight: 900; color: #059669; margin-top: 2px;">${proposedCount}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" bgcolor="#FFF1F2" style="background-color: #FFF1F2; border: 1px solid #FECDD3; border-radius: 12px; padding: 12px 14px; text-align: center;">
                    <div style="font-size: 11px; font-weight: 800; color: #BE123C; text-transform: uppercase;">Chưa đề xuất</div>
                    <div style="font-size: 22px; font-weight: 900; color: #E11D48; margin-top: 2px;">${notProposedCount}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- TABLE SECTION -->
          <tr>
            <td style="padding: 0 28px 24px 28px;">
              <div style="border: 1px solid #CBD5E1; border-radius: 10px; overflow: hidden;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; text-align: left; font-size: 12px;">
                  <thead>
                    <tr bgcolor="#003B3A" style="background-color: #003B3A;">
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 36px;">STT</th>
                      <th style="padding: 10px 10px; text-align: left; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase;">Họ và tên</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 70px;">Mã HS</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 75px;">Bậc học</th>
                      <th style="padding: 10px 8px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 65px;">Khối</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 85px;">Lớp</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 60px;">Cơ sở</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 105px;">Môn cam kết</th>
                      <th style="padding: 10px 12px; text-align: left; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase;">Khảo sát & Ghi chú</th>
                      <th style="padding: 10px 10px; text-align: center; font-size: 11px; font-weight: 800; color: #FFFFFF !important; text-transform: uppercase; width: 95px;">Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${studentRowsHtml}
                  </tbody>
                </table>
              </div>
            </td>
          </tr>

          <!-- BULLETPROOF CTA BUTTON -->
          <tr>
            <td style="padding: 0 28px 28px 28px; text-align: center;">
              <p style="margin: 0 0 16px 0; font-size: 13px; color: #64748B;">
                Thầy/Cô vui lòng truy cập Cổng Hỗ trợ học tập để cập nhật tình trạng đề xuất bồi dưỡng:
              </p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto; border-collapse: separate;">
                <tr>
                  <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                    <a href="https://skyline-survey.vercel.app/admin/ktdbcl/support" target="_blank" style="display: inline-block; padding: 14px 34px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                      TRUY CẬP HỆ THỐNG HỖ TRỢ HỌC TẬP &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- OFFICIAL BRAND FOOTER -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
              <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
              </p>
              <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                BAN ĐÀO TẠO & KHẢO THÍ ĐẢM BẢO CHẤT LƯỢNG GIÁO DỤC
              </p>
              <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #FDE047; text-decoration: none; font-weight: 600;">ktdbcl@skylineschool.edu.vn</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
              </p>
              <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                Email gửi tự động từ Hệ thống Khảo sát & ĐBCL Sky-Line. Thầy/Cô vui lòng không phản hồi trực tiếp email này.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `;

        try {
          await sendEmail({
            to: rec.email,
            // cc removed per policy
            subject: `[Sky-line SMS] Danh sách Học sinh diện Cam kết & Theo dõi đầu vào - ${subTitle} (${yearName})`,
            html: emailHtml
          })
          sentSuccessCount++
          results.push({ teacher: rec.teacherName, email: rec.email, status: "SUCCESS", count: relevantStudents.length })
        } catch (mailErr: any) {
          console.error(`Failed to send commitment email to ${rec.email}:`, mailErr)
          results.push({ teacher: rec.teacherName, email: rec.email, status: "FAILED", error: mailErr.message })
        }
      }

            return NextResponse.json({
        success: true,
        sentCount: sentSuccessCount,
        totalRecipients: recipients.length,
        results
      })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
