import { describe, expect, it } from "vitest"
import {
  computeNpsMetrics,
  computeObservationMonthlyAndGrowth,
  computePortfolioTasksSummary,
  computeQualityProgressMetrics,
  computeSeniorityAsOf,
  evaluateKpiStatusByDirection,
  formatNpsSigned,
  normalizeViSearch,
  summarizePortfolioKpis,
  type RawPortfolioTaskInput,
} from "../calculations"
import { canAccessTeacherPortfolio } from "../permissions"
import type { PortfolioKpiItem, TeacherPortfolioAccessScope } from "../types"

describe("Teacher Portfolio — Quality & Student Progress (Section 7 & 9)", () => {
  it("computes exact metrics for periodic [5, 6, 7, 8] vs KSĐN [4, 6, 8, null]", () => {
    const result = computeQualityProgressMetrics([
      { studentId: "s1", studentCode: "HS01", studentName: "A", className: "6A1", subjectName: "Toán", baselineScore: 4, currentScore: 5 },
      { studentId: "s2", studentCode: "HS02", studentName: "B", className: "6A1", subjectName: "Toán", baselineScore: 6, currentScore: 6 },
      { studentId: "s3", studentCode: "HS03", studentName: "C", className: "6A1", subjectName: "Toán", baselineScore: 8, currentScore: 7 },
      { studentId: "s4", studentCode: "HS04", studentName: "D", className: "6A1", subjectName: "Toán", baselineScore: null, currentScore: 8 },
    ])

    expect(result.validResultCount).toBe(4)
    expect(result.pairedCount).toBe(3)
    expect(result.improvedCount).toBe(1)
    expect(result.unchangedCount).toBe(1)
    expect(result.declinedCount).toBe(1)
    expect(result.missingPairCount).toBe(1)
    expect(result.improvedRate).toBe(33.3)
    expect(result.improvedDisplay).toBe("33,3% (1/3 HS)")
    expect(result.baselineStdDev).toBe(1.63)
    expect(result.currentStdDev).toBe(0.82)
    expect(result.scoreDistribution.reduce((acc, b) => acc + b.count, 0)).toBe(4)
  })

  it("still returns current score distribution when KSĐN baseline is completely missing", () => {
    const result = computeQualityProgressMetrics([
      { studentId: "s1", studentCode: "HS01", studentName: "A", className: "6A1", subjectName: "Toán", baselineScore: null, currentScore: 7 },
      { studentId: "s2", studentCode: "HS02", studentName: "B", className: "6A1", subjectName: "Toán", baselineScore: null, currentScore: 9 },
    ])
    expect(result.validResultCount).toBe(2)
    expect(result.pairedCount).toBe(0)
    expect(result.missingPairCount).toBe(2)
    expect(result.baselineStdDev).toBeNull()
    expect(result.currentStdDev).toBeNull()
    expect(result.improvedDisplay).toBe("—")
  })
})

describe("Teacher Portfolio — NPS Calculation (Section 8 & 9)", () => {
  it("computes +50 on 10 responses (6 promoters, 3 passives, 1 detractor)", () => {
    const scores = [10, 10, 9, 9, 9, 10, 8, 8, 7, 5]
    const nps = computeNpsMetrics(scores)
    expect(nps.responseCount).toBe(10)
    expect(nps.promoterCount).toBe(6)
    expect(nps.passiveCount).toBe(3)
    expect(nps.detractorCount).toBe(1)
    expect(nps.npsScore).toBe(50)
    expect(formatNpsSigned(nps.npsScore)).toBe("+50")
  })
})

