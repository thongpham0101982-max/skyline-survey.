import {
  extractScoreFromGradeEntry,
  parseRawStudentTestStatus,
} from "@/lib/ktdbcl/thkqPeriodicReportEngine"
import { normalizeGradeColumnDefs } from "@/lib/grading/vnedu-config-types"
import type {
  BaselineMatchStatus,
  CampusDrilldownNode,
  ClassDrilldownNode,
  ModeStat,
  QualityMetricsSummary,
  ScoreBucketDefinition,
  ScoreBucketId,
  ScoreBucketStat,
  StudentScoreRecord,
  SubjectGradeGroupReport,
  TeacherQualityRow,
} from "./types"

export const UNASSIGNED_TEACHER_ID = "__UNASSIGNED__"
export const UNASSIGNED_TEACHER_NAME = "Chưa xác định GV phụ trách"

/**
 * 8 khoảng điểm độc lập cho phổ điểm kiểm tra định kỳ:
 * 0 | 0 < điểm < 2 | 2 ≤ điểm < 4 | 4 ≤ điểm < 5 | 5 ≤ điểm < 7 | 7 ≤ điểm < 8 | 8 ≤ điểm < 10 | 10
 */
export const SCORE_BUCKETS: ScoreBucketDefinition[] = [
  {
    id: "EXACT_0",
    label: "0",
    shortLabel: "0",
    isBelowFive: true,
    isSevenOrAbove: false,
    isTen: false,
  },
  {
    id: "GT0_LT2",
    label: "0 < điểm < 2",
    shortLabel: "(0; 2)",
    isBelowFive: true,
    isSevenOrAbove: false,
    isTen: false,
  },
  {
    id: "GE2_LT4",
    label: "2 ≤ điểm < 4",
    shortLabel: "[2; 4)",
    isBelowFive: true,
    isSevenOrAbove: false,
    isTen: false,
  },
  {
    id: "GE4_LT5",
    label: "4 ≤ điểm < 5",
    shortLabel: "[4; 5)",
    isBelowFive: true,
    isSevenOrAbove: false,
    isTen: false,
  },
  {
    id: "GE5_LT7",
    label: "5 ≤ điểm < 7",
    shortLabel: "[5; 7)",
    isBelowFive: false,
    isSevenOrAbove: false,
    isTen: false,
  },
  {
    id: "GE7_LT8",
    label: "7 ≤ điểm < 8",
    shortLabel: "[7; 8)",
    isBelowFive: false,
    isSevenOrAbove: true,
    isTen: false,
  },
  {
    id: "GE8_LT10",
    label: "8 ≤ điểm < 10",
    shortLabel: "[8; 10)",
    isBelowFive: false,
    isSevenOrAbove: true,
    isTen: false,
  },
  {
    id: "EXACT_10",
    label: "10",
    shortLabel: "10",
    isBelowFive: false,
    isSevenOrAbove: true,
    isTen: true,
  },
]

const EPS = 1e-9

export function classifyScoreBucket(score: number): ScoreBucketId {
  if (Math.abs(score) <= EPS) return "EXACT_0"
  if (score > 0 && score < 2 - EPS) return "GT0_LT2"
  if (score >= 2 - EPS && score < 4 - EPS) return "GE2_LT4"
  if (score >= 4 - EPS && score < 5 - EPS) return "GE4_LT5"
  if (score >= 5 - EPS && score < 7 - EPS) return "GE5_LT7"
  if (score >= 7 - EPS && score < 8 - EPS) return "GE7_LT8"
  if (score >= 8 - EPS && score < 10 - EPS) return "GE8_LT10"
  return "EXACT_10"
}

export function formatDecimalVi(value: number | null, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const factor = Math.pow(10, decimals)
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor
  return rounded.toFixed(decimals).replace(".", ",")
}

export function formatScoreVi(value: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  const str = Number.isInteger(rounded) ? String(rounded) : String(rounded)
  return str.replace(".", ",")
}

