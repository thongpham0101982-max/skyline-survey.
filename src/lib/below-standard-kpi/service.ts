/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from "@/lib/db"
import { resolveEffectiveCampusIds } from "@/lib/campus-quality/scope"
import { CampusQualityAccessScope } from "@/lib/campus-quality/types"
import { extractGradeNumber } from "@/lib/grading/vnedu-config-types"
import {
  extractScoreFromGradeEntry,
  parseRawStudentTestStatus,
  resolveEducationLevel,
} from "@/lib/ktdbcl/thkqPeriodicReportEngine"
import { isK12Class } from "@/lib/student-statistics/standardEvaluator"
import {
  buildBelowStandardAnalytics,
  buildStudentDrilldownList,
  classifyCoreSubject,
  classifyCoreSubjectForCampus,
  isCampus3,
  isEslSubject,
  normalizeKpiPeriodCode,
  normalizeScoreTo10Scale,
} from "./calculations"
import {
  BelowStandardKpiFilterInput,
  BelowStandardKpiPayload,
  CoreSubjectKey,
  EducationLevelCode,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
  StudentCoreRecordInput,
  StudentDrilldownItem,
} from "./types"

function normalizeLevelFilter(raw?: string | null): LevelFilterCode {
  const s = String(raw || "ALL").toUpperCase().trim()
  if (s === "TIEU_HOC" || s === "THCS" || s === "THPT") return s
  return "ALL"
}

function normalizePeriodParam(raw?: string | null): KpiPeriodCode {
  const norm = normalizeKpiPeriodCode(raw)
  return norm || "GK1"
}

function normalizeWaveParam(raw?: string | null): KpiWaveCode {
  const s = String(raw || "DOT_1").toUpperCase().trim()
  if (s === "DOT_1" || s === "DOT_2" || s === "DOT_3" || s === "DOT_4") return s
  return "DOT_1"
}

function entryPriority(
  entry: any,
  period: KpiPeriodCode,
  options?: { isCs3?: boolean; isEsl?: boolean }
): number {
  const cfgType = String(entry.configType || "").toUpperCase()
  const srcType = String(entry.sourceType || "").toUpperCase()
  // Tại CS3, môn ESL (đã quy đổi chuẩn thang 10) được ưu tiên cao nhất cho chỉ tiêu Tiếng Anh
  const eslBonus = options?.isCs3 && options?.isEsl ? 10 : 0

  if (period === "KSĐN") {
    if (cfgType === "INTERNAL") return eslBonus + 3
    if (srcType === "VNEDU_IMPORT") return eslBonus + 2
    return eslBonus + 1
  }
  if (srcType === "VNEDU_IMPORT") return eslBonus + 4
  if (cfgType === "VNEDU") return eslBonus + 3
  if (cfgType === "INTERNAL") return eslBonus + 2
  return eslBonus + 1
}

export interface LoadedBelowStandardContext {
  academicYearId: string
  academicYearName: string
  campusId: string
  level: LevelFilterCode
  grade: string
  classId: string
  evaluationPeriod: KpiPeriodCode
  wave: KpiWaveCode
  kpiTarget: number
  availableFilters: BelowStandardKpiPayload["availableFilters"]
  records: StudentCoreRecordInput[]
  forbiddenCampus: boolean
}