describe("Teacher Portfolio — Tasks Edge Cases (Section 4 & 9)", () => {
  it("handles overdue pending-review, cancelled exclusion, late completion, and dual assignee+collaborator dedup", () => {
    const now = new Date("2026-10-15T12:00:00Z")
    const tasks: RawPortfolioTaskInput[] = [
      // 1. Overdue AND currently pending review
      {
        id: "t1",
        title: "Nộp kế hoạch chuyên môn",
        category: "CHUYEN_MON",
        assignedToUserId: "u1",
        collaboratorIds: ["u1"], // Both assignee & collaborator -> count ONCE
        assignedByName: "TTCM",
        startDate: "2026-10-01T00:00:00Z",
        endDate: "2026-10-10T00:00:00Z",
        progress: "COMPLETED",
        workStatus: "SUBMITTED",
        acceptanceStatus: "WAITING_CONFIRMATION",
        updatedAt: "2026-10-11T00:00:00Z",
      },
      // Duplicate row of t1 -> must be deduplicated
      {
        id: "t1",
        title: "Nộp kế hoạch chuyên môn",
        category: "CHUYEN_MON",
        assignedToUserId: "u1",
        collaboratorIds: ["u1"],
        assignedByName: "TTCM",
        startDate: "2026-10-01T00:00:00Z",
        endDate: "2026-10-10T00:00:00Z",
        progress: "COMPLETED",
        workStatus: "SUBMITTED",
        acceptanceStatus: "WAITING_CONFIRMATION",
        updatedAt: "2026-10-11T00:00:00Z",
      },
      // 2. Cancelled task -> excluded from valid total
      {
        id: "t2",
        title: "Việc đã hủy",
        category: "KHAC",
        assignedToUserId: "u1",
        assignedByName: "TTCM",
        startDate: "2026-10-01T00:00:00Z",
        endDate: "2026-10-05T00:00:00Z",
        progress: "CANCELLED",
        updatedAt: "2026-10-02T00:00:00Z",
      },
      // 3. Completed LATE
      {
        id: "t3",
        title: "Nhập điểm giữa kỳ",
        category: "CHUYEN_MON",
        assignedToUserId: "u1",
        assignedByName: "BGH",
        startDate: "2026-10-01T00:00:00Z",
        endDate: "2026-10-10T00:00:00Z",
        progress: "COMPLETED",
        workStatus: "APPROVED",
        acceptanceStatus: "ACCEPTED",
        completedAt: "2026-10-12T00:00:00Z",
        updatedAt: "2026-10-12T00:00:00Z",
      },
    ]

    const summary = computePortfolioTasksSummary({
      tasks,
      teacherUserId: "u1",
      dueSoonHours: 48,
      now,
    })

    expect(summary.totalValid).toBe(2)
    expect(summary.excludedCancelledCount).toBe(1)
    expect(summary.completedCount).toBe(1)
    expect(summary.pendingReviewCount).toBe(1)
    expect(summary.overdueCount).toBe(1)
    expect(summary.completedLateCount).toBe(1)
    expect(summary.onTimeCount).toBe(0)
    expect(summary.onTimeDenominator).toBe(1)
    expect(summary.completionRate).toBe(50)

    const t1 = summary.items.find((i) => i.id === "t1")!
    expect(t1.teacherRole).toBe("BOTH")
    expect(t1.isOverdue).toBe(true)
    expect(t1.statusGroup).toBe("PENDING_REVIEW")
    expect(t1.waitingFor).toBe("REVIEWER")
  })
})

