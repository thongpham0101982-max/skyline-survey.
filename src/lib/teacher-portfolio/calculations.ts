import {
  classifyScoreBucket,
  computePopulationStdDev,
  formatPercentVi,
  formatProgressDisplay,
  SCORE_BUCKETS,
} from "@/lib/department-quality/calculations"
import { evaluateStudentProgressOutcome } from "@/lib/advisory/progress-outcome"
import type {
  PortfolioAdvisoryClassRow,
  PortfolioAdvisoryProgressOutcome,
  PortfolioAdvisoryProgressSection,
  PortfolioAdvisoryStudentRow,
  PortfolioKpiItem,
  PortfolioNpsBatchItem,
  PortfolioObservationCriterionStat,
  PortfolioObservationGrowthPoint,
  PortfolioObservationMonthlyRow,
  PortfolioObservationRecord,
  PortfolioQualityClassSubjectRow,
  PortfolioQualityStudentRow,
  PortfolioTaskItem,
  PortfolioTeacherAiTierBadge,
} from "./types"

const EPS = 1e-9

export function normalizeViSearch(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
}

export function getTeacherInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return "GV"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function computeSeniorityAsOf(
  joinDate?: Date | string | null,
  joinYear?: number | null,
  asOfDate?: Date | string | null
): { years: number | null; label: string } {
  const ref = asOfDate ? new Date(asOfDate) : new Date()
  if (Number.isNaN(ref.getTime())) return { years: null, label: "Chưa cập nhật" }

  if (joinDate) {
    const jd = new Date(joinDate)
    if (!Number.isNaN(jd.getTime())) {
      const diffMs = ref.getTime() - jd.getTime()
      if (diffMs < 0) return { years: 0, label: "Chưa đến ngày vào" }
      const totalMonths =
        (ref.getFullYear() - jd.getFullYear()) * 12 + (ref.getMonth() - jd.getMonth())
      const years = Math.floor(totalMonths / 12)
      const remMonths = totalMonths % 12
      if (years <= 0) {
        return { years: 0, label: remMonths > 0 ? `${remMonths} tháng` : "< 1 tháng" }
      }
      return {
        years,
        label: remMonths > 0 ? `${years} năm ${remMonths} tháng` : `${years} năm`,
      }
    }
  }

  if (joinYear && joinYear > 1970 && joinYear <= ref.getFullYear() + 1) {
    const years = Math.max(0, ref.getFullYear() - joinYear)
    return { years, label: years === 0 ? "< 1 năm" : `${years} năm` }
  }

  return { years: null, label: "Chưa cập nhật" }
}

// ---------------------------------------------------------------------------
// 1. TASK METRICS (Deduplicated, Cancelled excluded, Overdue decoupled)
// ---------------------------------------------------------------------------

export interface RawPortfolioTaskInput {
  id: string
  taskCode?: string | null
  title: string
  category: string
  taskGroupName?: string | null
  assignedToUserId?: string | null
  collaboratorIds?: string[]
  assignedByName: string
  startDate: Date | string
  endDate: Date | string
  progress: string
  workStatus?: string | null
  acceptanceStatus?: string | null
  progressPercent?: number | null
  resultSummary?: string | null
  evidenceCount?: number
  updatedAt: Date | string
  completedAt?: Date | string | null
  acceptedAt?: Date | string | null
  sourceRoute?: string
  canOpen?: boolean
  canUpdate?: boolean
  canApprove?: boolean
}

const CANCELLED_STATES = new Set(["CANCELLED", "CANCELED", "REVOKED", "DELETED", "HUY"])
const COMPLETED_PROGRESS_STATES = new Set(["COMPLETED", "DONE", "FINISHED"])
const COMPLETED_WORK_STATES = new Set(["APPROVED", "COMPLETED", "DONE"])
const PENDING_REVIEW_STATES = new Set(["SUBMITTED", "PENDING_REVIEW", "WAITING_APPROVAL", "WAITING_CONFIRMATION"])
const IN_PROGRESS_STATES = new Set(["IN_PROGRESS", "DOING", "RETURNED", "REOPENED"])

export function classifyTaskStatusGroup(raw: {
  progress: string
  workStatus?: string | null
  acceptanceStatus?: string | null
}): {
  isCancelled: boolean
  statusGroup: PortfolioTaskItem["statusGroup"]
  statusLabel: string
  isCompleted: boolean
  waitingFor: PortfolioTaskItem["waitingFor"]
} {
  const prog = String(raw.progress || "").toUpperCase().trim()
  const ws = String(raw.workStatus || "").toUpperCase().trim()
  const acc = String(raw.acceptanceStatus || "").toUpperCase().trim()

  if (CANCELLED_STATES.has(prog) || CANCELLED_STATES.has(ws) || CANCELLED_STATES.has(acc)) {
    return {
      isCancelled: true,
      statusGroup: "NOT_STARTED",
      statusLabel: "Đã hủy",
      isCompleted: false,
      waitingFor: "NONE",
    }
  }

  if (
    COMPLETED_WORK_STATES.has(ws) ||
    (COMPLETED_PROGRESS_STATES.has(prog) && (acc === "ACCEPTED" || acc === "APPROVED" || !ws))
  ) {
    return {
      isCancelled: false,
      statusGroup: "COMPLETED",
      statusLabel: "Hoàn thành",
      isCompleted: true,
      waitingFor: "NONE",
    }
  }

  if (
    PENDING_REVIEW_STATES.has(ws) ||
    (COMPLETED_PROGRESS_STATES.has(prog) && acc === "WAITING_CONFIRMATION")
  ) {
    return {
      isCancelled: false,
      statusGroup: "PENDING_REVIEW",
      statusLabel: "Chờ duyệt",
      isCompleted: false,
      waitingFor: "REVIEWER",
    }
  }

  if (IN_PROGRESS_STATES.has(ws) || IN_PROGRESS_STATES.has(prog)) {
    return {
      isCancelled: false,
      statusGroup: "IN_PROGRESS",
      statusLabel: ws === "RETURNED" ? "Cần bổ sung" : "Đang thực hiện",
      isCompleted: false,
      waitingFor: "TEACHER",
    }
  }

  return {
    isCancelled: false,
    statusGroup: "NOT_STARTED",
    statusLabel: "Chưa bắt đầu",
    isCompleted: false,
    waitingFor: "TEACHER",
  }
}