export async function loadBelowStandardContext(
  input: BelowStandardKpiFilterInput,
  scope: CampusQualityAccessScope
): Promise<LoadedBelowStandardContext> {
  const evaluationPeriod = normalizePeriodParam(input.evaluationPeriod)
  const wave = normalizeWaveParam(input.wave)
  const level = normalizeLevelFilter(input.level)
  const grade = String(input.grade || "ALL").trim() || "ALL"
  const classId = String(input.classId || "ALL").trim() || "ALL"
  const kpiTarget =
    input.kpiTarget !== undefined && !Number.isNaN(Number(input.kpiTarget))
      ? Math.max(10, Math.min(100, Number(input.kpiTarget)))
      : 70

  const [allAcademicYears, allCampuses, allSubjects] = await Promise.all([
    prisma.academicYear.findMany({
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: { id: true, name: true, status: true },
    }),
    prisma.campus.findMany({
      where: { status: "ACTIVE" },
      orderBy: { campusCode: "asc" },
      select: { id: true, campusCode: true, campusName: true },
    }),
    prisma.subject.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, subjectCode: true, subjectName: true },
    }),
  ])

  const activeYear =
    allAcademicYears.find((y) => y.id === input.academicYearId) ||
    allAcademicYears.find((y) => y.status === "ACTIVE") ||
    allAcademicYears[0]

  const academicYearId = activeYear?.id || ""
  const academicYearName = activeYear?.name || "Chưa thiết lập năm học"

  const effectiveCampus = resolveEffectiveCampusIds(
    input.campusId || scope.defaultCampusId,
    scope
  )

  const visibleCampuses =
    scope.isCampusRestricted && scope.allowedCampusIds.length > 0
      ? allCampuses.filter((c) => scope.allowedCampusIds.includes(c.id))
      : allCampuses

  if (effectiveCampus.forbidden || !academicYearId) {
    return {
      academicYearId,
      academicYearName,
      campusId: effectiveCampus.campusIdParam,
      level,
      grade,
      classId,
      evaluationPeriod,
      wave,
      kpiTarget,
      availableFilters: {
        academicYears: allAcademicYears,
        campuses: visibleCampuses,
        grades: [],
        classes: [],
      },
      records: [],
      forbiddenCampus: effectiveCampus.forbidden,
    }
  }

  // Collect all candidate core subjects (MATH, LIT, ENG + ESL for CS3)
  const subjectInfoMap = new Map<string, { subjectCode: string; subjectName: string }>()
  const coreSubjectIds: string[] = []
  for (const s of allSubjects) {
    if (
      classifyCoreSubject(s.subjectName, s.subjectCode) !== null ||
      isEslSubject(s.subjectName, s.subjectCode)
    ) {
      subjectInfoMap.set(s.id, { subjectCode: s.subjectCode, subjectName: s.subjectName })
      coreSubjectIds.push(s.id)
    }
  }

  // Fetch all K-12 active classes in the academic year within allowed campuses
  const rawClasses = await prisma.class.findMany({
    where: {
      academicYearId,
      status: "ACTIVE",
      ...(effectiveCampus.allowedCampusFilter
        ? { campusId: { in: effectiveCampus.allowedCampusFilter } }
        : {}),
    },
    include: {
      campus: { select: { id: true, campusCode: true, campusName: true } },
    },
    orderBy: [{ grade: "asc" }, { className: "asc" }],
  })

  const k12Classes = rawClasses
    .filter((c) => isK12Class({ level: c.level, grade: c.grade, className: c.className }))
    .map((c) => {
      const resolvedLevel = resolveEducationLevel(c.level, c.grade, c.className) as EducationLevelCode
      const gNum = extractGradeNumber(c.grade || c.className) || 1
      return {
        id: c.id,
        classCode: c.classCode,
        className: c.className,
        grade: `Khối ${gNum}`,
        gradeNumber: gNum,
        level: resolvedLevel,
        campusId: c.campusId,
        campusCode: c.campus?.campusCode || "CS",
        campusName: c.campus?.campusName || "Chưa rõ cơ sở",
        homeroomTeacherId: c.homeroomTeacherId,
      }
    })

  // Build available grades & classes for filter dropdowns (before grade/class filter)
  const levelFilteredClasses = k12Classes.filter((c) =>
    level === "ALL" ? true : c.level === level
  )
  const gradeMap = new Map<number, { value: string; label: string; level: EducationLevelCode }>()
  for (const c of levelFilteredClasses) {
    if (!gradeMap.has(c.gradeNumber)) {
      gradeMap.set(c.gradeNumber, {
        value: String(c.gradeNumber),
        label: `Khối ${c.gradeNumber}`,
        level: c.level,
      })
    }
  }
  const availableGrades = Array.from(gradeMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v)

  const gradeFilterNum = grade !== "ALL" ? extractGradeNumber(grade) : null
  const scopedClasses = levelFilteredClasses.filter((c) => {
    if (gradeFilterNum !== null && c.gradeNumber !== gradeFilterNum) return false
    if (classId !== "ALL" && c.id !== classId) return false
    return true
  })

  const scopedClassIds = scopedClasses.map((c) => c.id)
  if (scopedClassIds.length === 0 || coreSubjectIds.length === 0) {
    return {
      academicYearId,
      academicYearName,
      campusId: effectiveCampus.campusIdParam,
      level,
      grade,
      classId,
      evaluationPeriod,
      wave,
      kpiTarget,
      availableFilters: {
        academicYears: allAcademicYears,
        campuses: visibleCampuses,
        grades: availableGrades,
        classes: levelFilteredClasses.map((c) => ({
          id: c.id,
          classCode: c.classCode,
          className: c.className,
          grade: c.grade,
          level: c.level,
          campusId: c.campusId,
          campusCode: c.campusCode,
        })),
      },
      records: [],
      forbiddenCampus: false,
    }
  }

  const homeroomIds = Array.from(
    new Set(scopedClasses.map((c) => c.homeroomTeacherId).filter(Boolean) as string[])
  )

  const [students, gradeEntries, gradeConfigs, teachingAssignments, homeroomTeachers] =
    await Promise.all([
      prisma.student.findMany({
        where: {
          academicYearId,
          status: "ACTIVE",
          classId: { in: scopedClassIds },
        },
        select: {
          id: true,
          studentCode: true,
          studentName: true,
          classId: true,
        },
      }),
      prisma.subjectGradeEntry.findMany({
        where: {
          academicYearId,
          classId: { in: scopedClassIds },
          subjectId: { in: coreSubjectIds },
        },
        select: {
          studentId: true,
          subjectId: true,
          classId: true,
          evaluationPeriod: true,
          configType: true,
          sourceType: true,
          componentScores: true,
          compositeScore: true,
          ratingValue: true,
          remark: true,
          updatedAt: true,
        },
      }),
      prisma.subjectGradeConfig.findMany({
        where: {
          academicYearId,
          isActive: true,
        },
        select: {
          subjectId: true,
          grade: true,
          evaluationPeriod: true,
          configType: true,
          columnsJson: true,
          columnNames: true,
          columnTypes: true,
          columnMaxScores: true,
          roundingRule: true,
          hasCompositeColumn: true,
        },
      }),
      prisma.teachingAssignment.findMany({
        where: {
          academicYearId,
          classId: { in: scopedClassIds },
          subjectId: { in: coreSubjectIds },
        },
        include: {
          teacher: { select: { teacherName: true } },
        },
      }),
      homeroomIds.length > 0
        ? prisma.teacher.findMany({
            where: { id: { in: homeroomIds } },
            select: { id: true, teacherName: true },
          })
        : Promise.resolve([]),
    ])

  const classMap = new Map(scopedClasses.map((c) => [c.id, c]))
  const homeroomMap = new Map(homeroomTeachers.map((t) => [t.id, t.teacherName]))

  // Map classId -> { MATH?: teacherName, LIT?: teacherName, ENG?: teacherName }
  const classSubjectTeacherMap = new Map<string, Partial<Record<CoreSubjectKey, string>>>()
  for (const ta of teachingAssignments) {
    const cls = classMap.get(ta.classId)
    const subInfo = subjectInfoMap.get(ta.subjectId)
    if (!cls || !subInfo) continue
    const coreKey = classifyCoreSubjectForCampus(
      subInfo.subjectName,
      subInfo.subjectCode,
      cls.campusCode,
      cls.campusName
    )
    if (!coreKey) continue
    const tName = ta.teacher?.teacherName
    if (!tName) continue
    const existing = classSubjectTeacherMap.get(ta.classId) || {}
    if (!existing[coreKey]) {
      existing[coreKey] = tName
      classSubjectTeacherMap.set(ta.classId, existing)
    }
  }

  // Index grade configs for fast lookup
  const configLookup = new Map<string, any>()
  for (const cfg of gradeConfigs) {
    const normPeriod = normalizeKpiPeriodCode(cfg.evaluationPeriod) || cfg.evaluationPeriod
    const gNum = extractGradeNumber(cfg.grade)
    const keys = [
      `${cfg.subjectId || "ALL"}_${gNum ?? "ALL"}_${normPeriod}_${cfg.configType}`,
      `${cfg.subjectId || "ALL"}_ALL_${normPeriod}_${cfg.configType}`,
      `${cfg.subjectId || "ALL"}_${gNum ?? "ALL"}_ALL_${cfg.configType}`,
    ]
    for (const k of keys) {
      if (!configLookup.has(k)) configLookup.set(k, cfg)
    }
  }

  // Best valid score per studentId::coreSubjectKey::periodCode
  const bestScoreMap = new Map<
    string,
    { score: number; priority: number; updatedAtMs: number }
  >()

  for (const entry of gradeEntries) {
    const cls = classMap.get(entry.classId)
    const subInfo = subjectInfoMap.get(entry.subjectId)
    if (!cls || !subInfo) continue
    const coreKey = classifyCoreSubjectForCampus(
      subInfo.subjectName,
      subInfo.subjectCode,
      cls.campusCode,
      cls.campusName
    )
    if (!coreKey) continue
    const periodCode = normalizeKpiPeriodCode(entry.evaluationPeriod)
    if (!periodCode) continue

    const cfgType = entry.configType || "VNEDU"
    const cfg =
      configLookup.get(`${entry.subjectId}_${cls.gradeNumber}_${periodCode}_${cfgType}`) ||
      configLookup.get(`${entry.subjectId}_ALL_${periodCode}_${cfgType}`) ||
      configLookup.get(`${entry.subjectId}_${cls.gradeNumber}_ALL_${cfgType}`) ||
      undefined

    const isCs3 = isCampus3(cls.campusCode, cls.campusName)
    const isEsl = isEslSubject(subInfo.subjectName, subInfo.subjectCode)

    let officialScore: number | null = null

    if (isEsl) {
      // Môn ESL: ưu tiên compositeScore (đã tổng hợp các kỹ năng), quy đổi tự động thang 100 -> thang 10
      const compNorm = normalizeScoreTo10Scale(entry.compositeScore, {
        isEsl: true,
        maxScoreHint: 100,
      })
      if (compNorm !== null) {
        officialScore = compNorm
      } else {
        const extracted = extractScoreFromGradeEntry(entry, periodCode, "OFFICIAL", cfg)
        officialScore = normalizeScoreTo10Scale(extracted.rawScoreVal, {
          isEsl: true,
          maxScoreHint: extracted.maxScore || 100,
        })
      }
    } else {
      const extracted = extractScoreFromGradeEntry(entry, periodCode, "OFFICIAL", cfg)
      const parsed = parseRawStudentTestStatus({
        rawScoreVal: extracted.rawScoreVal,
        remarkText: entry.remark,
        ratingText: entry.ratingValue,
        roundingRule: extracted.roundingRule as any,
        maxScore: extracted.maxScore,
      })
      if (parsed.statusInTest === "VALID_SCORE" && parsed.officialScore !== null) {
        officialScore = parsed.officialScore
      }
    }

    if (officialScore === null) {
      continue
    }

    const key = `${entry.studentId}::${coreKey}::${periodCode}`
    const prio = entryPriority(entry, periodCode, { isCs3, isEsl })
    const updatedMs = entry.updatedAt ? new Date(entry.updatedAt).getTime() : 0
    const prev = bestScoreMap.get(key)
    if (!prev || prio > prev.priority || (prio === prev.priority && updatedMs >= prev.updatedAtMs)) {
      bestScoreMap.set(key, {
        score: officialScore,
        priority: prio,
        updatedAtMs: updatedMs,
      })
    }
  }

  const getScore = (studentId: string, sKey: CoreSubjectKey, p: KpiPeriodCode): number | null => {
    const found = bestScoreMap.get(`${studentId}::${sKey}::${p}`)
    return found ? found.score : null
  }

  const records: StudentCoreRecordInput[] = []
  for (const st of students) {
    const cls = classMap.get(st.classId)
    if (!cls) continue
    records.push({
      studentId: st.id,
      studentCode: st.studentCode,
      studentName: st.studentName,
      classId: cls.id,
      classCode: cls.classCode,
      className: cls.className,
      grade: cls.grade,
      gradeNumber: cls.gradeNumber,
      level: cls.level,
      campusId: cls.campusId,
      campusCode: cls.campusCode,
      campusName: cls.campusName,
      homeroomTeacherName: cls.homeroomTeacherId
        ? homeroomMap.get(cls.homeroomTeacherId) || null
        : null,
      subjectTeachers: classSubjectTeacherMap.get(cls.id) || {},
      scores: {
        MATH: {
          KSĐN: getScore(st.id, "MATH", "KSĐN"),
          GK1: getScore(st.id, "MATH", "GK1"),
          CK1: getScore(st.id, "MATH", "CK1"),
          GK2: getScore(st.id, "MATH", "GK2"),
          CK2: getScore(st.id, "MATH", "CK2"),
        },
        LIT: {
          KSĐN: getScore(st.id, "LIT", "KSĐN"),
          GK1: getScore(st.id, "LIT", "GK1"),
          CK1: getScore(st.id, "LIT", "CK1"),
          GK2: getScore(st.id, "LIT", "GK2"),
          CK2: getScore(st.id, "LIT", "CK2"),
        },
        ENG: {
          KSĐN: getScore(st.id, "ENG", "KSĐN"),
          GK1: getScore(st.id, "ENG", "GK1"),
          CK1: getScore(st.id, "ENG", "CK1"),
          GK2: getScore(st.id, "ENG", "GK2"),
          CK2: getScore(st.id, "ENG", "CK2"),
        },
      },
    })
  }

  return {
    academicYearId,
    academicYearName,
    campusId: effectiveCampus.campusIdParam,
    level,
    grade,
    classId,
    evaluationPeriod,
    wave,
    kpiTarget,
    availableFilters: {
      academicYears: allAcademicYears,
      campuses: visibleCampuses,
      grades: availableGrades,
      classes: levelFilteredClasses.map((c) => ({
        id: c.id,
        classCode: c.classCode,
        className: c.className,
        grade: c.grade,
        level: c.level,
        campusId: c.campusId,
        campusCode: c.campusCode,
      })),
    },
    records,
    forbiddenCampus: false,
  }
}