describe("Teacher Portfolio — KPI Direction & Missing Data (Section 5 & 9)", () => {
  it("handles LOWER_IS_BETTER, missing data (never 0), and locked vs provisional", () => {
    const lowPass = evaluateKpiStatusByDirection({
      actualValue: 3,
      targetValue: 5,
      passThreshold: 5,
      warningThreshold: 10,
      direction: "LOWER_IS_BETTER",
      isLocked: true,
    })
    expect(lowPass.status).toBe("PASS")

    const missing = evaluateKpiStatusByDirection({
      actualValue: null,
      targetValue: 90,
      direction: "HIGHER_IS_BETTER",
    })
    expect(missing.status).toBe("NO_DATA")

    const items: PortfolioKpiItem[] = [
      {
        id: "k1",
        kpiCode: "K1",
        name: "Tỷ lệ quá hạn",
        sourceType: "WORKHUB_KPI",
        unit: "%",
        formulaDescription: "",
        direction: "LOWER_IS_BETTER",
        directionLabel: "Càng thấp càng tốt",
        weight: null,
        targetValue: 5,
        targetDisplay: "5 %",
        actualValue: 3,
        actualDisplay: "3 %",
        numerator: null,
        denominator: null,
        evidenceNote: null,
        periodKey: "2025-2026",
        periodLabel: "2025-2026",
        deadline: null,
        evaluationStatus: "PASS",
        evaluationStatusLabel: "Đạt",
        lockStatus: "LOCKED",
        lockStatusLabel: "Đã chốt",
        evaluatorName: null,
        updatedAt: null,
        sourceRoute: null,
      },
      {
        id: "k2",
        kpiCode: "K2",
        name: "Chỉ tiêu chưa đo",
        sourceType: "WORKHUB_KPI",
        unit: "%",
        formulaDescription: "",
        direction: "HIGHER_IS_BETTER",
        directionLabel: "Càng cao càng tốt",
        weight: null,
        targetValue: 90,
        targetDisplay: "90 %",
        actualValue: null,
        actualDisplay: "Chưa có dữ liệu",
        numerator: null,
        denominator: null,
        evidenceNote: null,
        periodKey: "2025-2026",
        periodLabel: "2025-2026",
        deadline: null,
        evaluationStatus: "NO_DATA",
        evaluationStatusLabel: "Chưa có dữ liệu",
        lockStatus: "PROVISIONAL",
        lockStatusLabel: "Tạm tính",
        evaluatorName: null,
        updatedAt: null,
        sourceRoute: null,
      },
    ]

    const kpiSum = summarizePortfolioKpis(items)
    expect(kpiSum.passedCount).toBe(1)
    expect(kpiSum.evaluatedCount).toBe(1)
    expect(kpiSum.unmeasuredCount).toBe(1)
    expect(kpiSum.hasConfiguredCompositeFormula).toBe(false)
    expect(kpiSum.compositeScore).toBeNull()
  })
})

describe("Teacher Portfolio — RBAC & Utilities (Section 9)", () => {
  const baseScope: TeacherPortfolioAccessScope = {
    userId: "u1",
    userName: "Test",
    userEmail: "test@skyline.edu.vn",
    roleCode: "TEACHER",
    roleTier: "TEACHER_SELF",
    roleDisplayLabel: "Giáo viên",
    actorTeacherId: "t1",
    canViewList: false,
    canViewOwnProfile: true,
    canViewStudentDetails: true,
    canViewSurveyComments: false,
    canViewManagementNotes: false,
    canEditSummary: false,
    canLockSummary: false,
    canExportPdf: true,
    canExportExcel: false,
    isCampusRestricted: true,
    allowedCampusIds: ["c1"],
    isDepartmentRestricted: false,
    allowedDepartmentIds: [],
  }

  it("restricts TEACHER_SELF to own portfolio only", () => {
    expect(canAccessTeacherPortfolio(baseScope, { teacherId: "t1", campusIds: ["c1"], departmentIds: ["d1"] }).allowed).toBe(true)
    expect(canAccessTeacherPortfolio(baseScope, { teacherId: "t2", campusIds: ["c1"], departmentIds: ["d1"] }).allowed).toBe(false)
  })

  it("restricts TTCM to managed departments", () => {
    const ttcmScope: TeacherPortfolioAccessScope = {
      ...baseScope,
      roleTier: "DEPARTMENT_HEAD",
      isCampusRestricted: false,
      allowedCampusIds: [],
      isDepartmentRestricted: true,
      allowedDepartmentIds: ["d_toan"],
    }
    expect(canAccessTeacherPortfolio(ttcmScope, { teacherId: "t2", campusIds: ["c2"], departmentIds: ["d_toan"] }).allowed).toBe(true)
    expect(canAccessTeacherPortfolio(ttcmScope, { teacherId: "t3", campusIds: ["c1"], departmentIds: ["d_van"] }).allowed).toBe(false)
  })

  it("normalizes Vietnamese search and computes seniority as of reference date", () => {
    expect(normalizeViSearch("Nguyễn Thị Đoan Trang")).toBe("nguyen thi doan trang")
    const sen = computeSeniorityAsOf("2022-08-15", null, "2026-05-31")
    expect(sen.years).toBe(3)
    expect(sen.label).toContain("3 năm")
  })
})