/**
 * Formats percentage with Vietnamese comma decimal, trimming unnecessary trailing ",0"
 * Examples: 62.5 -> "62,5%", 33.333 -> "33,3%", 30 -> "30%", 0 -> "0%", null -> "—"
 */
export function formatPercentVi(value: number | null, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  if (Math.abs(value) <= EPS) return "0%"
  const factor = Math.pow(10, decimals)
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor
  if (Math.abs(rounded - Math.round(rounded)) <= EPS) {
    return `${Math.round(rounded)}%`
  }
  return `${rounded.toFixed(decimals).replace(".", ",")}%`
}

export function formatProgressDisplay(improvedCount: number, pairedCount: number): string {
  if (!pairedCount || pairedCount <= 0) return "—"
  if (!improvedCount || improvedCount <= 0) return `0% (0/${pairedCount} HS)`
  const rate = (improvedCount / pairedCount) * 100
  return `${formatPercentVi(rate, 1)} (${improvedCount}/${pairedCount} HS)`
}

/**
 * Computes population standard deviation (STDEV.P):
 * σ = √[Σ(xᵢ − μ)² / N]
 * μ is strictly internal and never surfaced as an average score indicator.
 */
export function computePopulationStdDev(values: number[]): number | null {
  const n = values.length
  if (n === 0) return null
  const meanInternal = values.reduce((acc, v) => acc + v, 0) / n
  const variance = values.reduce((acc, v) => acc + Math.pow(v - meanInternal, 2), 0) / n
  const sd = Math.sqrt(variance)
  return Math.round((sd + Number.EPSILON) * 100) / 100
}

