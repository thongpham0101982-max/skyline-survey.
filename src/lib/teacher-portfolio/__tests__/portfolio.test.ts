import { describe, expect, it } from "vitest"
import {
  computeAdvisoryProgressSection,
  computeNpsMetrics,
  computeObservationMonthlyAndGrowth,
  computePortfolioTasksSummary,
  computeQualityProgressMetrics,
  computeSeniorityAsOf,
  evaluateKpiStatusByDirection,
  extractTeacherAiTierBadge,
  formatNpsSigned,
  isPreschoolAdvisoryClass,
  isValidAdvisoryConsultationLog,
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

describe("Teacher Portfolio — GVCN Academic Advisory Progress (Tỷ lệ HS tiến bộ sau cố vấn)", () => {
  it("returns isAssigned=false when teacher has no eligible CVHT homeroom classes", () => {
    const res = computeAdvisoryProgressSection({
      classes: [],
      students: [],
      deployedGrades: ["12"],
      appliedTerm: "",
      appliedTermLabel: "Cả năm 2026-2027",
      canViewStudentDetails: true,
      sourceRoute: "/teacher/co-van-hoc-tap",
    })
    expect(res.isAssigned).toBe(false)
    expect(res.progressRateAfterConsultation).toBeNull()
    expect(res.progressDisplayAfterConsultation).toBe("—")
  })

  it("excludes preschool classes and non-1:1 grade-exchange logs", () => {
    expect(isPreschoolAdvisoryClass({ level: "Mầm non", grade: "LA", className: "Lá 1" })).toBe(true)
    expect(isPreschoolAdvisoryClass({ level: "THPT", grade: "12", className: "12.1_CS1" })).toBe(false)
    expect(isValidAdvisoryConsultationLog({ notes: "[gradePeriod:GK1] Trao đổi điểm", status: "COMPLETED" })).toBe(false)
    expect(isValidAdvisoryConsultationLog({ notes: "Trao đổi giữa GVCN và PH", status: "COMPLETED" })).toBe(false)
    expect(isValidAdvisoryConsultationLog({ notes: "Cố vấn 1:1", status: "DRAFT" })).toBe(false)
    expect(isValidAdvisoryConsultationLog({ notes: "Cố vấn 1:1 mục tiêu HK1", status: "COMPLETED" })).toBe(true)
  })

  it("computes accurate consulted progress rate vs overall progress rate with evidence-based outcomes", () => {
    const res = computeAdvisoryProgressSection({
      classes: [
        {
          classId: "c1",
          className: "12.1_CS1",
          campusId: "cp1",
          campusCode: "CS1",
          campusName: "Sky-Line CS1",
          grade: "12",
          level: "THPT",
        },
      ],
      students: [
        // s1: Consulted (2 valid sessions + 1 ignored exchange), ACHIEVED via Rubric 4
        {
          studentId: "s1",
          studentCode: "HS001",
          studentName: "Nguyễn An",
          classId: "c1",
          goals: [{ achievementLevel: "DANG_TIEN_TRIEN", progressOutcome: null }],
          trackingLogs: [],
          termEvaluations: [{ term: "HK1", goalCompletionLevel: 4 }],
          consultationLogs: [
            { meetingDate: "2026-10-10T08:00:00Z", notes: "Cố vấn mục tiêu", status: "COMPLETED" },
            { meetingDate: "2026-11-05T08:00:00Z", notes: "Rà soát tiến độ", status: "COMPLETED" },
            { meetingDate: "2026-11-06T08:00:00Z", notes: "[gradePeriod:GK1] điểm", status: "COMPLETED" },
          ],
          statusColor: "GREEN",
        },
        // s2: Consulted (1 session), MAKING_PROGRESS via explicit goalMeta
        {
          studentId: "s2",
          studentCode: "HS002",
          studentName: "Trần Bình",
          classId: "c1",
          goals: [{ achievementLevel: null, progressOutcome: "MAKING_PROGRESS" }],
          trackingLogs: [],
          termEvaluations: [],
          consultationLogs: [
            { meetingDate: "2026-10-12T08:00:00Z", notes: "Cố vấn học tập", status: "COMPLETED" },
          ],
          statusColor: "YELLOW",
        },
        // s3: Consulted (1 session), NO_PROGRESS via Rubric 2
        {
          studentId: "s3",
          studentCode: "HS003",
          studentName: "Lê Cường",
          classId: "c1",
          goals: [{ achievementLevel: "CHUA_DAT", progressOutcome: null }],
          trackingLogs: [],
          termEvaluations: [{ term: "HK1", goalCompletionLevel: 2 }],
          consultationLogs: [
            { meetingDate: "2026-10-15T08:00:00Z", notes: "Cố vấn 1:1", status: "COMPLETED" },
          ],
          statusColor: "RED",
        },
        // s4: Consulted (1 session), INSUFFICIENT_DATA (goal exists, no evaluation yet)
        {
          studentId: "s4",
          studentCode: "HS004",
          studentName: "Phạm Dũng",
          classId: "c1",
          goals: [{ achievementLevel: "DANG_TIEN_TRIEN", progressOutcome: null }],
          trackingLogs: [],
          termEvaluations: [],
          consultationLogs: [
            { meetingDate: "2026-10-20T08:00:00Z", notes: "Buổi 1", status: "COMPLETED" },
          ],
          statusColor: "GREEN",
        },
        // s5: NOT consulted, ACHIEVED via goalMeta
        {
          studentId: "s5",
          studentCode: "HS005",
          studentName: "Võ Em",
          classId: "c1",
          goals: [{ achievementLevel: "DAT", progressOutcome: "ACHIEVED" }],
          trackingLogs: [],
          termEvaluations: [],
          consultationLogs: [],
          statusColor: "GREEN",
        },
      ],
      deployedGrades: ["12"],
      appliedTerm: "HK1",
      appliedTermLabel: "Học kỳ I",
      canViewStudentDetails: true,
      sourceRoute: "/teacher/co-van-hoc-tap",
    })

    expect(res.isAssigned).toBe(true)
    expect(res.totalStudents).toBe(5)
    expect(res.withGoalsCount).toBe(5)
    expect(res.consultedStudentsCount).toBe(4) // s1, s2, s3, s4
    expect(res.totalConsultationSessions).toBe(5) // 2 + 1 + 1 + 1 (grade exchange excluded)

    // Consulted cohort: s1 (ACHIEVED), s2 (MAKING_PROGRESS), s3 (NO_PROGRESS), s4 (INSUFFICIENT_DATA)
    expect(res.consultedEvaluatedCount).toBe(3)
    expect(res.consultedProgressedCount).toBe(2)
    expect(res.consultedNoProgressCount).toBe(1)
    expect(res.consultedInsufficientDataCount).toBe(1)
    expect(res.progressRateAfterConsultation).toBe(66.7)
    expect(res.progressDisplayAfterConsultation).toBe("66,7% (2/3 HS)")

    // Overall class cohort: s1, s2, s5 progressed; s3 no progress -> 3/4 = 75%
    expect(res.evaluatedCount).toBe(4)
    expect(res.progressedCount).toBe(3)
    expect(res.overallProgressRate).toBe(75)
    expect(res.overallProgressDisplay).toBe("75% (3/4 HS)")

    // Student details populated when canViewStudentDetails=true
    expect(res.rows[0].students).toHaveLength(5)
  })
})

describe("Teacher Portfolio — Sky-Line AI Tier Emblem Extraction (T1 / T2 / T3)", () => {
  it("extracts T2 badge from confirmed Sky-Line AI teacher achievement", () => {
    const badge = extractTeacherAiTierBadge([
      {
        title: "T2 – Nhà giáo dẫn dắt tác động AI",
        issuingAuthority: "Ban Khảo thí & Đảm bảo chất lượng",
        recordedDate: "20/11/2026",
      },
    ])
    expect(badge).toEqual({
      tier: "T2",
      title: "T2 – Nhà giáo dẫn dắt tác động AI",
      issuingAuthority: "Ban Khảo thí & Đảm bảo chất lượng",
      recordedDate: "20/11/2026",
    })
  })

  it("recognizes standardized achievementType DANH_HIEU_AI_T2 even with custom title", () => {
    const badge = extractTeacherAiTierBadge([
      {
        achievementType: "DANH_HIEU_AI_T2",
        title: "Chứng nhận chuyên gia ứng dụng trí tuệ nhân tạo Sky-Line",
        issuingAuthority: "Ban Khảo thí & ĐBCL",
      },
    ])
    expect(badge?.tier).toBe("T2")
    expect(badge?.title).toBe("Chứng nhận chuyên gia ứng dụng trí tuệ nhân tạo Sky-Line")
  })

  it("only returns badge for T2 and returns null for T1, T3, or non-T2 awards", () => {
    expect(
      extractTeacherAiTierBadge([{ title: "T1 – Nhà giáo ứng dụng AI" }])
    ).toBeNull()

    expect(
      extractTeacherAiTierBadge([{ title: "T3 – Nhà giáo tiên phong AI" }])
    ).toBeNull()

    const matched = extractTeacherAiTierBadge([
      { title: "T1 – Nhà giáo ứng dụng AI" },
      { title: "T2 – Nhà giáo dẫn dắt tác động AI" },
    ])
    expect(matched?.tier).toBe("T2")

    expect(
      extractTeacherAiTierBadge([
        { title: "Chiến sĩ thi đua cấp Cơ sở" },
        { title: "Giáo viên dạy giỏi cấp Thành phố" },
      ])
    ).toBeNull()
  })
})