export async function getBelowStandardKpiSummary(
  input: BelowStandardKpiFilterInput,
  scope: CampusQualityAccessScope
): Promise<{ payload: BelowStandardKpiPayload; forbiddenCampus: boolean }> {
  const ctx = await loadBelowStandardContext(input, scope)
  const computed = buildBelowStandardAnalytics({
    records: ctx.records,
    selectedPeriod: ctx.evaluationPeriod,
    selectedWave: ctx.wave,
  })

  return {
    forbiddenCampus: ctx.forbiddenCampus,
    payload: {
      filters: {
        academicYearId: ctx.academicYearId,
        academicYearName: ctx.academicYearName,
        campusId: ctx.campusId,
        level: ctx.level,
        grade: ctx.grade,
        classId: ctx.classId,
        evaluationPeriod: ctx.evaluationPeriod,
        wave: ctx.wave,
        kpiTarget: ctx.kpiTarget,
      },
      availableFilters: ctx.availableFilters,
      scope: {
        roleTier: scope.roleTier,
        roleDisplayLabel: scope.roleDisplayLabel,
        isCampusRestricted: scope.isCampusRestricted,
        canExportExcel: scope.canExportExcel,
      },
      computedAt: new Date().toISOString(),
      ...computed,
    },
  }
}

export async function getBelowStandardDrilldown(
  input: BelowStandardKpiFilterInput,
  scope: CampusQualityAccessScope,
  options: {
    subjectKey?: CoreSubjectKey | "ALL"
    mode: "BELOW_PERIOD" | "WAVE_COHORT" | "WAVE_IMPROVED" | "WAVE_STILL_BELOW"
    targetCampusId?: string
    targetGradeNumber?: number
    targetClassId?: string
  }
): Promise<{ items: StudentDrilldownItem[]; forbiddenCampus: boolean }> {
  const ctx = await loadBelowStandardContext(input, scope)
  if (ctx.forbiddenCampus) {
    return { items: [], forbiddenCampus: true }
  }

  const items = buildStudentDrilldownList({
    records: ctx.records,
    selectedPeriod: ctx.evaluationPeriod,
    selectedWave: ctx.wave,
    subjectKey: options.subjectKey || "ALL",
    mode: options.mode,
    campusId: options.targetCampusId,
    gradeNumber: options.targetGradeNumber,
    classId: options.targetClassId,
  })

  return { items, forbiddenCampus: false }
}