export function computePortfolioTasksSummary(params: {
  tasks: RawPortfolioTaskInput[]
  teacherUserId: string
  dueSoonHours: number
  now?: Date
}): {
  totalValid: number
  excludedCancelledCount: number
  completedCount: number
  notStartedCount: number
  inProgressCount: number
  pendingReviewCount: number
  overdueCount: number
  dueSoonCount: number
  completedLateCount: number
  onTimeCount: number
  onTimeDenominator: number
  completionRate: number | null
  onTimeRate: number | null
  items: PortfolioTaskItem[]
  priorityItems: PortfolioTaskItem[]
} {
  const now = params.now || new Date()
  const nowMs = now.getTime()
  const dueSoonMs = Math.max(1, params.dueSoonHours || 48) * 3600 * 1000

  // Deduplicate by task.id even if teacher appears in multiple queries or roles
  const dedupMap = new Map<string, RawPortfolioTaskInput>()
  for (const t of params.tasks) {
    if (!t?.id) continue
    if (!dedupMap.has(t.id)) {
      dedupMap.set(t.id, t)
    }
  }

  let excludedCancelledCount = 0
  const items: PortfolioTaskItem[] = []

  for (const raw of dedupMap.values()) {
    const classified = classifyTaskStatusGroup(raw)
    if (classified.isCancelled) {
      excludedCancelledCount++
      continue
    }

    const isAssignee = raw.assignedToUserId === params.teacherUserId
    const isCollaborator = (raw.collaboratorIds || []).includes(params.teacherUserId)
    const teacherRole: PortfolioTaskItem["teacherRole"] =
      isAssignee && isCollaborator ? "BOTH" : isAssignee ? "ASSIGNEE" : "COLLABORATOR"

    const endMs = new Date(raw.endDate).getTime()
    const hasValidDue = !Number.isNaN(endMs)
    const completionAnchor = raw.completedAt || raw.acceptedAt || null
    const completionMs = completionAnchor ? new Date(completionAnchor).getTime() : NaN
    const hasValidCompletion = classified.isCompleted && !Number.isNaN(completionMs)

    // Overdue is decoupled from business status: applies to ANY uncompleted task past deadline (including PENDING_REVIEW)
    const isOverdue = !classified.isCompleted && hasValidDue && endMs < nowMs
    const isDueSoon =
      !classified.isCompleted && hasValidDue && !isOverdue && endMs - nowMs <= dueSoonMs

    const isCompletedLate = hasValidCompletion && hasValidDue && completionMs > endMs
    const isOnTime = hasValidCompletion && hasValidDue ? completionMs <= endMs : null

    items.push({
      id: raw.id,
      taskCode: raw.taskCode || null,
      title: raw.title,
      category: raw.category,
      taskGroupName: raw.taskGroupName || null,
      teacherRole,
      assignedByName: raw.assignedByName,
      startDate: new Date(raw.startDate).toISOString(),
      endDate: hasValidDue ? new Date(raw.endDate).toISOString() : "",
      rawStatus: raw.workStatus || raw.progress,
      statusGroup: classified.statusGroup,
      statusLabel: classified.statusLabel,
      isOverdue,
      isDueSoon,
      isCompletedLate,
      isOnTime,
      waitingFor: classified.waitingFor,
      progressPercent: raw.progressPercent ?? (classified.isCompleted ? 100 : null),
      resultSummary: raw.resultSummary || null,
      evidenceCount: raw.evidenceCount || 0,
      updatedAt: new Date(raw.updatedAt).toISOString(),
      completedAt: raw.completedAt ? new Date(raw.completedAt).toISOString() : null,
      acceptedAt: raw.acceptedAt ? new Date(raw.acceptedAt).toISOString() : null,
      sourceRoute: raw.sourceRoute || `/admin/tasks?taskId=${raw.id}`,
      canOpen: raw.canOpen ?? true,
      canUpdate: raw.canUpdate ?? false,
      canApprove: raw.canApprove ?? false,
    })
  }

  // Sort: overdue first, then due soon, then earliest deadline
  items.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1
    if (a.statusGroup === "COMPLETED" && b.statusGroup !== "COMPLETED") return 1
    if (a.statusGroup !== "COMPLETED" && b.statusGroup === "COMPLETED") return -1
    return new Date(a.endDate).getTime() - new Date(b.endDate).getTime()
  })

  const totalValid = items.length
  const completedCount = items.filter((i) => i.statusGroup === "COMPLETED").length
  const notStartedCount = items.filter((i) => i.statusGroup === "NOT_STARTED").length
  const inProgressCount = items.filter((i) => i.statusGroup === "IN_PROGRESS").length
  const pendingReviewCount = items.filter((i) => i.statusGroup === "PENDING_REVIEW").length
  const overdueCount = items.filter((i) => i.isOverdue).length
  const dueSoonCount = items.filter((i) => i.isDueSoon).length
  const completedLateCount = items.filter((i) => i.isCompletedLate).length
  const onTimeItems = items.filter((i) => i.isOnTime !== null)
  const onTimeCount = onTimeItems.filter((i) => i.isOnTime === true).length
  const onTimeDenominator = onTimeItems.length

  const completionRate =
    totalValid > 0 ? Number(((completedCount / totalValid) * 100).toFixed(1)) : null
  const onTimeRate =
    onTimeDenominator > 0 ? Number(((onTimeCount / onTimeDenominator) * 100).toFixed(1)) : null

  const priorityItems = items
    .filter((i) => i.statusGroup !== "COMPLETED")
    .slice(0, 6)

  return {
    totalValid,
    excludedCancelledCount,
    completedCount,
    notStartedCount,
    inProgressCount,
    pendingReviewCount,
    overdueCount,
    dueSoonCount,
    completedLateCount,
    onTimeCount,
    onTimeDenominator,
    completionRate,
    onTimeRate,
    items,
    priorityItems,
  }
}

// ---------------------------------------------------------------------------
// 2. KPI SUMMARY METRICS (Never defaults missing data to 0)
// ---------------------------------------------------------------------------

export function evaluateKpiStatusByDirection(params: {
  actualValue: number | null
  targetValue: number | null
  passThreshold?: number | null
  warningThreshold?: number | null
  direction: PortfolioKpiItem["direction"]
  isLocked?: boolean
}): { status: PortfolioKpiItem["evaluationStatus"]; label: string } {
  const { actualValue, targetValue, passThreshold, warningThreshold, direction, isLocked } = params

  if (actualValue === null || actualValue === undefined || Number.isNaN(actualValue)) {
    return { status: "NO_DATA", label: "Chưa có dữ liệu" }
  }

  if (targetValue === null || targetValue === undefined || Number.isNaN(targetValue)) {
    return { status: "UNASSIGNED", label: "Chưa giao" }
  }

  const pass = passThreshold ?? targetValue

  if (direction === "LOWER_IS_BETTER") {
    if (actualValue <= pass + EPS) return { status: "PASS", label: "Đạt" }
    if (!isLocked && warningThreshold !== null && warningThreshold !== undefined && actualValue <= warningThreshold + EPS) {
      return { status: "WARNING", label: "Cần theo dõi" }
    }
    return isLocked ? { status: "FAIL", label: "Chưa đạt" } : { status: "TRACKING", label: "Đang theo dõi" }
  }

  if (direction === "HIGHER_IS_BETTER") {
    if (actualValue >= pass - EPS) return { status: "PASS", label: "Đạt" }
    if (!isLocked && warningThreshold !== null && warningThreshold !== undefined && actualValue >= warningThreshold - EPS) {
      return { status: "WARNING", label: "Cần theo dõi" }
    }
    return isLocked ? { status: "FAIL", label: "Chưa đạt" } : { status: "TRACKING", label: "Đang theo dõi" }
  }

  return isLocked ? { status: "TRACKING", label: "Đã ghi nhận" } : { status: "TRACKING", label: "Đang theo dõi" }
}

