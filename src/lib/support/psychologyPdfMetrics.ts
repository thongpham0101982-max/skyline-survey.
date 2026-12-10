import { ACADEMIC_MONTHS, MONTH_WEEKS_CONFIG } from "@/app/teacher/ho-tro-hoc-tap/academic-calendar"
import { parseEvaluationCommentSafe } from "@/lib/support/exportTrackingBookExcel"

/**
 * Khớp chính xác tháng trong periodName (tránh lỗi "Tháng 10".includes("Tháng 1") === true)
 */
export function periodNameMatchesMonth(periodName: string | null | undefined, monthLabel: string): boolean {
  if (!periodName || !monthLabel) return false
  const mMatch = monthLabel.match(/\d+/)
  if (!mMatch) return periodName.trim() === monthLabel.trim()
  const monthNum = mMatch[0]
  const regex = new RegExp(`tháng\\s*0?${monthNum}(?!\\d)`, "i")
  return regex.test(periodName)
}

export function findMonthEvaluationsExact(evals: any[], monthLabel: string): any[] {
  if (!Array.isArray(evals) || evals.length === 0) return []
  const monthNumMatch = monthLabel.match(/\d+/)
  const monthNum = monthNumMatch ? parseInt(monthNumMatch[0], 10) : null

  return evals.filter((e: any) => {
    if (e.periodName && periodNameMatchesMonth(e.periodName, monthLabel)) {
      return true
    }
    // Chỉ fallback theo createdAt nếu periodName không ghi rõ một tháng khác
    if (monthNum && e.createdAt && !/tháng\s*\d+/i.test(e.periodName || "")) {
      const d = new Date(e.createdAt)
      if (!isNaN(d.getTime()) && d.getMonth() + 1 === monthNum) {
        return true
      }
    }
    return false
  })
}

export function findWeekEvaluationExact(evals: any[], weekLabel: string, monthLabel: string): any | null {
  if (!Array.isArray(evals) || evals.length === 0) return null
  const monthNumMatch = monthLabel.match(/\d+/)
  const monthNum = monthNumMatch ? parseInt(monthNumMatch[0], 10) : null
  const weekNumMatch = weekLabel.match(/\d+/)
  const weekNum = weekNumMatch ? parseInt(weekNumMatch[0], 10) : 1
  const weekRegex = new RegExp(`tuần\\s*0?${weekNum}(?!\\d)`, "i")

  // 1. Khớp chính xác cả Tuần và Tháng
  const exact = evals.find(
    (e: any) =>
      e.periodName &&
      weekRegex.test(e.periodName) &&
      periodNameMatchesMonth(e.periodName, monthLabel)
  )
  if (exact) return exact

  // 2. Khớp tuần không ghi tháng nhưng createdAt rơi vào tháng đó
  const byWeekType = evals.find((e: any) => {
    if (e.periodName && weekRegex.test(e.periodName) && !/tháng\s*\d+/i.test(e.periodName)) {
      if (!monthNum || !e.createdAt) return true
      const d = new Date(e.createdAt)
      return !isNaN(d.getTime()) && d.getMonth() + 1 === monthNum
    }
    return false
  })
  if (byWeekType) return byWeekType

  return null
}

export type OutcomeBucket = "POSITIVE" | "MAINTAIN" | "CONCERN" | "NONE"

export interface MonthlyStudentRow {
  target: any
  weekEvals: (any | null)[]
  evaluatedWeeksCount: number
  monthlySummaryEval: any | null
  latestInMonthEval: any | null
  trackingLevel: string | null
  outcomeBucket: OutcomeBucket
  isEvaluated: boolean
  isTerminatedThisMonth: boolean
  terminationDateText: string
  commentText: string
  gvcnFeedback: string
  phhsFeedback: string
}

export interface MonthlyReportBucket {
  monthLabel: string
  shortLabel: string
  monthIndex: number
  weeksList: string[]
  trackedCount: number
  evaluatedCount: number
  unevaluatedCount: number
  evalRate: number
  positiveCount: number
  maintainCount: number
  concernCount: number
  terminatedInMonthCount: number
  cumulativeTerminatedCount: number
  remainingActiveCount: number
  hasActivity: boolean
  studentRows: MonthlyStudentRow[]
  terminatedStudents: Array<{
    target: any
    terminationDateText: string
    outcomeText: string
  }>
}

