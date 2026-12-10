/**
 * Đánh giá kết quả tiến bộ của học sinh so với mục tiêu SMART (Evidence-based).
 *
 * Nguyên tắc kiểm định dữ liệu:
 * - KHÔNG mặc định "Đang tiến bộ" chỉ vì GVCN đã ký xác nhận mục tiêu ban đầu hoặc có 1 buổi tư vấn đầu kỳ.
 * - Chỉ xếp loại ACHIEVED / MAKING_PROGRESS / NO_PROGRESS khi có bằng chứng đánh giá thực tế:
 *   (1) Kết quả tiến bộ mục tiêu (StudentGoalMeta.progressOutcome hoặc StudentGoal.achievementLevel)
 *   (2) Phiếu đánh giá Rubric kỳ (StudentTermEvaluation.goalCompletionLevel)
 *   (3) Nhật ký theo dõi tiến độ các mốc kiểm tra (StudentGoalTrackingLog)
 * - Học sinh chưa có mục tiêu hoặc có mục tiêu nhưng chưa có bằng chứng đánh giá -> INSUFFICIENT_DATA.
 */

export type ProgressOutcomeCode =
  | "ACHIEVED"
  | "MAKING_PROGRESS"
  | "NO_PROGRESS"
  | "INSUFFICIENT_DATA"

export interface ProgressEvaluationInput {
  goals: Array<{
    achievementLevel?: string | null
    progressOutcome?: string | null
  }>
  trackingLogs?: Array<{
    progressStatus?: string | null
    goalCompletionLevel?: number | null
  }>
  termEvaluations?: Array<{
    term?: string | null
    semester?: string | null
    goalCompletionLevel?: number | null
  }>
  term?: string
}

export interface ProgressSummaryMetrics {
  totalStudents: number
  withGoalsCount: number
  evaluatedCount: number
  achievedCount: number
  makingProgressCount: number
  progressedCount: number // achievedCount + makingProgressCount
  noProgressCount: number
  insufficientDataCount: number
  /** Tỷ lệ tiến bộ/đạt trên số HS đã được đánh giá tiến bộ (null nếu evaluatedCount === 0) */
  progressRateOnEvaluated: number | null
  /** Tỷ lệ tiến bộ/đạt trên tổng HS có mục tiêu (null nếu withGoalsCount === 0) */
  progressRateOnGoalStudents: number | null
  /** Tỷ lệ tiến bộ/đạt trên tổng HS toàn phạm vi (null nếu totalStudents === 0) */
  progressRateOnTotal: number | null
  /** Tỷ lệ HS có mục tiêu đã được đánh giá tiến bộ (null nếu withGoalsCount === 0) */
  evaluationCoverageRate: number | null
}

export function resolveGoalProgressOutcome(goal: {
  achievementLevel?: string | null
  progressOutcome?: string | null
}): ProgressOutcomeCode {
  const explicit = String(goal.progressOutcome || "").trim().toUpperCase()
  if (
    explicit === "ACHIEVED" ||
    explicit === "MAKING_PROGRESS" ||
    explicit === "NO_PROGRESS" ||
    explicit === "INSUFFICIENT_DATA"
  ) {
    return explicit as ProgressOutcomeCode
  }

  const ach = String(goal.achievementLevel || "").trim().toUpperCase()
  if (ach === "DAT" || ach === "ACHIEVED" || ach === "EXCEEDED" || ach === "VUOT_MUC") {
    return "ACHIEVED"
  }
  if (ach === "DANG_TIEN_BO" || ach === "MAKING_PROGRESS" || ach === "IMPROVED") {
    return "MAKING_PROGRESS"
  }
  if (ach === "CHUA_DAT" || ach === "NO_PROGRESS" || ach === "OFF_TRACK") {
    return "NO_PROGRESS"
  }

  return "INSUFFICIENT_DATA"
}