export function summarizePortfolioKpis(items: PortfolioKpiItem[]): {
  passedCount: number
  evaluatedCount: number
  unmeasuredCount: number
  totalAssignedCount: number
  hasConfiguredCompositeFormula: boolean
  compositeScore: number | null
  compositeScoreDisplay: string | null
  watchItems: PortfolioKpiItem[]
} {
  const totalAssignedCount = items.length
  const evaluated = items.filter(
    (i) => i.evaluationStatus !== "NO_DATA" && i.evaluationStatus !== "UNASSIGNED"
  )
  const unmeasuredCount = totalAssignedCount - evaluated.length
  const passedCount = evaluated.filter((i) => i.evaluationStatus === "PASS").length

  // Only compute composite KPI score when weights are explicitly configured on evaluated WorkHub KPIs
  const weightedEvaluated = evaluated.filter(
    (i) => i.sourceType === "WORKHUB_KPI" && i.weight !== null && i.weight > 0 && i.actualValue !== null && i.targetValue !== null && i.targetValue > 0
  )
  const totalWeight = weightedEvaluated.reduce((acc, i) => acc + (i.weight || 0), 0)
  const hasConfiguredCompositeFormula = weightedEvaluated.length > 0 && totalWeight > 0

  let compositeScore: number | null = null
  if (hasConfiguredCompositeFormula) {
    let weightedSum = 0
    for (const item of weightedEvaluated) {
      const w = item.weight || 0
      const ratio =
        item.direction === "LOWER_IS_BETTER"
          ? item.actualValue! <= item.targetValue!
            ? 100
            : Math.max(0, (item.targetValue! / Math.max(item.actualValue!, EPS)) * 100)
          : Math.min(100, (item.actualValue! / item.targetValue!) * 100)
      weightedSum += ratio * w
    }
    compositeScore = Number((weightedSum / totalWeight).toFixed(1))
  }

  const watchItems = items
    .filter((i) => i.evaluationStatus === "FAIL" || i.evaluationStatus === "WARNING" || i.evaluationStatus === "TRACKING")
    .slice(0, 6)

  return {
    passedCount,
    evaluatedCount: evaluated.length,
    unmeasuredCount,
    totalAssignedCount,
    hasConfiguredCompositeFormula,
    compositeScore,
    compositeScoreDisplay: compositeScore !== null ? `${compositeScore}%` : null,
    watchItems,
  }
}

// ---------------------------------------------------------------------------
// 3. QUALITY & STUDENT PROGRESS (STDEV.P, Progress %, NO Average Score!)
// ---------------------------------------------------------------------------

export interface PairedScoreInput {
  studentId: string
  studentCode: string
  studentName: string
  className: string
  subjectName: string
  baselineScore: number | null
  currentScore: number | null
}

/**
 * Pure computation of quality & progress metrics for a set of student-subject records.
 * Strictly follows Sky-Line rules:
 * - Progress = improved / paired * 100% (equal & declined stay in denominator)
 * - Both STDEV.P (KSĐN & current) computed on the exact same paired set
 * - Full score distribution computed on all valid current scores (even when paired = 0)
 * - Zero average score / mean delta surfaced
 */
export function computeQualityProgressMetrics(
  records: PairedScoreInput[],
  standardThreshold = 5.0
): {
  validResultCount: number
  standardMetCount: number
  standardMetRate: number | null
  scoreDistribution: Array<{ bucketId: string; shortLabel: string; count: number; rate: number }>
  pairedCount: number
  improvedCount: number
  unchangedCount: number
  declinedCount: number
  missingPairCount: number
  improvedRate: number | null
  improvedDisplay: string
  baselineStdDev: number | null
  currentStdDev: number | null
  students: PortfolioQualityStudentRow[]
} {
  const validCurrentScores: number[] = []
  const pairedBaselineScores: number[] = []
  const pairedCurrentScores: number[] = []
  const bucketCounts = new Map<string, number>()
  SCORE_BUCKETS.forEach((b) => bucketCounts.set(b.id, 0))

  let standardMetCount = 0
  let improvedCount = 0
  let unchangedCount = 0
  let declinedCount = 0
  let missingPairCount = 0

  const students: PortfolioQualityStudentRow[] = []

  for (const r of records) {
    const hasCurrent = r.currentScore !== null && r.currentScore !== undefined && !Number.isNaN(r.currentScore)
    const hasBaseline = r.baselineScore !== null && r.baselineScore !== undefined && !Number.isNaN(r.baselineScore)

    if (hasCurrent) {
      const cur = Number(r.currentScore)
      validCurrentScores.push(cur)
      if (cur >= standardThreshold - EPS) standardMetCount++
      const bucketId = classifyScoreBucket(cur)
      bucketCounts.set(bucketId, (bucketCounts.get(bucketId) || 0) + 1)
    }

    if (hasCurrent && hasBaseline) {
      const base = Number(r.baselineScore)
      const cur = Number(r.currentScore)
      pairedBaselineScores.push(base)
      pairedCurrentScores.push(cur)
      const delta = Number((cur - base).toFixed(2))
      let trend: PortfolioQualityStudentRow["trend"] = "UNCHANGED"
      if (delta > EPS) {
        trend = "IMPROVED"
        improvedCount++
      } else if (delta < -EPS) {
        trend = "DECLINED"
        declinedCount++
      } else {
        unchangedCount++
      }
      students.push({
        studentId: r.studentId,
        studentCode: r.studentCode,
        studentName: r.studentName,
        className: r.className,
        subjectName: r.subjectName,
        baselineScore: base,
        currentScore: cur,
        delta,
        trend,
      })
    } else if (hasCurrent || hasBaseline) {
      missingPairCount++
      students.push({
        studentId: r.studentId,
        studentCode: r.studentCode,
        studentName: r.studentName,
        className: r.className,
        subjectName: r.subjectName,
        baselineScore: hasBaseline ? Number(r.baselineScore) : null,
        currentScore: hasCurrent ? Number(r.currentScore) : null,
        delta: null,
        trend: "MISSING_PAIR",
      })
    }
  }

  const validResultCount = validCurrentScores.length
  const pairedCount = pairedCurrentScores.length
  const standardMetRate =
    validResultCount > 0 ? Number(((standardMetCount / validResultCount) * 100).toFixed(1)) : null
  const improvedRate =
    pairedCount > 0 ? Number(((improvedCount / pairedCount) * 100).toFixed(1)) : null

  const scoreDistribution = SCORE_BUCKETS.map((b) => {
    const count = bucketCounts.get(b.id) || 0
    return {
      bucketId: b.id,
      shortLabel: b.shortLabel,
      count,
      rate: validResultCount > 0 ? Number(((count / validResultCount) * 100).toFixed(1)) : 0,
    }
  })

  return {
    validResultCount,
    standardMetCount,
    standardMetRate,
    scoreDistribution,
    pairedCount,
    improvedCount,
    unchangedCount,
    declinedCount,
    missingPairCount,
    improvedRate,
    improvedDisplay: formatProgressDisplay(improvedCount, pairedCount),
    baselineStdDev: computePopulationStdDev(pairedBaselineScores),
    currentStdDev: computePopulationStdDev(pairedCurrentScores),
    students,
  }
}