export interface TerminatedStudentSummaryItem {
  target: any
  terminatedMonthIndex: number
  terminatedMonthLabel: string
  terminationDateText: string
  outcomeText: string
}

export interface MonthlyBookAnalytics {
  months: MonthlyReportBucket[]
  terminatedList: TerminatedStudentSummaryItem[]
  summary: {
    totalStudents: number
    totalActive: number
    totalTerminated: number
    termRate: number
    totalCommitment: number
    commitmentRate: number
    totalEvaluations: number
    activeMonthsCount: number
    peakTrackedMonth: { label: string; count: number } | null
    outcomeDistribution: {
      terminated: number
      positive: number
      maintain: number
      concern: number
      unevaluated: number
    }
  }
}

export function getAcademicMonthIndex(monthLabel: string | null | undefined): number {
  if (!monthLabel) return -1
  const idx = ACADEMIC_MONTHS.indexOf(monthLabel.trim())
  if (idx !== -1) return idx
  const match = monthLabel.match(/tháng\s*(\d{1,2})/i) || monthLabel.match(/\b(\d{1,2})\b/)
  if (!match) return -1
  const mNum = parseInt(match[1], 10)
  return calendarMonthToAcademicIndex(mNum, "start")
}

export function calendarMonthToAcademicIndex(
  calendarMonth: number,
  summerPolicy: "start" | "end" = "start"
): number {
  // Academic year: Aug(8)=0, Sep(9)=1, Oct(10)=2, Nov(11)=3, Dec(12)=4, Jan(1)=5, Feb(2)=6, Mar(3)=7, Apr(4)=8, May(5)=9
  if (calendarMonth >= 8 && calendarMonth <= 12) return calendarMonth - 8
  if (calendarMonth >= 1 && calendarMonth <= 5) return calendarMonth + 4
  // June (6) / July (7): summer admission -> start of year (Tháng 8); summer termination -> end of year (Tháng 5)
  return summerPolicy === "end" ? 9 : 0
}

export function dateToAcademicMonthIndex(
  dateVal: string | Date | null | undefined,
  summerPolicy: "start" | "end" = "start"
): number | null {
  if (!dateVal) return null
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal)
  if (isNaN(d.getTime())) return null
  return calendarMonthToAcademicIndex(d.getMonth() + 1, summerPolicy)
}

export function extractMonthIndexFromPeriodName(periodName: string | null | undefined): number | null {
  if (!periodName) return null
  const match = periodName.match(/tháng\s*(\d{1,2})/i)
  if (!match) return null
  const mNum = parseInt(match[1], 10)
  if (mNum < 1 || mNum > 12) return null
  return calendarMonthToAcademicIndex(mNum, "start")
}

export function classifyEvaluationOutcome(levelStr: string | null | undefined): OutcomeBucket {
  if (!levelStr) return "NONE"
  const lower = levelStr.trim().toLowerCase()
  if (!lower || lower === "—" || lower === "chưa đg" || lower === "chưa đánh giá") return "NONE"
  if (
    lower.includes("ổn định") ||
    lower.includes("đạt mục tiêu") ||
    lower.includes("đạt") ||
    lower.includes("tiến bộ") ||
    lower.includes("tốt") ||
    lower.includes("khá")
  ) {
    if (lower.includes("chưa tiến bộ") || lower.includes("chưa đạt")) {
      return "CONCERN"
    }
    return "POSITIVE"
  }
  if (
    lower.includes("chưa") ||
    lower.includes("can thiệp") ||
    lower.includes("chuyên sâu") ||
    lower.includes("nguy cơ") ||
    lower.includes("cần lưu ý")
  ) {
    return "CONCERN"
  }
  return "MAINTAIN"
}

export function isCommitmentTargetSafe(t: any): boolean {
  if (!t) return false
  if (t.hasPsychCommitment) return true
  if (t.sourceType === "ADMISSION" || t.sourceType === "ASSESSMENT") return true
  const note = (t.notes || "").toLowerCase()
  const reason = (t.reason || "").toLowerCase()
  return note.includes("cam kết") || reason.includes("cam kết")
}

