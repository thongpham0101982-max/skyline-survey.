import { prisma } from "@/lib/db"
import { getDefaultAcademicYear } from "@/lib/academicYear"
import {
  getAdvisoryDeploymentConfig,
  normalizeDeployedGradesList,
  normalizeGradeToken
} from "@/lib/advisory/deployment-config"
import {
  evaluateStudentProgressOutcome,
  type ProgressOutcomeCode
} from "@/lib/advisory/progress-outcome"
import { ensureTriPartyTables } from "@/lib/advisory/triparty-sync"

export type PeriodicReportType =
  | "ALL_YEAR"
  | "MONTHLY"
  | "MID_HK1"
  | "END_HK1"
  | "MID_HK2"
  | "END_YEAR"
  | "CUSTOM"

export interface PeriodicReportQueryParams {
  academicYearId?: string
  campusId?: string
  grades?: string[]
  classId?: string
  term?: "ALL" | "HK1" | "HK2"
  periodType?: PeriodicReportType
  month?: number | null
  fromDate?: string | null
  toDate?: string | null
  allowedCampusIds?: string[] | null
  allowedClassIds?: string[] | null
}

export interface StudentRawInput {
  id: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  gradeNum: number
  gradeLabel: string
  campusId: string
  campusCode: string
  campusName: string
  homeroomTeacherName: string
  homeroomTeacherPhone?: string
}

export interface PeriodicReportClassRow {
  classId: string
  className: string
  gradeNum: number
  gradeLabel: string
  campusId: string
  campusCode: string
  campusName: string
  homeroomTeacherName: string
  totalStudents: number
  // Mục tiêu
  goalsSubmittedCount: number
  goalsUnsubmittedCount: number
  goalsSubmittedRate: number
  // Cảnh báo 360
  greenCount: number
  yellowCount: number
  redCount: number
  // Tư vấn 1:1
  consultedStudentsCount: number
  consultedStudentsRate: number
  consultationSessionsCount: number
  avgSessionsPerStudent: number
  // Phản hồi HS
  feedbackTotalCount: number
  feedbackStudentsCount: number
  feedbackProcessedCount: number
  feedbackPendingCount: number
  feedbackNeedsAttentionCount: number
  avgListenedScore: number | null
  // Hướng nghiệp
  hollandCompletedCount: number
  hollandCompletedRate: number
  careerIntensiveAssignedCount: number
  careerIntensiveCompletedCount: number
  careerIntensiveRate: number
  // Tiến bộ & Rubric
  progressEvaluatedCount: number
  achievedCount: number
  makingProgressCount: number
  noProgressCount: number
  insufficientDataCount: number
  progressRate: number | null
  rubricEvaluatedCount: number
  rubricEvaluatedRate: number
  avgRubricScore: number | null
  // GVCN & GVBM
  gvcnReviewedCount: number
  gvcnReviewedRate: number
  gvbmTasksTotal: number
  gvbmTasksCompleted: number
  gvbmTasksOverdue: number
  // Phụ huynh đồng hành
  parentSignedCount: number
  parentSignedRate: number
  parentAccompaniedCount: number
  parentAccompaniedRate: number
  parentExchangeTotal: number
  parentExchangeReplied: number
  parentHollandAckCount: number
  // Trạng thái triển khai lớp
  deploymentStatus: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED"
}

export interface PeriodicReportAggregateRow {
  key: string
  label: string
  subLabel?: string
  totalClasses: number
  deployedClasses: number
  completedClasses: number
  totalStudents: number
  goalsSubmittedCount: number
  goalsUnsubmittedCount: number
  goalsSubmittedRate: number
  consultedStudentsCount: number
  consultedStudentsRate: number
  consultationSessionsCount: number
  avgSessionsPerStudent: number
  feedbackTotalCount: number
  feedbackPendingCount: number
  hollandCompletedCount: number
  hollandCompletedRate: number
  careerIntensiveAssignedCount: number
  careerIntensiveCompletedCount: number
  progressEvaluatedCount: number
  progressedCount: number
  achievedCount: number
  makingProgressCount: number
  noProgressCount: number
  progressRate: number | null
  rubricEvaluatedCount: number
  rubricEvaluatedRate: number
  avgRubricScore: number | null
  gvcnReviewedCount: number
  gvcnReviewedRate: number
  parentSignedCount: number
  parentSignedRate: number
  parentAccompaniedCount: number
  parentAccompaniedRate: number
}

export interface UnsubmittedStudentItem {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  gradeLabel: string
  campusCode: string
  campusName: string
  homeroomTeacherName: string
  consultedSessions: number
  hollandCompleted: boolean
}

export interface AttentionStudentItem {
  studentId: string
  studentCode: string
  studentName: string
  className: string
  gradeLabel: string
  campusCode: string
  homeroomTeacherName: string
  statusColor: string
  reasons: string[]
}

export interface PeriodicAdvisoryReportData {
  meta: {
    academicYearId: string
    academicYearName: string
    campusId: string
    campusLabel: string
    deployedGrades: string[]
    appliedGrades: string[]
    classId: string
    term: string
    periodType: PeriodicReportType
    periodLabel: string
    fromDate: string | null
    toDate: string | null
    generatedAt: string
  }
  executiveKpis: {
    totalClassesInDeployedGrades: number
    activeClassesCount: number
    completedClassesCount: number
    notStartedClassesCount: number
    totalStudents: number
    goalsSubmittedCount: number
    goalsUnsubmittedCount: number
    goalsSubmittedRate: number
    warningGreenCount: number
    warningYellowCount: number
    warningRedCount: number
    consultedStudentsCount: number
    consultedStudentsRate: number
    consultationSessionsCount: number
    avgSessionsPerStudent: number
    feedbackTotalCount: number
    feedbackStudentsCount: number
    feedbackProcessedCount: number
    feedbackPendingCount: number
    feedbackNeedsAttentionCount: number
    avgListenedScore: number | null
    understoodNextStepsRate: number | null
    hollandCompletedCount: number
    hollandCompletedRate: number
    careerIntensiveAssignedCount: number
    careerIntensiveCompletedCount: number
    careerIntensiveCompletionRate: number | null
    progressEvaluatedCount: number
    achievedCount: number
    makingProgressCount: number
    noProgressCount: number
    insufficientDataCount: number
    progressRateOnEvaluated: number | null
    progressRateOnTotal: number
    rubricEvaluatedCount: number
    rubricEvaluatedRate: number
    avgRubricScore: number | null
    avgGoalCompletionRubric: number | null
    avgInitiativeRubric: number | null
    avgAttitudeRubric: number | null
    gvcnReviewedCount: number
    gvcnReviewedRate: number
    gvbmTasksTotal: number
    gvbmTasksCompleted: number
    gvbmTasksOverdue: number
    parentSignedCount: number
    parentSignedRate: number
    parentAccompaniedCount: number
    parentAccompaniedRate: number
    parentExchangeTotal: number
    parentExchangeReplied: number
    parentHollandAckCount: number
  }
  triPartyPillars: {
    gvcn: {
      title: string
      overallScore: number
      metrics: Array<{ label: string; value: number; total: number; rate: number; unit?: string }>
    }
    student: {
      title: string
      overallScore: number
      metrics: Array<{ label: string; value: number; total: number; rate: number; unit?: string }>
    }
    parent: {
      title: string
      overallScore: number
      metrics: Array<{ label: string; value: number; total: number; rate: number; unit?: string }>
    }
  }
  hollandDistribution: Array<{ code: string; label: string; count: number; percent: number }>
  progressDistribution: Array<{ code: ProgressOutcomeCode; label: string; count: number; percent: number }>
  byCampus: PeriodicReportAggregateRow[]
  byGrade: PeriodicReportAggregateRow[]
  byClass: PeriodicReportClassRow[]
  unsubmittedStudents: UnsubmittedStudentItem[]
  attentionStudents: AttentionStudentItem[]
  autoInsights: {
    highlights: string[]
    bottlenecks: string[]
    recommendations: string[]
  }
}

export interface PeriodicReportBuildInput {
  meta: PeriodicAdvisoryReportData["meta"]
  students: StudentRawInput[]
  codeToAllIdsMap: Record<string, string[]>
  goals: any[]
  goalMetas: any[]
  warnings: any[]
  trackingLogs: any[]
  consultations: any[]
  feedbacks: any[]
  reflections: any[]
  hollandAssessments: any[]
  orientationRecords: any[]
  careerAssignments: any[]
  intensiveTargets: any[]
  termEvaluations: any[]
  parentExchanges: any[]
  gvbmTasks: any[]
}

const RIASEC_LABELS: Record<string, string> = {
  R: "Kỹ thuật (R - Realistic)",
  I: "Nghiên cứu (I - Investigative)",
  A: "Nghệ thuật (A - Artistic)",
  S: "Xã hội (S - Social)",
  E: "Quản lý (E - Enterprising)",
  C: "Nghiệp vụ (C - Conventional)"
}

