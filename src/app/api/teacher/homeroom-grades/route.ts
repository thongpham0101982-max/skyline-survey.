// @ts-nocheck
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { hasModulePermission } from "@/lib/permissions"
import { resolveAccountGradebookScope } from "@/lib/gradebook/subjectPermissions"
import { CTQT_LEVEL_CONFIGS, detectCtqtLevel } from "@/lib/ctqt/config"
import {
  CURRICULUM_GROUP_META,
  countSubjectsByCurriculum,
  filterSubjectsForClassProgram,
  getClassProgramLabel,
  resolveClassProgramType,
  resolveSubjectCurriculumGroup,
} from "@/lib/gradebook/reportCardCurriculum"

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ success: false, error: "Chưa xác thực đăng nhập" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const classId = searchParams.get("classId")
    const academicYearId = searchParams.get("academicYearId") || ""
    const rawPeriod = searchParams.get("evaluationPeriod") || "KSĐN"
    const scope = searchParams.get("scope") || "campus" // "campus" (cùng cơ sở) hoặc "all" (toàn trường)

    if (!classId) {
      return NextResponse.json({ success: false, error: "Thiếu mã lớp học (classId)" }, { status: 400 })
    }

    // Normalize evaluation period variants (strict milestone mapping + vnEdu semester fallback)
    let periodVariants = [rawPeriod, "ALL"]
    if (rawPeriod === "KSDN" || rawPeriod === "KSĐN") {
      periodVariants = ["KSĐN", "KSDN", "ALL"]
    } else if (rawPeriod === "GK1" || rawPeriod === "GIUA_KY_1") {
      periodVariants = ["GK1", "GIUA_KY_1", "HK1", "ALL"]
    } else if (rawPeriod === "CK1" || rawPeriod === "CUOI_KY_1") {
      periodVariants = ["CK1", "CUOI_KY_1", "HK1", "ALL"]
    } else if (rawPeriod === "HK1" || rawPeriod === "HOC_KY_1") {
      periodVariants = ["HK1", "CK1", "CUOI_KY_1", "ALL"]
    } else if (rawPeriod === "GK2" || rawPeriod === "GIUA_KY_2") {
      periodVariants = ["GK2", "GIUA_KY_2", "HK2", "ALL"]
    } else if (rawPeriod === "CK2" || rawPeriod === "CUOI_KY_2") {
      periodVariants = ["CK2", "CUOI_KY_2", "HK2", "ALL"]
    } else if (rawPeriod === "HK2" || rawPeriod === "HOC_KY_2") {
      periodVariants = ["HK2", "CK2", "CUOI_KY_2", "ALL"]
    } else if (rawPeriod === "CN" || rawPeriod === "CA_NAM") {
      periodVariants = ["CN", "CK2", "HK2", "ALL"]
    }
    const targetPeriodFilter = periodVariants.filter(p => p !== "ALL")
    const mappedSemester =
      rawPeriod === "HK1" || rawPeriod === "CK1" || rawPeriod === "GK1"
        ? "HK1"
        : rawPeriod === "CN"
          ? "CN"
          : "HK2"

    // 1. Get class details
    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      include: { campus: true, academicYear: true }
    })

    if (!targetClass) {
      return NextResponse.json({ success: false, error: "Không tìm thấy lớp học" }, { status: 404 })
    }

    let homeroomTeacher = null
    if (targetClass.homeroomTeacherId) {
      homeroomTeacher = await prisma.teacher.findUnique({
        where: { id: targetClass.homeroomTeacherId }
      }).catch(() => null)
    }

    const targetYearId = academicYearId || targetClass.academicYearId || ""

    // 2. Identify teacher & verify homeroom permission (allow ADMIN/BGH preview)
    const userId = (session?.user as any)?.id || ""
    const userRole = (session?.user as any)?.role || "TEACHER"
    const userEmail = session?.user?.email || ""

    let teacher = null
    if (userId) {
      teacher = await prisma.teacher.findUnique({ where: { userId } }).catch(() => null)
    }
    if (!teacher && userEmail) {
      teacher = await prisma.teacher.findFirst({
        where: {
          OR: [
            { email: userEmail },
            { teacherCode: userEmail },
            { teacherCode: userEmail.split("@")[0] }
          ]
        }
      }).catch(() => null)
    }

    const upperRole = String(userRole || "").toUpperCase().trim()
    const isAdminRole = [
      "SUPERADMIN",
      "SUPER_ADMIN",
      "ADMIN",
      "ADMINISTRATOR",
      "BGH",
      "KTDBCL",
      "KT_DBCL",
      "KHAO_THI",
      "TB_DHCM",
      "BAN_DHCM",
      "GDCS",
      "GĐCS",
      "GIAO_VU",
      "GIAO_VU_CS",
      "TTCM",
      "TBP",
    ].includes(upperRole)
    const [hasReportPerm, subjectScope] = await Promise.all([
      hasModulePermission(userRole, [
        "KTDBCL_XUAT_BANG_DIEM",
        "KTDBCL_GRADE_REMARKS",
        "KTDBCL_THONG_KE_BAO_CAO",
        "KTDBCL_PHAN_TICH_THKQ",
      ]).catch(() => false),
      resolveAccountGradebookScope(userId, userRole, targetYearId || undefined).catch(() => null),
    ])
    const isAdmin = isAdminRole || hasReportPerm || Boolean(subjectScope?.isSubjectScoped) || Boolean(subjectScope?.isFullAccess)
    const isHomeroomTeacher = teacher && (
      targetClass.homeroomTeacherId === teacher.id ||
      (targetClass.homeroomTeacherId && targetClass.homeroomTeacherId.includes(teacher.id))
    )

    if (!isAdmin && !isHomeroomTeacher) {
      return NextResponse.json({
        success: false,
        error: "Bạn không có quyền truy cập bảng điểm lớp này. Tính năng chỉ dành cho Giáo viên chủ nhiệm hoặc Quản trị viên được phân quyền."
      }, { status: 403 })
    }

    // 3. Normalize grade for matching
    let rawGrade = targetClass.grade || ""
    if (!rawGrade && targetClass.className) {
      const match = targetClass.className.match(/^(\d+)/)
      if (match) rawGrade = match[1]
    }
    const numMatch = rawGrade.match(/(\d+)/)
    const gradeNum = numMatch ? numMatch[1] : ""
    const candidateGrades = Array.from(new Set([
      rawGrade,
      `Khối ${gradeNum}`,
      `Khoi ${gradeNum}`,
      `Lớp ${gradeNum}`,
      gradeNum
    ].filter(Boolean)))

    const isGradeMatching = (configGrade?: string | null, targetG?: string | null): boolean => {
      if (!configGrade || !targetG) return false
      const c = configGrade.trim()
      const t = targetG.trim()
      if (c === "ALL" || t === "ALL" || c === "" || t === "") return true
      if (c.toLowerCase() === t.toLowerCase()) return true
      const d1 = c.replace(/\D/g, "")
      const d2 = t.replace(/\D/g, "")
      if (d1 && d2) return d1 === d2
      const clean1 = c.toLowerCase().replace(/khối|khoi|lớp|lop|\s/g, "")
      const clean2 = t.toLowerCase().replace(/khối|khoi|lớp|lop|\s/g, "")
      return clean1 === clean2
    }

    // Determine level (TIEU_HOC vs THCS vs THPT)
    const num = parseInt(gradeNum, 10)
    let levelCode = "THCS"
    if (num >= 1 && num <= 5) levelCode = "TIEU_HOC"
    else if (num >= 6 && num <= 9) levelCode = "THCS"
    else if (num >= 10 && num <= 12) levelCode = "THPT"

    // Sibling classes filter
    const gradeClassesWhere: any = {
      academicYearId: targetYearId,
      OR: [
        { grade: { in: candidateGrades } },
        { className: { startsWith: gradeNum + "." } },
        { className: { startsWith: gradeNum + "/" } },
        { className: { startsWith: gradeNum + "_" } }
      ]
    }
    if (scope === "campus" && targetClass.campusId) {
      gradeClassesWhere.campusId = targetClass.campusId
    }

    // 4-9. Concurrently fetch all independent homeroom datasets using Promise.all
    const effectiveSigTeacherId = homeroomTeacher?.id || teacher?.id || ""
    const ctqtSemester = mappedSemester === "HK2" || mappedSemester === "CN" ? 2 : 1
    const [
      students,
      classGradeEntries,
      teachingAssignments,
      surveyConfigs,
      benchmarkConfigs,
      siblingClasses,
      homeroomSignatureProfile,
      ctqtGradeEntries,
      ctqtAssignments,
      ctqtCompetencies
    ] = await Promise.all([
      // 4. Get active students of the homeroom class
      prisma.student.findMany({
        where: {
          classId,
          status: { not: "INACTIVE" }
        },
        orderBy: { studentName: "asc" },
        select: {
          id: true,
          studentCode: true,
          studentName: true,
          englishName: true,
          gender: true,
          dateOfBirth: true
        }
      }),
      // 5. Get all grade entries for this class in this evaluation period
      prisma.subjectGradeEntry.findMany({
        where: {
          academicYearId: targetYearId,
          classId,
          evaluationPeriod: { in: targetPeriodFilter }
        },
        include: {
          subject: true
        }
      }),
      // 6. Get teaching assignments for this class to identify teacher per subject
      prisma.teachingAssignment.findMany({
        where: {
          academicYearId: targetYearId,
          classId
        },
        include: {
          subject: true,
          teacher: true
        }
      }),
      // 7. STRICTLY FETCH SUBJECTS CONFIGURED IN ADMIN TAB (SubjectGradeConfig) FOR THIS PERIOD & GRADE
      prisma.subjectGradeConfig.findMany({
        where: {
          academicYearId: targetYearId,
          evaluationPeriod: { in: periodVariants },
          subjectId: { not: null },
          isActive: true
        },
        include: {
          subject: true
        }
      }),
      // 8. Load Benchmark configurations
      prisma.subjectBenchmarkConfig.findMany({
        where: {
          academicYearId: targetYearId,
          evaluationPeriod: { in: [...periodVariants, "ALL"] }
        }
      }),
      // 9. Fetch Grade-level (Khối) sibling classes
      prisma.class.findMany({
        where: gradeClassesWhere,
        select: { id: true, className: true, campusId: true }
      }),
      effectiveSigTeacherId
        ? (prisma as any).teacherSignatureProfile?.findUnique({
            where: { teacherId: effectiveSigTeacherId }
          }).catch(() => null)
        : Promise.resolve(null),
      // 10. Fetch International Program (CTQT) grades, assignments & competencies
      (prisma as any).ctqtGradeEntry?.findMany({
        where: {
          academicYearId: targetYearId,
          classId,
          semester: ctqtSemester
        }
      }).catch(() => []) || Promise.resolve([]),
      (prisma as any).ctqtTeachingAssignment?.findMany({
        where: {
          academicYearId: targetYearId,
          classId,
          semester: ctqtSemester
        },
        include: {
          primaryTeacher: { select: { id: true, teacherName: true } },
          delegatedTeacher: { select: { id: true, teacherName: true } }
        }
      }).catch(() => []) || Promise.resolve([]),
      (prisma as any).ctqtCompetencyEntry?.findMany({
        where: {
          academicYearId: targetYearId,
          classId,
          semester: ctqtSemester
        }
      }).catch(() => []) || Promise.resolve([])
    ])

    // Sort students by Vietnamese alphabet
    const getVietnameseSortKey = (fullName: string) => {
      if (!fullName) return ""
      const parts = fullName.trim().split(/\s+/)
      const firstName = parts[parts.length - 1] || ""
      const rest = parts.slice(0, parts.length - 1).join(" ")
      return `${firstName.toLowerCase()} | ${rest.toLowerCase()}`
    }
    students.sort((a, b) => getVietnameseSortKey(a.studentName).localeCompare(getVietnameseSortKey(b.studentName), "vi-VN"))

    const subjectTeacherMap: Record<string, string> = {}
    teachingAssignments.forEach(ta => {
      if (ta.subjectId && ta.teacher) {
        subjectTeacherMap[ta.subjectId] = ta.teacher.teacherName
      }
    })

    // Also resolve teacher names from SubjectGradeEntry.teacherId if not in teachingAssignments
    const entryTeacherIds = Array.from(
      new Set(classGradeEntries.map((ge: any) => ge.teacherId).filter(Boolean))
    ) as string[]
    if (entryTeacherIds.length > 0) {
      const entryTeachers = await prisma.teacher
        .findMany({
          where: { id: { in: entryTeacherIds } },
          select: { id: true, teacherName: true },
        })
        .catch(() => [])
      const entryTeacherById = new Map(entryTeachers.map((t) => [t.id, t.teacherName]))
      classGradeEntries.forEach((ge: any) => {
        if (ge.subjectId && ge.teacherId && !subjectTeacherMap[ge.subjectId]) {
          const tName = entryTeacherById.get(ge.teacherId)
          if (tName) subjectTeacherMap[ge.subjectId] = tName
        }
      })
    }

    const subjectsMap = new Map<string, any>()
    const subjectConfigMap = new Map<string, any>()

    const effectiveClassGrade = rawGrade || targetClass.grade || targetClass.className || ""

    // Priority 1: Add subjects specifically configured in SubjectGradeConfig for this grade
    surveyConfigs.forEach(cfg => {
      if (cfg.subject && cfg.subjectId !== "ALL" && isGradeMatching(cfg.grade, effectiveClassGrade)) {
        subjectsMap.set(cfg.subject.id, cfg.subject)
        const existingCfg = subjectConfigMap.get(cfg.subject.id)
        // Prefer exact period match over "ALL"
        if (!existingCfg || (existingCfg.evaluationPeriod === "ALL" && cfg.evaluationPeriod !== "ALL")) {
          subjectConfigMap.set(cfg.subject.id, cfg)
        }
      }
    })

    // Priority 2: Also include any subject that already has actual grade entries in this period for this class
    classGradeEntries.forEach(ge => {
      if (ge.subject) {
        subjectsMap.set(ge.subject.id, ge.subject)
      }
    })

    // Priority 3: Include subjects assigned via TeachingAssignment for this class (especially useful for HK1/HK2/CN)
    teachingAssignments.forEach(ta => {
      if (ta.subject && !subjectsMap.has(ta.subject.id)) {
        subjectsMap.set(ta.subject.id, ta.subject)
      }
    })

    // Priority 4: Fallback to standard active MOET subjects for the level/grade if no subjects were found yet
    if (subjectsMap.size === 0) {
      const allActiveSubjects = await prisma.subject
        .findMany({
          where: { status: "ACTIVE" },
          orderBy: { subjectName: "asc" },
        })
        .catch(() => [])
      const primaryCodes =
        num >= 4
          ? ["TVI", "TOA", "SCI", "LSU", "TA", "TAV", "ICT", "TIN_HOC", "STE", "GTC", "ANA", "MTU", "HDTNHN", "GCD"]
          : ["TVI", "TOA", "TN-XH", "TA", "TAV", "ICT", "TIN_HOC", "GTC", "ANA", "MTU", "HDTNHN", "GCD"]
      allActiveSubjects.forEach((sub: any) => {
        const codeUpper = String(sub.subjectCode || "").toUpperCase()
        if (levelCode === "TIEU_HOC") {
          if (primaryCodes.includes(codeUpper) || String(sub.category || "").toUpperCase() === "MOET") {
            subjectsMap.set(sub.id, sub)
          }
        } else if (String(sub.category || "MOET").toUpperCase() === "MOET") {
          subjectsMap.set(sub.id, sub)
        }
      })
    }

    const assignedOrGradedSubjectIds = new Set<string>()
    teachingAssignments.forEach((ta: any) => {
      if (ta.subjectId) assignedOrGradedSubjectIds.add(ta.subjectId)
    })
    classGradeEntries.forEach((ge: any) => {
      if (ge.subjectId) assignedOrGradedSubjectIds.add(ge.subjectId)
    })

    const hasBilingualAssignmentsOrGrades =
      ctqtGradeEntries.length > 0 ||
      ctqtAssignments.length > 0 ||
      Array.from(assignedOrGradedSubjectIds).some((subId) => {
        const subObj = subjectsMap.get(subId)
        return subObj ? resolveSubjectCurriculumGroup(subObj) === "BILINGUAL" : false
      })

    const classProgramType = resolveClassProgramType({
      className: targetClass.className,
      educationSystem: (targetClass as any).educationSystem,
      hasBilingualAssignmentsOrGrades,
    })
    const classProgramLabel = getClassProgramLabel(classProgramType)

    // Build dedicated International Program (CTQT) dataset separated from MOET VnEdu subjects
    const normalizeCtqtCode = (code?: string | null): string => {
      const up = String(code || "").toUpperCase().trim()
      if (up === "MATH" || up === "MATHS" || up === "INT-MAT") return "MAT"
      if (up === "ESL" || up === "INT-ENG" || up === "ENGLISH") return "ENG"
      if (up === "INT-SCI" || up === "SCIENCE") return "SCI"
      if (up === "INT-GLOBAL" || up === "GLS" || up === "GLOBAL") return "GLOBAL_STUDIES"
      if (up === "INT-IELTS") return "IELTS"
      return up
    }

    const ctqtLevel = detectCtqtLevel(targetClass.className, targetClass.grade, (targetClass as any).level)
    const ctqtLevelConfig = CTQT_LEVEL_CONFIGS[ctqtLevel]
    const hasCtqtProgram = classProgramType === "BILINGUAL" || ctqtGradeEntries.length > 0 || ctqtAssignments.length > 0

    const ctqtTeacherByCode: Record<string, string> = {}
    const ctqtReviewStatusByCode: Record<string, string> = {}
    ctqtAssignments.forEach((a: any) => {
      const normCode = normalizeCtqtCode(a.subjectCode)
      if (a.primaryTeacher?.teacherName) {
        ctqtTeacherByCode[normCode] = a.primaryTeacher.teacherName
      }
    })
    // Fallback teacher name from general teachingAssignments if CTQT assignment not set yet
    teachingAssignments.forEach((ta: any) => {
      if (!ta.subject || !ta.teacher?.teacherName) return
      if (resolveSubjectCurriculumGroup(ta.subject) === "BILINGUAL") {
        const normCode = normalizeCtqtCode(ta.subject.subjectCode)
        if (normCode && !ctqtTeacherByCode[normCode]) {
          ctqtTeacherByCode[normCode] = ta.teacher.teacherName
        }
      }
    })

    const ctqtGradeByStudentAndCode = new Map<string, any>()
    const ctqtGradedStudentsByCode = new Map<string, Set<string>>()
    ctqtGradeEntries.forEach((ge: any) => {
      const normCode = normalizeCtqtCode(ge.subjectCode)
      const key = `${ge.studentId}_${normCode}`
      ctqtGradeByStudentAndCode.set(key, ge)
      if (ge.reviewStatus && !ctqtReviewStatusByCode[normCode]) {
        ctqtReviewStatusByCode[normCode] = ge.reviewStatus
      }
      let progArr: any[] = []
      try {
        progArr = ge.progressScores ? JSON.parse(ge.progressScores) : []
      } catch {}
      const hasAnyScore =
        ge.midTermScore !== null && ge.midTermScore !== undefined ||
        ge.endTermScore !== null && ge.endTermScore !== undefined ||
        ge.gpaScore !== null && ge.gpaScore !== undefined ||
        ge.ieltsScore !== null && ge.ieltsScore !== undefined ||
        (Array.isArray(progArr) && progArr.some((v) => v !== null && v !== undefined && String(v).trim() !== "")) ||
        Boolean(ge.commentEn || ge.commentVi)
      if (hasAnyScore) {
        if (!ctqtGradedStudentsByCode.has(normCode)) ctqtGradedStudentsByCode.set(normCode, new Set())
        ctqtGradedStudentsByCode.get(normCode)!.add(ge.studentId)
      }
    })

    const ctqtCompetencyByStudent = new Map<string, any>()
    ctqtCompetencies.forEach((c: any) => {
      ctqtCompetencyByStudent.set(c.studentId, c)
    })

    let ctqtSubjects = hasCtqtProgram
      ? ctqtLevelConfig.subjects.map((sub) => {
          const normCode = normalizeCtqtCode(sub.code)
          return {
            code: normCode,
            nameVi: sub.nameVi,
            nameEn: sub.nameEn,
            isQualitative: Boolean(sub.isQualitative),
            scoreColumns: sub.scoreColumns,
            teacherName: ctqtTeacherByCode[normCode] || "Chưa phân công",
            reviewStatus: ctqtReviewStatusByCode[normCode] || "DRAFT",
            gradedCount: ctqtGradedStudentsByCode.get(normCode)?.size || 0,
            totalStudents: students.length,
          }
        })
      : []

    if (
      !isHomeroomTeacher &&
      subjectScope?.isSubjectScoped &&
      Array.isArray(subjectScope.allowedCtqtCodes) &&
      subjectScope.allowedCtqtCodes.length > 0
    ) {
      const allowedCtqtSet = new Set(subjectScope.allowedCtqtCodes.map((c: string) => normalizeCtqtCode(c)))
      ctqtSubjects = ctqtSubjects.filter((s) => allowedCtqtSet.has(s.code))
    }

    const ctqtData = hasCtqtProgram
      ? {
          level: ctqtLevel,
          levelNameVi: ctqtLevelConfig.levelNameVi,
          levelNameEn: ctqtLevelConfig.levelNameEn,
          semester: ctqtSemester,
          subjects: ctqtSubjects,
        }
      : null

    let subjectsList = filterSubjectsForClassProgram(
      Array.from(subjectsMap.values()),
      classProgramType,
      assignedOrGradedSubjectIds
    )

    // When dedicated CTQT dataset is active for a Bilingual class, remove duplicate BILINGUAL subjects
    // from the MOET VnEdu list so they are NOT rendered as empty TT22 rows (they live cleanly in ctqtData)
    if (hasCtqtProgram) {
      const gradedEntrySubjectIds = new Set(classGradeEntries.map((ge: any) => ge.subjectId).filter(Boolean))
      const ctqtCodeSet = new Set(ctqtSubjects.map((s) => s.code))
      subjectsList = subjectsList.filter((sub: any) => {
        if (resolveSubjectCurriculumGroup(sub) !== "BILINGUAL") return true
        const normCode = normalizeCtqtCode(sub.subjectCode)
        // Drop if already covered by CTQT table OR if it has no VnEdu SubjectGradeEntry at all
        if (ctqtCodeSet.has(normCode) || !gradedEntrySubjectIds.has(sub.id)) {
          return false
        }
        return true
      })
    }
    if (
      !isHomeroomTeacher &&
      subjectScope?.isSubjectScoped &&
      (subjectScope.allowedSubjectIds.length > 0 || subjectScope.allowedSubjectCodes.length > 0)
    ) {
      const allowedIdSet = new Set(subjectScope.allowedSubjectIds)
      const allowedCodeSet = new Set(subjectScope.allowedSubjectCodes.map((c: string) => String(c || "").toUpperCase()))
      subjectsList = subjectsList.filter(
        (sub: any) =>
          allowedIdSet.has(sub.id) ||
          allowedCodeSet.has(String(sub.subjectCode || "").toUpperCase())
      )
    }

    const homeroomDefaultTeacherName = homeroomTeacher?.teacherName || teacher?.teacherName || "GVCN"

    const buildSubjectConfigMeta = (sub: any) => {
      const rawCfg = subjectConfigMap.get(sub.id)
      const subNameLower = String(sub.subjectName || "").toLowerCase()
      const subCodeUpper = String(sub.subjectCode || "").toUpperCase()
      const isCommentOnlySubj =
        String(sub.evaluationType || "").toUpperCase() === "REMARK" ||
        ["GTC", "ANA", "AM_NHAC", "MTU", "MY_THUAT", "HDTNHN", "HDTN", "NDGDCDP", "GCD"].includes(subCodeUpper) ||
        subNameLower.includes("thể chất") ||
        subNameLower.includes("âm nhạc") ||
        subNameLower.includes("mĩ thuật") ||
        subNameLower.includes("mỹ thuật") ||
        subNameLower.includes("trải nghiệm") ||
        subNameLower.includes("địa phương") ||
        (levelCode === "TIEU_HOC" && (subNameLower.includes("đạo đức") || subNameLower.includes("tự nhiên và xã hội")))

      let colNames: string[] = []
      let colTypes: string[] = []
      let colMaxScores: number[] = []
      let columnsDef: any[] = []

      if (rawCfg) {
        try {
          colNames = typeof rawCfg.columnNames === "string" ? JSON.parse(rawCfg.columnNames) : rawCfg.columnNames || []
        } catch {}
        try {
          colTypes = typeof rawCfg.columnTypes === "string" ? JSON.parse(rawCfg.columnTypes) : rawCfg.columnTypes || []
        } catch {}
        try {
          colMaxScores =
            typeof rawCfg.columnMaxScores === "string" ? JSON.parse(rawCfg.columnMaxScores) : rawCfg.columnMaxScores || []
        } catch {}
        try {
          columnsDef =
            typeof rawCfg.columnsJson === "string" ? JSON.parse(rawCfg.columnsJson) : rawCfg.columnsJson || []
        } catch {}
      }

      const configType = rawCfg?.configType || "VNEDU"
      const hasCompositeColumn = rawCfg ? rawCfg.hasCompositeColumn !== false : !isCommentOnlySubj
      const compositeColumnName =
        rawCfg?.compositeColumnName ||
        (levelCode === "TIEU_HOC" ? "Điểm KTĐK" : rawPeriod === "KSĐN" ? "Điểm KS" : "ĐTBmhk")
      const hasRatingColumn = rawCfg
        ? Boolean(rawCfg.hasRatingColumn) || levelCode === "TIEU_HOC" || isCommentOnlySubj
        : levelCode === "TIEU_HOC" || isCommentOnlySubj
      const ratingColumnName =
        rawCfg?.ratingColumnName || (levelCode === "TIEU_HOC" ? "Mức đạt (T/H/C)" : "Mức đạt (Đ/CĐ)")
      const hasRemarkColumn = rawCfg ? rawCfg.hasRemarkColumn !== false : true

      let evaluationMode: "SCORE_AND_RATING" | "SCORE" | "RATING_ONLY" = "SCORE"
      let evaluationModeLabel = "Đánh giá bằng điểm số & nhận xét"
      if (isCommentOnlySubj && (!rawCfg || !rawCfg.hasCompositeColumn)) {
        evaluationMode = "RATING_ONLY"
        evaluationModeLabel =
          levelCode === "TIEU_HOC" ? "Đánh giá bằng nhận xét (T / H / C)" : "Đánh giá bằng nhận xét (Đ / CĐ)"
      } else if (levelCode === "TIEU_HOC" || (hasCompositeColumn && hasRatingColumn)) {
        evaluationMode = "SCORE_AND_RATING"
        evaluationModeLabel =
          levelCode === "TIEU_HOC"
            ? "Mức đạt (T/H/C) & Điểm KTĐK (TT27)"
            : "Điểm số kết hợp Xếp loại & Nhận xét"
      } else if (configType === "INTERNAL") {
        evaluationModeLabel = `Đánh giá nội bộ Sky-Line (${colNames.length || 1} cột)`
      } else {
        evaluationModeLabel = "Điểm số & Nhận xét (TT22)"
      }

      // Resolve GVBM name for this subject
      let resolvedTeacher = subjectTeacherMap[sub.id] || ""
      const isPrimaryHomeroomSubj =
        ["TVI", "TOA", "SCI", "LSU", "TN-XH", "GCD", "HDTNHN"].includes(subCodeUpper) ||
        subNameLower.includes("tiếng việt") ||
        subNameLower.includes("toán") ||
        subNameLower.includes("khoa học") ||
        subNameLower.includes("lịch sử") ||
        subNameLower.includes("tự nhiên") ||
        subNameLower.includes("đạo đức") ||
        subNameLower.includes("trải nghiệm")
      if (!resolvedTeacher && levelCode === "TIEU_HOC" && isPrimaryHomeroomSubj) {
        resolvedTeacher = `${homeroomDefaultTeacherName} (GVCN)`
      }

      // Determine TX count for THCS/THPT vnEdu ledger (default 4)
      let txCount = 4
      if (colNames.length > 0) {
        const txMatches = colNames.filter((n: string) => /tx|thường xuyên/i.test(String(n || "")))
        if (txMatches.length >= 2 && txMatches.length <= 4) {
          txCount = txMatches.length
        }
      }

      // Primary (TT27) periodic test column visibility
      const isPrimaryCoreTestSubj =
        ["TVI", "TOA"].includes(subCodeUpper) ||
        subNameLower.includes("tiếng việt") ||
        subNameLower.includes("toán")
      const isPrimaryUpperTestSubj =
        num >= 4 &&
        (["SCI", "LSU", "TA", "TAV", "ICT", "TIN_HOC"].includes(subCodeUpper) ||
          subNameLower.includes("khoa học") ||
          subNameLower.includes("lịch sử") ||
          subNameLower.includes("tiếng anh") ||
          subNameLower.includes("tin học"))
      const isPrimaryMidterm = rawPeriod === "GK1" || rawPeriod === "GK2"
      const hasPrimaryTestColumn =
        levelCode === "TIEU_HOC"
          ? isPrimaryMidterm
            ? num >= 4 && isPrimaryCoreTestSubj && Boolean(rawCfg?.hasCompositeColumn)
            : !isCommentOnlySubj && (isPrimaryCoreTestSubj || isPrimaryUpperTestSubj || Boolean(rawCfg?.hasCompositeColumn))
          : false

      const isAssignedTeacher = Boolean(
        teacher &&
          teachingAssignments.some((ta: any) => ta.subjectId === sub.id && ta.teacherId === teacher.id)
      )
      const canEdit = Boolean(
        isAdmin ||
          isAssignedTeacher ||
          (levelCode === "TIEU_HOC" && isHomeroomTeacher && isPrimaryHomeroomSubj)
      )

      return {
        configId: rawCfg?.id || null,
        configType,
        evaluationMode,
        evaluationModeLabel,
        isCommentOnly: isCommentOnlySubj,
        txCount,
        hasPrimaryTestColumn,
        isLocked: Boolean(rawCfg?.isLocked),
        canEdit,
        columnNames: colNames,
        columnTypes: colTypes,
        columnMaxScores: colMaxScores,
        columnsDef,
        hasCompositeColumn,
        compositeColumnName,
        hasRatingColumn,
        ratingColumnName,
        hasRemarkColumn,
        teacherName: resolvedTeacher || "Chưa phân công",
      }
    }

    const subjectMetaMap = new Map<string, ReturnType<typeof buildSubjectConfigMeta>>()
    subjectsList.forEach(sub => {
      subjectMetaMap.set(sub.id, buildSubjectConfigMeta(sub))
    })

    const resolveBenchmark = (subId: string): number => {
      const defaultScore = levelCode === "TIEU_HOC" ? 7.0 : 6.0
      if (!benchmarkConfigs || benchmarkConfigs.length === 0) return defaultScore

      const matchPeriodSubGrade = benchmarkConfigs.find(b =>
        b.subjectId === subId &&
        isGradeMatching(b.grade, effectiveClassGrade) &&
        periodVariants.includes(b.evaluationPeriod)
      )
      if (matchPeriodSubGrade) return matchPeriodSubGrade.benchmarkScore

      const matchSubGrade = benchmarkConfigs.find(b =>
        b.subjectId === subId &&
        isGradeMatching(b.grade, effectiveClassGrade) &&
        b.evaluationPeriod === "ALL"
      )
      if (matchSubGrade) return matchSubGrade.benchmarkScore

      const matchSubLevel = benchmarkConfigs.find(b =>
        b.subjectId === subId &&
        b.level === levelCode
      )
      if (matchSubLevel) return matchSubLevel.benchmarkScore

      const matchLevel = benchmarkConfigs.find(b =>
        b.level === levelCode &&
        (!b.subjectId || b.subjectId === "ALL") &&
        (!b.grade || b.grade === "ALL")
      )
      if (matchLevel) return matchLevel.benchmarkScore

      return defaultScore
    }

    const siblingClassIds = siblingClasses.map(c => c.id)

    // Fetch all grade entries for the entire grade in this evaluation period
    const gradeWideEntries = await prisma.subjectGradeEntry.findMany({
      where: {
        academicYearId: targetYearId,
        evaluationPeriod: { in: targetPeriodFilter },
        classId: { in: siblingClassIds }
      },
      select: {
        classId: true,
        studentId: true,
        subjectId: true,
        compositeScore: true,
        componentScores: true
      }
    })

    // Calculate Grade-level (Khối) statistics per subject
    const gradeStatsBySubject: Record<string, {
      totalScores: number[]
      avgScore: number
      benchmark: number
      countPassed: number
      countBelow: number
      pctPassed: number
      count_0_5: number
      count_5_65: number
      count_65_8: number
      count_8_10: number
      count_5_10: number
    }> = {}

    subjectsList.forEach(sub => {
      const benchmark = resolveBenchmark(sub.id)
      const subEntries = gradeWideEntries.filter(e => e.subjectId === sub.id && e.compositeScore !== null && e.compositeScore !== undefined)
      const scores = subEntries.map(e => Number(e.compositeScore)).filter(s => !isNaN(s))

      const total = scores.length
      const avg = total > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / total) * 10) / 10 : 0
      const countPassed = scores.filter(s => s >= benchmark).length
      const countBelow = scores.filter(s => s < benchmark).length
      const pctPassed = total > 0 ? Math.round((countPassed / total) * 1000) / 10 : 0

      const count_0_5 = scores.filter(s => s < 5).length
      const count_5_65 = scores.filter(s => s >= 5 && s < 6.5).length
      const count_65_8 = scores.filter(s => s >= 6.5 && s < 8).length
      const count_8_10 = scores.filter(s => s >= 8 && s <= 10).length
      const count_5_10 = scores.filter(s => s >= 5 && s <= 10).length

      gradeStatsBySubject[sub.id] = {
        totalScores: scores,
        avgScore: avg,
        benchmark,
        countPassed,
        countBelow,
        pctPassed,
        count_0_5,
        count_5_65,
        count_65_8,
        count_8_10,
        count_5_10
      }
    })

    // 10. Process Class Statistics & Comparative Metrics per subject
    // Prefer exact period match over fallback period when multiple entries exist
    const classEntryMap: Record<string, any> = {}
    const hk2RemarkMap: Record<string, string> = {}
    const periodPriority = (p: string): number => {
      const up = String(p || "").toUpperCase().trim()
      const target = String(rawPeriod || "").toUpperCase().trim()
      if (up === target) return 3
      if ((target === "KSĐN" || target === "KSDN") && (up === "KSĐN" || up === "KSDN")) return 3
      if ((target === "GK1" && up === "GIUA_KY_1") || (target === "GK2" && up === "GIUA_KY_2")) return 3
      if ((target === "CK1" && up === "CUOI_KY_1") || (target === "CK2" && up === "CUOI_KY_2")) return 3
      return 1
    }
    classGradeEntries.forEach(ge => {
      const k = `${ge.studentId}_${ge.subjectId}`
      const pUp = String(ge.evaluationPeriod || "").toUpperCase().trim()
      if ((pUp === "HK2" || pUp === "CK2" || pUp === "CUOI_KY_2") && ge.remark && !hk2RemarkMap[k]) {
        hk2RemarkMap[k] = ge.remark
      }
      const existing = classEntryMap[k]
      if (!existing || periodPriority(ge.evaluationPeriod) > periodPriority(existing.evaluationPeriod)) {
        classEntryMap[k] = ge
      }
    })

    const subjectComparisons = subjectsList.map(sub => {
      const benchmark = resolveBenchmark(sub.id)
      const teacherName = subjectTeacherMap[sub.id] || "Chưa gán GV"

      // Class scores
      const classScores: number[] = []
      students.forEach(st => {
        const entry = classEntryMap[`${st.id}_${sub.id}`]
        if (entry && entry.compositeScore !== null && entry.compositeScore !== undefined) {
          const num = Number(entry.compositeScore)
          if (!isNaN(num)) classScores.push(num)
        }
      })

      const classTotal = classScores.length
      const classAvg = classTotal > 0 ? Math.round((classScores.reduce((a, b) => a + b, 0) / classTotal) * 10) / 10 : 0
      const classMin = classTotal > 0 ? Math.min(...classScores) : 0
      const classMax = classTotal > 0 ? Math.max(...classScores) : 0

      const classCount_0_5 = classScores.filter(s => s < 5).length
      const classCount_5_65 = classScores.filter(s => s >= 5 && s < 6.5).length
      const classCount_65_8 = classScores.filter(s => s >= 6.5 && s < 8).length
      const classCount_8_10 = classScores.filter(s => s >= 8 && s <= 10).length
      const classCount_5_10 = classScores.filter(s => s >= 5 && s <= 10).length

      const classCountPassed = classScores.filter(s => s >= benchmark).length
      const classCountBelow = classScores.filter(s => s < benchmark).length
      const classPctPassed = classTotal > 0 ? Math.round((classCountPassed / classTotal) * 1000) / 10 : 0

      // Grade comparison
      const gStat = gradeStatsBySubject[sub.id] || {
        avgScore: 0,
        pctPassed: 0,
        countPassed: 0,
        countBelow: 0,
        totalScores: []
      }

      const diffAvg = Math.round((classAvg - gStat.avgScore) * 10) / 10
      const diffPctPassed = Math.round((classPctPassed - gStat.pctPassed) * 10) / 10

      // Percentages for class distribution
      const pct = (cnt: number) => classTotal > 0 ? Math.round((cnt / classTotal) * 1000) / 10 : 0

      return {
        subjectId: sub.id,
        subjectName: sub.subjectName,
        subjectCode: sub.subjectCode,
        teacherName,
        benchmark,
        totalStudents: students.length,
        gradedCount: classTotal,
        classAvg,
        classMin,
        classMax,
        classCount_0_5,
        classCount_5_65,
        classCount_65_8,
        classCount_8_10,
        classCount_5_10,
        pct_0_5: pct(classCount_0_5),
        pct_5_65: pct(classCount_5_65),
        pct_65_8: pct(classCount_65_8),
        pct_8_10: pct(classCount_8_10),
        pct_5_10: pct(classCount_5_10),
        classCountPassed,
        classCountBelow,
        classPctPassed,
        // Grade metrics
        gradeAvg: gStat.avgScore,
        gradePctPassed: gStat.pctPassed,
        gradeTotalGraded: gStat.totalScores.length,
        diffAvg,
        diffPctPassed
      }
    })

    // 11. Query Commitments & Consultation Logs (Teacher Remarks & Parent Feedback)
    const studentCodes = students.map(s => s.studentCode).filter(Boolean)
    const studentIds = students.map(s => s.id)
    const periodTags = targetPeriodFilter.map(p => `[GradePeriod: ${p}]`)

    const [inputAssessments, learningCommitments, consultationLogs, psychologicalTargets, termScores, termSummaries] = await Promise.all([
      prisma.inputAssessmentStudent.findMany({
        where: {
          studentCode: { in: studentCodes }
        },
        select: {
          studentCode: true,
          admissionCriteria: true,
          targetType: true,
          mathScore: true,
          literatureScore: true,
          writtenEnglishScore: true,
          interviewEnglishScore: true,
          directorNote: true,
          admissionResult: true
        }
      }).catch(() => []),
      prisma.studentLearningCommitment.findMany({
        where: {
          studentId: { in: studentIds },
          status: "ACTIVE"
        },
        include: {
          subject: true
        }
      }).catch(() => []),
      prisma.academicConsultationLog.findMany({
        where: {
          studentId: { in: studentIds },
          academicYearId: targetYearId,
          OR: periodTags.map(tag => ({ notes: { contains: tag } }))
        },
        orderBy: { updatedAt: "desc" }
      }).catch(() => []),
      prisma.learningSupportTarget.findMany({
        where: {
          studentId: { in: studentIds },
          academicYearId: targetYearId,
          supportType: "PSYCHOLOGICAL"
        },
        include: {
          assignments: {
            include: {
              teacher: { select: { id: true, teacherName: true } }
            }
          },
          evaluations: {
            orderBy: { createdAt: "desc" },
            take: 1
          },
          createdBy: { select: { id: true, teacherName: true } }
        }
      }).catch(() => []),
      prisma.studentTermScore.findMany({
        where: {
          studentId: { in: studentIds },
          semester: { in: ["HK1", "HK2", "CN", mappedSemester] }
        },
        include: { subject: true }
      }).catch(() => []),
      prisma.studentTermSummary.findMany({
        where: {
          studentId: { in: studentIds },
          semester: mappedSemester
        }
      }).catch(() => [])
    ])

    const termScoreMap = new Map<string, any>()
    const termScoreBySemMap = new Map<string, any>()
    termScores.forEach((ts: any) => {
      const semUp = String(ts.semester || "").toUpperCase().trim()
      termScoreBySemMap.set(`${ts.studentId}_${ts.subjectId}_${semUp}`, ts)
      if (semUp === String(mappedSemester || "").toUpperCase().trim()) {
        termScoreMap.set(`${ts.studentId}_${ts.subjectId}`, ts)
      }
    })

    const termSummaryMap = new Map<string, any>()
    termSummaries.forEach((tsum: any) => {
      termSummaryMap.set(tsum.studentId, tsum)
    })

    const psychologyMap = new Map<string, any>()
    psychologicalTargets.forEach((pt: any) => {
      const counselorNames = (pt.assignments || []).map((a: any) => a.teacher?.teacherName).filter(Boolean)
      const counselorDisplay = counselorNames.length > 0
        ? counselorNames.join(", ")
        : (pt.createdBy?.teacherName || "Chuyên viên tham vấn")

      psychologyMap.set(pt.studentId, {
        id: pt.id,
        reason: pt.reason || pt.notes || "Hỗ trợ Tâm lý học đường",
        counselorName: counselorDisplay,
        status: pt.status || "Đang theo dõi",
        terminationStatus: pt.terminationStatus || "ACTIVE",
        latestEvaluation: pt.evaluations?.[0] || null
      })
    })

    const inputMap = new Map<string, any>()
    inputAssessments.forEach(ia => {
      if (ia.studentCode) inputMap.set(ia.studentCode, ia)
    })

    const commitmentMap = new Map<string, any[]>()
    learningCommitments.forEach(lc => {
      const arr = commitmentMap.get(lc.studentId) || []
      arr.push(lc)
      commitmentMap.set(lc.studentId, arr)
    })

    const exchangeMap = new Map<string, any>()
    consultationLogs.forEach((log: any) => {
      if (!exchangeMap.has(log.studentId)) {
        let teacherRemark = ""
        let parentFeedback = ""
        if (log.content) {
          teacherRemark = log.content.replace(/^Ý KIẾN GVCN:\s*/i, "").trim()
        }
        if (log.difficulties) {
          parentFeedback = log.difficulties.replace(/^Ý KIẾN PHHS:\s*/i, "").trim()
        }

        let isAcknowledged = false
        let acknowledgedAt: string | null = null
        let forwardedGvbm: any = null

        if (log.nextActions) {
          if (log.nextActions.includes("[ACKNOWLEDGED]")) {
            isAcknowledged = true
          }
          const forwardMatch = log.nextActions.match(/\[GVBM_FORWARD:(.*?)\]/)
          if (forwardMatch) {
            try {
              forwardedGvbm = JSON.parse(forwardMatch[1])
              isAcknowledged = true
            } catch (_) { }
          }
        }

        exchangeMap.set(log.studentId, {
          logId: log.id,
          teacherRemark,
          teacherRemarkDate: log.meetingDate || log.createdAt,
          parentFeedback,
          parentFeedbackDate: log.updatedAt || log.createdAt,
          isAcknowledged,
          acknowledgedAt,
          forwardedGvbm,
          notes: log.notes
        })
      }
    })

    // 12. Student Grade Matrix & Tracking List
    const studentMatrix = students.map(st => {
      const subjectGrades: Record<string, {
        score: number | null
        ratingValue: string | null
        componentScores: any
        formattedComponents: Array<{ key: string; label: string; value: string }>
        remark: string
        teacherName: string
        evaluationMode: string
        evaluationModeLabel: string
        isBelowAverage: boolean
        isBelowBenchmark: boolean
        benchmark: number
        gap: number | null
      }> = {}

      let totalScoreSum = 0
      let scoreCount = 0
      let belowAverageCount = 0
      let belowBenchmarkCount = 0

      subjectsList.forEach(sub => {
        const benchmark = resolveBenchmark(sub.id)
        const meta = subjectMetaMap.get(sub.id)
        const entry = classEntryMap[`${st.id}_${sub.id}`]
        const tScore = termScoreMap.get(`${st.id}_${sub.id}`)
        const hk1TermScore = termScoreBySemMap.get(`${st.id}_${sub.id}_HK1`)
        const hk2TermScore = termScoreBySemMap.get(`${st.id}_${sub.id}_HK2`)
        const cnTermScore = termScoreBySemMap.get(`${st.id}_${sub.id}_CN`)
        const parseNum = (v: any): number | null => {
          if (v === undefined || v === null) return null
          const s = String(v).trim().replace(",", ".")
          if (!s) return null
          const n = Number(s)
          return !isNaN(n) ? n : null
        }

        let score: number | null = null
        let ratingValue: string | null = null
        let compScores: any = {}
        let remark = ""

        if (entry) {
          remark = entry.remark || ""
          ratingValue = entry.ratingValue || null
          if (entry.componentScores) {
            try {
              compScores = typeof entry.componentScores === "string" ? JSON.parse(entry.componentScores) : entry.componentScores
            } catch (_) { }
          }
          if (!ratingValue && compScores && typeof compScores === "object") {
            ratingValue = compScores.xl || compScores.rating || compScores.mucDat || null
          }
        }

        const tbHk1 = parseNum(hk1TermScore?.score ?? compScores?.hk1 ?? compScores?.tbHk1)
        const tbHk2 = parseNum(hk2TermScore?.score ?? compScores?.hk2 ?? compScores?.tbHk2)
        const tbCn = parseNum(cnTermScore?.score ?? compScores?.cn ?? compScores?.tbCn ?? (rawPeriod === "CN" ? entry?.compositeScore : null))
        const retestScore = parseNum(compScores?.ktl ?? compScores?.retestScore ?? compScores?.kt_cn_ktl ?? compScores?.diemKtl)
        const retestRating = compScores?.xl_ktl || compScores?.retestRating || compScores?.xl_cn_ktl || null
        const noteText = compScores?.note || compScores?.ghiChu || ""
        const hk2Remark = hk2RemarkMap[`${st.id}_${sub.id}`] || ""

        // Strict milestone score resolution per vnEdu specification
        if (levelCode !== "TIEU_HOC" && (rawPeriod === "GK1" || rawPeriod === "GK2")) {
          // Giữa kỳ THCS/THPT: strictly ĐĐGgk (never composite average of TX)
          score = parseNum(compScores?.gk ?? compScores?.ĐĐGgk ?? compScores?.col4)
        } else if (levelCode !== "TIEU_HOC" && (rawPeriod === "CK1" || rawPeriod === "CK2")) {
          // Cuối kỳ THCS/THPT: strictly ĐĐGck when vnEdu entry; fallback to compositeScore only for standalone CK entry
          const ckVal = parseNum(compScores?.ck ?? compScores?.ĐĐGck ?? compScores?.col5)
          const hasTxKeys = Boolean(compScores?.tx1 || compScores?.tx2 || compScores?.tx3 || compScores?.tx4)
          score = ckVal !== null ? ckVal : !hasTxKeys ? parseNum(entry?.compositeScore) : null
        } else if (rawPeriod === "CN") {
          score = tbCn !== null ? tbCn : parseNum(entry?.compositeScore)
          if (!ratingValue && cnTermScore?.evaluationGrade) {
            ratingValue = cnTermScore.evaluationGrade
          }
        } else {
          score = parseNum(entry?.compositeScore)
          if (score === null && tScore && tScore.score !== null && tScore.score !== undefined) {
            score = parseNum(tScore.score)
          }
          if (!ratingValue && tScore?.evaluationGrade) {
            ratingValue = tScore.evaluationGrade
          }
        }

        if (score !== null) {
          totalScoreSum += score
          scoreCount++
          if (score < 5.0) belowAverageCount++
          if (score < benchmark) belowBenchmarkCount++
        }

        // Build formatted component scores array based on subject's specific configuration
        const normalizeComponentLabel = (rawKeyOrLabel: string, fallbackIndex?: number): string => {
          const cleaned = String(rawKeyOrLabel || "").trim()
          const lower = cleaned.toLowerCase().replace(/\s+/g, "")

          if (lower === "tx1" || lower === "ddgtx1" || lower === "đđgtx1" || lower === "đgtx1") return "ĐG thường xuyên 1"
          if (lower === "tx2" || lower === "ddgtx2" || lower === "đđgtx2" || lower === "đgtx2") return "ĐG thường xuyên 2"
          if (lower === "tx3" || lower === "ddgtx3" || lower === "đđgtx3" || lower === "đgtx3") return "ĐG thường xuyên 3"
          if (lower === "tx4" || lower === "ddgtx4" || lower === "đđgtx4" || lower === "đgtx4") return "ĐG thường xuyên 4"
          if (lower === "gk" || lower === "gk1" || lower === "gk2" || lower === "ddggk" || lower === "đđggk" || lower === "đggk") return "ĐG giữa kỳ"
          if (lower === "ck" || lower === "ck1" || lower === "ck2" || lower === "ddgck" || lower === "đđgck" || lower === "đgck") return "ĐG cuối kỳ"
          if (lower === "kt" || lower === "ktdk" || lower === "ktđk" || lower === "kt_ck1" || lower === "kt_ck2") return "Điểm KTĐK"
          if (lower === "ks" || lower === "ksdn" || lower === "ksđn") return "Điểm Khảo sát"
          if (lower === "hk1" || lower === "dtbhk1" || lower === "đtbhk1") return "ĐTB Học kỳ 1"
          if (lower === "hk2" || lower === "dtbhk2" || lower === "đtbhk2") return "ĐTB Học kỳ 2"
          if (lower === "cn" || lower === "dtbcn" || lower === "đtbcn") return "ĐTB Cả năm"

          const colMatch = lower.match(/^col(\d+)$/)
          if (colMatch) {
            const cIdx = parseInt(colMatch[1], 10)
            if (meta?.columnNames?.[cIdx]) {
              return normalizeComponentLabel(meta.columnNames[cIdx], cIdx)
            }
            if (meta?.configType !== "INTERNAL") {
              if (cIdx >= 0 && cIdx <= 3) return `ĐG thường xuyên ${cIdx + 1}`
              if (cIdx === 4) return "ĐG giữa kỳ"
              if (cIdx === 5) return "ĐG cuối kỳ"
            }
            return `Cột điểm ${cIdx + 1}`
          }

          if (cleaned) return cleaned
          return fallbackIndex !== undefined ? `Cột điểm ${fallbackIndex + 1}` : "Điểm thành phần"
        }

        const formattedComponents: Array<{ key: string; label: string; value: string }> = []
        if (compScores && typeof compScores === "object") {
          const colNames = meta?.columnNames || []
          const colsDef = meta?.columnsDef || []
          const usedKeys = new Set<string>()
          const ignoredKeys = new Set([
            "xl",
            "rating",
            "mucDat",
            "remark",
            "note",
            "updatedAt",
            "teacherId",
            "locked",
            "status",
          ])

          const markSemanticAliasesForCol = (label: string, valStr: string, colIdx: number) => {
            const norm = label.toLowerCase()
            if (norm.includes("thường xuyên 1") || colIdx === 0 && String(compScores.tx1 ?? "").trim() === valStr) usedKeys.add("tx1")
            if (norm.includes("thường xuyên 2") || colIdx === 1 && String(compScores.tx2 ?? "").trim() === valStr) usedKeys.add("tx2")
            if (norm.includes("thường xuyên 3") || colIdx === 2 && String(compScores.tx3 ?? "").trim() === valStr) usedKeys.add("tx3")
            if (norm.includes("thường xuyên 4") || colIdx === 3 && String(compScores.tx4 ?? "").trim() === valStr) usedKeys.add("tx4")
            if (norm.includes("giữa kỳ") || String(compScores.gk ?? "").trim() === valStr) usedKeys.add("gk")
            if (norm.includes("cuối kỳ") || String(compScores.ck ?? "").trim() === valStr) usedKeys.add("ck")
          }

          if (colsDef.length > 0) {
            colsDef.forEach((cDef: any, idx: number) => {
              const key = cDef.key || `col${idx}`
              const val = compScores[key] ?? compScores[`col${idx}`]
              if (val !== undefined && val !== null && String(val).trim() !== "") {
                const valStr = String(val).trim()
                const label = normalizeComponentLabel(cDef.label || colNames[idx] || key, idx)
                usedKeys.add(key)
                usedKeys.add(`col${idx}`)
                markSemanticAliasesForCol(label, valStr, idx)
                formattedComponents.push({ key, label, value: valStr })
              }
            })
          } else if (colNames.length > 0) {
            colNames.forEach((cName: string, idx: number) => {
              const key = `col${idx}`
              const val = compScores[key]
              if (val !== undefined && val !== null && String(val).trim() !== "") {
                const valStr = String(val).trim()
                const label = normalizeComponentLabel(cName, idx)
                usedKeys.add(key)
                markSemanticAliasesForCol(label, valStr, idx)
                formattedComponents.push({ key, label, value: valStr })
              }
            })
          }

          // Canonical order for standard vnEdu / Sky-Line semantic keys (and suppress mirrored legacy col0..col5 keys)
          const canonicalSemanticKeys = ["tx1", "tx2", "tx3", "tx4", "gk", "ck", "kt", "kt_ck1", "kt_ck2", "ks", "hk1", "hk2", "cn"]
          canonicalSemanticKeys.forEach((semKey) => {
            if (usedKeys.has(semKey)) return
            const val = compScores[semKey]
            if (val !== undefined && val !== null && String(val).trim() !== "") {
              const valStr = String(val).trim()
              usedKeys.add(semKey)
              // Mark mirrored legacy positional keys so col0..col5 are never duplicated
              if (semKey === "tx1" && String(compScores.col0 ?? "").trim() === valStr) usedKeys.add("col0")
              if (semKey === "tx2" && String(compScores.col1 ?? "").trim() === valStr) usedKeys.add("col1")
              if (semKey === "tx3" && String(compScores.col2 ?? "").trim() === valStr) usedKeys.add("col2")
              if (semKey === "tx4" && String(compScores.col3 ?? "").trim() === valStr) usedKeys.add("col3")
              if (semKey === "gk") {
                for (let i = 0; i <= 5; i++) {
                  if (!usedKeys.has(`col${i}`) && String(compScores[`col${i}`] ?? "").trim() === valStr) {
                    usedKeys.add(`col${i}`)
                    break
                  }
                }
              }
              if (semKey === "ck") {
                for (let i = 0; i <= 6; i++) {
                  if (!usedKeys.has(`col${i}`) && String(compScores[`col${i}`] ?? "").trim() === valStr) {
                    usedKeys.add(`col${i}`)
                    break
                  }
                }
              }
              formattedComponents.push({
                key: semKey,
                label: normalizeComponentLabel(semKey),
                value: valStr,
              })
            }
          })

          // Any remaining custom/extra keys (never exposing raw col0..colN)
          Object.entries(compScores).forEach(([k, v]) => {
            if (usedKeys.has(k) || ignoredKeys.has(k)) return
            if (v !== undefined && v !== null && String(v).trim() !== "") {
              formattedComponents.push({
                key: k,
                label: normalizeComponentLabel(k),
                value: String(v).trim(),
              })
            }
          })
        }

        const isBelowAverage = score !== null && score < 5.0
        const isBelowBenchmark = score !== null && score < benchmark
        const gap = score !== null ? Math.round((score - benchmark) * 10) / 10 : null

        subjectGrades[sub.id] = {
          score,
          ratingValue,
          componentScores: compScores,
          formattedComponents,
          remark,
          notes: noteText,
          tbHk1,
          tbHk2,
          tbCn,
          retestScore,
          retestRating,
          hk2Remark,
          entryId: entry?.id || null,
          configId: meta?.configId || entry?.configId || null,
          isLocked: Boolean(meta?.isLocked || entry?.status === "LOCKED" || entry?.isLocked),
          canEdit: Boolean(meta?.canEdit) && !Boolean(meta?.isLocked || entry?.status === "LOCKED" || entry?.isLocked),
          teacherName: meta?.teacherName || subjectTeacherMap[sub.id] || "Chưa phân công",
          evaluationMode: meta?.evaluationMode || "SCORE",
          evaluationModeLabel: meta?.evaluationModeLabel || "Điểm số & Nhận xét",
          isBelowAverage,
          isBelowBenchmark,
          benchmark,
          gap
        } as any
      })

      const gpa = scoreCount > 0 ? Math.round((totalScoreSum / scoreCount) * 10) / 10 : null

      const inputInfo = inputMap.get(st.studentCode)
      const commitments = commitmentMap.get(st.id) || []

      const isEntranceCommitted = Boolean(
        inputInfo && (
          (inputInfo.admissionCriteria && inputInfo.admissionCriteria.toLowerCase().includes("cam kết")) ||
          (inputInfo.targetType && inputInfo.targetType.toLowerCase().includes("cam kết")) ||
          (inputInfo.admissionResult && inputInfo.admissionResult.toLowerCase().includes("cam kết")) ||
          inputInfo.directorNote
        )
      )

      const rawSum = termSummaryMap.get(st.id)
      let parsedCompetencies: Record<string, string> = {}
      let parsedQualities: Record<string, string> = {}
      if (rawSum?.competencies) {
        try {
          parsedCompetencies = typeof rawSum.competencies === "string" ? JSON.parse(rawSum.competencies) : rawSum.competencies
        } catch {}
      }
      if (rawSum?.qualities) {
        try {
          parsedQualities = typeof rawSum.qualities === "string" ? JSON.parse(rawSum.qualities) : rawSum.qualities
        } catch {}
      }

      // Map CTQT International grades for this student
      const ctqtGrades: Record<string, any> = {}
      if (ctqtData) {
        ctqtData.subjects.forEach((cSub) => {
          const g = ctqtGradeByStudentAndCode.get(`${st.id}_${cSub.code}`)
          let progressScores: Array<number | string | null> = []
          if (g?.progressScores) {
            try {
              const parsed = JSON.parse(g.progressScores)
              if (Array.isArray(parsed)) progressScores = parsed
            } catch {}
          }
          ctqtGrades[cSub.code] = {
            subjectCode: cSub.code,
            teacherName: cSub.teacherName,
            progressScores,
            midTermScore: g?.midTermScore ?? null,
            endTermScore: g?.endTermScore ?? null,
            gpaScore: g?.gpaScore ?? null,
            ieltsScore: g?.ieltsScore ?? null,
            assessmentContentEn: g?.assessmentContentEn || "",
            assessmentContentVi: g?.assessmentContentVi || "",
            commentEn: g?.commentEn || "",
            commentVi: g?.commentVi || "",
            reviewStatus: g?.reviewStatus || "DRAFT",
          }
        })
      }
      const ctqtCompetency = ctqtCompetencyByStudent.get(st.id) || null

      return {
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        englishName: (st as any).englishName || "",
        gender: st.gender,
        dateOfBirth: st.dateOfBirth,
        subjectGrades,
        ctqtGrades,
        ctqtCompetency,
        gpa,
        avgScore: gpa,
        scoreCount,
        belowAverageCount,
        belowBenchmarkCount,
        isEntranceCommitted,
        inputAssessment: inputInfo || null,
        learningCommitments: commitments,
        isPsychologySupport: psychologyMap.has(st.id),
        psychologySupport: psychologyMap.get(st.id) || null,
        teacherRemark: exchangeMap.get(st.id)?.teacherRemark || rawSum?.notes || "",
        teacherRemarkDate: exchangeMap.get(st.id)?.teacherRemarkDate || null,
        parentFeedback: exchangeMap.get(st.id)?.parentFeedback || "",
        parentFeedbackDate: exchangeMap.get(st.id)?.parentFeedbackDate || null,
        isAcknowledged: Boolean(exchangeMap.get(st.id)?.isAcknowledged),
        acknowledgedAt: exchangeMap.get(st.id)?.acknowledgedAt || null,
        forwardedGvbm: exchangeMap.get(st.id)?.forwardedGvbm || null,
        gvbmResponse: exchangeMap.get(st.id)?.gvbmResponse || null,
        exchangeLogId: exchangeMap.get(st.id)?.logId || null,
        termSummary: rawSum
          ? {
              academicRating: rawSum.academicRating || "",
              conductRating: rawSum.conductRating || "",
              absencesPermitted: rawSum.absencesPermitted || 0,
              absencesUnpermitted: rawSum.absencesUnpermitted || 0,
              absencesTotal: (rawSum.absencesPermitted || 0) + (rawSum.absencesUnpermitted || 0),
              reward: rawSum.reward || "",
              notes: rawSum.notes || "",
              promoted: rawSum.promoted !== false,
              competencies: parsedCompetencies,
              qualities: parsedQualities,
            }
          : null,
        defaultTeacherRemark: `Giáo viên chủ nhiệm ghi nhận tinh thần và kết quả học tập của học sinh ${st.studentName}. Đề nghị học sinh tiếp tục nỗ lực phát huy điểm mạnh và duy trì tinh thần học tập tích cực.`
      }
    })

    const trackingStudents = studentMatrix.filter(st =>
      st.belowAverageCount > 0 ||
      st.belowBenchmarkCount > 0 ||
      st.isEntranceCommitted ||
      st.learningCommitments.length > 0 ||
      st.isPsychologySupport
    )

    const baseCounts = countSubjectsByCurriculum(subjectsList)
    const subjectGroupCounts = {
      ...baseCounts,
      BILINGUAL: ctqtData ? ctqtData.subjects.length : baseCounts.BILINGUAL,
    }

    return NextResponse.json({
      success: true,
      classInfo: {
        id: targetClass.id,
        className: targetClass.className,
        grade: targetClass.grade,
        levelCode,
        educationSystem: (targetClass as any).educationSystem || "",
        programType: classProgramType,
        programLabel: classProgramLabel,
        campusName: targetClass.campus?.campusName || targetClass.campus?.name || "Cơ sở",
        campusCode: targetClass.campus?.campusCode || "",
        homeroomTeacherName: homeroomTeacher?.teacherName || teacher?.teacherName || "",
        homeroomTeacherCode: homeroomTeacher?.teacherCode || teacher?.teacherCode || "",
        totalStudents: students.length,
        academicYearName: targetClass.academicYear?.name || ""
      },
      homeroomSignatureProfile: homeroomSignatureProfile || null,
      evaluationPeriod: rawPeriod,
      scope,
      siblingClassesCount: siblingClasses.length,
      subjectGroupCounts,
      ctqtData,
      subjects: subjectsList.map(s => {
        const meta = subjectMetaMap.get(s.id)
        const curriculumGroup = resolveSubjectCurriculumGroup(s)
        return {
          id: s.id,
          name: s.subjectName,
          subjectName: s.subjectName,
          code: s.subjectCode,
          subjectCode: s.subjectCode,
          category: s.category || "MOET",
          curriculumGroup,
          curriculumGroupLabel: CURRICULUM_GROUP_META[curriculumGroup].label,
          teacherName: meta?.teacherName || subjectTeacherMap[s.id] || "Chưa phân công",
          config: meta || null
        }
      }),
      subjectComparisons,
      studentMatrix,
      trackingStudents,
      teachingAssignments: teachingAssignments.map(ta => ({
        subjectId: ta.subjectId,
        subjectName: ta.subject?.subjectName || "",
        subjectCode: ta.subject?.subjectCode || "",
        teacherId: ta.teacherId,
        teacherName: ta.teacher?.teacherName || "",
        userId: ta.teacher?.userId || ""
      })),
      summary: {
        totalStudents: students.length,
        totalSubjects: subjectsList.length,
        trackingStudentsCount: trackingStudents.length,
        entranceCommittedCount: studentMatrix.filter(s => s.isEntranceCommitted).length,
        learningCommittedCount: studentMatrix.filter(s => s.learningCommitments.length > 0).length,
        psychologySupportCount: studentMatrix.filter(s => s.isPsychologySupport).length,
        parentFeedbackSummary: {
          totalFeedbackCount: studentMatrix.filter(s => Boolean(s.parentFeedback)).length,
          acknowledgedCount: studentMatrix.filter(s => Boolean(s.parentFeedback) && s.isAcknowledged).length,
          forwardedCount: studentMatrix.filter(s => Boolean(s.parentFeedback) && Boolean(s.forwardedGvbm)).length,
          respondedCount: studentMatrix.filter(s => Boolean(s.gvbmResponse)).length
        }
      }
    })

  } catch (error: any) {
    console.error("Lỗi lấy dữ liệu điểm lớp GVCN:", error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