describe("Teacher Portfolio — Monthly Observation Stats & Competency Growth", () => {
  it("computes monthly quotas, deduplicates multi-observer taught slots, and tracks competency growth", () => {
    const res = computeObservationMonthlyAndGrowth({
      academicYearStart: "2026-08-01T00:00:00Z",
      academicYearEnd: "2026-10-31T00:00:00Z",
      plannedTaught: 1,
      plannedTaughtUnit: "tháng",
      plannedObserved: 2,
      plannedObservedUnit: "tháng",
      now: new Date("2026-10-20T00:00:00Z"),
      hostRecords: [
        // 2 observers on the SAME taught slot in Sep -> counts as 1 taught period, 2 evaluations
        {
          slotId: "s1",
          registrationId: "r1",
          evaluationId: "e1",
          role: "HOST",
          date: "2026-09-10T00:00:00Z",
          dateVi: "10/09/2026",
          timeRange: "08:00-08:45",
          isDoublePeriod: false,
          periodWeight: 1,
          campusName: "CS5",
          className: "3.6",
          subjectName: "Toán",
          topic: "Bài 1",
          observerName: "TTCM A",
          hostName: "GV X",
          status: "APPROVED",
          statusLabel: "Đã duyệt",
          isApproved: true,
          criteriaScores: [
            { index: 1, score: 1.5 },
            { index: 7, score: 2.0 },
          ],
          totalScore: 16,
          overallRating: "Khá",
          strengths: null,
          improvements: null,
          generalComment: null,
          followUpNote: null,
          sourceRoute: "/admin/tong-hop-du-gio",
        },
        {
          slotId: "s1",
          registrationId: "r2",
          evaluationId: "e2",
          role: "HOST",
          date: "2026-09-10T00:00:00Z",
          dateVi: "10/09/2026",
          timeRange: "08:00-08:45",
          isDoublePeriod: false,
          periodWeight: 1,
          campusName: "CS5",
          className: "3.6",
          subjectName: "Toán",
          topic: "Bài 1",
          observerName: "BGH B",
          hostName: "GV X",
          status: "APPROVED",
          statusLabel: "Đã duyệt",
          isApproved: true,
          criteriaScores: [
            { index: 1, score: 1.5 },
            { index: 7, score: 2.5 },
          ],
          totalScore: 17,
          overallRating: "Giỏi",
          strengths: null,
          improvements: null,
          generalComment: null,
          followUpNote: null,
          sourceRoute: "/admin/tong-hop-du-gio",
        },
        // Oct evaluation showing growth to 19
        {
          slotId: "s2",
          registrationId: "r3",
          evaluationId: "e3",
          role: "HOST",
          date: "2026-10-12T00:00:00Z",
          dateVi: "12/10/2026",
          timeRange: "09:00-09:45",
          isDoublePeriod: false,
          periodWeight: 1,
          campusName: "CS5",
          className: "3.6",
          subjectName: "Toán",
          topic: "Bài 2",
          observerName: "TTCM A",
          hostName: "GV X",
          status: "APPROVED",
          statusLabel: "Đã duyệt",
          isApproved: true,
          criteriaScores: [
            { index: 1, score: 1.5 },
            { index: 7, score: 3.0 },
          ],
          totalScore: 19,
          overallRating: "Giỏi",
          strengths: null,
          improvements: null,
          generalComment: null,
          followUpNote: null,
          sourceRoute: "/admin/tong-hop-du-gio",
        },
      ],
      observerRegs: [
        { date: "2026-09-05T00:00:00Z", isDoublePeriod: false, isApproved: true, hasEvaluation: true },
        { date: "2026-09-18T00:00:00Z", isDoublePeriod: false, isApproved: true, hasEvaluation: true },
      ],
    })

    expect(res.monthlyStats).toHaveLength(3) // Aug, Sep, Oct
    const sep = res.monthlyStats.find((m) => m.monthKey === "2026-09")!
    expect(sep.taughtApproved).toBe(1) // deduplicated 1 taught slot
    expect(sep.taughtStatus).toBe("PASS")
    expect(sep.observedApproved).toBe(2)
    expect(sep.observedStatus).toBe("PASS")
    expect(sep.averageScore).toBe(16.5)

    expect(res.monthsPassedTaught).toBe(2) // Sep + Oct
    expect(res.growthDeltaScore).toBe(3) // 16 -> 19
    expect(res.excellentCount).toBe(2)
    expect(res.goodCount).toBe(1)

    const tc1 = res.criteriaProfile.find((c) => c.index === 1)!
    expect(tc1.achievementPercent).toBe(100) // 1.5/1.5 = 100%
  })
})
