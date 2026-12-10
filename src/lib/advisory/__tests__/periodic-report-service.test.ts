import { describe, it, expect } from "vitest"
import {
  buildPeriodicAdvisoryReport,
  isPreschoolClass,
  resolvePeriodDateRange,
  type PeriodicReportBuildInput
} from "../periodic-report-service"

describe("periodic-report-service (Pure Logic)", () => {
  it("loại trừ chính xác các lớp Mầm non", () => {
    expect(isPreschoolClass({ className: "Mầm 1", level: "Mầm non", grade: "MAM" })).toBe(true)
    expect(isPreschoolClass({ className: "Chồi 2", level: "PRESCHOOL", grade: "CHOI" })).toBe(true)
    expect(isPreschoolClass({ className: "9.1_CS1", level: "THCS", grade: "9" })).toBe(false)
    expect(isPreschoolClass({ className: "12INT_CS3", level: "THPT", grade: "12" })).toBe(false)
  })

  it("xác định đúng khoảng ngày cho các kỳ báo cáo định kỳ", () => {
    const monthlyOct = resolvePeriodDateRange("MONTHLY", "2026-2027", 10)
    expect(monthlyOct.fromIso).toBe("2026-10-01")
    expect(monthlyOct.label).toContain("Tháng 10/2026")

    const monthlyFeb = resolvePeriodDateRange("MONTHLY", "2026-2027", 2)
    expect(monthlyFeb.fromIso).toBe("2027-02-01")
    expect(monthlyFeb.label).toContain("Tháng 2/2027")

    const custom = resolvePeriodDateRange("CUSTOM", "2026-2027", null, "2026-09-01", "2026-11-30")
    expect(custom.fromIso).toBe("2026-09-01")
    expect(custom.toIso).toBe("2026-11-30")
  })

  it("tổng hợp chính xác 6 khối chỉ tiêu và 3 trụ cột GVCN – Học sinh – Phụ huynh", () => {
    const input: PeriodicReportBuildInput = {
      meta: {
        academicYearId: "ay-2627",
        academicYearName: "2026-2027",
        campusId: "ALL",
        campusLabel: "Toàn hệ thống Sky-Line",
        deployedGrades: ["9", "10", "11", "12"],
        appliedGrades: ["9", "10", "11", "12"],
        classId: "ALL",
        term: "HK1",
        periodType: "ALL_YEAR",
        periodLabel: "Lũy kế Năm học 2026-2027",
        fromDate: null,
        toDate: null,
        generatedAt: "2026-12-10T09:00:00.000Z"
      },
      students: [
        {
          id: "st1",
          studentCode: "HS001",
          studentName: "Nguyễn An",
          classId: "c1",
          className: "9.1_CS1",
          gradeNum: 9,
          gradeLabel: "Khối 9",
          campusId: "cp1",
          campusCode: "CS1",
          campusName: "Cơ sở 1",
          homeroomTeacherName: "Cô Như Anh"
        },
        {
          id: "st2",
          studentCode: "HS002",
          studentName: "Trần Bình",
          classId: "c1",
          className: "9.1_CS1",
          gradeNum: 9,
          gradeLabel: "Khối 9",
          campusId: "cp1",
          campusCode: "CS1",
          campusName: "Cơ sở 1",
          homeroomTeacherName: "Cô Như Anh"
        },
        {
          id: "st3",
          studentCode: "HS003",
          studentName: "Lê Chi",
          classId: "c2",
          className: "10.1_CS3",
          gradeNum: 10,
          gradeLabel: "Khối 10",
          campusId: "cp3",
          campusCode: "CS3",
          campusName: "Cơ sở 3",
          homeroomTeacherName: "Thầy Minh"
        }
      ],
      codeToAllIdsMap: {},
      goals: [
        {
          id: "g1",
          studentId: "st1",
          achievementLevel: "DAT",
          signedByTeacher: true,
          signedByParent: true,
          teacherComment: "Tốt",
          parentMessage: "Gia đình đồng hành"
        },
        {
          id: "g2",
          studentId: "st2",
          achievementLevel: "CHUA_DAT",
          signedByTeacher: false,
          signedByParent: false
        }
        // st3 chưa lập mục tiêu
      ],
      goalMetas: [],
      warnings: [
        { studentId: "st1", statusColor: "GREEN" },
        { studentId: "st2", statusColor: "RED" }
      ],
      trackingLogs: [],
      consultations: [
        { id: "co1", studentId: "st1", meetingDate: "2026-10-10", notes: "Tư vấn 1:1 lần 1", content: "Mục tiêu Toán" },
        { id: "co2", studentId: "st1", meetingDate: "2026-11-12", notes: "Tư vấn 1:1 lần 2", content: "Ôn thi" },
        // Log trao đổi điểm khảo sát phải bị loại trừ
        { id: "co_skip", studentId: "st2", meetingDate: "2026-11-15", notes: "[gradePeriod:GK1] Trao đổi giữa GVCN và PHHS về kết quả khảo sát", content: "Ý kiến GVCN: ..." }
      ],
      feedbacks: [
        {
          id: "fb1",
          studentId: "st1",
          advisorProcessStatus: "PROCESSED",
          advisorReplyText: "Đã ghi nhận",
          needsAttention: 0,
          listenedAndRespectedScore: 5,
          understoodNextSteps: 1
        },
        {
          id: "fb2",
          studentId: "st2",
          advisorProcessStatus: "PENDING",
          needsAttention: 1,
          listenedAndRespectedScore: 3,
          understoodNextSteps: 0
        }
      ],
      reflections: [],
      hollandAssessments: [
        {
          id: "h1",
          studentId: "st1",
          status: "COMPLETED",
          hollandCode: "ISA",
          consultationRequested: true,
          consultationRequestStatus: "COMPLETED",
          parentAcknowledged: true
        },
        {
          id: "h2",
          studentId: "st3",
          status: "COMPLETED",
          hollandCode: "RIA",
          consultationRequested: true,
          consultationRequestStatus: "PENDING",
          parentAcknowledged: false
        }
      ],
      orientationRecords: [
        { studentId: "st1", hollandCode: "ISA", workflowStatus: "DA_TU_VAN", assignedTeacherId: "t1" }
      ],
      careerAssignments: [],
      intensiveTargets: [],
      termEvaluations: [
        {
          id: "te1",
          studentId: "st1",
          term: "HK1",
          goalCompletionLevel: 4,
          initiativeLevel: 4,
          participationAttitude: 4
        }
      ],
      parentExchanges: [
        { id: "pe1", studentId: "st2", status: "RESPONDED", advisorResponse: "Đã trao đổi với PH" }
      ],
      gvbmTasks: []
    }

    const report = buildPeriodicAdvisoryReport(input)
    const kpi = report.executiveKpis

    // Quy mô & mục tiêu
    expect(kpi.totalClassesInDeployedGrades).toBe(2)
    expect(kpi.totalStudents).toBe(3)
    expect(kpi.goalsSubmittedCount).toBe(2)
    expect(kpi.goalsUnsubmittedCount).toBe(1)
    expect(report.unsubmittedStudents).toHaveLength(1)
    expect(report.unsubmittedStudents[0].studentCode).toBe("HS003")

    // Tư vấn 1:1 (đã loại bỏ log khảo sát)
    expect(kpi.consultedStudentsCount).toBe(1)
    expect(kpi.consultationSessionsCount).toBe(2)

    // Phản hồi HS
    expect(kpi.feedbackTotalCount).toBe(2)
    expect(kpi.feedbackProcessedCount).toBe(1)
    expect(kpi.feedbackPendingCount).toBe(1)
    expect(kpi.feedbackNeedsAttentionCount).toBe(1)
    expect(kpi.avgListenedScore).toBe(4)

    // Hướng nghiệp Holland & Chuyên sâu
    expect(kpi.hollandCompletedCount).toBe(2)
    expect(kpi.careerIntensiveAssignedCount).toBe(2)
    expect(kpi.careerIntensiveCompletedCount).toBe(1)

    // Tiến bộ mục tiêu & Rubric
    expect(kpi.achievedCount).toBe(1)
    expect(kpi.noProgressCount).toBe(1)
    expect(kpi.progressEvaluatedCount).toBe(2)
    expect(kpi.progressRateOnEvaluated).toBe(50)
    expect(kpi.rubricEvaluatedCount).toBe(1)
    expect(kpi.avgRubricScore).toBe(4)

    // GVCN đánh giá & PHHS đồng hành
    expect(kpi.gvcnReviewedCount).toBe(1)
    expect(kpi.parentSignedCount).toBe(1)
    // st1 ký + ack Holland, st2 có parentExchange => 2 gia đình đồng hành
    expect(kpi.parentAccompaniedCount).toBe(2)
    expect(kpi.parentHollandAckCount).toBe(1)

    // Danh sách cần hỗ trợ (st2 cảnh báo đỏ + chưa tiến bộ + phản hồi cần lưu ý)
    expect(report.attentionStudents).toHaveLength(1)
    expect(report.attentionStudents[0].studentCode).toBe("HS002")

    // Tổng hợp theo Cơ sở & Khối
    expect(report.byCampus).toHaveLength(2)
    expect(report.byGrade).toHaveLength(2)
    expect(report.byClass).toHaveLength(2)
  })
})