// ---------------------------------------------------------------------------
// 4. NPS METRICS (Promoters 9-10 minus Detractors 0-6, Passives 7-8 in denom)
// ---------------------------------------------------------------------------

export function computeNpsMetrics(scores: number[]): {
  responseCount: number
  promoterCount: number
  passiveCount: number
  detractorCount: number
  promoterRate: number | null
  passiveRate: number | null
  detractorRate: number | null
  npsScore: number | null
} {
  const valid = scores.filter((s) => typeof s === "number" && !Number.isNaN(s) && s >= 0 && s <= 10)
  const responseCount = valid.length
  if (responseCount === 0) {
    return {
      responseCount: 0,
      promoterCount: 0,
      passiveCount: 0,
      detractorCount: 0,
      promoterRate: null,
      passiveRate: null,
      detractorRate: null,
      npsScore: null,
    }
  }

  let promoterCount = 0
  let passiveCount = 0
  let detractorCount = 0
  for (const s of valid) {
    if (s >= 9) promoterCount++
    else if (s >= 7) passiveCount++
    else detractorCount++
  }

  const promoterRate = Number(((promoterCount / responseCount) * 100).toFixed(1))
  const passiveRate = Number(((passiveCount / responseCount) * 100).toFixed(1))
  const detractorRate = Number(((detractorCount / responseCount) * 100).toFixed(1))
  const npsScore = Math.round(((promoterCount - detractorCount) / responseCount) * 100)

  return {
    responseCount,
    promoterCount,
    passiveCount,
    detractorCount,
    promoterRate,
    passiveRate,
    detractorRate,
    npsScore,
  }
}

export function formatNpsSigned(nps: number | null): string {
  if (nps === null || nps === undefined || Number.isNaN(nps)) return "—"
  return nps > 0 ? `+${nps}` : String(nps)
}

export function formatQualityRate(rate: number | null): string {
  return formatPercentVi(rate, 1)
}

// ---------------------------------------------------------------------------
// 5. OBSERVATION MONTHLY STATS & COMPETENCY GROWTH ANALYTICS
// ---------------------------------------------------------------------------

export const SKYLINE_OBSERVATION_CRITERIA_META: Array<{
  index: number
  code: string
  shortName: string
  standardName: string
  maxScore: number
}> = [
  { index: 1, code: "TC 1", shortName: "Chuẩn bị giáo án & KH bài dạy", standardName: "Tiêu chuẩn 1: Phương tiện (3đ)", maxScore: 1.5 },
  { index: 2, code: "TC 2", shortName: "Sử dụng đồ dùng, thiết bị dạy học", standardName: "Tiêu chuẩn 1: Phương tiện (3đ)", maxScore: 1.5 },
  { index: 3, code: "TC 3", shortName: "Nội dung chính xác, khoa học, hấp dẫn", standardName: "Tiêu chuẩn 2: Nội dung (5đ)", maxScore: 2.0 },
  { index: 4, code: "TC 4", shortName: "Tính hệ thống & làm rõ trọng tâm", standardName: "Tiêu chuẩn 2: Nội dung (5đ)", maxScore: 2.0 },
  { index: 5, code: "TC 5", shortName: "Liên hệ thực tế & tính giáo dục", standardName: "Tiêu chuẩn 2: Nội dung (5đ)", maxScore: 1.0 },
  { index: 6, code: "TC 6", shortName: "Không đọc chép, phát hiện khó khăn HS", standardName: "Tiêu chuẩn 3: Phương pháp (9đ)", maxScore: 2.0 },
  { index: 7, code: "TC 7", shortName: "Tổ chức HS học tập tích cực, hợp tác", standardName: "Tiêu chuẩn 3: Phương pháp (9đ)", maxScore: 3.0 },
  { index: 8, code: "TC 8", shortName: "Linh hoạt khâu lên lớp & phân phối TG", standardName: "Tiêu chuẩn 3: Phương pháp (9đ)", maxScore: 2.0 },
  { index: 9, code: "TC 9", shortName: "Kết hợp phương pháp & thảo luận HS", standardName: "Tiêu chuẩn 3: Phương pháp (9đ)", maxScore: 2.0 },
  { index: 10, code: "TC 10", shortName: "Kiểm tra đánh giá & HS nắm vững bài", standardName: "Tiêu chuẩn 4: Kết quả (3đ)", maxScore: 2.0 },
  { index: 11, code: "TC 11", shortName: "Tiết dạy nhuần nhuyễn, sáng tạo", standardName: "Tiêu chuẩn 4: Kết quả (3đ)", maxScore: 1.0 },
]

export interface RawObserverRegistrationMonthInput {
  date: Date | string
  isDoublePeriod: boolean
  isApproved: boolean
  hasEvaluation: boolean
}

function toMonthKey(d: Date | string): string {
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return ""
  const yyyy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, "0")
  return `${yyyy}-${mm}`
}

function formatMonthLabel(monthKey: string): { monthLabel: string; shortLabel: string } {
  const [y, m] = monthKey.split("-")
  return {
    monthLabel: `Tháng ${m}/${y}`,
    shortLabel: `T${m}`,
  }
}