export function computeMedian(values: number[]): number | null {
  const n = values.length
  if (n === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(n / 2)
  const raw = n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return Math.round((raw + Number.EPSILON) * 100) / 100
}

export function computeMode(values: number[]): ModeStat | null {
  if (values.length === 0) return null
  const freq = new Map<number, number>()
  for (const v of values) {
    const normalized = Math.round((v + Number.EPSILON) * 100) / 100
    freq.set(normalized, (freq.get(normalized) || 0) + 1)
  }
  let maxCount = 0
  for (const c of freq.values()) {
    if (c > maxCount) maxCount = c
  }
  const modes = Array.from(freq.entries())
    .filter(([, c]) => c === maxCount)
    .map(([score]) => score)
    .sort((a, b) => a - b)

  const displayScores = modes.map((s) => formatScoreVi(s)).join(", ")
  return {
    scores: modes,
    count: maxCount,
    display: `${displayScores} (${maxCount} HS)`,
  }
}

export function getSemesterForPeriod(evaluationPeriod: string): 1 | 2 {
  const p = String(evaluationPeriod || "").toUpperCase().trim()
  if (p === "GK2" || p === "CK2" || p === "HK2") return 2
  return 1
}

export function getEvaluationPeriodLabel(code: string): string {
  const p = String(code || "").toUpperCase().trim()
  switch (p) {
    case "GK1":
      return "Giữa học kỳ I (GK1)"
    case "CK1":
      return "Cuối học kỳ I (CK1)"
    case "GK2":
      return "Giữa học kỳ II (GK2)"
    case "CK2":
      return "Cuối học kỳ II (CK2)"
    case "HK1":
      return "Học kỳ I (HK1)"
    case "HK2":
      return "Học kỳ II (HK2)"
    case "KSĐN":
    case "KSDN":
      return "Khảo sát đầu năm (KSĐN)"
    default:
      return code
  }
}

export interface RawGradeEntryCandidate {
  id?: string
  studentId: string
  subjectId: string
  classId: string
  academicYearId: string
  evaluationPeriod: string
  configType?: string | null
  sourceType?: string | null
  teacherId?: string | null
  componentScores?: string | Record<string, unknown> | null
  compositeScore?: number | null
  ratingValue?: string | null
  remark?: string | null
  updatedAt?: Date | string | null
}

/**
 * Resolves 1 official score for a student-subject-period from multiple SubjectGradeEntry candidates.
 * Priority aligns with SSM official recognition rules:
 * 1) Valid makeup score (kt_bu / makeup / diem_bu)
 * 2) Direct period match (e.g. GK1 > HK1, CK1 > HK1)
 * 3) Official source (VNEDU_IMPORT / VNEDU > INTERNAL) for periodic exams
 * 4) Most recently updated entry (updatedAt DESC)
 */
export function resolveOfficialScoreFromEntries(params: {
  entries: RawGradeEntryCandidate[]
  targetPeriod: string
  configsByKey?: Map<string, unknown>
  gradeNumber?: number | null
  configuredKsdnPeriod?: string | null
}): {
  score: number | null
  selectedEntry: RawGradeEntryCandidate | null
  isValid: boolean
} {
  const { entries, targetPeriod, configsByKey, gradeNumber, configuredKsdnPeriod } = params
  if (!entries || entries.length === 0) {
    return { score: null, selectedEntry: null, isValid: false }
  }

  const periodUpper = String(targetPeriod || "").toUpperCase().trim()
  const isKsdnTarget =
    periodUpper === "KSĐN" || periodUpper === "KSDN" || periodUpper === "ĐẦU NĂM"

  const candidateEntries = entries.filter((e) => {
    const ep = String(e.evaluationPeriod || "").toUpperCase().trim()
    if (isKsdnTarget) {
      if (configuredKsdnPeriod) {
        return ep === String(configuredKsdnPeriod).toUpperCase().trim()
      }
      return (
        ep === "KSĐN" ||
        ep === "KSDN" ||
        ep === "ĐẦU NĂM" ||
        ep.startsWith("KSĐN") ||
        ep.startsWith("KSDN")
      )
    }
    if (periodUpper === "GK1") return ep === "GK1" || ep === "HK1"
    if (periodUpper === "CK1") return ep === "CK1" || ep === "HK1"
    if (periodUpper === "GK2") return ep === "GK2" || ep === "HK2"
    if (periodUpper === "CK2") return ep === "CK2" || ep === "HK2"
    return ep === periodUpper
  })

  if (candidateEntries.length === 0) {
    return { score: null, selectedEntry: null, isValid: false }
  }

  const scored: Array<{
    score: number
    entry: RawGradeEntryCandidate
    isMakeup: boolean
    isDirectPeriod: boolean
    isVnedu: boolean
    updatedAtMs: number
  }> = []

  for (const entry of candidateEntries) {
    const ep = String(entry.evaluationPeriod || "").toUpperCase().trim()
    const isDirectPeriod = isKsdnTarget
      ? ep === "KSĐN" || ep === "KSDN" || (configuredKsdnPeriod ? ep === configuredKsdnPeriod.toUpperCase() : false)
      : ep === periodUpper

    const cfgKey = `${entry.subjectId}_${gradeNumber ?? "ALL"}_${ep}_${entry.configType || "VNEDU"}`
    const fallbackCfgKey = `${entry.subjectId}_${gradeNumber ?? "ALL"}_${periodUpper}_${entry.configType || "VNEDU"}`
    const wildcardCfgKey = `${entry.subjectId}_ALL_${ep}_${entry.configType || "VNEDU"}`
    const config =
      configsByKey?.get(cfgKey) ||
      configsByKey?.get(fallbackCfgKey) ||
      configsByKey?.get(wildcardCfgKey) ||
      null

    // If falling back from HK1/HK2 for CK1/CK2, ensure explicit CK column exists
    if (!isDirectPeriod && (periodUpper === "CK1" || periodUpper === "CK2")) {
      let comp: Record<string, unknown> = {}
      try {
        comp =
          typeof entry.componentScores === "string"
            ? JSON.parse(entry.componentScores)
            : entry.componentScores || {}
      } catch {
        comp = {}
      }
      const colDefs = config ? normalizeGradeColumnDefs(config) : []
      const ckDef = colDefs.find(
        (d) =>
          d.group === "CK" ||
          d.key === "ck" ||
          d.label.toUpperCase().includes("CK") ||
          d.label.toUpperCase().includes("ĐĐGCK")
      )
      const hasExplicitCk =
        (comp.ck !== undefined && String(comp.ck).trim() !== "") ||
        (ckDef && comp[ckDef.key] !== undefined && String(comp[ckDef.key]).trim() !== "") ||
        (comp.kt_bu !== undefined && String(comp.kt_bu).trim() !== "") ||
        (comp.makeup !== undefined && String(comp.makeup).trim() !== "")
      if (!hasExplicitCk) continue
    }

    const extracted = extractScoreFromGradeEntry(entry, periodUpper, "OFFICIAL", config)
    const parsed = parseRawStudentTestStatus({
      rawScoreVal: extracted.rawScoreVal,
      remarkText: entry.remark,
      ratingText: entry.ratingValue,
      roundingRule: extracted.roundingRule,
      maxScore: extracted.maxScore,
    })

    if (parsed.statusInTest === "VALID_SCORE" && parsed.officialScore !== null) {
      const isMakeup = extracted.columnLabel === "Điểm KT bù"
      const isVnedu =
        String(entry.sourceType || "").toUpperCase().includes("VNEDU") ||
        String(entry.configType || "").toUpperCase() === "VNEDU"
      const updatedAtMs = entry.updatedAt ? new Date(entry.updatedAt).getTime() : 0

      scored.push({
        score: parsed.officialScore,
        entry,
        isMakeup,
        isDirectPeriod,
        isVnedu,
        updatedAtMs,
      })
    }
  }

  if (scored.length === 0) {
    return { score: null, selectedEntry: null, isValid: false }
  }

  scored.sort((a, b) => {
    if (a.isMakeup !== b.isMakeup) return a.isMakeup ? -1 : 1
    if (a.isDirectPeriod !== b.isDirectPeriod) return a.isDirectPeriod ? -1 : 1
    if (!isKsdnTarget && a.isVnedu !== b.isVnedu) return a.isVnedu ? -1 : 1
    return b.updatedAtMs - a.updatedAtMs
  })

  return {
    score: scored[0].score,
    selectedEntry: scored[0].entry,
    isValid: true,
  }
}

export interface TeachingAssignmentCandidate {
  id: string
  teacherId: string
  teacherCode: string
  teacherName: string
  classId: string
  subjectId: string
  semester: number
  isPrimaryTeacher?: boolean
  mainSubjectId?: string | null
  departmentIds: string[]
}

/**
 * Resolves the effective teacher for a (classId, subjectId) at the given evaluation period's semester.
 * - Matches semester (1 for GK1/CK1/HK1, 2 for GK2/CK2/HK2) to reflect mid-year teacher changes.
 * - When co-teaching exists (multiple assignments for same class-subject-semester):
 *   1) Prefer explicitly flagged primary teacher (`isPrimaryTeacher`)
 *   2) Else prefer `entryTeacherId` if it matches one of the assigned teachers
 *   3) Else prefer teacher whose `mainSubjectId === subjectId`
 *   4) Else deterministic sort by assignment `id`
 * - If no teacher is resolved, returns UNASSIGNED_TEACHER_ID ("Chưa xác định GV phụ trách").
 */
export function resolveEffectiveTeacherForClassSubject(params: {
  assignments: TeachingAssignmentCandidate[]
  classId: string
  subjectId: string
  semester: 1 | 2
  entryTeacherId?: string | null
}): {
  teacherId: string
  teacherCode: string
  teacherName: string
  departmentIds: string[]
  isCoTeaching: boolean
  isUnassigned: boolean
} {
  const { assignments, classId, subjectId, semester, entryTeacherId } = params

  const exactSemesterMatches = assignments.filter(
    (a) => a.classId === classId && a.subjectId === subjectId && a.semester === semester
  )

  if (exactSemesterMatches.length === 0) {
    return {
      teacherId: UNASSIGNED_TEACHER_ID,
      teacherCode: "",
      teacherName: UNASSIGNED_TEACHER_NAME,
      departmentIds: [],
      isCoTeaching: false,
      isUnassigned: true,
    }
  }

  const isCoTeaching = exactSemesterMatches.length > 1
  const sorted = [...exactSemesterMatches].sort((a, b) => {
    const aPrimary = a.isPrimaryTeacher ? 1 : 0
    const bPrimary = b.isPrimaryTeacher ? 1 : 0
    if (aPrimary !== bPrimary) return bPrimary - aPrimary

    const aEntryMatch = entryTeacherId && a.teacherId === entryTeacherId ? 1 : 0
    const bEntryMatch = entryTeacherId && b.teacherId === entryTeacherId ? 1 : 0
    if (aEntryMatch !== bEntryMatch) return bEntryMatch - aEntryMatch

    const aMainSub = a.mainSubjectId === subjectId ? 1 : 0
    const bMainSub = b.mainSubjectId === subjectId ? 1 : 0
    if (aMainSub !== bMainSub) return bMainSub - aMainSub

    return a.id.localeCompare(b.id)
  })

  const chosen = sorted[0]
  return {
    teacherId: chosen.teacherId,
    teacherCode: chosen.teacherCode,
    teacherName: chosen.teacherName,
    departmentIds: chosen.departmentIds,
    isCoTeaching,
    isUnassigned: false,
  }
}

/**
 * Aggregates quality metrics from a list of student score records.
 * Deduplicates strictly by `studentId` within the provided scope (e.g. a single Subject-Grade group).
 * NOTE: Does NOT compute or return any Average Score or Average Score Delta.
 */
export function aggregateQualityMetrics(
  records: StudentScoreRecord[],
  options?: { deduplicateByStudentAndSubject?: boolean }
): QualityMetricsSummary {
  const dedupMap = new Map<string, StudentScoreRecord>()
  for (const r of records) {
    const key = options?.deduplicateByStudentAndSubject
      ? `${r.studentId}::${r.subjectId}`
      : r.studentId
    if (!dedupMap.has(key)) {
      dedupMap.set(key, r)
    }
  }
  const uniqueRecords = Array.from(dedupMap.values())

  const validCount = uniqueRecords.length
  const classSet = new Set<string>()
  const teacherSet = new Set<string>()
  const currentScores: number[] = []
  const pairedBaselineScores: number[] = []
  const pairedCurrentScores: number[] = []
  const bucketCounts = new Map<ScoreBucketId, number>()
  for (const b of SCORE_BUCKETS) bucketCounts.set(b.id, 0)

  let belowFiveCount = 0
  let sevenOrAboveCount = 0
  let scoreTenCount = 0
  let improvedCount = 0

  for (const rec of uniqueRecords) {
    classSet.add(rec.classId)
    if (rec.teacherId && rec.teacherId !== UNASSIGNED_TEACHER_ID) {
      teacherSet.add(rec.teacherId)
    }
    const s = rec.currentScore
    currentScores.push(s)

    const bId = classifyScoreBucket(s)
    bucketCounts.set(bId, (bucketCounts.get(bId) || 0) + 1)

    // Thresholds applied directly on raw score before any display rounding
    if (s < 5) belowFiveCount++
    if (s >= 7) sevenOrAboveCount++
    if (Math.abs(s - 10) <= EPS) scoreTenCount++

    if (rec.baselineScore !== null && rec.baselineScore !== undefined && !Number.isNaN(rec.baselineScore)) {
      pairedBaselineScores.push(rec.baselineScore)
      pairedCurrentScores.push(s)
      if (s > rec.baselineScore + EPS) {
        improvedCount++
      }
    }
  }

  const pairedCount = pairedBaselineScores.length
  const missingPairCount = validCount - pairedCount

  const belowFiveRate = validCount > 0 ? (belowFiveCount / validCount) * 100 : null
  const sevenOrAboveRate = validCount > 0 ? (sevenOrAboveCount / validCount) * 100 : null
  const improvedRate = pairedCount > 0 ? (improvedCount / pairedCount) * 100 : null

  const median = computeMedian(currentScores)
  const mode = computeMode(currentScores)
  const stdDevBaseline = computePopulationStdDev(pairedBaselineScores)
  const stdDevCurrent = computePopulationStdDev(pairedCurrentScores)

  const buckets: ScoreBucketStat[] = SCORE_BUCKETS.map((def) => {
    const count = bucketCounts.get(def.id) || 0
    const percent = validCount > 0 ? (count / validCount) * 100 : null
    return {
      id: def.id,
      label: def.label,
      shortLabel: def.shortLabel,
      count,
      denominator: validCount,
      percent: percent !== null ? Math.round((percent + Number.EPSILON) * 100) / 100 : null,
      percentDisplay: formatPercentVi(percent, 1),
      isBelowFive: def.isBelowFive,
      isSevenOrAbove: def.isSevenOrAbove,
    }
  })

  return {
    validCount,
    classCount: classSet.size,
    teacherCount: teacherSet.size,
    median,
    medianDisplay: median !== null ? formatScoreVi(median) : "—",
    mode,
    belowFiveCount,
    belowFiveRate: belowFiveRate !== null ? Math.round((belowFiveRate + Number.EPSILON) * 100) / 100 : null,
    belowFiveDisplay: formatPercentVi(belowFiveRate, 1),
    sevenOrAboveCount,
    sevenOrAboveRate: sevenOrAboveRate !== null ? Math.round((sevenOrAboveRate + Number.EPSILON) * 100) / 100 : null,
    sevenOrAboveDisplay: formatPercentVi(sevenOrAboveRate, 1),
    scoreTenCount,
    pairedCount,
    missingPairCount,
    improvedCount,
    improvedRate: improvedRate !== null ? Math.round((improvedRate + Number.EPSILON) * 100) / 100 : null,
    improvedDisplay: formatProgressDisplay(improvedCount, pairedCount),
    stdDevBaseline,
    stdDevBaselineDisplay: stdDevBaseline !== null ? formatDecimalVi(stdDevBaseline, 2) : "—",
    stdDevCurrent,
    stdDevCurrentDisplay: stdDevCurrent !== null ? formatDecimalVi(stdDevCurrent, 2) : "—",
    buckets,
  }
}

function buildCampusHierarchy(records: StudentScoreRecord[]): CampusDrilldownNode[] {
  const byCampus = new Map<string, StudentScoreRecord[]>()
  for (const r of records) {
    const arr = byCampus.get(r.campusId) || []
    arr.push(r)
    byCampus.set(r.campusId, arr)
  }

  const campusNodes: CampusDrilldownNode[] = []
  for (const [campusId, campusRecs] of byCampus.entries()) {
    const first = campusRecs[0]
    const byClass = new Map<string, StudentScoreRecord[]>()
    for (const r of campusRecs) {
      const arr = byClass.get(r.classId) || []
      arr.push(r)
      byClass.set(r.classId, arr)
    }

    const classNodes: ClassDrilldownNode[] = []
    for (const [classId, clsRecs] of byClass.entries()) {
      const cFirst = clsRecs[0]
      const sortedStudents = [...clsRecs].sort((a, b) =>
        a.studentName.localeCompare(b.studentName, "vi")
      )
      classNodes.push({
        classId,
        className: cFirst.className,
        campusId,
        campusCode: first.campusCode,
        campusName: first.campusName,
        teacherId: cFirst.teacherId,
        teacherName: cFirst.teacherName,
        metrics: aggregateQualityMetrics(sortedStudents),
        students: sortedStudents,
      })
    }

    classNodes.sort((a, b) => a.className.localeCompare(b.className, "vi"))

    campusNodes.push({
      campusId,
      campusCode: first.campusCode,
      campusName: first.campusName,
      metrics: aggregateQualityMetrics(campusRecs),
      classes: classNodes,
    })
  }

  campusNodes.sort((a, b) => a.campusCode.localeCompare(b.campusCode, "vi"))
  return campusNodes
}

/**
 * Builds independent Subject - Grade group reports.
 * - `departmentTotal` is ALWAYS calculated from all records in the general-filter scope
 *   (unaffected by detail `teacherId` or `classId` filters).
 * - When `detailTeacherId` or `detailClassId` is active, `selectedComparison` holds the
 *   selected teacher/class distribution for side-by-side comparison against Toàn tổ.
 */
export function buildSubjectGradeGroupReports(params: {
  generalScopeRecords: StudentScoreRecord[]
  detailTeacherId?: string | null
  detailClassId?: string | null
  canDrilldownAllTeachers: boolean
  viewerTeacherId?: string | null
  viewerAllowedClassIds?: string[]
  isTeacherScoped: boolean
}): SubjectGradeGroupReport[] {
  const {
    generalScopeRecords,
    detailTeacherId,
    detailClassId,
    canDrilldownAllTeachers,
    viewerTeacherId,
    viewerAllowedClassIds = [],
    isTeacherScoped,
  } = params

  const allowedClassSet = new Set(viewerAllowedClassIds)
  const groupMap = new Map<string, StudentScoreRecord[]>()
  for (const rec of generalScopeRecords) {
    const key = `${rec.subjectId}::${rec.gradeNumber}`
    const arr = groupMap.get(key) || []
    arr.push(rec)
    groupMap.set(key, arr)
  }

  const groups: SubjectGradeGroupReport[] = []

  for (const [groupKey, groupRecords] of groupMap.entries()) {
    const first = groupRecords[0]
    const totalMetrics = aggregateQualityMetrics(groupRecords)
    const hasBaselineMilestone = totalMetrics.pairedCount > 0

    // Toàn tổ pinned row (always computed from full general-filter records)
    const deptCampuses = canDrilldownAllTeachers
      ? buildCampusHierarchy(groupRecords)
      : buildCampusHierarchy(
          groupRecords.filter(
            (r) =>
              (viewerTeacherId && r.teacherId === viewerTeacherId) ||
              allowedClassSet.has(r.classId)
          )
        )

    const departmentTotal: TeacherQualityRow = {
      rowType: "DEPARTMENT_TOTAL",
      teacherId: "__DEPARTMENT_TOTAL__",
      teacherCode: "",
      teacherName: "Toàn tổ",
      isUnassigned: false,
      classCount: totalMetrics.classCount,
      classNames: Array.from(new Set(groupRecords.map((r) => r.className))).sort((a, b) =>
        a.localeCompare(b, "vi")
      ),
      campusNames: Array.from(new Set(groupRecords.map((r) => r.campusCode))).sort((a, b) =>
        a.localeCompare(b, "vi")
      ),
      canDrilldown: canDrilldownAllTeachers,
      metrics: totalMetrics,
      campuses: deptCampuses,
    }

    // Apply detail filters for teacher table rows & selected comparison
    let detailRecords = groupRecords
    if (isTeacherScoped && !canDrilldownAllTeachers) {
      detailRecords = detailRecords.filter(
        (r) =>
          (viewerTeacherId && r.teacherId === viewerTeacherId) ||
          allowedClassSet.has(r.classId)
      )
    }
    if (detailTeacherId && detailTeacherId !== "ALL") {
      detailRecords = detailRecords.filter((r) => r.teacherId === detailTeacherId)
    }
    if (detailClassId && detailClassId !== "ALL") {
      detailRecords = detailRecords.filter((r) => r.classId === detailClassId)
    }

    // Group detail records by teacher
    const byTeacher = new Map<string, StudentScoreRecord[]>()
    for (const r of detailRecords) {
      const arr = byTeacher.get(r.teacherId) || []
      arr.push(r)
      byTeacher.set(r.teacherId, arr)
    }

    const teacherRows: TeacherQualityRow[] = []
    for (const [tId, tRecs] of byTeacher.entries()) {
      const tFirst = tRecs[0]
      const canDrill =
        canDrilldownAllTeachers ||
        (Boolean(viewerTeacherId) && tId === viewerTeacherId) ||
        tRecs.some((r) => allowedClassSet.has(r.classId))

      const tMetrics = aggregateQualityMetrics(tRecs)
      teacherRows.push({
        rowType: "TEACHER",
        teacherId: tId,
        teacherCode: tFirst.teacherCode,
        teacherName: tFirst.teacherName,
        isUnassigned: tId === UNASSIGNED_TEACHER_ID,
        classCount: tMetrics.classCount,
        classNames: Array.from(new Set(tRecs.map((r) => r.className))).sort((a, b) =>
          a.localeCompare(b, "vi")
        ),
        campusNames: Array.from(new Set(tRecs.map((r) => r.campusCode))).sort((a, b) =>
          a.localeCompare(b, "vi")
        ),
        canDrilldown: canDrill,
        metrics: tMetrics,
        campuses: canDrill ? buildCampusHierarchy(tRecs) : [],
      })
    }

    teacherRows.sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1
      return a.teacherName.localeCompare(b.teacherName, "vi")
    })

    // Build selected comparison if detail teacher or class filter is active
    let selectedComparison: SubjectGradeGroupReport["selectedComparison"] = null
    if ((detailTeacherId && detailTeacherId !== "ALL") || (detailClassId && detailClassId !== "ALL")) {
      const selMetrics = aggregateQualityMetrics(detailRecords)
      const labelParts: string[] = []
      if (detailTeacherId && detailTeacherId !== "ALL") {
        const tName =
          detailRecords[0]?.teacherName ||
          (detailTeacherId === UNASSIGNED_TEACHER_ID ? UNASSIGNED_TEACHER_NAME : "GV đã chọn")
        labelParts.push(tName)
      }
      if (detailClassId && detailClassId !== "ALL") {
        const cName = detailRecords[0]?.className || "Lớp đã chọn"
        labelParts.push(`Lớp ${cName}`)
      }
      selectedComparison = {
        label: labelParts.join(" · "),
        metrics: selMetrics,
      }
    }

    groups.push({
      groupKey,
      subjectId: first.subjectId,
      subjectCode: first.subjectCode,
      subjectName: first.subjectName,
      gradeNumber: first.gradeNumber,
      gradeLabel: first.gradeLabel,
      level: first.level,
      hasBaselineMilestone,
      baselineNotice: hasBaselineMilestone
        ? null
        : "Chưa có mốc điểm Khảo sát đầu năm (KSĐN) hợp lệ trong phạm vi này. Phổ điểm kỳ kiểm tra định kỳ vẫn được hiển thị đầy đủ.",
      departmentTotal,
      selectedComparison,
      teacherRows,
    })
  }

  groups.sort((a, b) => {
    if (a.subjectName !== b.subjectName) return a.subjectName.localeCompare(b.subjectName, "vi")
    return a.gradeNumber - b.gradeNumber
  })

  return groups
}

