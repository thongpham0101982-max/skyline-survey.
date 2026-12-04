import { prisma } from "@/lib/db"
import { extractGradeNumber } from "@/lib/grading/vnedu-config-types"
import { resolveEducationLevel } from "@/lib/ktdbcl/thkqPeriodicReportEngine"
import {
  aggregateQualityMetrics,
  buildStudentScoreRecord,
  buildSubjectGradeGroupReports,
  getEvaluationPeriodLabel,
  getSemesterForPeriod,
  resolveEffectiveTeacherForClassSubject,
  resolveOfficialScoreFromEntries,
  TeachingAssignmentCandidate,
  UNASSIGNED_TEACHER_ID,
} from "./calculations"
import type {
  DepartmentQualityAccessScope,
  DepartmentQualityFilterInput,
  QualityMetricsSummary,
  StudentScoreRecord,
  SubjectGradeGroupReport,
} from "./types"

export const PERIODIC_EXAM_ORDER = ["CK2", "GK2", "CK1", "GK1"] as const
export const PERIODIC_EXAM_OPTIONS = [
  { code: "GK1", label: "Giữa học kỳ I (GK1)" },
  { code: "CK1", label: "Cuối học kỳ I (CK1)" },
  { code: "GK2", label: "Giữa học kỳ II (GK2)" },
  { code: "CK2", label: "Cuối học kỳ II (CK2)" },
] as const

const PRIMARY_GRADE_DEPT_MAP: Record<string, number> = {
  TO_1: 1,
  TO_2: 2,
  TO_3: 3,
  TO_4: 4,
  TO_5: 5,
}

export interface DepartmentQualityReportResponse {
  appliedFilters: {
    academicYearId: string
    academicYearName: string
    departmentId: string
    departmentName: string
    campusId: string
    campusName: string
    level: string
    subjectId: string
    grade: string
    evaluationPeriod: string
    evaluationPeriodLabel: string
    teacherId: string
    classId: string
  }
  filterOptions: {
    academicYears: Array<{ id: string; name: string; status: string }>
    departments: Array<{ id: string; code: string; name: string; blockCM: string | null }>
    campuses: Array<{ id: string; campusCode: string; campusName: string }>
    levels: Array<{ code: string; label: string }>
    subjects: Array<{ id: string; subjectCode: string; subjectName: string }>
    grades: Array<{ value: string; label: string; gradeNumber: number }>
    evaluationPeriods: Array<{ code: string; label: string; hasData: boolean }>
    teachers: Array<{ id: string; teacherCode: string; teacherName: string }>
    classes: Array<{ id: string; className: string; campusCode: string; gradeLabel: string }>
  }
  overview: {
    teacherCount: number
    classCount: number
    validStudentCount: number
    belowFiveCount: number
    belowFiveRate: number | null
    belowFiveDisplay: string
    sevenOrAboveCount: number
    sevenOrAboveRate: number | null
    sevenOrAboveDisplay: string
    pairedCount: number
    missingPairCount: number
    improvedCount: number
    improvedRate: number | null
    improvedDisplay: string
    hasBaselineMilestone: boolean
  }
  groups: SubjectGradeGroupReport[]
  scope: {
    roleTier: DepartmentQualityAccessScope["roleTier"]
    roleDisplayLabel: string
    canSendEmail: boolean
    canDrilldownAllTeachers: boolean
  }
}

function getLevelLabel(level: string): string {
  if (level === "TIEU_HOC") return "Tiểu học"
  if (level === "THCS") return "THCS"
  if (level === "THPT") return "THPT"
  return "Tất cả bậc học"
}

function isAcademicDepartment(dept: { code?: string | null; blockCM?: string | null; name?: string | null }): boolean {
  const block = String(dept.blockCM || "").toLowerCase()
  const code = String(dept.code || "").toUpperCase()
  if (block.includes("phổ thông") || block.includes("pho thong")) return true
  if (code.startsWith("TO_") || code.startsWith("TÔ_")) return true
  return false
}