export function computeObservationMonthlyAndGrowth(params: {
  academicYearStart: Date | string
  academicYearEnd: Date | string
  hostRecords: PortfolioObservationRecord[]
  observerRegs: RawObserverRegistrationMonthInput[]
  plannedTaught: number | null
  plannedTaughtUnit: string | null
  plannedObserved: number | null
  plannedObservedUnit: string | null
  now?: Date
}): {
  monthlyStats: PortfolioObservationMonthlyRow[]
  growthSeries: PortfolioObservationGrowthPoint[]
  criteriaProfile: PortfolioObservationCriterionStat[]
  monthsPassedTaught: number
  monthsPassedObserved: number
  elapsedMonthsCount: number
  growthDeltaScore: number | null
  excellentCount: number
  goodCount: number
} {
  const now = params.now || new Date()
  const currentMonthKey = toMonthKey(now)
  const isTaughtMonthly = Boolean(params.plannedTaught && params.plannedTaught > 0 && params.plannedTaughtUnit === "tháng")
  const isObservedMonthly = Boolean(params.plannedObserved && params.plannedObserved > 0 && params.plannedObservedUnit === "tháng")

  // 1. Build ordered month keys covering the academic year (Aug..May or start..end) + any record months
  const monthKeySet = new Set<string>()
  const startDt = new Date(params.academicYearStart)
  const endDt = new Date(params.academicYearEnd)
  if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())) {
    const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), 1)
    const endCap = new Date(endDt.getFullYear(), endDt.getMonth(), 1)
    let guard = 0
    while (cursor <= endCap && guard < 15) {
      monthKeySet.add(toMonthKey(cursor))
      cursor.setMonth(cursor.getMonth() + 1)
      guard++
    }
  }
  for (const rec of params.hostRecords) {
    const mk = toMonthKey(rec.date)
    if (mk) monthKeySet.add(mk)
  }
  for (const reg of params.observerRegs) {
    const mk = toMonthKey(reg.date)
    if (mk) monthKeySet.add(mk)
  }

  const orderedMonths = Array.from(monthKeySet).sort()

  // 2. Group host slots by month (1 taught slot with multiple observers counts ONCE for taught periods!)
  const taughtSlotsByMonth = new Map<string, Map<string, { weight: number; approved: boolean; pending: boolean }>>()
  const approvedEvalsByMonth = new Map<string, PortfolioObservationRecord[]>()

  for (const rec of params.hostRecords) {
    const mk = toMonthKey(rec.date)
    if (!mk) continue
    const slotMap = taughtSlotsByMonth.get(mk) || new Map()
    const prev = slotMap.get(rec.slotId) || { weight: rec.periodWeight, approved: false, pending: false }
    if (rec.isApproved) prev.approved = true
    else if (rec.evaluationId) prev.pending = true
    slotMap.set(rec.slotId, prev)
    taughtSlotsByMonth.set(mk, slotMap)

    if (rec.isApproved && rec.totalScore !== null && rec.totalScore !== undefined) {
      const list = approvedEvalsByMonth.get(mk) || []
      list.push(rec)
      approvedEvalsByMonth.set(mk, list)
    }
  }

  // Group observer registrations by month
  const observedByMonth = new Map<string, { approved: number; pending: number }>()
  for (const reg of params.observerRegs) {
    const mk = toMonthKey(reg.date)
    if (!mk) continue
    const w = reg.isDoublePeriod ? 2 : 1
    const bucket = observedByMonth.get(mk) || { approved: 0, pending: 0 }
    if (reg.isApproved) bucket.approved += w
    else if (reg.hasEvaluation) bucket.pending += w
    observedByMonth.set(mk, bucket)
  }

  let monthsPassedTaught = 0
  let monthsPassedObserved = 0
  let elapsedMonthsCount = 0

  const monthlyStats: PortfolioObservationMonthlyRow[] = orderedMonths.map((mk) => {
    const { monthLabel, shortLabel } = formatMonthLabel(mk)
    const isUpcoming = mk > currentMonthKey
    if (!isUpcoming) elapsedMonthsCount++

    const slotMap = taughtSlotsByMonth.get(mk)
    let taughtApproved = 0
    let taughtPending = 0
    if (slotMap) {
      for (const s of slotMap.values()) {
        if (s.approved) taughtApproved += s.weight
        else if (s.pending) taughtPending += s.weight
      }
    }

    const obsBucket = observedByMonth.get(mk) || { approved: 0, pending: 0 }
    const taughtQuota = isTaughtMonthly ? params.plannedTaught : null
    const observedQuota = isObservedMonthly ? params.plannedObserved : null

    let taughtStatus: PortfolioObservationMonthlyRow["taughtStatus"] = "NO_QUOTA"
    let taughtStatusLabel = "Không định mức tháng"
    if (taughtQuota !== null) {
      if (taughtApproved >= taughtQuota) {
        taughtStatus = "PASS"
        taughtStatusLabel = "Đạt chỉ tiêu"
        monthsPassedTaught++
      } else if (isUpcoming) {
        taughtStatus = "UPCOMING"
        taughtStatusLabel = "Chưa tới kỳ"
      } else {
        taughtStatus = "SHORTFALL"
        taughtStatusLabel = `Thiếu ${taughtQuota - taughtApproved} tiết`
      }
    }

    let observedStatus: PortfolioObservationMonthlyRow["observedStatus"] = "NO_QUOTA"
    let observedStatusLabel = "Không định mức tháng"
    if (observedQuota !== null) {
      if (obsBucket.approved >= observedQuota) {
        observedStatus = "PASS"
        observedStatusLabel = "Đạt chỉ tiêu"
        monthsPassedObserved++
      } else if (isUpcoming) {
        observedStatus = "UPCOMING"
        observedStatusLabel = "Chưa tới kỳ"
      } else {
        observedStatus = "SHORTFALL"
        observedStatusLabel = `Thiếu ${observedQuota - obsBucket.approved} tiết`
      }
    }

    const evals = approvedEvalsByMonth.get(mk) || []
    const avgScore =
      evals.length > 0
        ? Number((evals.reduce((a, e) => a + (e.totalScore || 0), 0) / evals.length).toFixed(2))
        : null

    const ratingCounts = new Map<string, number>()
    for (const e of evals) {
      if (e.overallRating) {
        ratingCounts.set(e.overallRating, (ratingCounts.get(e.overallRating) || 0) + 1)
      }
    }
    const ratingsSummary =
      ratingCounts.size > 0
        ? Array.from(ratingCounts.entries())
            .map(([k, v]) => `${v} ${k}`)
            .join(", ")
        : "—"

    return {
      monthKey: mk,
      monthLabel,
      shortLabel,
      taughtApproved,
      taughtPending,
      taughtQuota,
      taughtStatus,
      taughtStatusLabel,
      observedApproved: obsBucket.approved,
      observedPending: obsBucket.pending,
      observedQuota,
      observedStatus,
      observedStatusLabel,
      evaluatedCount: evals.length,
      averageScore: avgScore,
      ratingsSummary,
    }
  })

  // 3. Build chronological growth series from approved evaluations with totalScore
  const chronologicalApproved = params.hostRecords
    .filter((r) => r.isApproved && r.totalScore !== null && r.totalScore !== undefined)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  const sumCriteriaRange = (rec: PortfolioObservationRecord, startIdx: number, endIdx: number): number | null => {
    const vals = rec.criteriaScores
      .filter((c) => c.index >= startIdx && c.index <= endIdx && c.score !== null && c.score !== undefined)
      .map((c) => Number(c.score))
    if (vals.length === 0) return null
    return Number(vals.reduce((a, b) => a + b, 0).toFixed(2))
  }

  let excellentCount = 0
  let goodCount = 0
  const growthSeries: PortfolioObservationGrowthPoint[] = chronologicalApproved.map((rec, idx) => {
    const ratingLow = String(rec.overallRating || "").toLowerCase()
    if (ratingLow.includes("giỏi") || ratingLow.includes("tốt") || ratingLow.includes("xuất sắc")) {
      excellentCount++
    } else if (ratingLow.includes("khá")) {
      goodCount++
    }
    const dt = new Date(rec.date)
    const shortDate = Number.isNaN(dt.getTime())
      ? `#${idx + 1}`
      : `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`
    return {
      evaluationId: rec.evaluationId || `${rec.slotId}_${idx}`,
      date: rec.date,
      dateVi: rec.dateVi,
      shortDate,
      monthKey: toMonthKey(rec.date),
      className: rec.className,
      subjectName: rec.subjectName,
      topic: rec.topic,
      observerName: rec.observerName || "Người dự giờ",
      totalScore: Number(rec.totalScore),
      overallRating: rec.overallRating,
      std1PhuongTien: sumCriteriaRange(rec, 1, 2),
      std2NoiDung: sumCriteriaRange(rec, 3, 5),
      std3PhuongPhap: sumCriteriaRange(rec, 6, 9),
      std4KetQua: sumCriteriaRange(rec, 10, 11),
    }
  })

  const growthDeltaScore =
    growthSeries.length >= 2
      ? Number((growthSeries[growthSeries.length - 1].totalScore - growthSeries[0].totalScore).toFixed(2))
      : null

  // 4. Build 11-criteria normalized achievement profile (with early-half vs recent-half growth)
  const splitIdx = Math.floor(chronologicalApproved.length / 2)
  const earlyHalf = chronologicalApproved.length >= 2 ? chronologicalApproved.slice(0, splitIdx) : []
  const recentHalf = chronologicalApproved.length >= 2 ? chronologicalApproved.slice(splitIdx) : []

  const criteriaProfile: PortfolioObservationCriterionStat[] = SKYLINE_OBSERVATION_CRITERIA_META.map((meta) => {
    const extractVals = (list: PortfolioObservationRecord[]) =>
      list
        .map((r) => r.criteriaScores.find((c) => c.index === meta.index)?.score)
        .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v))

    const allVals = extractVals(chronologicalApproved)
    const avgScore =
      allVals.length > 0
        ? Number((allVals.reduce((a, b) => a + b, 0) / allVals.length).toFixed(2))
        : null
    const achievementPercent =
      avgScore !== null && meta.maxScore > 0
        ? Math.min(100, Number(((avgScore / meta.maxScore) * 100).toFixed(1)))
        : null

    const earlyVals = extractVals(earlyHalf)
    const recentVals = extractVals(recentHalf)
    const earlyAvgPercent =
      earlyVals.length > 0
        ? Math.min(100, Number((((earlyVals.reduce((a, b) => a + b, 0) / earlyVals.length) / meta.maxScore) * 100).toFixed(1)))
        : null
    const recentAvgPercent =
      recentVals.length > 0
        ? Math.min(100, Number((((recentVals.reduce((a, b) => a + b, 0) / recentVals.length) / meta.maxScore) * 100).toFixed(1)))
        : null
    const deltaPercent =
      earlyAvgPercent !== null && recentAvgPercent !== null
        ? Number((recentAvgPercent - earlyAvgPercent).toFixed(1))
        : null

    return {
      ...meta,
      avgScore,
      achievementPercent,
      earlyAvgPercent,
      recentAvgPercent,
      deltaPercent,
      sampleCount: allVals.length,
    }
  })

  return {
    monthlyStats,
    growthSeries,
    criteriaProfile,
    monthsPassedTaught,
    monthsPassedObserved,
    elapsedMonthsCount,
    growthDeltaScore,
    excellentCount,
    goodCount,
  }
}