export function buildStudentScoreRecord(params: {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  campusId: string
  campusCode: string
  campusName: string
  level: "TIEU_HOC" | "THCS" | "THPT"
  gradeNumber: number
  gradeLabel: string
  subjectId: string
  subjectCode: string
  subjectName: string
  departmentId: string
  departmentName: string
  teacherId: string
  teacherCode: string
  teacherName: string
  currentScore: number
  baselineScore: number | null
  isCoTeaching?: boolean
}): StudentScoreRecord {
  const { currentScore, baselineScore } = params
  let baselineStatus: BaselineMatchStatus = "MISSING_BASELINE"
  let scoreDelta: number | null = null

  if (baselineScore !== null && baselineScore !== undefined && !Number.isNaN(baselineScore)) {
    scoreDelta = Math.round(((currentScore - baselineScore) + Number.EPSILON) * 100) / 100
    if (currentScore > baselineScore + EPS) {
      baselineStatus = "PAIRED_IMPROVED"
    } else if (Math.abs(currentScore - baselineScore) <= EPS) {
      baselineStatus = "PAIRED_EQUAL"
    } else {
      baselineStatus = "PAIRED_DECREASED"
    }
  }

  return {
    ...params,
    scoreDelta,
    baselineStatus,
    bucketId: classifyScoreBucket(currentScore),
  }
}