export async function generateDepartmentQualityReport(
  rawFilters: DepartmentQualityFilterInput,
  scope: DepartmentQualityAccessScope
): Promise<DepartmentQualityReportResponse> {
  // 1. Load Academic Years, Campuses, Departments
  const [academicYears, allCampuses, allDepartments] = await Promise.all([
    prisma.academicYear.findMany({
      select: { id: true, name: true, status: true, startDate: true },
      orderBy: { startDate: "desc" },
    }),
    prisma.campus.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, campusCode: true, campusName: true },
      orderBy: { campusCode: "asc" },
    }),
    prisma.department.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, code: true, name: true, blockCM: true },
      orderBy: { name: "asc" },
    }),
  ])

  let academicYearId = String(rawFilters.academicYearId || "").trim()
  if (!academicYearId || !academicYears.some((y) => y.id === academicYearId)) {
    const activeYear = academicYears.find((y) => y.status === "ACTIVE") || academicYears[0]
    academicYearId = activeYear?.id || ""
  }
  const activeYearObj = academicYears.find((y) => y.id === academicYearId)

  // Filter Campuses by user scope
  const authorizedCampuses =
    scope.isCampusRestricted && scope.allowedCampusIds.length > 0
      ? allCampuses.filter((c) => scope.allowedCampusIds.includes(c.id))
      : allCampuses

  // Filter Academic Departments by user scope
  const academicDepts = allDepartments.filter(isAcademicDepartment)
  const authorizedDepartments =
    scope.isDepartmentRestricted && scope.allowedDepartmentIds.length > 0
      ? allDepartments.filter((d) => scope.allowedDepartmentIds.includes(d.id))
      : academicDepts.length > 0
        ? academicDepts
        : allDepartments

  let departmentId = String(rawFilters.departmentId || "").trim()
  if (departmentId && departmentId !== "ALL" && !authorizedDepartments.some((d) => d.id === departmentId)) {
    departmentId = authorizedDepartments[0]?.id || "ALL"
  }
  if (!departmentId) {
    departmentId =
      scope.isDepartmentRestricted && authorizedDepartments.length > 0
        ? authorizedDepartments[0].id
        : authorizedDepartments[0]?.id || "ALL"
  }

  let campusId = String(rawFilters.campusId || "ALL").trim()
  if (campusId !== "ALL" && !authorizedCampuses.some((c) => c.id === campusId)) {
    campusId = authorizedCampuses.length === 1 ? authorizedCampuses[0].id : "ALL"
  }
  if (scope.isCampusRestricted && authorizedCampuses.length === 1) {
    campusId = authorizedCampuses[0].id
  }

  const levelFilter = String(rawFilters.level || "ALL").trim()
  const subjectFilter = String(rawFilters.subjectId || "ALL").trim()
  const gradeFilter = String(rawFilters.grade || "ALL").trim()
  const detailTeacherId = String(rawFilters.teacherId || "ALL").trim()
  const detailClassId = String(rawFilters.classId || "ALL").trim()

  const deptById = new Map(allDepartments.map((d) => [d.id, d]))
  const selectedDept = departmentId !== "ALL" ? deptById.get(departmentId) : null
  const selectedCampus = campusId !== "ALL" ? authorizedCampuses.find((c) => c.id === campusId) : null

  if (!academicYearId) {
    return buildEmptyResponse({
      academicYears,
      departments: authorizedDepartments,
      campuses: authorizedCampuses,
      scope,
      applied: {
        academicYearId: "",
        academicYearName: "",
        departmentId,
        departmentName: selectedDept?.name || "Tất cả tổ chuyên môn",
        campusId,
        campusName: selectedCampus?.campusName || "Tất cả cơ sở",
        level: levelFilter,
        subjectId: subjectFilter,
        grade: gradeFilter,
        evaluationPeriod: "GK1",
        teacherId: detailTeacherId,
        classId: detailClassId,
      },
    })
  }

  // 2. Load Teachers, TeachingAssignments, Classes, Subjects, GradeConfigs for the academic year
  const [teachers, teachingAssignments, classes, subjects, gradeConfigs] = await Promise.all([
    prisma.teacher.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        teacherCode: true,
        teacherName: true,
        campusId: true,
        departmentId: true,
        mainSubjectId: true,
        departmentAssignments: {
          select: { departmentId: true, position: true, isPrimary: true },
        },
      },
    }),
    prisma.teachingAssignment.findMany({
      where: { academicYearId },
      select: {
        id: true,
        teacherId: true,
        classId: true,
        subjectId: true,
        semester: true,
      },
    }),
    prisma.class.findMany({
      where: {
        academicYearId,
        status: "ACTIVE",
        ...(scope.isCampusRestricted && scope.allowedCampusIds.length > 0
          ? { campusId: { in: scope.allowedCampusIds } }
          : {}),
      },
      select: {
        id: true,
        className: true,
        grade: true,
        level: true,
        campusId: true,
        campus: { select: { id: true, campusCode: true, campusName: true } },
      },
    }),
    prisma.subject.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, subjectCode: true, subjectName: true, category: true },
      orderBy: { subjectName: "asc" },
    }),
    prisma.subjectGradeConfig.findMany({
      where: { academicYearId, isActive: true, status: "ACTIVE" },
    }),
  ])

  const teacherMap = new Map<
    string,
    {
      id: string
      teacherCode: string
      teacherName: string
      campusId: string
      mainSubjectId: string | null
      departmentIds: string[]
      isPrimaryByDept: Map<string, boolean>
    }
  >()

  const deptSubjectSetMap = new Map<string, Set<string>>()
  const deptTeacherSetMap = new Map<string, Set<string>>()

  for (const t of teachers) {
    const deptIds = new Set<string>()
    const isPrimaryByDept = new Map<string, boolean>()
    if (t.departmentId) deptIds.add(t.departmentId)
    for (const da of t.departmentAssignments || []) {
      if (da.departmentId) {
        deptIds.add(da.departmentId)
        if (da.isPrimary) isPrimaryByDept.set(da.departmentId, true)
      }
    }
    const deptList = Array.from(deptIds)
    teacherMap.set(t.id, {
      id: t.id,
      teacherCode: t.teacherCode,
      teacherName: t.teacherName,
      campusId: t.campusId,
      mainSubjectId: t.mainSubjectId,
      departmentIds: deptList,
      isPrimaryByDept,
    })

    for (const dId of deptList) {
      if (!deptTeacherSetMap.has(dId)) deptTeacherSetMap.set(dId, new Set())
      deptTeacherSetMap.get(dId)!.add(t.id)
      if (t.mainSubjectId) {
        if (!deptSubjectSetMap.has(dId)) deptSubjectSetMap.set(dId, new Set())
        deptSubjectSetMap.get(dId)!.add(t.mainSubjectId)
      }
    }
  }

  // Enrich department -> subjects mapping from actual TeachingAssignments
  const taCandidates: TeachingAssignmentCandidate[] = []
  for (const ta of teachingAssignments) {
    const tInfo = teacherMap.get(ta.teacherId)
    if (!tInfo) continue
    for (const dId of tInfo.departmentIds) {
      if (!deptSubjectSetMap.has(dId)) deptSubjectSetMap.set(dId, new Set())
      deptSubjectSetMap.get(dId)!.add(ta.subjectId)
    }
    taCandidates.push({
      id: ta.id,
      teacherId: ta.teacherId,
      teacherCode: tInfo.teacherCode,
      teacherName: tInfo.teacherName,
      classId: ta.classId,
      subjectId: ta.subjectId,
      semester: ta.semester,
      isPrimaryTeacher:
        departmentId !== "ALL" ? Boolean(tInfo.isPrimaryByDept.get(departmentId)) : false,
      mainSubjectId: tInfo.mainSubjectId,
      departmentIds: tInfo.departmentIds,
    })
  }

  const classMap = new Map(
    classes.map((c) => {
      const gNum = extractGradeNumber(c.grade || c.className) ?? 0
      const resolvedLvl = resolveEducationLevel(c.level, c.grade, c.className)
      return [
        c.id,
        {
          id: c.id,
          className: c.className,
          campusId: c.campusId,
          campusCode: c.campus?.campusCode || "",
          campusName: c.campus?.campusName || "",
          gradeNumber: gNum,
          gradeLabel: gNum > 0 ? `Khối ${gNum}` : c.grade || "Khác",
          level: resolvedLvl,
        },
      ]
    })
  )

  const subjectMap = new Map(subjects.map((s) => [s.id, s]))

  // Determine candidate subjects for selected department
  const targetDeptIds =
    departmentId !== "ALL" ? [departmentId] : authorizedDepartments.map((d) => d.id)
  const deptAllowedSubjects = new Set<string>()
  for (const dId of targetDeptIds) {
    const set = deptSubjectSetMap.get(dId)
    if (set) set.forEach((sId) => deptAllowedSubjects.add(sId))
  }

  // 3. Determine available periodic evaluation periods with official data in scope
  const periodCountsRaw = await prisma.subjectGradeEntry.groupBy({
    by: ["evaluationPeriod"],
    where: {
      academicYearId,
      ...(scope.isSubjectRestricted && scope.allowedSubjectIds.length > 0
        ? { subjectId: { in: scope.allowedSubjectIds } }
        : {}),
    },
    _count: { id: true },
  })
  const periodCountMap = new Map<string, number>()
  for (const row of periodCountsRaw) {
    const ep = String(row.evaluationPeriod || "").toUpperCase().trim()
    periodCountMap.set(ep, (periodCountMap.get(ep) || 0) + (row._count?.id || 0))
  }

  const availablePeriodOptions = PERIODIC_EXAM_OPTIONS.map((opt) => {
    const directCount = periodCountMap.get(opt.code) || 0
    const hkFallback =
      opt.code === "GK1" || opt.code === "CK1"
        ? periodCountMap.get("HK1") || 0
        : periodCountMap.get("HK2") || 0
    return {
      code: opt.code,
      label: opt.label,
      hasData: directCount > 0 || hkFallback > 0,
    }
  })

  // Default to the latest periodic period that has official results in scope
  let evaluationPeriod = String(rawFilters.evaluationPeriod || "").toUpperCase().trim()
  if (!evaluationPeriod || evaluationPeriod === "AUTO") {
    const latestWithData = PERIODIC_EXAM_ORDER.find((code) => {
      const opt = availablePeriodOptions.find((o) => o.code === code)
      return opt?.hasData
    })
    evaluationPeriod = latestWithData || "GK1"
  }

  const semester = getSemesterForPeriod(evaluationPeriod)
  const periodicPeriodQueryCandidates =
    evaluationPeriod === "GK1" || evaluationPeriod === "CK1"
      ? [evaluationPeriod, "HK1"]
      : evaluationPeriod === "GK2" || evaluationPeriod === "CK2"
        ? [evaluationPeriod, "HK2"]
        : [evaluationPeriod]

  // 4. Fetch SubjectGradeEntry for current periodic test AND KSĐN baseline in parallel
  const entryWhereBase: {
    academicYearId: string
    subjectId?: { in: string[] }
  } = {
    academicYearId,
    ...(scope.isSubjectRestricted && scope.allowedSubjectIds.length > 0
      ? { subjectId: { in: scope.allowedSubjectIds } }
      : {}),
  }

  const [periodicEntries, ksdnEntries] = await Promise.all([
    prisma.subjectGradeEntry.findMany({
      where: {
        ...entryWhereBase,
        evaluationPeriod: { in: periodicPeriodQueryCandidates },
      },
      select: {
        id: true,
        studentId: true,
        subjectId: true,
        classId: true,
        academicYearId: true,
        evaluationPeriod: true,
        configType: true,
        sourceType: true,
        teacherId: true,
        componentScores: true,
        compositeScore: true,
        ratingValue: true,
        remark: true,
        updatedAt: true,
        student: {
          select: {
            id: true,
            studentCode: true,
            studentName: true,
            classId: true,
            campusId: true,
            status: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.subjectGradeEntry.findMany({
      where: {
        ...entryWhereBase,
        evaluationPeriod: { in: ["KSĐN", "KSDN", "ĐẦU NĂM", "KSĐN_1", "KSĐN_2"] },
      },
      select: {
        id: true,
        studentId: true,
        subjectId: true,
        classId: true,
        academicYearId: true,
        evaluationPeriod: true,
        configType: true,
        sourceType: true,
        componentScores: true,
        compositeScore: true,
        ratingValue: true,
        remark: true,
        updatedAt: true,
        student: {
          select: {
            id: true,
            studentCode: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ])

  // Build GradeConfig lookup
  const configsByKey = new Map<string, (typeof gradeConfigs)[number]>()
  for (const cfg of gradeConfigs) {
    const gNum = cfg.grade === "ALL" ? "ALL" : (extractGradeNumber(cfg.grade) ?? "ALL")
    const ep = String(cfg.evaluationPeriod || "ALL").toUpperCase().trim()
    const key = `${cfg.subjectId}_${gNum}_${ep}_${cfg.configType || "VNEDU"}`
    if (!configsByKey.has(key)) configsByKey.set(key, cfg)
  }

  // Group KSĐN entries by `${studentCode}::${subjectId}` and `${studentId}::${subjectId}`
  const ksdnByStudentCodeSubject = new Map<string, typeof ksdnEntries>()
  const ksdnByStudentIdSubject = new Map<string, typeof ksdnEntries>()
  for (const e of ksdnEntries) {
    const k1 = `${e.studentId}::${e.subjectId}`
    const arr1 = ksdnByStudentIdSubject.get(k1) || []
    arr1.push(e)
    ksdnByStudentIdSubject.set(k1, arr1)

    const sCode = String(e.student?.studentCode || "").trim()
    if (sCode) {
      const k2 = `${sCode}::${e.subjectId}`
      const arr2 = ksdnByStudentCodeSubject.get(k2) || []
      arr2.push(e)
      ksdnByStudentCodeSubject.set(k2, arr2)
    }
  }

  // Group periodic entries by `${studentId}::${subjectId}` to guarantee 1 official score per student-subject-period
  const periodicByStudentSubject = new Map<string, typeof periodicEntries>()
  for (const e of periodicEntries) {
    const key = `${e.studentId}::${e.subjectId}`
    const arr = periodicByStudentSubject.get(key) || []
    arr.push(e)
    periodicByStudentSubject.set(key, arr)
  }

  // 5. Reconcile all valid records belonging to the authorized scope + selected Department
  const departmentScopedRecords: StudentScoreRecord[] = []

  // Pre-index TeachingAssignments by `${classId}::${subjectId}`
  const taByClassSubject = new Map<string, TeachingAssignmentCandidate[]>()
  for (const ta of taCandidates) {
    const k = `${ta.classId}::${ta.subjectId}`
    const arr = taByClassSubject.get(k) || []
    arr.push(ta)
    taByClassSubject.set(k, arr)
  }

  for (const [, entries] of periodicByStudentSubject.entries()) {
    const sample = entries[0]
    const student = sample.student
    if (!student) continue

    const subject = subjectMap.get(sample.subjectId)
    if (!subject) continue

    // Resolve class at the evaluation period (prefer entry.classId over student.classId for mid-year transfer accuracy)
    const periodClassInfo = classMap.get(sample.classId) || classMap.get(student.classId)
    if (!periodClassInfo) continue

    const official = resolveOfficialScoreFromEntries({
      entries,
      targetPeriod: evaluationPeriod,
      configsByKey,
      gradeNumber: periodClassInfo.gradeNumber,
    })

    if (!official.isValid || official.score === null || !official.selectedEntry) continue

    const effectiveClassInfo =
      classMap.get(official.selectedEntry.classId) || periodClassInfo

    // Resolve effective teacher at the period's semester
    const csKey = `${effectiveClassInfo.id}::${subject.id}`
    const teacherResolution = resolveEffectiveTeacherForClassSubject({
      assignments: taByClassSubject.get(csKey) || [],
      classId: effectiveClassInfo.id,
      subjectId: subject.id,
      semester,
      entryTeacherId: official.selectedEntry.teacherId,
    })

    // Determine department membership for this record
    let matchedDeptId: string | null = null
    if (departmentId !== "ALL") {
      const deptObj = deptById.get(departmentId)
      const primaryGradeConstraint = deptObj?.code ? PRIMARY_GRADE_DEPT_MAP[deptObj.code] : undefined
      if (primaryGradeConstraint && effectiveClassInfo.gradeNumber !== primaryGradeConstraint) {
        continue
      }

      if (teacherResolution.departmentIds.includes(departmentId)) {
        matchedDeptId = departmentId
      } else if (
        teacherResolution.isUnassigned &&
        deptAllowedSubjects.has(subject.id)
      ) {
        // Unassigned teacher still contributes to Toàn tổ if class-subject belongs to the department
        matchedDeptId = departmentId
      } else {
        continue
      }
    } else {
      // "ALL" departments: pick teacher's first authorized department, or first department owning this subject
      const authDeptIdSet = new Set(authorizedDepartments.map((d) => d.id))
      const teacherAuthDept = teacherResolution.departmentIds.find((dId) => authDeptIdSet.has(dId))
      if (teacherAuthDept) {
        matchedDeptId = teacherAuthDept
      } else {
        const subjectOwnerDept = authorizedDepartments.find((d) => {
          const pGrade = PRIMARY_GRADE_DEPT_MAP[d.code]
          if (pGrade && effectiveClassInfo.gradeNumber !== pGrade) return false
          return deptSubjectSetMap.get(d.id)?.has(subject.id)
        })
        if (subjectOwnerDept) matchedDeptId = subjectOwnerDept.id
      }
      if (!matchedDeptId) continue
    }

    // Resolve KSĐN baseline score matched by studentId/studentCode + academicYearId + subjectId
    const ksdnCandidates =
      ksdnByStudentIdSubject.get(`${student.id}::${subject.id}`) ||
      (student.studentCode
        ? ksdnByStudentCodeSubject.get(`${student.studentCode}::${subject.id}`)
        : undefined) ||
      []

    const baselineResult = resolveOfficialScoreFromEntries({
      entries: ksdnCandidates,
      targetPeriod: "KSĐN",
      configsByKey,
      gradeNumber: effectiveClassInfo.gradeNumber,
    })

    const matchedDeptObj = deptById.get(matchedDeptId)

    departmentScopedRecords.push(
      buildStudentScoreRecord({
        studentId: student.id,
        studentCode: student.studentCode || "",
        studentName: student.studentName || "",
        classId: effectiveClassInfo.id,
        className: effectiveClassInfo.className,
        campusId: effectiveClassInfo.campusId,
        campusCode: effectiveClassInfo.campusCode,
        campusName: effectiveClassInfo.campusName,
        level: effectiveClassInfo.level,
        gradeNumber: effectiveClassInfo.gradeNumber,
        gradeLabel: effectiveClassInfo.gradeLabel,
        subjectId: subject.id,
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        departmentId: matchedDeptId,
        departmentName: matchedDeptObj?.name || "",
        teacherId: teacherResolution.teacherId,
        teacherCode: teacherResolution.teacherCode,
        teacherName: teacherResolution.teacherName,
        currentScore: official.score,
        baselineScore: baselineResult.isValid ? baselineResult.score : null,
        isCoTeaching: teacherResolution.isCoTeaching,
      })
    )
  }

  // 6. Build cascading filter options from departmentScopedRecords
  const recordsAfterCampus =
    campusId !== "ALL"
      ? departmentScopedRecords.filter((r) => r.campusId === campusId)
      : departmentScopedRecords

  const levelSet = new Set(recordsAfterCampus.map((r) => r.level))
  const levelOptions = (["TIEU_HOC", "THCS", "THPT"] as const)
    .filter((l) => levelSet.has(l))
    .map((l) => ({ code: l, label: getLevelLabel(l) }))

  const effectiveLevel =
    levelFilter !== "ALL" && levelSet.has(levelFilter as "TIEU_HOC" | "THCS" | "THPT")
      ? levelFilter
      : "ALL"

  const recordsAfterLevel =
    effectiveLevel !== "ALL"
      ? recordsAfterCampus.filter((r) => r.level === effectiveLevel)
      : recordsAfterCampus

  const subjectOptionMap = new Map<string, { id: string; subjectCode: string; subjectName: string }>()
  for (const r of recordsAfterLevel) {
    if (!subjectOptionMap.has(r.subjectId)) {
      subjectOptionMap.set(r.subjectId, {
        id: r.subjectId,
        subjectCode: r.subjectCode,
        subjectName: r.subjectName,
      })
    }
  }
  const subjectOptions = Array.from(subjectOptionMap.values()).sort((a, b) =>
    a.subjectName.localeCompare(b.subjectName, "vi")
  )

  const effectiveSubjectId =
    subjectFilter !== "ALL" && subjectOptionMap.has(subjectFilter) ? subjectFilter : "ALL"

  const recordsAfterSubject =
    effectiveSubjectId !== "ALL"
      ? recordsAfterLevel.filter((r) => r.subjectId === effectiveSubjectId)
      : recordsAfterLevel

  const gradeOptionMap = new Map<number, { value: string; label: string; gradeNumber: number }>()
  for (const r of recordsAfterSubject) {
    if (r.gradeNumber > 0 && !gradeOptionMap.has(r.gradeNumber)) {
      gradeOptionMap.set(r.gradeNumber, {
        value: String(r.gradeNumber),
        label: r.gradeLabel,
        gradeNumber: r.gradeNumber,
      })
    }
  }
  const gradeOptions = Array.from(gradeOptionMap.values()).sort(
    (a, b) => a.gradeNumber - b.gradeNumber
  )

  const parsedGradeNum = gradeFilter !== "ALL" ? extractGradeNumber(gradeFilter) : null
  const effectiveGrade =
    parsedGradeNum !== null && gradeOptionMap.has(parsedGradeNum)
      ? String(parsedGradeNum)
      : "ALL"

  // Final general-filter records (Toàn tổ benchmark uses THIS exact set!)
  const generalScopeRecords =
    effectiveGrade !== "ALL"
      ? recordsAfterSubject.filter((r) => String(r.gradeNumber) === effectiveGrade)
      : recordsAfterSubject

  // Build detail filter options (Teachers & Classes) respecting user permissions
  const teacherOptionPool =
    scope.roleTier === "TEACHER_SCOPED" && !scope.canDrilldownAllTeachers
      ? generalScopeRecords.filter(
          (r) =>
            (scope.teacherId && r.teacherId === scope.teacherId) ||
            scope.allowedClassIds.includes(r.classId)
        )
      : generalScopeRecords

  const teacherOptionMap = new Map<string, { id: string; teacherCode: string; teacherName: string }>()
  for (const r of teacherOptionPool) {
    if (!teacherOptionMap.has(r.teacherId)) {
      teacherOptionMap.set(r.teacherId, {
        id: r.teacherId,
        teacherCode: r.teacherCode,
        teacherName: r.teacherName,
      })
    }
  }
  const teacherOptions = Array.from(teacherOptionMap.values()).sort((a, b) => {
    if (a.id === UNASSIGNED_TEACHER_ID) return 1
    if (b.id === UNASSIGNED_TEACHER_ID) return -1
    return a.teacherName.localeCompare(b.teacherName, "vi")
  })

  const effectiveTeacherId =
    detailTeacherId !== "ALL" && teacherOptionMap.has(detailTeacherId)
      ? detailTeacherId
      : "ALL"

  const classOptionPool =
    effectiveTeacherId !== "ALL"
      ? teacherOptionPool.filter((r) => r.teacherId === effectiveTeacherId)
      : teacherOptionPool

  const classOptionMap = new Map<
    string,
    { id: string; className: string; campusCode: string; gradeLabel: string }
  >()
  for (const r of classOptionPool) {
    if (!classOptionMap.has(r.classId)) {
      classOptionMap.set(r.classId, {
        id: r.classId,
        className: r.className,
        campusCode: r.campusCode,
        gradeLabel: r.gradeLabel,
      })
    }
  }
  const classOptions = Array.from(classOptionMap.values()).sort((a, b) =>
    a.className.localeCompare(b.className, "vi")
  )

  const effectiveClassId =
    detailClassId !== "ALL" && classOptionMap.has(detailClassId) ? detailClassId : "ALL"

  // 7. Build independent Subject - Grade group reports
  const groups = buildSubjectGradeGroupReports({
    generalScopeRecords,
    detailTeacherId: effectiveTeacherId,
    detailClassId: effectiveClassId,
    canDrilldownAllTeachers: scope.canDrilldownAllTeachers,
    viewerTeacherId: scope.teacherId,
    viewerAllowedClassIds: scope.allowedClassIds,
    isTeacherScoped: scope.roleTier === "TEACHER_SCOPED",
  })

  // 8. Overview metrics across generalScopeRecords (deduplicated per student-subject)
  const overviewMetrics: QualityMetricsSummary = aggregateQualityMetrics(generalScopeRecords, {
    deduplicateByStudentAndSubject: true,
  })

  return {
    appliedFilters: {
      academicYearId,
      academicYearName: activeYearObj?.name || "",
      departmentId,
      departmentName: selectedDept?.name || "Tất cả tổ chuyên môn",
      campusId,
      campusName: selectedCampus?.campusName || "Tất cả cơ sở",
      level: effectiveLevel,
      subjectId: effectiveSubjectId,
      grade: effectiveGrade,
      evaluationPeriod,
      evaluationPeriodLabel: getEvaluationPeriodLabel(evaluationPeriod),
      teacherId: effectiveTeacherId,
      classId: effectiveClassId,
    },
    filterOptions: {
      academicYears: academicYears.map((y) => ({ id: y.id, name: y.name, status: y.status })),
      departments: authorizedDepartments.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        blockCM: d.blockCM,
      })),
      campuses: authorizedCampuses,
      levels: levelOptions,
      subjects: subjectOptions,
      grades: gradeOptions,
      evaluationPeriods: availablePeriodOptions,
      teachers: teacherOptions,
      classes: classOptions,
    },
    overview: {
      teacherCount: overviewMetrics.teacherCount,
      classCount: overviewMetrics.classCount,
      validStudentCount: overviewMetrics.validCount,
      belowFiveCount: overviewMetrics.belowFiveCount,
      belowFiveRate: overviewMetrics.belowFiveRate,
      belowFiveDisplay: overviewMetrics.belowFiveDisplay,
      sevenOrAboveCount: overviewMetrics.sevenOrAboveCount,
      sevenOrAboveRate: overviewMetrics.sevenOrAboveRate,
      sevenOrAboveDisplay: overviewMetrics.sevenOrAboveDisplay,
      pairedCount: overviewMetrics.pairedCount,
      missingPairCount: overviewMetrics.missingPairCount,
      improvedCount: overviewMetrics.improvedCount,
      improvedRate: overviewMetrics.improvedRate,
      improvedDisplay: overviewMetrics.improvedDisplay,
      hasBaselineMilestone: overviewMetrics.pairedCount > 0,
    },
    groups,
    scope: {
      roleTier: scope.roleTier,
      roleDisplayLabel: scope.roleDisplayLabel,
      canSendEmail: scope.canSendEmail,
      canDrilldownAllTeachers: scope.canDrilldownAllTeachers,
    },
  }
}

function buildEmptyResponse(params: {
  academicYears: Array<{ id: string; name: string; status: string }>
  departments: Array<{ id: string; code: string; name: string; blockCM: string | null }>
  campuses: Array<{ id: string; campusCode: string; campusName: string }>
  scope: DepartmentQualityAccessScope
  applied: {
    academicYearId: string
    academicYearName: string
    departmentId: string
    departmentName: string
    campusId: string
    campusName: string
    level: string
    subjectId: string
    grade: string
    evaluationPeriod: string
    teacherId: string
    classId: string
  }
}): DepartmentQualityReportResponse {
  return {
    appliedFilters: {
      ...params.applied,
      evaluationPeriodLabel: getEvaluationPeriodLabel(params.applied.evaluationPeriod),
    },
    filterOptions: {
      academicYears: params.academicYears,
      departments: params.departments,
      campuses: params.campuses,
      levels: [],
      subjects: [],
      grades: [],
      evaluationPeriods: PERIODIC_EXAM_OPTIONS.map((o) => ({ ...o, hasData: false })),
      teachers: [],
      classes: [],
    },
    overview: {
      teacherCount: 0,
      classCount: 0,
      validStudentCount: 0,
      belowFiveCount: 0,
      belowFiveRate: null,
      belowFiveDisplay: "—",
      sevenOrAboveCount: 0,
      sevenOrAboveRate: null,
      sevenOrAboveDisplay: "—",
      pairedCount: 0,
      missingPairCount: 0,
      improvedCount: 0,
      improvedRate: null,
      improvedDisplay: "—",
      hasBaselineMilestone: false,
    },
    groups: [],
    scope: {
      roleTier: params.scope.roleTier,
      roleDisplayLabel: params.scope.roleDisplayLabel,
      canSendEmail: params.scope.canSendEmail,
      canDrilldownAllTeachers: params.scope.canDrilldownAllTeachers,
    },
  }
}