export function evaluateStudentProgressOutcome(
  input: ProgressEvaluationInput
): ProgressOutcomeCode {
  const goals = Array.isArray(input.goals) ? input.goals : []
  if (goals.length === 0) {
    return "INSUFFICIENT_DATA"
  }

  const goalOutcomes = goals.map(resolveGoalProgressOutcome)
  const trackingLogs = Array.isArray(input.trackingLogs) ? input.trackingLogs : []
  const termEvaluations = Array.isArray(input.termEvaluations) ? input.termEvaluations : []

  const activeTerm = String(input.term || "").trim().toUpperCase()
  const matchedEval =
    termEvaluations.find(
      e =>
        activeTerm &&
        (String(e.term || "").toUpperCase() === activeTerm ||
          String(e.semester || "").toUpperCase() === activeTerm)
    ) ||
    termEvaluations[0] ||
    null

  const rubricLevel = matchedEval ? Number(matchedEval.goalCompletionLevel || 0) : 0

  const hasAchievedTracking = trackingLogs.some(log => {
    const st = String(log.progressStatus || "").trim().toUpperCase()
    const lvl = Number(log.goalCompletionLevel || 0)
    return st === "ACHIEVED" || st === "COMPLETED" || st === "DAT" || lvl >= 4
  })

  const hasPositiveTracking = trackingLogs.some(log => {
    const st = String(log.progressStatus || "").trim().toUpperCase()
    const lvl = Number(log.goalCompletionLevel || 0)
    return (
      st === "ON_TRACK" ||
      st === "MAKING_PROGRESS" ||
      st === "IMPROVED" ||
      st === "IN_PROGRESS_GOOD" ||
      lvl === 3
    )
  })

  const hasNegativeTracking = trackingLogs.some(log => {
    const st = String(log.progressStatus || "").trim().toUpperCase()
    const lvl = Number(log.goalCompletionLevel || 0)
    return (
      st === "NO_PROGRESS" ||
      st === "OFF_TRACK" ||
      st === "NEEDS_SUPPORT" ||
      st === "AT_RISK" ||
      st === "CHUA_DAT" ||
      (lvl > 0 && lvl <= 2)
    )
  })

  // 1. Đạt mục tiêu
  if (
    goalOutcomes.every(o => o === "ACHIEVED") ||
    rubricLevel >= 4 ||
    (hasAchievedTracking && !hasNegativeTracking)
  ) {
    return "ACHIEVED"
  }

  // 2. Có tiến bộ so với mục tiêu
  if (
    goalOutcomes.some(o => o === "MAKING_PROGRESS" || o === "ACHIEVED") ||
    rubricLevel === 3 ||
    hasPositiveTracking
  ) {
    return "MAKING_PROGRESS"
  }

  // 3. Chưa ghi nhận tiến bộ (có bằng chứng đánh giá nhưng chưa tiến bộ)
  if (
    goalOutcomes.some(o => o === "NO_PROGRESS") ||
    (rubricLevel > 0 && rubricLevel <= 2) ||
    hasNegativeTracking
  ) {
    return "NO_PROGRESS"
  }

  // 4. Chưa đủ dữ liệu đánh giá tiến bộ
  return "INSUFFICIENT_DATA"
}

export function aggregateProgressSummary(
  items: Array<{ hasGoals: boolean; progressOutcome: ProgressOutcomeCode }>
): ProgressSummaryMetrics {
  const totalStudents = items.length
  const withGoalsCount = items.filter(i => i.hasGoals).length
  const achievedCount = items.filter(i => i.progressOutcome === "ACHIEVED").length
  const makingProgressCount = items.filter(i => i.progressOutcome === "MAKING_PROGRESS").length
  const noProgressCount = items.filter(i => i.progressOutcome === "NO_PROGRESS").length
  const insufficientDataCount = items.filter(i => i.progressOutcome === "INSUFFICIENT_DATA").length

  const progressedCount = achievedCount + makingProgressCount
  const evaluatedCount = progressedCount + noProgressCount

  return {
    totalStudents,
    withGoalsCount,
    evaluatedCount,
    achievedCount,
    makingProgressCount,
    progressedCount,
    noProgressCount,
    insufficientDataCount,
    progressRateOnEvaluated:
      evaluatedCount > 0 ? Math.round((progressedCount / evaluatedCount) * 100) : null,
    progressRateOnGoalStudents:
      withGoalsCount > 0 ? Math.round((progressedCount / withGoalsCount) * 100) : null,
    progressRateOnTotal:
      totalStudents > 0 ? Math.round((progressedCount / totalStudents) * 100) : null,
    evaluationCoverageRate:
      withGoalsCount > 0 ? Math.round((evaluatedCount / withGoalsCount) * 100) : null
  }
}