// ---------------------------------------------------------------------------
// 6. DEDUPLICATION HELPERS
// ---------------------------------------------------------------------------

export function deduplicateByKey<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const item of items) {
    const key = getKey(item)
    if (!seen.has(key)) {
      seen.add(key)
      result.push(item)
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// 7. GVCN ACADEMIC ADVISORY PROGRESS METRICS (Reconciled with Advisory module)
// ---------------------------------------------------------------------------

export interface RawAdvisoryClassInput {
  classId: string
  className: string
  campusId: string
  campusCode: string
  campusName: string
  grade: string
  level: string
}

export interface RawAdvisoryStudentInput {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  goals: Array<{
    achievementLevel?: string | null
    progressOutcome?: string | null
  }>
  trackingLogs: Array<{
    progressStatus?: string | null
    goalCompletionLevel?: number | null
  }>
  termEvaluations: Array<{
    term?: string | null
    semester?: string | null
    goalCompletionLevel?: number | null
  }>
  consultationLogs: Array<{
    meetingDate?: Date | string | null
    notes?: string | null
    content?: string | null
    status?: string | null
  }>
  statusColor?: string | null
}

const ADVISORY_OUTCOME_LABELS: Record<PortfolioAdvisoryProgressOutcome, string> = {
  ACHIEVED: "Đạt mục tiêu",
  MAKING_PROGRESS: "Có tiến bộ",
  NO_PROGRESS: "Chưa tiến bộ",
  INSUFFICIENT_DATA: "Chưa đánh giá",
}

export function isPreschoolAdvisoryClass(cls: {
  level?: string | null
  grade?: string | null
  className?: string | null
}): boolean {
  const lvl = String(cls.level || "").toLowerCase()
  const grd = String(cls.grade || "").toLowerCase()
  const name = String(cls.className || "").toLowerCase()
  return (
    lvl.includes("mầm") ||
    lvl.includes("mam") ||
    lvl.includes("preschool") ||
    name.includes("mầm") ||
    name.includes("mam") ||
    ["mam", "choi", "la", "nha_tre", "mam_non"].includes(grd)
  )
}

export function isValidAdvisoryConsultationLog(log: {
  notes?: string | null
  content?: string | null
  status?: string | null
}): boolean {
  const notes = String(log.notes || "").toLowerCase()
  if (notes.includes("[gradeperiod:") || notes.includes("trao đổi giữa gvcn")) {
    return false
  }
  const status = String(log.status || "").toUpperCase().trim()
  if (status === "DRAFT" || status === "CANCELLED" || status === "SCHEDULED") {
    return false
  }
  return true
}

function roundPercent1(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null
  return Number(((numerator / denominator) * 100).toFixed(1))
}

function formatDateShortVi(d?: Date | string | null): string | null {
  if (!d) return null
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return null
  const dd = String(dt.getDate()).padStart(2, "0")
  const mm = String(dt.getMonth() + 1).padStart(2, "0")
  const yyyy = dt.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

export function computeAdvisoryProgressSection(params: {
  classes: RawAdvisoryClassInput[]
  students: RawAdvisoryStudentInput[]
  deployedGrades: string[]
  appliedTerm: string
  appliedTermLabel: string
  canViewStudentDetails: boolean
  sourceRoute: string
}): PortfolioAdvisoryProgressSection {
  const {
    classes,
    students,
    deployedGrades,
    appliedTerm,
    appliedTermLabel,
    canViewStudentDetails,
    sourceRoute,
  } = params

  if (classes.length === 0) {
    return {
      isAssigned: false,
      deployedGrades,
      appliedTerm,
      appliedTermLabel,
      totalClasses: 0,
      totalStudents: 0,
      withGoalsCount: 0,
      withGoalsRate: null,
      consultedStudentsCount: 0,
      consultedRate: null,
      totalConsultationSessions: 0,
      consultedEvaluatedCount: 0,
      consultedAchievedCount: 0,
      consultedMakingProgressCount: 0,
      consultedProgressedCount: 0,
      consultedNoProgressCount: 0,
      consultedInsufficientDataCount: 0,
      progressRateAfterConsultation: null,
      progressDisplayAfterConsultation: "—",
      evaluatedCount: 0,
      achievedCount: 0,
      makingProgressCount: 0,
      progressedCount: 0,
      noProgressCount: 0,
      insufficientDataCount: 0,
      overallProgressRate: null,
      overallProgressDisplay: "—",
      rows: [],
      canViewStudentDetails,
      sourceRoute,
      note: null,
    }
  }

  const studentsByClass = new Map<string, RawAdvisoryStudentInput[]>()
  for (const st of students) {
    const arr = studentsByClass.get(st.classId) || []
    arr.push(st)
    studentsByClass.set(st.classId, arr)
  }

  const activeTermUpper = String(appliedTerm || "").trim().toUpperCase()
  const classRows: PortfolioAdvisoryClassRow[] = []

  for (const cls of classes) {
    const clsStudents = studentsByClass.get(cls.classId) || []
    const studentRows: PortfolioAdvisoryStudentRow[] = []

    let withGoalsCount = 0
    let consultedStudentsCount = 0
    let totalConsultationSessions = 0

    let consultedAchievedCount = 0
    let consultedMakingProgressCount = 0
    let consultedNoProgressCount = 0
    let consultedInsufficientDataCount = 0

    let achievedCount = 0
    let makingProgressCount = 0
    let noProgressCount = 0
    let insufficientDataCount = 0

    for (const st of clsStudents) {
      const validConsults = (st.consultationLogs || []).filter(isValidAdvisoryConsultationLog)
      validConsults.sort((a, b) => {
        const ta = a.meetingDate ? new Date(a.meetingDate).getTime() : 0
        const tb = b.meetingDate ? new Date(b.meetingDate).getTime() : 0
        return tb - ta
      })

      const goalCount = (st.goals || []).length
      const hasGoals = goalCount > 0
      const consultationCount = validConsults.length
      const isConsulted = consultationCount > 0
      const latestConsultationDateVi =
        validConsults.length > 0 ? formatDateShortVi(validConsults[0].meetingDate) : null

      if (hasGoals) withGoalsCount += 1
      if (isConsulted) {
        consultedStudentsCount += 1
        totalConsultationSessions += consultationCount
      }

      const outcome = evaluateStudentProgressOutcome({
        goals: st.goals || [],
        trackingLogs: st.trackingLogs || [],
        termEvaluations: st.termEvaluations || [],
        term: appliedTerm,
      })

      if (outcome === "ACHIEVED") achievedCount += 1
      else if (outcome === "MAKING_PROGRESS") makingProgressCount += 1
      else if (outcome === "NO_PROGRESS") noProgressCount += 1
      else insufficientDataCount += 1

      if (isConsulted) {
        if (outcome === "ACHIEVED") consultedAchievedCount += 1
        else if (outcome === "MAKING_PROGRESS") consultedMakingProgressCount += 1
        else if (outcome === "NO_PROGRESS") consultedNoProgressCount += 1
        else consultedInsufficientDataCount += 1
      }

      const matchedEval =
        (st.termEvaluations || []).find(
          (e) =>
            activeTermUpper &&
            (String(e.term || "").toUpperCase() === activeTermUpper ||
              String(e.semester || "").toUpperCase() === activeTermUpper)
        ) ||
        (st.termEvaluations || [])[0] ||
        null
      const rubricLevel =
        matchedEval && Number(matchedEval.goalCompletionLevel || 0) > 0
          ? Number(matchedEval.goalCompletionLevel)
          : null

      const evidenceParts: string[] = []
      if (isConsulted) {
        evidenceParts.push(`${consultationCount} phiên 1:1`)
      } else {
        evidenceParts.push("Chưa có phiên 1:1")
      }
      if (rubricLevel !== null) {
        evidenceParts.push(`Rubric ${rubricLevel}/5`)
      } else if ((st.trackingLogs || []).length > 0) {
        evidenceParts.push(`${st.trackingLogs.length} mốc theo dõi`)
      } else if (hasGoals) {
        evidenceParts.push(`${goalCount} mục tiêu SMART`)
      } else {
        evidenceParts.push("Chưa lập mục tiêu")
      }

      const rawColor = String(st.statusColor || "").toUpperCase()
      const statusColor: PortfolioAdvisoryStudentRow["statusColor"] = !hasGoals
        ? "UNSUBMITTED"
        : rawColor === "RED" || rawColor === "YELLOW" || rawColor === "GREEN"
          ? (rawColor as "RED" | "YELLOW" | "GREEN")
          : "GREEN"

      studentRows.push({
        studentId: st.studentId,
        studentCode: st.studentCode,
        studentName: st.studentName,
        classId: cls.classId,
        className: cls.className,
        hasGoals,
        goalCount,
        consultationCount,
        isConsulted,
        latestConsultationDateVi,
        statusColor,
        progressOutcome: outcome,
        progressOutcomeLabel: ADVISORY_OUTCOME_LABELS[outcome],
        rubricLevel,
        evidenceSummary: evidenceParts.join(" • "),
      })
    }

    const totalStudents = clsStudents.length
    const consultedProgressedCount = consultedAchievedCount + consultedMakingProgressCount
    const consultedEvaluatedCount = consultedProgressedCount + consultedNoProgressCount
    const progressRateAfterConsultation = roundPercent1(
      consultedProgressedCount,
      consultedEvaluatedCount
    )

    const progressedCount = achievedCount + makingProgressCount
    const evaluatedCount = progressedCount + noProgressCount
    const overallProgressRate = roundPercent1(progressedCount, evaluatedCount)

    // Sort students: consulted first, then outcome priority, then name
    const outcomeOrder: Record<PortfolioAdvisoryProgressOutcome, number> = {
      ACHIEVED: 0,
      MAKING_PROGRESS: 1,
      NO_PROGRESS: 2,
      INSUFFICIENT_DATA: 3,
    }
    studentRows.sort((a, b) => {
      if (a.isConsulted !== b.isConsulted) return a.isConsulted ? -1 : 1
      if (outcomeOrder[a.progressOutcome] !== outcomeOrder[b.progressOutcome]) {
        return outcomeOrder[a.progressOutcome] - outcomeOrder[b.progressOutcome]
      }
      return a.studentName.localeCompare(b.studentName, "vi")
    })

    classRows.push({
      classId: cls.classId,
      className: cls.className,
      campusId: cls.campusId,
      campusCode: cls.campusCode,
      campusName: cls.campusName,
      grade: cls.grade,
      level: cls.level,
      totalStudents,
      withGoalsCount,
      withGoalsRate: roundPercent1(withGoalsCount, totalStudents),
      consultedStudentsCount,
      consultedRate: roundPercent1(consultedStudentsCount, totalStudents),
      totalConsultationSessions,
      consultedEvaluatedCount,
      consultedAchievedCount,
      consultedMakingProgressCount,
      consultedProgressedCount,
      consultedNoProgressCount,
      consultedInsufficientDataCount,
      progressRateAfterConsultation,
      progressDisplayAfterConsultation: formatProgressDisplay(
        consultedProgressedCount,
        consultedEvaluatedCount
      ),
      evaluatedCount,
      achievedCount,
      makingProgressCount,
      progressedCount,
      noProgressCount,
      insufficientDataCount,
      overallProgressRate,
      overallProgressDisplay: formatProgressDisplay(progressedCount, evaluatedCount),
      students: canViewStudentDetails ? studentRows : [],
    })
  }

  const totalStudents = classRows.reduce((acc, r) => acc + r.totalStudents, 0)
  const withGoalsCount = classRows.reduce((acc, r) => acc + r.withGoalsCount, 0)
  const consultedStudentsCount = classRows.reduce((acc, r) => acc + r.consultedStudentsCount, 0)
  const totalConsultationSessions = classRows.reduce((acc, r) => acc + r.totalConsultationSessions, 0)

  const consultedAchievedCount = classRows.reduce((acc, r) => acc + r.consultedAchievedCount, 0)
  const consultedMakingProgressCount = classRows.reduce(
    (acc, r) => acc + r.consultedMakingProgressCount,
    0
  )
  const consultedProgressedCount = consultedAchievedCount + consultedMakingProgressCount
  const consultedNoProgressCount = classRows.reduce((acc, r) => acc + r.consultedNoProgressCount, 0)
  const consultedInsufficientDataCount = classRows.reduce(
    (acc, r) => acc + r.consultedInsufficientDataCount,
    0
  )
  const consultedEvaluatedCount = consultedProgressedCount + consultedNoProgressCount

  const achievedCount = classRows.reduce((acc, r) => acc + r.achievedCount, 0)
  const makingProgressCount = classRows.reduce((acc, r) => acc + r.makingProgressCount, 0)
  const progressedCount = achievedCount + makingProgressCount
  const noProgressCount = classRows.reduce((acc, r) => acc + r.noProgressCount, 0)
  const insufficientDataCount = classRows.reduce((acc, r) => acc + r.insufficientDataCount, 0)
  const evaluatedCount = progressedCount + noProgressCount

  const progressRateAfterConsultation = roundPercent1(
    consultedProgressedCount,
    consultedEvaluatedCount
  )
  const overallProgressRate = roundPercent1(progressedCount, evaluatedCount)

  let note: string | null = null
  if (consultedStudentsCount === 0 && evaluatedCount === 0) {
    note =
      "Chưa ghi nhận phiên cố vấn 1:1 hoặc phiếu đánh giá tiến bộ mục tiêu trong kỳ đang xem. Tỷ lệ HS tiến bộ sau cố vấn sẽ tự động cập nhật khi GVCN hoàn tất cố vấn và đánh giá tiến bộ trên phân hệ Cố vấn học tập."
  } else if (consultedStudentsCount > 0 && consultedEvaluatedCount === 0) {
    note = `Đã ghi nhận ${consultedStudentsCount} HS được cố vấn 1:1 (${totalConsultationSessions} phiên), nhưng chưa có bằng chứng đánh giá tiến bộ sau cố vấn (Mục tiêu SMART / Rubric kỳ / Nhật ký theo dõi).`
  }

  return {
    isAssigned: true,
    deployedGrades,
    appliedTerm,
    appliedTermLabel,
    totalClasses: classRows.length,
    totalStudents,
    withGoalsCount,
    withGoalsRate: roundPercent1(withGoalsCount, totalStudents),
    consultedStudentsCount,
    consultedRate: roundPercent1(consultedStudentsCount, totalStudents),
    totalConsultationSessions,
    consultedEvaluatedCount,
    consultedAchievedCount,
    consultedMakingProgressCount,
    consultedProgressedCount,
    consultedNoProgressCount,
    consultedInsufficientDataCount,
    progressRateAfterConsultation,
    progressDisplayAfterConsultation: formatProgressDisplay(
      consultedProgressedCount,
      consultedEvaluatedCount
    ),
    evaluatedCount,
    achievedCount,
    makingProgressCount,
    progressedCount,
    noProgressCount,
    insufficientDataCount,
    overallProgressRate,
    overallProgressDisplay: formatProgressDisplay(progressedCount, evaluatedCount),
    rows: classRows,
    canViewStudentDetails,
    sourceRoute,
    note,
  }
}

// ---------------------------------------------------------------------------
// 8. SKY-LINE AI TEACHER TIER BADGE EXTRACTION (STRICTLY T2 ONLY)
// ---------------------------------------------------------------------------

export const AI_T2_STANDARD_TYPE_CODE = "DANH_HIEU_AI_T2"

export function extractTeacherAiTierBadge(
  teacherAwards: Array<{
    achievementType?: string | null
    title: string
    eventBatch?: string | null
    issuingAuthority?: string | null
    recordedDate?: string | null
  }>
): PortfolioTeacherAiTierBadge | null {
  // Priority 1: Standardized official achievementType code (DANH_HIEU_AI_T2)
  for (const award of teacherAwards || []) {
    if (String(award.achievementType || "").trim().toUpperCase() === AI_T2_STANDARD_TYPE_CODE) {
      return {
        tier: "T2",
        title: award.title || "T2 – Nhà giáo dẫn dắt tác động AI",
        issuingAuthority: award.issuingAuthority || null,
        recordedDate: award.recordedDate || null,
      }
    }
  }

  // Priority 2: Backward-compatible match for previously recorded confirmed T2 achievements
  for (const award of teacherAwards || []) {
    const title = String(award.title || "")
    const batch = String(award.eventBatch || "")
    const combined = `${title} ${batch}`
    if (/\bT2\b/i.test(combined) || normalizeViSearch(title).includes("nha giao dan dat tac dong ai")) {
      return {
        tier: "T2",
        title: award.title,
        issuingAuthority: award.issuingAuthority || null,
        recordedDate: award.recordedDate || null,
      }
    }
  }

  return null
}
