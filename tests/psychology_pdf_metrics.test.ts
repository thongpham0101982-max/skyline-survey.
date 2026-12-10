import { describe, it, expect } from "vitest"
import {
  calendarMonthToAcademicIndex,
  classifyEvaluationOutcome,
  computeMonthlyBookAnalytics,
  getTargetStartMonthIndex,
  getTargetTerminatedInfo,
  isTargetTerminatedBeforeMonth
} from "@/lib/support/psychologyPdfMetrics"

describe("psychologyPdfMetrics — Pure Monthly Analytics", () => {
  it("maps calendar months to academic year indices (Aug=0 .. May=9)", () => {
    expect(calendarMonthToAcademicIndex(8)).toBe(0)
    expect(calendarMonthToAcademicIndex(9)).toBe(1)
    expect(calendarMonthToAcademicIndex(10)).toBe(2)
    expect(calendarMonthToAcademicIndex(12)).toBe(4)
    expect(calendarMonthToAcademicIndex(1)).toBe(5)
    expect(calendarMonthToAcademicIndex(5)).toBe(9)
    // Summer policy
    expect(calendarMonthToAcademicIndex(7, "start")).toBe(0)
    expect(calendarMonthToAcademicIndex(6, "end")).toBe(9)
  })

  it("classifies Vietnamese evaluation levels accurately", () => {
    expect(classifyEvaluationOutcome("Đã ổn định / Đạt mục tiêu")).toBe("POSITIVE")
    expect(classifyEvaluationOutcome("Có tiến bộ")).toBe("POSITIVE")
    expect(classifyEvaluationOutcome("Chưa tiến bộ")).toBe("CONCERN")
    expect(classifyEvaluationOutcome("Cần can thiệp chuyên sâu")).toBe("CONCERN")
    expect(classifyEvaluationOutcome("Duy trì theo dõi")).toBe("MAINTAIN")
    expect(classifyEvaluationOutcome(null)).toBe("NONE")
  })

  it("computes monthly tracked, evaluated, terminated and cumulative metrics accurately", () => {
    const sampleTargets = [
      {
        id: "t1",
        student: { studentName: "Nguyễn A", studentCode: "HS001", class: { className: "5.1_CS1", campus: { campusName: "CS1" } } },
        startDate: "2026-08-15T00:00:00.000Z",
        terminationStatus: "TERMINATED",
        terminationApprovedAt: "2026-10-20T00:00:00.000Z",
        outcome: "Học sinh ổn định tâm lý",
        sourceType: "ADMISSION",
        evaluations: [
          { periodType: "MONTH", periodName: "Tháng 8", trackingLevel: "Duy trì theo dõi", comment: "Bước đầu hòa nhập", createdAt: "2026-08-28T00:00:00.000Z" },
          { periodType: "MONTH", periodName: "Tháng 9", trackingLevel: "Có tiến bộ", comment: "Tiến bộ rõ rệt", createdAt: "2026-09-28T00:00:00.000Z" },
          { periodType: "MONTH", periodName: "Tháng 10", trackingLevel: "Đã ổn định", comment: "Đạt mục tiêu", createdAt: "2026-10-18T00:00:00.000Z" }
        ]
      },
      {
        id: "t2",
        student: { studentName: "Trần B", studentCode: "HS002", class: { className: "6.2_CS1", campus: { campusName: "CS1" } } },
        startDate: "2026-09-05T00:00:00.000Z",
        terminationStatus: "ACTIVE",
        sourceType: "TAM_LY",
        evaluations: [
          { periodType: "WEEK", periodName: "Tuần 2 - Tháng 9", trackingLevel: "Cần can thiệp chuyên sâu", comment: "Cần hỗ trợ thêm", createdAt: "2026-09-12T00:00:00.000Z" }
        ]
      }
    ]

    expect(getTargetStartMonthIndex(sampleTargets[0])).toBe(0) // Tháng 8
    expect(getTargetStartMonthIndex(sampleTargets[1])).toBe(1) // Tháng 9
    expect(getTargetTerminatedInfo(sampleTargets[0]).monthIndex).toBe(2) // Tháng 10
    expect(getTargetTerminatedInfo(sampleTargets[1]).monthIndex).toBeNull()

    const analytics = computeMonthlyBookAnalytics(sampleTargets)
    expect(analytics.months).toHaveLength(10)

    // Tháng 8 (index 0): only t1 tracked & evaluated
    const aug = analytics.months[0]
    expect(aug.monthLabel).toBe("Tháng 8")
    expect(aug.trackedCount).toBe(1)
    expect(aug.evaluatedCount).toBe(1)
    expect(aug.terminatedInMonthCount).toBe(0)
    expect(aug.cumulativeTerminatedCount).toBe(0)

    // Tháng 9 (index 1): t1 + t2 tracked & evaluated
    const sep = analytics.months[1]
    expect(sep.trackedCount).toBe(2)
    expect(sep.evaluatedCount).toBe(2)
    expect(sep.positiveCount).toBe(1)
    expect(sep.concernCount).toBe(1)
    expect(sep.terminatedInMonthCount).toBe(0)

    // Tháng 10 (index 2): t1 + t2 tracked, t1 terminated in Oct
    const oct = analytics.months[2]
    expect(oct.trackedCount).toBe(2)
    expect(oct.evaluatedCount).toBe(1)
    expect(oct.terminatedInMonthCount).toBe(1)
    expect(oct.cumulativeTerminatedCount).toBe(1)
    expect(oct.remainingActiveCount).toBe(1)
    expect(oct.terminatedStudents).toHaveLength(1)

    // Tháng 11 (index 3): only t2 remains tracked, t1 MUST NOT appear, cumulative terminated stays 1
    const nov = analytics.months[3]
    expect(nov.trackedCount).toBe(1)
    expect(nov.studentRows.some(r => r.target.id === "t1")).toBe(false)
    expect(nov.terminatedInMonthCount).toBe(0)
    expect(nov.cumulativeTerminatedCount).toBe(1)

    // Strict helper verification
    expect(isTargetTerminatedBeforeMonth(sampleTargets[0], "Tháng 9")).toBe(false)
    expect(isTargetTerminatedBeforeMonth(sampleTargets[0], "Tháng 10")).toBe(false)
    expect(isTargetTerminatedBeforeMonth(sampleTargets[0], "Tháng 11")).toBe(true)
    expect(isTargetTerminatedBeforeMonth(sampleTargets[0], "Tháng 1")).toBe(true)
    expect(isTargetTerminatedBeforeMonth(sampleTargets[1], "Tháng 5")).toBe(false)

    // Overview terminated list with exact month & date
    expect(analytics.terminatedList).toHaveLength(1)
    expect(analytics.terminatedList[0].terminatedMonthLabel).toBe("Tháng 10")
    expect(analytics.terminatedList[0].terminationDateText).toBeTruthy()

    // Summary
    expect(analytics.summary.totalStudents).toBe(2)
    expect(analytics.summary.totalActive).toBe(1)
    expect(analytics.summary.totalTerminated).toBe(1)
    expect(analytics.summary.termRate).toBe(50)
    expect(analytics.summary.totalCommitment).toBe(1)
    expect(analytics.summary.activeMonthsCount).toBe(3)
  })
})