function round1(val: number): number {
  return Math.round(val * 10) / 10
}

function pct(part: number, total: number): number {
  if (!total || total <= 0) return 0
  return round1((part / total) * 100)
}

export function isPreschoolClass(cls?: { className?: string | null; level?: string | null; grade?: string | null } | null): boolean {
  if (!cls) return false
  const clsName = String(cls.className || "").toLowerCase()
  const lvl = String(cls.level || "").toLowerCase()
  const grd = String(cls.grade || "").toLowerCase()
  return (
    lvl.includes("mầm") ||
    lvl.includes("mam") ||
    lvl.includes("preschool") ||
    clsName.includes("mầm") ||
    clsName.includes("mam") ||
    ["mam", "choi", "la", "nha_tre", "mam_non"].includes(grd)
  )
}

function formatLocalYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function resolvePeriodDateRange(
  periodType: PeriodicReportType,
  academicYearName: string,
  month?: number | null,
  fromDate?: string | null,
  toDate?: string | null
): { from: Date | null; to: Date | null; label: string; fromIso: string | null; toIso: string | null } {
  const yearMatch = String(academicYearName || "").match(/(\d{4})\s*-\s*(\d{4})/)
  const startYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear()
  const endYear = yearMatch ? Number(yearMatch[2]) : startYear + 1

  if (periodType === "CUSTOM" && (fromDate || toDate)) {
    const f = fromDate ? new Date(`${fromDate}T00:00:00`) : null
    const t = toDate ? new Date(`${toDate}T23:59:59`) : null
    const fValid = f && !Number.isNaN(f.getTime()) ? f : null
    const tValid = t && !Number.isNaN(t.getTime()) ? t : null
    return {
      from: fValid,
      to: tValid,
      label: `Từ ${fromDate || "..."} đến ${toDate || "..."}`,
      fromIso: fromDate || null,
      toIso: toDate || null
    }
  }

  if (periodType === "MONTHLY" && month && month >= 1 && month <= 12) {
    const y = month >= 8 ? startYear : endYear
    const f = new Date(y, month - 1, 1, 0, 0, 0)
    const t = new Date(y, month, 0, 23, 59, 59)
    return {
      from: f,
      to: t,
      label: `Định kỳ Tháng ${month}/${y}`,
      fromIso: formatLocalYmd(f),
      toIso: formatLocalYmd(t)
    }
  }

  if (periodType === "MID_HK1") {
    const f = new Date(startYear, 7, 1, 0, 0, 0)
    const t = new Date(startYear, 10, 15, 23, 59, 59)
    return {
      from: f,
      to: t,
      label: `Giữa Học kỳ I (${academicYearName})`,
      fromIso: formatLocalYmd(f),
      toIso: formatLocalYmd(t)
    }
  }

  if (periodType === "END_HK1") {
    const f = new Date(startYear, 7, 1, 0, 0, 0)
    const t = new Date(endYear, 0, 20, 23, 59, 59)
    return {
      from: f,
      to: t,
      label: `Cuối Học kỳ I (${academicYearName})`,
      fromIso: formatLocalYmd(f),
      toIso: formatLocalYmd(t)
    }
  }

  if (periodType === "MID_HK2") {
    const f = new Date(endYear, 0, 15, 0, 0, 0)
    const t = new Date(endYear, 2, 31, 23, 59, 59)
    return {
      from: f,
      to: t,
      label: `Giữa Học kỳ II (${academicYearName})`,
      fromIso: formatLocalYmd(f),
      toIso: formatLocalYmd(t)
    }
  }

  if (periodType === "END_YEAR") {
    const f = new Date(startYear, 7, 1, 0, 0, 0)
    const t = new Date(endYear, 5, 30, 23, 59, 59)
    return {
      from: f,
      to: t,
      label: `Tổng kết Năm học ${academicYearName}`,
      fromIso: formatLocalYmd(f),
      toIso: formatLocalYmd(t)
    }
  }

  return {
    from: null,
    to: null,
    label: `Lũy kế Năm học ${academicYearName}`,
    fromIso: null,
    toIso: null
  }
}

function isInDateRange(rawDate: Date | string | null | undefined, from: Date | null, to: Date | null): boolean {
  if (!from && !to) return true
  if (!rawDate) return true
  const d = new Date(rawDate)
  if (Number.isNaN(d.getTime())) return true
  if (from && d < from) return false
  if (to && d > to) return false
  return true
}

function isValidAdvisoryConsultation(log: any): boolean {
  const notes = String(log.notes || "").toLowerCase()
  const content = String(log.content || "").toLowerCase()
  const isGradeExchange =
    notes.includes("[gradeperiod:") ||
    notes.includes("trao đổi giữa gvcn và phhs về kết quả khảo sát") ||
    notes.includes("trao đổi giữa gvcn") ||
    (content.startsWith("ý kiến gvcn:") && notes.includes("khảo sát"))
  return !isGradeExchange
}

function collectByStudentIds<T>(
  map: Map<string, T[]>,
  studentId: string,
  studentCode: string,
  codeToAllIdsMap: Record<string, string[]>
): T[] {
  const candidateIds = new Set<string>([studentId])
  if (studentCode && codeToAllIdsMap[studentCode]) {
    for (const altId of codeToAllIdsMap[studentCode]) candidateIds.add(altId)
  }
  const result: T[] = []
  for (const id of candidateIds) {
    const items = map.get(id)
    if (items && items.length > 0) result.push(...items)
  }
  return result
}

function aggregateGroupRows(
  classes: PeriodicReportClassRow[],
  keyFn: (c: PeriodicReportClassRow) => string,
  labelFn: (c: PeriodicReportClassRow) => string,
  subLabelFn?: (c: PeriodicReportClassRow) => string
): PeriodicReportAggregateRow[] {
  const map = new Map<string, any>()
  for (const cls of classes) {
    const k = keyFn(cls)
    if (!map.has(k)) {
      map.set(k, {
        key: k,
        label: labelFn(cls),
        subLabel: subLabelFn ? subLabelFn(cls) : undefined,
        totalClasses: 0,
        deployedClasses: 0,
        completedClasses: 0,
        totalStudents: 0,
        goalsSubmittedCount: 0,
        goalsUnsubmittedCount: 0,
        consultedStudentsCount: 0,
        consultationSessionsCount: 0,
        feedbackTotalCount: 0,
        feedbackPendingCount: 0,
        hollandCompletedCount: 0,
        careerIntensiveAssignedCount: 0,
        careerIntensiveCompletedCount: 0,
        progressEvaluatedCount: 0,
        achievedCount: 0,
        makingProgressCount: 0,
        noProgressCount: 0,
        rubricEvaluatedCount: 0,
        rubricScoreSum: 0,
        rubricScoreCount: 0,
        gvcnReviewedCount: 0,
        parentSignedCount: 0,
        parentAccompaniedCount: 0
      })
    }
    const g = map.get(k)
    g.totalClasses += 1
    if (cls.deploymentStatus !== "NOT_STARTED") g.deployedClasses += 1
    if (cls.deploymentStatus === "COMPLETED") g.completedClasses += 1
    g.totalStudents += cls.totalStudents
    g.goalsSubmittedCount += cls.goalsSubmittedCount
    g.goalsUnsubmittedCount += cls.goalsUnsubmittedCount
    g.consultedStudentsCount += cls.consultedStudentsCount
    g.consultationSessionsCount += cls.consultationSessionsCount
    g.feedbackTotalCount += cls.feedbackTotalCount
    g.feedbackPendingCount += cls.feedbackPendingCount
    g.hollandCompletedCount += cls.hollandCompletedCount
    g.careerIntensiveAssignedCount += cls.careerIntensiveAssignedCount
    g.careerIntensiveCompletedCount += cls.careerIntensiveCompletedCount
    g.progressEvaluatedCount += cls.progressEvaluatedCount
    g.achievedCount += cls.achievedCount
    g.makingProgressCount += cls.makingProgressCount
    g.noProgressCount += cls.noProgressCount
    g.rubricEvaluatedCount += cls.rubricEvaluatedCount
    if (cls.avgRubricScore !== null && cls.rubricEvaluatedCount > 0) {
      g.rubricScoreSum += cls.avgRubricScore * cls.rubricEvaluatedCount
      g.rubricScoreCount += cls.rubricEvaluatedCount
    }
    g.gvcnReviewedCount += cls.gvcnReviewedCount
    g.parentSignedCount += cls.parentSignedCount
    g.parentAccompaniedCount += cls.parentAccompaniedCount
  }

  return Array.from(map.values()).map(g => {
    const progressedCount = g.achievedCount + g.makingProgressCount
    return {
      key: g.key,
      label: g.label,
      subLabel: g.subLabel,
      totalClasses: g.totalClasses,
      deployedClasses: g.deployedClasses,
      completedClasses: g.completedClasses,
      totalStudents: g.totalStudents,
      goalsSubmittedCount: g.goalsSubmittedCount,
      goalsUnsubmittedCount: g.goalsUnsubmittedCount,
      goalsSubmittedRate: pct(g.goalsSubmittedCount, g.totalStudents),
      consultedStudentsCount: g.consultedStudentsCount,
      consultedStudentsRate: pct(g.consultedStudentsCount, g.totalStudents),
      consultationSessionsCount: g.consultationSessionsCount,
      avgSessionsPerStudent: g.totalStudents > 0 ? round1(g.consultationSessionsCount / g.totalStudents) : 0,
      feedbackTotalCount: g.feedbackTotalCount,
      feedbackPendingCount: g.feedbackPendingCount,
      hollandCompletedCount: g.hollandCompletedCount,
      hollandCompletedRate: pct(g.hollandCompletedCount, g.totalStudents),
      careerIntensiveAssignedCount: g.careerIntensiveAssignedCount,
      careerIntensiveCompletedCount: g.careerIntensiveCompletedCount,
      progressEvaluatedCount: g.progressEvaluatedCount,
      progressedCount,
      achievedCount: g.achievedCount,
      makingProgressCount: g.makingProgressCount,
      noProgressCount: g.noProgressCount,
      progressRate: g.progressEvaluatedCount > 0 ? pct(progressedCount, g.progressEvaluatedCount) : null,
      rubricEvaluatedCount: g.rubricEvaluatedCount,
      rubricEvaluatedRate: pct(g.rubricEvaluatedCount, g.totalStudents),
      avgRubricScore: g.rubricScoreCount > 0 ? round1(g.rubricScoreSum / g.rubricScoreCount) : null,
      gvcnReviewedCount: g.gvcnReviewedCount,
      gvcnReviewedRate: pct(g.gvcnReviewedCount, g.totalStudents),
      parentSignedCount: g.parentSignedCount,
      parentSignedRate: pct(g.parentSignedCount, g.totalStudents),
      parentAccompaniedCount: g.parentAccompaniedCount,
      parentAccompaniedRate: pct(g.parentAccompaniedCount, g.totalStudents)
    }
  })
}