export function getTargetStartMonthIndex(target: any): number {
  const candidates: number[] = []

  const startIdx = dateToAcademicMonthIndex(target.startDate, "start")
  if (startIdx !== null) candidates.push(startIdx)

  const createdIdx = dateToAcademicMonthIndex(target.createdAt, "start")
  if (createdIdx !== null) candidates.push(createdIdx)

  const evals = Array.isArray(target.evaluations) ? target.evaluations : []
  for (const ev of evals) {
    const pIdx = extractMonthIndexFromPeriodName(ev.periodName)
    if (pIdx !== null) {
      candidates.push(pIdx)
    } else {
      const evDateIdx = dateToAcademicMonthIndex(ev.createdAt, "start")
      if (evDateIdx !== null) candidates.push(evDateIdx)
    }
  }

  if (candidates.length === 0) return 0
  return Math.min(...candidates)
}

export function getTargetTerminatedInfo(target: any): {
  monthIndex: number | null
  dateText: string
} {
  if (!target || target.terminationStatus !== "TERMINATED") {
    return { monthIndex: null, dateText: "" }
  }

  const formatDateVi = (val: any): string => {
    if (!val) return ""
    const d = val instanceof Date ? val : new Date(val)
    if (isNaN(d.getTime())) return ""
    return d.toLocaleDateString("vi-VN")
  }

  // 1. Ưu tiên ngày phê duyệt chấm dứt hoặc ngày kết thúc
  if (target.terminationApprovedAt) {
    const idx = dateToAcademicMonthIndex(target.terminationApprovedAt, "end")
    if (idx !== null) {
      return { monthIndex: idx, dateText: formatDateVi(target.terminationApprovedAt) }
    }
  }
  if (target.endDate) {
    const idx = dateToAcademicMonthIndex(target.endDate, "end")
    if (idx !== null) {
      return { monthIndex: idx, dateText: formatDateVi(target.endDate) }
    }
  }

  // 2. Đánh giá có updatedStatus === "TERMINATED" hoặc đánh giá cuối cùng
  const evals = Array.isArray(target.evaluations) ? target.evaluations : []
  const termEval = [...evals]
    .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .find((e: any) => e.updatedStatus === "TERMINATED")

  if (termEval) {
    const idx =
      extractMonthIndexFromPeriodName(termEval.periodName) ??
      dateToAcademicMonthIndex(termEval.createdAt, "end")
    if (idx !== null) {
      return { monthIndex: idx, dateText: formatDateVi(termEval.createdAt) }
    }
  }

  // 3. Fallback: updatedAt hoặc tháng của đánh giá gần nhất
  if (evals.length > 0) {
    const latestEval = [...evals].sort(
      (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    )[0]
    const idx =
      extractMonthIndexFromPeriodName(latestEval.periodName) ??
      dateToAcademicMonthIndex(latestEval.createdAt, "end")
    if (idx !== null) {
      return { monthIndex: idx, dateText: formatDateVi(target.updatedAt || latestEval.createdAt) }
    }
  }

  const updatedIdx = dateToAcademicMonthIndex(target.updatedAt, "end")
  return {
    monthIndex: updatedIdx ?? 0,
    dateText: formatDateVi(target.updatedAt)
  }
}

export function isTargetTerminatedBeforeMonth(
  target: any,
  monthLabelOrIndex: string | number
): boolean {
  if (!target || target.terminationStatus !== "TERMINATED") return false
  const targetMonthIdx =
    typeof monthLabelOrIndex === "number"
      ? monthLabelOrIndex
      : getAcademicMonthIndex(monthLabelOrIndex)
  if (targetMonthIdx < 0) return false
  const { monthIndex: termMonthIdx } = getTargetTerminatedInfo(target)
  if (termMonthIdx === null) return false
  return targetMonthIdx > termMonthIdx
}

export function getTerminatedStudentsSummary(targets: any[]): TerminatedStudentSummaryItem[] {
  const safeTargets = Array.isArray(targets) ? targets : []
  const items: TerminatedStudentSummaryItem[] = []

  for (const target of safeTargets) {
    if (!target || target.terminationStatus !== "TERMINATED") continue
    const termInfo = getTargetTerminatedInfo(target)
    const monthIdx = termInfo.monthIndex ?? 0
    const monthLabel = ACADEMIC_MONTHS[monthIdx] || "Tháng 8"

    const evals = Array.isArray(target.evaluations) ? target.evaluations : []
    const latestEval = [...evals].sort(
      (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    )[0]
    const parsedComment = latestEval ? parseEvaluationCommentSafe(latestEval.comment || "") : null

    items.push({
      target,
      terminatedMonthIndex: monthIdx,
      terminatedMonthLabel: monthLabel,
      terminationDateText: termInfo.dateText || monthLabel,
      outcomeText:
        target.outcome ||
        parsedComment?.mainComment ||
        latestEval?.trackingLevel ||
        "Đạt mục tiêu hỗ trợ — Chấm dứt theo dõi"
    })
  }

  return items.sort((a, b) => {
    if (a.terminatedMonthIndex !== b.terminatedMonthIndex) {
      return a.terminatedMonthIndex - b.terminatedMonthIndex
    }
    const nameA = a.target.student?.studentName || a.target.studentName || ""
    const nameB = b.target.student?.studentName || b.target.studentName || ""
    return nameA.localeCompare(nameB, "vi")
  })
}

export function computeMonthlyBookAnalytics(targets: any[]): MonthlyBookAnalytics {
  const safeTargets = Array.isArray(targets) ? targets : []

  // Pre-compute start & termination metadata for each target
  const targetMeta = safeTargets.map(target => {
    const startMonthIdx = getTargetStartMonthIndex(target)
    const termInfo = getTargetTerminatedInfo(target)
    const evals = Array.isArray(target.evaluations) ? target.evaluations : []
    return {
      target,
      startMonthIdx,
      termMonthIdx: termInfo.monthIndex,
      termDateText: termInfo.dateText,
      evals
    }
  })

  let cumulativeTerminated = 0
  const months: MonthlyReportBucket[] = ACADEMIC_MONTHS.map((monthLabel, monthIndex) => {
    const weeksList = MONTH_WEEKS_CONFIG[monthLabel] || ["Tuần 1", "Tuần 2", "Tuần 3", "Tuần 4"]
    const shortLabel = monthLabel.replace("Tháng ", "Th ")

    const studentRows: MonthlyStudentRow[] = []
    const terminatedStudents: Array<{
      target: any
      terminationDateText: string
      outcomeText: string
    }> = []

    let evaluatedCount = 0
    let positiveCount = 0
    let maintainCount = 0
    let concernCount = 0

    for (const meta of targetMeta) {
      const { target, startMonthIdx, termMonthIdx, termDateText, evals } = meta

      // QUY TẮC BẮT BUỘC: Học sinh đã chấm dứt ở tháng trước thì KHÔNG xuất hiện ở tháng sau
      if (termMonthIdx !== null && monthIndex > termMonthIdx) {
        continue
      }

      const monthEvals = findMonthEvaluationsExact(evals, monthLabel)
      const hasEvalInMonth = monthEvals.length > 0
      const isTerminatedThisMonth = termMonthIdx !== null && termMonthIdx === monthIndex

      // Học sinh thuộc diện theo dõi trong tháng nếu:
      // - Đã bắt đầu theo dõi <= tháng này VÀ chưa chấm dứt trước tháng này
      // - HOẶC có ít nhất 1 đánh giá / chấm dứt trong tháng này
      const isActiveInMonth =
        startMonthIdx <= monthIndex ||
        hasEvalInMonth ||
        isTerminatedThisMonth

      if (!isActiveInMonth) continue

      const weekEvals = weeksList.map(w => findWeekEvaluationExact(evals, w, monthLabel))
      const evaluatedWeeksCount = weekEvals.filter(Boolean).length

      const sortedMonthEvals = [...monthEvals].sort(
        (a: any, b: any) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      )
      const monthlySummaryEval =
        sortedMonthEvals.find((e: any) => e.periodType === "MONTH" || !e.periodName?.includes("Tuần")) ||
        sortedMonthEvals[sortedMonthEvals.length - 1] ||
        null

      const latestInMonthEval = sortedMonthEvals[sortedMonthEvals.length - 1] || null
      const effectiveEval = monthlySummaryEval || latestInMonthEval
      const trackingLevel = effectiveEval?.trackingLevel || null
      const outcomeBucket = classifyEvaluationOutcome(trackingLevel)

      if (hasEvalInMonth) {
        evaluatedCount++
        if (outcomeBucket === "POSITIVE") positiveCount++
        else if (outcomeBucket === "CONCERN") concernCount++
        else if (outcomeBucket === "MAINTAIN") maintainCount++
      }

      const parsedComment = effectiveEval ? parseEvaluationCommentSafe(effectiveEval.comment || "") : null
      const commentText =
        parsedComment?.mainComment ||
        effectiveEval?.comment ||
        (isTerminatedThisMonth ? target.outcome || "Đã hoàn thành mục tiêu và chấm dứt theo dõi" : "") ||
        "—"

      studentRows.push({
        target,
        weekEvals,
        evaluatedWeeksCount,
        monthlySummaryEval,
        latestInMonthEval,
        trackingLevel,
        outcomeBucket,
        isEvaluated: hasEvalInMonth,
        isTerminatedThisMonth,
        terminationDateText: isTerminatedThisMonth ? termDateText : "",
        commentText,
        gvcnFeedback: parsedComment?.gvcnFeedback || "",
        phhsFeedback: parsedComment?.phhsFeedback || ""
      })

      if (isTerminatedThisMonth) {
        terminatedStudents.push({
          target,
          terminationDateText: termDateText || monthLabel,
          outcomeText:
            target.outcome ||
            (parsedComment?.mainComment ? parsedComment.mainComment : "") ||
            trackingLevel ||
            "Đạt mục tiêu hỗ trợ — Chấm dứt theo dõi"
        })
      }
    }

    const trackedCount = studentRows.length
    const terminatedInMonthCount = terminatedStudents.length
    cumulativeTerminated += terminatedInMonthCount
    const unevaluatedCount = Math.max(0, trackedCount - evaluatedCount)
    const evalRate = trackedCount > 0 ? Math.min(100, Math.round((evaluatedCount / trackedCount) * 100)) : 0
    const remainingActiveCount = Math.max(0, trackedCount - terminatedInMonthCount)

    return {
      monthLabel,
      shortLabel,
      monthIndex,
      weeksList,
      trackedCount,
      evaluatedCount,
      unevaluatedCount,
      evalRate,
      positiveCount,
      maintainCount,
      concernCount,
      terminatedInMonthCount,
      cumulativeTerminatedCount: cumulativeTerminated,
      remainingActiveCount,
      hasActivity: evaluatedCount > 0 || terminatedInMonthCount > 0,
      studentRows,
      terminatedStudents
    }
  })

  // Compute overall summary
  const totalStudents = safeTargets.length
  const totalTerminated = safeTargets.filter(t => t.terminationStatus === "TERMINATED").length
  const totalActive = totalStudents - totalTerminated
  const termRate = totalStudents > 0 ? Math.round((totalTerminated / totalStudents) * 100) : 0
  const totalCommitment = safeTargets.filter(isCommitmentTargetSafe).length
  const commitmentRate = totalStudents > 0 ? Math.round((totalCommitment / totalStudents) * 100) : 0
  const totalEvaluations = safeTargets.reduce((sum, t) => sum + (t.evaluations?.length || 0), 0)
  const activeMonthsCount = months.filter(m => m.hasActivity).length

  let peakTrackedMonth: { label: string; count: number } | null = null
  for (const m of months) {
    if (m.trackedCount > 0 && (!peakTrackedMonth || m.trackedCount > peakTrackedMonth.count)) {
      peakTrackedMonth = { label: m.monthLabel, count: m.trackedCount }
    }
  }

  // Latest outcome distribution across all students
  const outcomeDistribution = {
    terminated: totalTerminated,
    positive: 0,
    maintain: 0,
    concern: 0,
    unevaluated: 0
  }

  for (const t of safeTargets) {
    if (t.terminationStatus === "TERMINATED") continue
    const evals = Array.isArray(t.evaluations) ? t.evaluations : []
    if (evals.length === 0) {
      outcomeDistribution.unevaluated++
      continue
    }
    const latest = [...evals].sort(
      (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    )[0]
    const bucket = classifyEvaluationOutcome(latest?.trackingLevel)
    if (bucket === "POSITIVE") outcomeDistribution.positive++
    else if (bucket === "CONCERN") outcomeDistribution.concern++
    else if (bucket === "MAINTAIN") outcomeDistribution.maintain++
    else outcomeDistribution.unevaluated++
  }

  const terminatedList = getTerminatedStudentsSummary(safeTargets)

  return {
    months,
    terminatedList,
    summary: {
      totalStudents,
      totalActive,
      totalTerminated,
      termRate,
      totalCommitment,
      commitmentRate,
      totalEvaluations,
      activeMonthsCount,
      peakTrackedMonth,
      outcomeDistribution
    }
  }
}