/**
 * Hàm thuần túy tổng hợp toàn bộ số liệu Báo cáo Định kỳ Cố vấn học tập.
 * Tách khỏi I/O để kiểm thử đơn vị (Vitest) chính xác 100% mà không chạm CSDL.
 */
export function buildPeriodicAdvisoryReport(input: PeriodicReportBuildInput): PeriodicAdvisoryReportData {
  const { meta, students, codeToAllIdsMap } = input
  const fromDateObj = meta.fromDate ? new Date(`${meta.fromDate}T00:00:00`) : null
  const toDateObj = meta.toDate ? new Date(`${meta.toDate}T23:59:59`) : null
  const activeTerm = meta.term === "ALL" ? "" : meta.term

  // Index dữ liệu theo studentId
  const goalMetaByGoalId = new Map<string, any>()
  for (const gm of input.goalMetas) goalMetaByGoalId.set(gm.goalId, gm)

  const goalsByStudent = new Map<string, any[]>()
  for (const g of input.goals) {
    const arr = goalsByStudent.get(g.studentId) || []
    arr.push(g)
    goalsByStudent.set(g.studentId, arr)
  }

  const warningByStudent = new Map<string, string>()
  for (const w of input.warnings) {
    warningByStudent.set(w.studentId, String(w.statusColor || "GREEN").toUpperCase())
  }

  const trackingByStudent = new Map<string, any[]>()
  for (const t of input.trackingLogs) {
    const arr = trackingByStudent.get(t.studentId) || []
    arr.push(t)
    trackingByStudent.set(t.studentId, arr)
  }

  const consultsByStudent = new Map<string, any[]>()
  for (const c of input.consultations) {
    if (!isValidAdvisoryConsultation(c)) continue
    if (!isInDateRange(c.meetingDate || c.createdAt, fromDateObj, toDateObj)) continue
    const arr = consultsByStudent.get(c.studentId) || []
    arr.push(c)
    consultsByStudent.set(c.studentId, arr)
  }

  const feedbacksByStudent = new Map<string, any[]>()
  for (const f of input.feedbacks) {
    if (!isInDateRange(f.createdAt, fromDateObj, toDateObj)) continue
    const arr = feedbacksByStudent.get(f.studentId) || []
    arr.push(f)
    feedbacksByStudent.set(f.studentId, arr)
  }

  const reflectionsByStudent = new Map<string, any[]>()
  for (const r of input.reflections) {
    if (!isInDateRange(r.createdAt, fromDateObj, toDateObj)) continue
    const arr = reflectionsByStudent.get(r.studentId) || []
    arr.push(r)
    reflectionsByStudent.set(r.studentId, arr)
  }

  const hollandByStudent = new Map<string, any[]>()
  for (const h of input.hollandAssessments) {
    const arr = hollandByStudent.get(h.studentId) || []
    arr.push(h)
    hollandByStudent.set(h.studentId, arr)
  }

  const orientationByStudent = new Map<string, any[]>()
  for (const o of input.orientationRecords) {
    const arr = orientationByStudent.get(o.studentId) || []
    arr.push(o)
    orientationByStudent.set(o.studentId, arr)
  }

  const intensiveByStudent = new Map<string, any[]>()
  for (const it of input.intensiveTargets) {
    const arr = intensiveByStudent.get(it.studentId) || []
    arr.push(it)
    intensiveByStudent.set(it.studentId, arr)
  }

  const assignedCareerClassIds = new Set<string>()
  const assignedCareerStudentIds = new Set<string>()
  for (const ca of input.careerAssignments) {
    if (ca.status && ca.status !== "ACTIVE") continue
    if (ca.scopeType === "CLASS" && ca.classId) assignedCareerClassIds.add(ca.classId)
    if (ca.studentId) assignedCareerStudentIds.add(ca.studentId)
  }

  const termEvalByStudent = new Map<string, any[]>()
  for (const te of input.termEvaluations) {
    if (activeTerm && te.term && String(te.term).toUpperCase() !== activeTerm.toUpperCase()) continue
    const arr = termEvalByStudent.get(te.studentId) || []
    arr.push(te)
    termEvalByStudent.set(te.studentId, arr)
  }

  const parentExchangeByStudent = new Map<string, any[]>()
  for (const pe of input.parentExchanges) {
    if (!isInDateRange(pe.createdAt, fromDateObj, toDateObj)) continue
    const arr = parentExchangeByStudent.get(pe.studentId) || []
    arr.push(pe)
    parentExchangeByStudent.set(pe.studentId, arr)
  }

  const gvbmByStudent = new Map<string, any[]>()
  for (const gt of input.gvbmTasks) {
    const arr = gvbmByStudent.get(gt.studentId) || []
    arr.push(gt)
    gvbmByStudent.set(gt.studentId, arr)
  }

  // Biến cộng dồn toàn hệ thống
  const riasecCounts: Record<string, number> = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 }
  let totalListenedScoreSum = 0
  let totalListenedScoreCount = 0
  let totalUnderstoodCount = 0
  let totalUnderstoodDenom = 0

  let rubricGoalSum = 0
  let rubricInitSum = 0
  let rubricAttSum = 0
  let rubricEvalGlobalCount = 0

  const classMap = new Map<string, any>()
  const unsubmittedStudents: UnsubmittedStudentItem[] = []
  const attentionStudents: AttentionStudentItem[] = []

  const now = new Date()

  for (const st of students) {
    if (!classMap.has(st.classId)) {
      classMap.set(st.classId, {
        classId: st.classId,
        className: st.className,
        gradeNum: st.gradeNum,
        gradeLabel: st.gradeLabel,
        campusId: st.campusId,
        campusCode: st.campusCode,
        campusName: st.campusName,
        homeroomTeacherName: st.homeroomTeacherName,
        totalStudents: 0,
        goalsSubmittedCount: 0,
        goalsUnsubmittedCount: 0,
        greenCount: 0,
        yellowCount: 0,
        redCount: 0,
        consultedStudentsCount: 0,
        consultationSessionsCount: 0,
        feedbackTotalCount: 0,
        feedbackStudentsCount: 0,
        feedbackProcessedCount: 0,
        feedbackPendingCount: 0,
        feedbackNeedsAttentionCount: 0,
        listenedScoreSum: 0,
        listenedScoreCount: 0,
        hollandCompletedCount: 0,
        careerIntensiveAssignedCount: 0,
        careerIntensiveCompletedCount: 0,
        progressEvaluatedCount: 0,
        achievedCount: 0,
        makingProgressCount: 0,
        noProgressCount: 0,
        insufficientDataCount: 0,
        rubricEvaluatedCount: 0,
        rubricScoreSum: 0,
        gvcnReviewedCount: 0,
        gvbmTasksTotal: 0,
        gvbmTasksCompleted: 0,
        gvbmTasksOverdue: 0,
        parentSignedCount: 0,
        parentAccompaniedCount: 0,
        parentExchangeTotal: 0,
        parentExchangeReplied: 0,
        parentHollandAckCount: 0
      })
    }
    const cls = classMap.get(st.classId)
    cls.totalStudents += 1

    const stGoals = collectByStudentIds(goalsByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stTracking = collectByStudentIds(trackingByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stConsults = collectByStudentIds(consultsByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stFeedbacks = collectByStudentIds(feedbacksByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stReflections = collectByStudentIds(reflectionsByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stHolland = collectByStudentIds(hollandByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stOrient = collectByStudentIds(orientationByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stIntensive = collectByStudentIds(intensiveByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stTermEvals = collectByStudentIds(termEvalByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stParentExchanges = collectByStudentIds(parentExchangeByStudent, st.id, st.studentCode, codeToAllIdsMap)
    const stGvbmTasks = collectByStudentIds(gvbmByStudent, st.id, st.studentCode, codeToAllIdsMap)

    // 1. Mục tiêu & Cảnh báo 360
    const hasSubmittedGoal = stGoals.length > 0
    const statusColor = hasSubmittedGoal ? (warningByStudent.get(st.id) || "GREEN") : "UNSUBMITTED"
    if (hasSubmittedGoal) {
      cls.goalsSubmittedCount += 1
      if (statusColor === "RED") cls.redCount += 1
      else if (statusColor === "YELLOW") cls.yellowCount += 1
      else cls.greenCount += 1
    } else {
      cls.goalsUnsubmittedCount += 1
    }

    // 2. Tư vấn 1:1
    const sessionsCount = stConsults.length
    if (sessionsCount > 0) {
      cls.consultedStudentsCount += 1
      cls.consultationSessionsCount += sessionsCount
    }

    // 3. Phản hồi học sinh (StudentAdvisoryFeedback + StudentReflection)
    const totalFeedbackEntries = stFeedbacks.length + stReflections.length
    if (totalFeedbackEntries > 0) {
      cls.feedbackStudentsCount += 1
      cls.feedbackTotalCount += totalFeedbackEntries
    }
    let hasPendingFeedback = false
    let hasNeedsAttentionFeedback = false
    for (const fb of stFeedbacks) {
      const pStatus = String(fb.advisorProcessStatus || "PENDING").toUpperCase()
      if (pStatus === "PROCESSED" || pStatus === "RESOLVED" || pStatus === "CLOSED" || Boolean(fb.advisorReplyText)) {
        cls.feedbackProcessedCount += 1
      } else {
        cls.feedbackPendingCount += 1
        hasPendingFeedback = true
      }
      if (Boolean(Number(fb.needsAttention || 0))) {
        cls.feedbackNeedsAttentionCount += 1
        hasNeedsAttentionFeedback = true
      }
      const lScore = Number(fb.listenedAndRespectedScore || 0)
      if (lScore > 0) {
        cls.listenedScoreSum += lScore
        cls.listenedScoreCount += 1
        totalListenedScoreSum += lScore
        totalListenedScoreCount += 1
      }
      if (fb.understoodNextSteps !== undefined && fb.understoodNextSteps !== null) {
        totalUnderstoodDenom += 1
        if (Boolean(Number(fb.understoodNextSteps))) totalUnderstoodCount += 1
      }
    }
    for (const rf of stReflections) {
      if (rf.teacherResponse && String(rf.teacherResponse).trim()) {
        cls.feedbackProcessedCount += 1
      } else {
        cls.feedbackPendingCount += 1
      }
    }

    // 4. Hướng nghiệp Holland & Tư vấn chuyên sâu
    const completedHolland = stHolland.find(
      h => String(h.status || "").toUpperCase() === "COMPLETED" || Boolean(h.hollandCode)
    )
    const orientWithHolland = stOrient.find(o => Boolean(o.hollandCode))
    const hollandCode = String(completedHolland?.hollandCode || orientWithHolland?.hollandCode || "").trim().toUpperCase()
    const hasHolland = Boolean(completedHolland || hollandCode)
    if (hasHolland) {
      cls.hollandCompletedCount += 1
      const primaryLetter = hollandCode.charAt(0)
      if (primaryLetter && riasecCounts[primaryLetter] !== undefined) {
        riasecCounts[primaryLetter] += 1
      }
    }

    const isCareerIntensiveAssigned =
      assignedCareerClassIds.has(st.classId) ||
      assignedCareerStudentIds.has(st.id) ||
      stIntensive.length > 0 ||
      stOrient.some(o => Boolean(o.assignedTeacherId || o.workflowStatus)) ||
      stHolland.some(h => Boolean(h.consultationRequested))

    const isCareerIntensiveCompleted =
      stOrient.some(o => String(o.workflowStatus || "").toUpperCase() === "DA_TU_VAN") ||
      stHolland.some(h => String(h.consultationRequestStatus || "").toUpperCase() === "COMPLETED") ||
      stIntensive.some(it => String(it.status || "").toUpperCase() === "COMPLETED" || (it.evaluations && it.evaluations.length > 0))

    if (isCareerIntensiveAssigned) cls.careerIntensiveAssignedCount += 1
    if (isCareerIntensiveCompleted) cls.careerIntensiveCompletedCount += 1

    // 5. Đánh giá tiến bộ so với mục tiêu
    const normalizedGoalsForOutcome = stGoals.map(g => {
      const gm = goalMetaByGoalId.get(g.id)
      return {
        achievementLevel: g.achievementLevel,
        progressOutcome: gm?.progressOutcome || g.progressOutcome || null
      }
    })
    const outcome = evaluateStudentProgressOutcome({
      goals: normalizedGoalsForOutcome,
      trackingLogs: stTracking,
      termEvaluations: stTermEvals,
      term: activeTerm || undefined
    })

    if (outcome === "ACHIEVED") {
      cls.achievedCount += 1
      cls.progressEvaluatedCount += 1
    } else if (outcome === "MAKING_PROGRESS") {
      cls.makingProgressCount += 1
      cls.progressEvaluatedCount += 1
    } else if (outcome === "NO_PROGRESS") {
      cls.noProgressCount += 1
      cls.progressEvaluatedCount += 1
    } else {
      cls.insufficientDataCount += 1
    }

    // 6. Rubric học kỳ (StudentTermEvaluation)
    const latestEval = stTermEvals[0] || null
    if (latestEval) {
      const gLvl = Number(latestEval.goalCompletionLevel || 0)
      const iLvl = Number(latestEval.initiativeLevel || 0)
      const aLvl = Number(latestEval.participationAttitude || 0)
      const avgR = round1((gLvl + iLvl + aLvl) / 3)
      cls.rubricEvaluatedCount += 1
      cls.rubricScoreSum += avgR
      rubricGoalSum += gLvl
      rubricInitSum += iLvl
      rubricAttSum += aLvl
      rubricEvalGlobalCount += 1
    }

    // 7. GVCN Đánh giá & GVBM phối hợp
    const hasTeacherNotes = stTracking.some(t => Boolean(t.teacherNotes && String(t.teacherNotes).trim()))
    const signedByTeacher = stGoals.some(g => Boolean(g.signedByTeacher))
    const hasTeacherComment = stGoals.some(g => Boolean(g.teacherComment && String(g.teacherComment).trim()))
    const gvcnReviewed = hasTeacherNotes || signedByTeacher || hasTeacherComment || Boolean(latestEval)
    if (gvcnReviewed) cls.gvcnReviewedCount += 1

    for (const task of stGvbmTasks) {
      cls.gvbmTasksTotal += 1
      const stt = String(task.status || "").toUpperCase()
      if (stt === "COMPLETED" || stt === "SUBMITTED" || stt === "DONE") {
        cls.gvbmTasksCompleted += 1
      } else if (task.dueDate && new Date(task.dueDate) < now) {
        cls.gvbmTasksOverdue += 1
      }
    }

    // 8. Phụ huynh ký & đồng hành
    const parentSigned = stGoals.some(g => Boolean(g.signedByParent))
    const hasParentMessage = stGoals.some(g => Boolean(g.parentMessage && String(g.parentMessage).trim()))
    const parentHollandAck = stHolland.some(
      h => Boolean(h.parentAcknowledged) || Boolean(h.parentFeedback && String(h.parentFeedback).trim())
    )
    const hasParentExchange = stParentExchanges.length > 0
    if (parentSigned) cls.parentSignedCount += 1
    if (parentHollandAck) cls.parentHollandAckCount += 1
    if (parentSigned || hasParentMessage || parentHollandAck || hasParentExchange) {
      cls.parentAccompaniedCount += 1
    }
    cls.parentExchangeTotal += stParentExchanges.length
    cls.parentExchangeReplied += stParentExchanges.filter(
      pe => Boolean(pe.advisorResponse && String(pe.advisorResponse).trim()) || String(pe.status || "").toUpperCase() === "RESPONDED"
    ).length

    // Danh sách đôn đốc chưa lập mục tiêu
    if (!hasSubmittedGoal) {
      unsubmittedStudents.push({
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        classId: st.classId,
        className: st.className,
        gradeLabel: st.gradeLabel,
        campusCode: st.campusCode,
        campusName: st.campusName,
        homeroomTeacherName: st.homeroomTeacherName,
        consultedSessions: sessionsCount,
        hollandCompleted: hasHolland
      })
    }

    // Danh sách HS cần ưu tiên hỗ trợ / cảnh báo
    const reasons: string[] = []
    if (statusColor === "RED") reasons.push("Cảnh báo Đỏ (Cần hỗ trợ khẩn)")
    if (statusColor === "YELLOW") reasons.push("Cảnh báo Vàng (Theo dõi)")
    if (outcome === "NO_PROGRESS") reasons.push("Chưa tiến bộ so với mục tiêu")
    if (hasNeedsAttentionFeedback) reasons.push("Phản hồi cần lưu ý đặc biệt")
    if (hasPendingFeedback) reasons.push("Có phản hồi chờ GVCN xử lý")
    if (hasSubmittedGoal && sessionsCount === 0) reasons.push("Đã lập mục tiêu nhưng chưa tư vấn 1:1")

    if (
      statusColor === "RED" ||
      outcome === "NO_PROGRESS" ||
      hasNeedsAttentionFeedback
    ) {
      attentionStudents.push({
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        className: st.className,
        gradeLabel: st.gradeLabel,
        campusCode: st.campusCode,
        homeroomTeacherName: st.homeroomTeacherName,
        statusColor,
        reasons
      })
    }
  }

  // Xây dựng danh sách lớp chuẩn hóa & sắp xếp tự nhiên
  const byClass: PeriodicReportClassRow[] = Array.from(classMap.values())
    .map(cls => {
      const goalsRate = pct(cls.goalsSubmittedCount, cls.totalStudents)
      const consultRate = pct(cls.consultedStudentsCount, cls.totalStudents)
      const progressed = cls.achievedCount + cls.makingProgressCount
      let deploymentStatus: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED" = "IN_PROGRESS"
      if (cls.goalsSubmittedCount === 0 && cls.consultedStudentsCount === 0) {
        deploymentStatus = "NOT_STARTED"
      } else if (goalsRate >= 95 && consultRate >= 90) {
        deploymentStatus = "COMPLETED"
      }

      return {
        classId: cls.classId,
        className: cls.className,
        gradeNum: cls.gradeNum,
        gradeLabel: cls.gradeLabel,
        campusId: cls.campusId,
        campusCode: cls.campusCode,
        campusName: cls.campusName,
        homeroomTeacherName: cls.homeroomTeacherName,
        totalStudents: cls.totalStudents,
        goalsSubmittedCount: cls.goalsSubmittedCount,
        goalsUnsubmittedCount: cls.goalsUnsubmittedCount,
        goalsSubmittedRate: goalsRate,
        greenCount: cls.greenCount,
        yellowCount: cls.yellowCount,
        redCount: cls.redCount,
        consultedStudentsCount: cls.consultedStudentsCount,
        consultedStudentsRate: consultRate,
        consultationSessionsCount: cls.consultationSessionsCount,
        avgSessionsPerStudent: cls.totalStudents > 0 ? round1(cls.consultationSessionsCount / cls.totalStudents) : 0,
        feedbackTotalCount: cls.feedbackTotalCount,
        feedbackStudentsCount: cls.feedbackStudentsCount,
        feedbackProcessedCount: cls.feedbackProcessedCount,
        feedbackPendingCount: cls.feedbackPendingCount,
        feedbackNeedsAttentionCount: cls.feedbackNeedsAttentionCount,
        avgListenedScore: cls.listenedScoreCount > 0 ? round1(cls.listenedScoreSum / cls.listenedScoreCount) : null,
        hollandCompletedCount: cls.hollandCompletedCount,
        hollandCompletedRate: pct(cls.hollandCompletedCount, cls.totalStudents),
        careerIntensiveAssignedCount: cls.careerIntensiveAssignedCount,
        careerIntensiveCompletedCount: cls.careerIntensiveCompletedCount,
        careerIntensiveRate: pct(cls.careerIntensiveCompletedCount, cls.careerIntensiveAssignedCount),
        progressEvaluatedCount: cls.progressEvaluatedCount,
        achievedCount: cls.achievedCount,
        makingProgressCount: cls.makingProgressCount,
        noProgressCount: cls.noProgressCount,
        insufficientDataCount: cls.insufficientDataCount,
        progressRate: cls.progressEvaluatedCount > 0 ? pct(progressed, cls.progressEvaluatedCount) : null,
        rubricEvaluatedCount: cls.rubricEvaluatedCount,
        rubricEvaluatedRate: pct(cls.rubricEvaluatedCount, cls.totalStudents),
        avgRubricScore: cls.rubricEvaluatedCount > 0 ? round1(cls.rubricScoreSum / cls.rubricEvaluatedCount) : null,
        gvcnReviewedCount: cls.gvcnReviewedCount,
        gvcnReviewedRate: pct(cls.gvcnReviewedCount, cls.totalStudents),
        gvbmTasksTotal: cls.gvbmTasksTotal,
        gvbmTasksCompleted: cls.gvbmTasksCompleted,
        gvbmTasksOverdue: cls.gvbmTasksOverdue,
        parentSignedCount: cls.parentSignedCount,
        parentSignedRate: pct(cls.parentSignedCount, cls.totalStudents),
        parentAccompaniedCount: cls.parentAccompaniedCount,
        parentAccompaniedRate: pct(cls.parentAccompaniedCount, cls.totalStudents),
        parentExchangeTotal: cls.parentExchangeTotal,
        parentExchangeReplied: cls.parentExchangeReplied,
        parentHollandAckCount: cls.parentHollandAckCount,
        deploymentStatus
      }
    })
    .sort((a, b) => {
      if (a.gradeNum !== b.gradeNum) return a.gradeNum - b.gradeNum
      const cc = a.campusCode.localeCompare(b.campusCode)
      if (cc !== 0) return cc
      return a.className.localeCompare(b.className, undefined, { numeric: true })
    })

  // Tổng hợp theo Cơ sở & Khối
  const byCampus = aggregateGroupRows(
    byClass,
    c => c.campusCode || c.campusId || "CS",
    c => c.campusName,
    c => c.campusCode
  ).sort((a, b) => a.key.localeCompare(b.key))

  const byGrade = aggregateGroupRows(
    byClass,
    c => String(c.gradeNum),
    c => c.gradeLabel
  ).sort((a, b) => Number(a.key) - Number(b.key))

  // Tổng hợp KPI toàn phạm vi
  const totalStudents = byClass.reduce((s, c) => s + c.totalStudents, 0)
  const goalsSubmittedCount = byClass.reduce((s, c) => s + c.goalsSubmittedCount, 0)
  const goalsUnsubmittedCount = byClass.reduce((s, c) => s + c.goalsUnsubmittedCount, 0)
  const warningGreenCount = byClass.reduce((s, c) => s + c.greenCount, 0)
  const warningYellowCount = byClass.reduce((s, c) => s + c.yellowCount, 0)
  const warningRedCount = byClass.reduce((s, c) => s + c.redCount, 0)
  const consultedStudentsCount = byClass.reduce((s, c) => s + c.consultedStudentsCount, 0)
  const consultationSessionsCount = byClass.reduce((s, c) => s + c.consultationSessionsCount, 0)
  const feedbackTotalCount = byClass.reduce((s, c) => s + c.feedbackTotalCount, 0)
  const feedbackStudentsCount = byClass.reduce((s, c) => s + c.feedbackStudentsCount, 0)
  const feedbackProcessedCount = byClass.reduce((s, c) => s + c.feedbackProcessedCount, 0)
  const feedbackPendingCount = byClass.reduce((s, c) => s + c.feedbackPendingCount, 0)
  const feedbackNeedsAttentionCount = byClass.reduce((s, c) => s + c.feedbackNeedsAttentionCount, 0)
  const hollandCompletedCount = byClass.reduce((s, c) => s + c.hollandCompletedCount, 0)
  const careerIntensiveAssignedCount = byClass.reduce((s, c) => s + c.careerIntensiveAssignedCount, 0)
  const careerIntensiveCompletedCount = byClass.reduce((s, c) => s + c.careerIntensiveCompletedCount, 0)
  const progressEvaluatedCount = byClass.reduce((s, c) => s + c.progressEvaluatedCount, 0)
  const achievedCount = byClass.reduce((s, c) => s + c.achievedCount, 0)
  const makingProgressCount = byClass.reduce((s, c) => s + c.makingProgressCount, 0)
  const noProgressCount = byClass.reduce((s, c) => s + c.noProgressCount, 0)
  const insufficientDataCount = byClass.reduce((s, c) => s + c.insufficientDataCount, 0)
  const rubricEvaluatedCount = byClass.reduce((s, c) => s + c.rubricEvaluatedCount, 0)
  const gvcnReviewedCount = byClass.reduce((s, c) => s + c.gvcnReviewedCount, 0)
  const gvbmTasksTotal = byClass.reduce((s, c) => s + c.gvbmTasksTotal, 0)
  const gvbmTasksCompleted = byClass.reduce((s, c) => s + c.gvbmTasksCompleted, 0)
  const gvbmTasksOverdue = byClass.reduce((s, c) => s + c.gvbmTasksOverdue, 0)
  const parentSignedCount = byClass.reduce((s, c) => s + c.parentSignedCount, 0)
  const parentAccompaniedCount = byClass.reduce((s, c) => s + c.parentAccompaniedCount, 0)
  const parentExchangeTotal = byClass.reduce((s, c) => s + c.parentExchangeTotal, 0)
  const parentExchangeReplied = byClass.reduce((s, c) => s + c.parentExchangeReplied, 0)
  const parentHollandAckCount = byClass.reduce((s, c) => s + c.parentHollandAckCount, 0)

  const progressedTotal = achievedCount + makingProgressCount
  const avgRubricScore =
    rubricEvalGlobalCount > 0
      ? round1((rubricGoalSum + rubricInitSum + rubricAttSum) / (rubricEvalGlobalCount * 3))
      : null

  const executiveKpis: PeriodicAdvisoryReportData["executiveKpis"] = {
    totalClassesInDeployedGrades: byClass.length,
    activeClassesCount: byClass.filter(c => c.deploymentStatus !== "NOT_STARTED").length,
    completedClassesCount: byClass.filter(c => c.deploymentStatus === "COMPLETED").length,
    notStartedClassesCount: byClass.filter(c => c.deploymentStatus === "NOT_STARTED").length,
    totalStudents,
    goalsSubmittedCount,
    goalsUnsubmittedCount,
    goalsSubmittedRate: pct(goalsSubmittedCount, totalStudents),
    warningGreenCount,
    warningYellowCount,
    warningRedCount,
    consultedStudentsCount,
    consultedStudentsRate: pct(consultedStudentsCount, totalStudents),
    consultationSessionsCount,
    avgSessionsPerStudent: totalStudents > 0 ? round1(consultationSessionsCount / totalStudents) : 0,
    feedbackTotalCount,
    feedbackStudentsCount,
    feedbackProcessedCount,
    feedbackPendingCount,
    feedbackNeedsAttentionCount,
    avgListenedScore: totalListenedScoreCount > 0 ? round1(totalListenedScoreSum / totalListenedScoreCount) : null,
    understoodNextStepsRate: totalUnderstoodDenom > 0 ? pct(totalUnderstoodCount, totalUnderstoodDenom) : null,
    hollandCompletedCount,
    hollandCompletedRate: pct(hollandCompletedCount, totalStudents),
    careerIntensiveAssignedCount,
    careerIntensiveCompletedCount,
    careerIntensiveCompletionRate:
      careerIntensiveAssignedCount > 0 ? pct(careerIntensiveCompletedCount, careerIntensiveAssignedCount) : null,
    progressEvaluatedCount,
    achievedCount,
    makingProgressCount,
    noProgressCount,
    insufficientDataCount,
    progressRateOnEvaluated: progressEvaluatedCount > 0 ? pct(progressedTotal, progressEvaluatedCount) : null,
    progressRateOnTotal: pct(progressedTotal, totalStudents),
    rubricEvaluatedCount,
    rubricEvaluatedRate: pct(rubricEvaluatedCount, totalStudents),
    avgRubricScore,
    avgGoalCompletionRubric: rubricEvalGlobalCount > 0 ? round1(rubricGoalSum / rubricEvalGlobalCount) : null,
    avgInitiativeRubric: rubricEvalGlobalCount > 0 ? round1(rubricInitSum / rubricEvalGlobalCount) : null,
    avgAttitudeRubric: rubricEvalGlobalCount > 0 ? round1(rubricAttSum / rubricEvalGlobalCount) : null,
    gvcnReviewedCount,
    gvcnReviewedRate: pct(gvcnReviewedCount, totalStudents),
    gvbmTasksTotal,
    gvbmTasksCompleted,
    gvbmTasksOverdue,
    parentSignedCount,
    parentSignedRate: pct(parentSignedCount, totalStudents),
    parentAccompaniedCount,
    parentAccompaniedRate: pct(parentAccompaniedCount, totalStudents),
    parentExchangeTotal,
    parentExchangeReplied,
    parentHollandAckCount
  }

  // 3 Trụ cột Giám sát: GVCN - Học sinh - Phụ huynh
  const gvcnMetrics = [
    { label: "GVCN đánh giá & nhận xét mục tiêu", value: gvcnReviewedCount, total: totalStudents, rate: executiveKpis.gvcnReviewedRate, unit: "HS" },
    { label: "Tổ chức cố vấn 1:1", value: consultedStudentsCount, total: totalStudents, rate: executiveKpis.consultedStudentsRate, unit: "HS" },
    { label: "Đánh giá Rubric định kỳ", value: rubricEvaluatedCount, total: totalStudents, rate: executiveKpis.rubricEvaluatedRate, unit: "HS" },
    { label: "Xử lý phản hồi học sinh", value: feedbackProcessedCount, total: feedbackTotalCount, rate: pct(feedbackProcessedCount, feedbackTotalCount), unit: "lượt" }
  ]
  const studentMetrics = [
    { label: "Hoàn thành kế hoạch mục tiêu", value: goalsSubmittedCount, total: totalStudents, rate: executiveKpis.goalsSubmittedRate, unit: "HS" },
    { label: "Tham gia khảo sát Holland", value: hollandCompletedCount, total: totalStudents, rate: executiveKpis.hollandCompletedRate, unit: "HS" },
    { label: "Gửi phản hồi sau cố vấn", value: feedbackStudentsCount, total: consultedStudentsCount || totalStudents, rate: pct(feedbackStudentsCount, consultedStudentsCount || totalStudents), unit: "HS" },
    { label: "Tiến bộ / Đạt mục tiêu", value: progressedTotal, total: progressEvaluatedCount || totalStudents, rate: executiveKpis.progressRateOnEvaluated ?? 0, unit: "HS" }
  ]
  const parentMetrics = [
    { label: "PHHS ký xác nhận mục tiêu", value: parentSignedCount, total: totalStudents, rate: executiveKpis.parentSignedRate, unit: "gia đình" },
    { label: "PHHS đồng hành đa kênh", value: parentAccompaniedCount, total: totalStudents, rate: executiveKpis.parentAccompaniedRate, unit: "gia đình" },
    { label: "Xác nhận báo cáo Holland", value: parentHollandAckCount, total: hollandCompletedCount || totalStudents, rate: pct(parentHollandAckCount, hollandCompletedCount || totalStudents), unit: "gia đình" },
    { label: "Trao đổi PHHS – GVCN đã phản hồi", value: parentExchangeReplied, total: parentExchangeTotal, rate: pct(parentExchangeReplied, parentExchangeTotal), unit: "lượt" }
  ]

  const avgRates = (arr: Array<{ rate: number; total: number }>) => {
    const valid = arr.filter(x => x.total > 0)
    if (valid.length === 0) return 0
    return round1(valid.reduce((s, x) => s + x.rate, 0) / valid.length)
  }

  const triPartyPillars: PeriodicAdvisoryReportData["triPartyPillars"] = {
    gvcn: {
      title: "Trụ cột 1: GVCN / Cố vấn học tập",
      overallScore: avgRates(gvcnMetrics),
      metrics: gvcnMetrics
    },
    student: {
      title: "Trụ cột 2: Học sinh chủ động",
      overallScore: avgRates(studentMetrics),
      metrics: studentMetrics
    },
    parent: {
      title: "Trụ cột 3: Phụ huynh đồng hành",
      overallScore: avgRates(parentMetrics),
      metrics: parentMetrics
    }
  }

  // Phân bố RIASEC
  const totalRiasec = Object.values(riasecCounts).reduce((a, b) => a + b, 0)
  const hollandDistribution = (["R", "I", "A", "S", "E", "C"] as const).map(code => ({
    code,
    label: RIASEC_LABELS[code],
    count: riasecCounts[code],
    percent: pct(riasecCounts[code], totalRiasec)
  }))

  // Phân bố tiến bộ mục tiêu
  const progressDistribution: PeriodicAdvisoryReportData["progressDistribution"] = [
    { code: "ACHIEVED", label: "Đạt / Vượt mục tiêu", count: achievedCount, percent: pct(achievedCount, totalStudents) },
    { code: "MAKING_PROGRESS", label: "Đang tiến bộ", count: makingProgressCount, percent: pct(makingProgressCount, totalStudents) },
    { code: "NO_PROGRESS", label: "Chưa tiến bộ", count: noProgressCount, percent: pct(noProgressCount, totalStudents) },
    { code: "INSUFFICIENT_DATA", label: "Chưa đủ dữ liệu đánh giá", count: insufficientDataCount, percent: pct(insufficientDataCount, totalStudents) }
  ]

  // Nhận xét & Khuyến nghị tự động
  const highlights: string[] = []
  const bottlenecks: string[] = []
  const recommendations: string[] = []

  if (executiveKpis.goalsSubmittedRate >= 90) {
    highlights.push(`Tỷ lệ học sinh lập kế hoạch mục tiêu đạt mức cao (${executiveKpis.goalsSubmittedRate}% — ${goalsSubmittedCount}/${totalStudents} HS tại ${byClass.length} lớp triển khai).`)
  }
  if (executiveKpis.consultedStudentsRate >= 70) {
    highlights.push(`Công tác cố vấn 1:1 đạt độ phủ tốt (${executiveKpis.consultedStudentsRate}% với tổng cộng ${consultationSessionsCount} lượt tư vấn).`)
  }
  if (executiveKpis.progressRateOnEvaluated !== null && executiveKpis.progressRateOnEvaluated >= 75) {
    highlights.push(`Tỷ lệ học sinh tiến bộ so với mục tiêu đạt ${executiveKpis.progressRateOnEvaluated}% (${progressedTotal}/${progressEvaluatedCount} HS đã đánh giá).`)
  }
  const topClasses = byClass.filter(c => c.goalsSubmittedRate === 100 && c.consultedStudentsRate >= 90).slice(0, 4)
  if (topClasses.length > 0) {
    highlights.push(`Các lớp triển khai tiêu biểu: ${topClasses.map(c => `${c.className} (${c.homeroomTeacherName})`).join(", ")}.`)
  }

  if (goalsUnsubmittedCount > 0) {
    bottlenecks.push(`Còn ${goalsUnsubmittedCount} học sinh (${pct(goalsUnsubmittedCount, totalStudents)}%) chưa lập kế hoạch mục tiêu, cần GVCN đôn đốc hoàn thiện.`)
    recommendations.push(`Gửi danh sách ${goalsUnsubmittedCount} HS chưa lập mục tiêu cho GVCN các lớp liên quan hoàn thành trong tuần kế tiếp.`)
  }
  if (executiveKpis.parentSignedRate < 50 && totalStudents > 0) {
    bottlenecks.push(`Tỷ lệ PHHS ký xác nhận mục tiêu còn thấp (${executiveKpis.parentSignedRate}% — ${parentSignedCount}/${totalStudents} gia đình).`)
    recommendations.push(`Tăng cường truyền thông qua cổng Phụ huynh SSM và các buổi trao đổi trực tiếp để nâng tỷ lệ PHHS ký xác nhận & đồng hành lên trên 80%.`)
  }
  if (executiveKpis.consultedStudentsRate < 70 && totalStudents > 0) {
    bottlenecks.push(`Độ phủ cố vấn 1:1 hiện đạt ${executiveKpis.consultedStudentsRate}% (${consultedStudentsCount}/${totalStudents} HS), cần đẩy nhanh lịch hẹn 1:1.`)
    recommendations.push(`Phân bổ lịch cố vấn 1:1 theo tuần cho các lớp có tỷ lệ dưới 50%, ưu tiên nhóm HS cảnh báo Đỏ/Vàng.`)
  }
  if (feedbackPendingCount > 0) {
    bottlenecks.push(`Hiện có ${feedbackPendingCount} lượt phản hồi của học sinh đang chờ GVCN tiếp nhận và phản hồi.`)
    recommendations.push(`GVCN rà soát và xử lý dứt điểm ${feedbackPendingCount} phản hồi tồn đọng nhằm đảm bảo vòng lặp cố vấn khép kín.`)
  }
  if (rubricEvaluatedCount < totalStudents && totalStudents > 0) {
    recommendations.push(`Hoàn thiện đánh giá Rubric định kỳ (hiện đạt ${executiveKpis.rubricEvaluatedRate}% — ${rubricEvaluatedCount}/${totalStudents} HS) để có cơ sở đo lường tỷ lệ tiến bộ thực chất.`)
  }

  return {
    meta,
    executiveKpis,
    triPartyPillars,
    hollandDistribution,
    progressDistribution,
    byCampus,
    byGrade,
    byClass,
    unsubmittedStudents: unsubmittedStudents.sort((a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true }) ||
      a.studentName.localeCompare(b.studentName, "vi")
    ),
    attentionStudents: attentionStudents.sort((a, b) =>
      (a.statusColor === "RED" ? 0 : 1) - (b.statusColor === "RED" ? 0 : 1) ||
      a.className.localeCompare(b.className, undefined, { numeric: true })
    ),
    autoInsights: {
      highlights: highlights.length > 0 ? highlights : ["Hệ thống đang duy trì triển khai công tác Cố vấn học tập đúng kế hoạch năm học."],
      bottlenecks: bottlenecks.length > 0 ? bottlenecks : ["Không ghi nhận điểm nghẽn nghiêm trọng trong kỳ báo cáo hiện tại."],
      recommendations: recommendations.length > 0 ? recommendations : ["Tiếp tục duy trì nhịp độ cố vấn 1:1 và cập nhật minh chứng tiến bộ định kỳ."]
    }
  }
}

async function queryRawInChunks(
  buildSql: (placeholders: string) => string,
  ids: string[],
  chunkSize = 200
): Promise<any[]> {
  if (!ids.length) return []
  const results: any[] = []
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const placeholders = chunk.map(() => "?").join(",")
    const rows = await prisma.$queryRawUnsafe<any[]>(buildSql(placeholders), ...chunk).catch(() => [])
    if (Array.isArray(rows) && rows.length > 0) {
      results.push(...rows)
    }
  }
  return results
}

/**
 * Truy vấn chỉ đọc (Read-only) toàn bộ dữ liệu từ CSDL và tổng hợp Báo cáo Định kỳ Cố vấn học tập.
 */
export async function fetchPeriodicAdvisoryReport(
  params: PeriodicReportQueryParams
): Promise<PeriodicAdvisoryReportData> {
  await ensureTriPartyTables().catch(() => null)

  // 1. Xác định Năm học
  let resolvedAcademicYearId = (params.academicYearId || "").trim()
  let academicYearName = ""
  if (resolvedAcademicYearId && resolvedAcademicYearId !== "ALL") {
    const ay = await prisma.academicYear
      .findFirst({
        where: { OR: [{ id: resolvedAcademicYearId }, { name: resolvedAcademicYearId }] },
        select: { id: true, name: true }
      })
      .catch(() => null)
    if (ay) {
      resolvedAcademicYearId = ay.id
      academicYearName = ay.name
    }
  }
  if (!resolvedAcademicYearId || resolvedAcademicYearId === "ALL") {
    const activeYear = await getDefaultAcademicYear(prisma).catch(() => null)
    if (activeYear) {
      resolvedAcademicYearId = activeYear.id
      academicYearName = activeYear.name
    }
  }
  if (!academicYearName) academicYearName = "Năm học hiện hành"

  // 2. Xác định Cơ sở
  let resolvedCampusId = (params.campusId || "").trim()
  let campusLabel = "Toàn hệ thống Sky-Line"
  if (resolvedCampusId && resolvedCampusId !== "ALL") {
    const cp = await prisma.campus
      .findFirst({
        where: { OR: [{ id: resolvedCampusId }, { campusCode: resolvedCampusId }] },
        select: { id: true, campusName: true, campusCode: true }
      })
      .catch(() => null)
    if (cp) {
      resolvedCampusId = cp.id
      campusLabel = `${cp.campusCode} — ${cp.campusName}`
    }
  } else {
    resolvedCampusId = "ALL"
  }

  // 3. Khối triển khai (AdvisoryDeploymentConfig)
  const deployCfg = await getAdvisoryDeploymentConfig(resolvedAcademicYearId || "DEFAULT").catch(() => null)
  const deployedGrades = deployCfg?.deployedGrades || []
  const explicitGrades = normalizeDeployedGradesList(params.grades || [])
  const appliedGrades =
    explicitGrades.length > 0
      ? deployedGrades.length > 0
        ? explicitGrades.filter(g => deployedGrades.includes(g))
        : explicitGrades
      : deployedGrades

  // 4. Khoảng thời gian kỳ báo cáo
  const periodType: PeriodicReportType = params.periodType || "ALL_YEAR"
  const periodRange = resolvePeriodDateRange(
    periodType,
    academicYearName,
    params.month,
    params.fromDate,
    params.toDate
  )
  const term = params.term || (periodType === "MID_HK1" || periodType === "END_HK1" ? "HK1" : periodType === "MID_HK2" ? "HK2" : "ALL")

  // 5. Truy vấn Lớp & Học sinh ACTIVE (loại trừ Mầm non)
  const classWhere: any = {
    status: { not: "INACTIVE" }
  }
  if (resolvedAcademicYearId) classWhere.academicYearId = resolvedAcademicYearId
  if (resolvedCampusId !== "ALL") {
    classWhere.campusId = resolvedCampusId
  } else if (params.allowedCampusIds && params.allowedCampusIds.length > 0) {
    classWhere.campusId = { in: params.allowedCampusIds }
  }
  if (params.classId && params.classId !== "ALL") {
    classWhere.id = params.classId
  } else if (params.allowedClassIds && params.allowedClassIds.length > 0) {
    classWhere.id = { in: params.allowedClassIds }
  }

  const rawClasses = await prisma.class
    .findMany({
      where: classWhere,
      include: {
        campus: { select: { id: true, campusName: true, campusCode: true } },
        teachers: {
          include: {
            teacher: { select: { id: true, teacherName: true, phone: true } }
          }
        },
        students: {
          where: { status: "ACTIVE" },
          select: { id: true, studentCode: true, studentName: true, classId: true },
          orderBy: { studentName: "asc" }
        }
      },
      orderBy: { className: "asc" }
    })
    .catch(() => [] as any[])

  // Lọc loại trừ Mầm non + lọc theo Khối triển khai
  const filteredClasses = rawClasses.filter(cls => {
    if (isPreschoolClass(cls)) return false
    const gradeToken = normalizeGradeToken(cls.grade, cls.className)
    if (appliedGrades.length > 0 && !appliedGrades.includes(gradeToken)) return false
    return cls.students && cls.students.length > 0
  })

  // Resolve GVCN
  const teachers = await prisma.teacher
    .findMany({
      select: { id: true, userId: true, teacherCode: true, teacherName: true, phone: true, homeroomClass: true }
    })
    .catch(() => [] as any[])

  const teacherMap = new Map<string, any>()
  for (const t of teachers) {
    teacherMap.set(t.id, t)
    if (t.userId) teacherMap.set(t.userId, t)
    if (t.teacherCode) teacherMap.set(t.teacherCode, t)
    if (t.homeroomClass) teacherMap.set(t.homeroomClass, t)
  }

  const students: StudentRawInput[] = []
  for (const cls of filteredClasses) {
    const gradeToken = normalizeGradeToken(cls.grade, cls.className)
    const gradeNum = !Number.isNaN(Number(gradeToken)) ? Number(gradeToken) : 999
    const gradeLabel = gradeNum < 999 ? `Khối ${gradeNum}` : cls.grade || "Khối"

    let gvcnName = ""
    let gvcnPhone = ""
    if (cls.homeroomTeacherId) {
      const firstId = String(cls.homeroomTeacherId).split(",")[0].trim()
      const t = teacherMap.get(firstId)
      if (t) {
        gvcnName = t.teacherName
        gvcnPhone = t.phone || ""
      }
    }
    if (!gvcnName && cls.teachers && cls.teachers.length > 0) {
      const hm = cls.teachers.find((ta: any) => ta.roleInClass === "GVCN" || ta.roleInClass === "HOMEROOM") || cls.teachers[0]
      gvcnName = hm?.teacher?.teacherName || ""
      gvcnPhone = hm?.teacher?.phone || ""
    }
    if (!gvcnName && teacherMap.has(cls.className)) {
      const t = teacherMap.get(cls.className)
      gvcnName = t.teacherName
      gvcnPhone = t.phone || ""
    }

    for (const st of cls.students) {
      students.push({
        id: st.id,
        studentCode: st.studentCode || "",
        studentName: st.studentName,
        classId: cls.id,
        className: cls.className,
        gradeNum,
        gradeLabel,
        campusId: cls.campus?.id || "",
        campusCode: cls.campus?.campusCode || "CS",
        campusName: cls.campus?.campusName || "Sky-Line",
        homeroomTeacherName: gvcnName || "Chưa phân công",
        homeroomTeacherPhone: gvcnPhone
      })
    }
  }

  const meta: PeriodicAdvisoryReportData["meta"] = {
    academicYearId: resolvedAcademicYearId,
    academicYearName,
    campusId: resolvedCampusId,
    campusLabel,
    deployedGrades,
    appliedGrades,
    classId: params.classId || "ALL",
    term,
    periodType,
    periodLabel: periodRange.label,
    fromDate: periodRange.fromIso,
    toDate: periodRange.toIso,
    generatedAt: new Date().toISOString()
  }

  if (students.length === 0) {
    return buildPeriodicAdvisoryReport({
      meta,
      students: [],
      codeToAllIdsMap: {},
      goals: [],
      goalMetas: [],
      warnings: [],
      trackingLogs: [],
      consultations: [],
      feedbacks: [],
      reflections: [],
      hollandAssessments: [],
      orientationRecords: [],
      careerAssignments: [],
      intensiveTargets: [],
      termEvaluations: [],
      parentExchanges: [],
      gvbmTasks: []
    })
  }

  // Lấy toàn bộ studentId liên kết cùng studentCode để không sót dữ liệu xuyên năm
  const studentIds = students.map(s => s.id)
  const studentCodes = Array.from(new Set(students.map(s => s.studentCode).filter(Boolean)))
  const relatedStudentRecords =
    studentCodes.length > 0
      ? await prisma.student
          .findMany({
            where: { studentCode: { in: studentCodes } },
            select: { id: true, studentCode: true }
          })
          .catch(() => [] as Array<{ id: string; studentCode: string }>)
      : []

  const codeToAllIdsMap: Record<string, string[]> = {}
  for (const r of relatedStudentRecords) {
    if (!codeToAllIdsMap[r.studentCode]) codeToAllIdsMap[r.studentCode] = []
    codeToAllIdsMap[r.studentCode].push(r.id)
  }
  const allStudentIds = Array.from(new Set([...studentIds, ...relatedStudentRecords.map(r => r.id)]))

  // 6. Truy vấn song song toàn bộ các nguồn dữ liệu liên quan (Read-Only)
  const [
    goals,
    goalMetas,
    warnings,
    trackingLogs,
    consultations,
    feedbacks,
    reflections,
    hollandAssessments,
    orientationRecords,
    careerAssignments,
    intensiveTargets,
    termEvaluations,
    parentExchanges,
    gvbmTasks
  ] = await Promise.all([
    prisma.studentGoal
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        }
      })
      .catch(() => [] as any[]),
    queryRawInChunks(ph => `SELECT * FROM "StudentGoalMeta" WHERE "studentId" IN (${ph})`, allStudentIds),
    prisma.studentAdvisoryStatus
      .findMany({
        where: { studentId: { in: allStudentIds } }
      })
      .catch(() => [] as any[]),
    prisma.studentGoalTrackingLog
      .findMany({
        where: { studentId: { in: allStudentIds } }
      })
      .catch(() => [] as any[]),
    prisma.academicConsultationLog
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        },
        orderBy: { meetingDate: "desc" }
      })
      .catch(() => [] as any[]),
    queryRawInChunks(
      ph => `SELECT * FROM "StudentAdvisoryFeedback" WHERE "studentId" IN (${ph}) ORDER BY "createdAt" DESC`,
      allStudentIds
    ),
    prisma.studentReflection
      .findMany({
        where: { studentId: { in: allStudentIds } },
        orderBy: { createdAt: "desc" }
      })
      .catch(() => [] as any[]),
    prisma.studentHollandAssessment
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        }
      })
      .catch(() => [] as any[]),
    queryRawInChunks(
      ph => `SELECT * FROM "OrientationAdvisoryRecord" WHERE "studentId" IN (${ph})`,
      allStudentIds
    ),
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT * FROM "CareerGuidanceAssignment" WHERE "status" = 'ACTIVE' ${resolvedAcademicYearId ? `AND "academicYearId" = ?` : ""}`,
        ...(resolvedAcademicYearId ? [resolvedAcademicYearId] : [])
      )
      .catch(() => [] as any[]),
    prisma.learningSupportTarget
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          supportType: "CAREER_INTENSIVE",
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        },
        include: { evaluations: { select: { id: true } } }
      })
      .catch(() => [] as any[]),
    prisma.studentTermEvaluation
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        },
        orderBy: { updatedAt: "desc" }
      })
      .catch(() => [] as any[]),
    prisma.parentAdvisorExchange
      .findMany({
        where: {
          studentId: { in: allStudentIds },
          ...(resolvedAcademicYearId ? { academicYearId: resolvedAcademicYearId } : {})
        }
      })
      .catch(() => [] as any[]),
    queryRawInChunks(
      ph => `SELECT * FROM "SubjectTeacherAdvisoryTask" WHERE "studentId" IN (${ph})`,
      allStudentIds
    )
  ])

  return buildPeriodicAdvisoryReport({
    meta,
    students,
    codeToAllIdsMap,
    goals,
    goalMetas,
    warnings,
    trackingLogs,
    consultations,
    feedbacks,
    reflections,
    hollandAssessments,
    orientationRecords,
    careerAssignments,
    intensiveTargets,
    termEvaluations,
    parentExchanges,
    gvbmTasks
  })
}
