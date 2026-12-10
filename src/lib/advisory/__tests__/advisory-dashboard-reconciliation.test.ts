import { describe, it, expect } from "vitest"
import {
  ADVISORY_JOURNEY_STAGES,
  computeStudentAdvisoryJourney
} from "../advisory-journey-engine"
import {
  normalizeDeployedGradesList,
  normalizeGradeToken
} from "../deployment-config"
import {
  aggregateProgressSummary,
  evaluateStudentProgressOutcome
} from "../progress-outcome"

function makeBaseInput(overrides: Partial<Parameters<typeof computeStudentAdvisoryJourney>[0]> = {}) {
  return {
    student: {
      id: "st_1",
      studentCode: "HS001",
      studentName: "Nguyễn Văn A",
      classId: "cls_9a",
      className: "9.1_CS1",
      gradeLevel: "9"
    },
    homeroomTeacherName: "GVCN A",
    academicYearId: "ay_2026",
    term: "HK1" as const,
    statusRecord: { statusColor: "GREEN", updatedAt: "2026-09-10T00:00:00.000Z" },
    psychAssessments: [{ id: "p1", testCode: "HOLLAND", status: "COMPLETED", completedAt: "2026-09-12T00:00:00.000Z" }],
    goals: [],
    unlocks: [],
    actionItems: [],
    trackingLogs: [],
    consultationLogs: [],
    gvbmTasks: [],
    helpRequests: [],
    adjustmentRequests: [],
    parentExchanges: [],
    reflections: [],
    termEvaluations: [],
    journeyState: null,
    ...overrides
  }
}

describe("Dashboard Cố vấn học tập — Reconciliation & 8-Step Rules", () => {
  it("reconciles B1-B8 current stage counts with totalStudents and separates 'Đang ở bước này' vs 'Đạt'", () => {
    // 18 students currently at B3 (have goals submitted, not yet confirmed by GVCN -> B3 NOT completed)
    // 1 of them already has consultation + reflection logs -> B5/B6 completed (6% of 18 = 1/18)
    const journeys = Array.from({ length: 18 }, (_, idx) =>
      computeStudentAdvisoryJourney(
        makeBaseInput({
          student: {
            id: `st_${idx + 1}`,
            studentCode: `HS${String(idx + 1).padStart(3, "0")}`,
            studentName: `Học sinh ${idx + 1}`,
            classId: "cls_9a",
            className: "9.1_CS1",
            gradeLevel: "9"
          },
          goals: [
            {
              id: `g_${idx}`,
              category: "HOC_TAP",
              targetText: "Đạt 8.5 môn Toán",
              howText: "Ôn tập mỗi tối",
              teacherComment: null, // Not yet confirmed by GVCN -> stays at B3
              createdAt: "2026-09-15T00:00:00.000Z"
            }
          ],
          consultationLogs:
            idx === 0
              ? [
                  {
                    id: "c_1",
                    meetingDate: "2026-09-20T00:00:00.000Z",
                    content: "Trao đổi đầu kỳ",
                    sessionStatus: "COMPLETED"
                  }
                ]
              : [],
          trackingLogs:
            idx === 0
              ? [{ id: "t_1", checkPoint: "GIUA_KY_1", progressStatus: "ON_TRACK" }]
              : [],
          reflections:
            idx === 0
              ? [{ id: "r_1", content: "Em đã cải thiện bài tập", createdAt: "2026-09-22T00:00:00.000Z" }]
              : []
        })
      )
    )

    const stageCounts = ADVISORY_JOURNEY_STAGES.map(
      s => journeys.filter(j => j.currentStageNumber === s.stepNumber).length
    )
    const stageCompleted = ADVISORY_JOURNEY_STAGES.map(
      s => journeys.filter(j => j.stages[s.stepNumber - 1]?.status === "COMPLETED").length
    )

    // Total across B1-B8 equals unique students (18)
    expect(stageCounts.reduce((a, b) => a + b, 0)).toBe(18)
    // All 18 are at B3, with 0 completed at B3 (0%)
    expect(stageCounts[2]).toBe(18)
    expect(stageCompleted[2]).toBe(0)
    // B5 and B6 have 0 students currently at step, yet 1/18 (6%) completed
    expect(stageCounts[4]).toBe(0)
    expect(stageCounts[5]).toBe(0)
    expect(Math.round((stageCompleted[4] / 18) * 100)).toBe(6)
    expect(Math.round((stageCompleted[5] / 18) * 100)).toBe(6)
  })

  it("moves a student from B6 back to B5 when a new urgent SOS/follow-up occurs while preserving history", () => {
    const baseGoals = [
      {
        id: "g1",
        category: "HOC_TAP",
        targetText: "Cải thiện Tiếng Anh",
        howText: "Học từ vựng 30 phút/ngày",
        teacherComment: "GVCN đã xác nhận mục tiêu phù hợp",
        createdAt: "2026-09-15T00:00:00.000Z"
      }
    ]

    const atStage6 = computeStudentAdvisoryJourney(
      makeBaseInput({
        goals: baseGoals,
        consultationLogs: [
          { id: "c1", meetingDate: "2026-09-20T00:00:00.000Z", content: "Tư vấn 1", sessionStatus: "COMPLETED" }
        ],
        trackingLogs: [{ id: "t1", checkPoint: "GIUA_KY_1", progressStatus: "ON_TRACK" }],
        adjustmentRequests: [{ id: "adj1", status: "PENDING", reason: "Xin chỉnh mục tiêu" }]
      })
    )
    expect(atStage6.currentStageNumber).toBe(6)

    const loopedBackToStage5 = computeStudentAdvisoryJourney(
      makeBaseInput({
        goals: baseGoals,
        consultationLogs: [
          { id: "c1", meetingDate: "2026-09-20T00:00:00.000Z", content: "Tư vấn 1", sessionStatus: "COMPLETED" }
        ],
        trackingLogs: [{ id: "t1", checkPoint: "GIUA_KY_1", progressStatus: "ON_TRACK" }],
        helpRequests: [{ id: "sos1", status: "PENDING", content: "Em cần hỗ trợ môn Toán gấp" }],
        adjustmentRequests: [{ id: "adj1", status: "PENDING", reason: "Xin chỉnh mục tiêu" }]
      })
    )
    expect(loopedBackToStage5.currentStageNumber).toBe(5)
    expect(loopedBackToStage5.dynamicLoops.length).toBeGreaterThanOrEqual(1)
  })

  it("distinguishes B8 statuses: Chờ duyệt, Đã duyệt (Chờ công bố), Đã công bố", () => {
    const completeUpTo7 = {
      goals: [
        {
          id: "g1",
          category: "HOC_TAP",
          targetText: "Đạt 8.5",
          howText: "Luyện đề mỗi tuần",
          teacherComment: "Đã xác nhận",
          createdAt: "2026-09-15T00:00:00.000Z"
        }
      ],
      consultationLogs: [
        { id: "c1", meetingDate: "2026-09-20T00:00:00.000Z", content: "Tư vấn", sessionStatus: "COMPLETED" }
      ],
      trackingLogs: [{ id: "t1", checkPoint: "GIUA_KY_1", progressStatus: "ON_TRACK" }],
      reflections: [{ id: "r1", content: "Tự phản tư", createdAt: "2026-09-25T00:00:00.000Z" }],
      termEvaluations: [
        {
          id: "e1",
          term: "HK1",
          semester: "HK1",
          goalCompletionLevel: 4,
          initiativeLevel: 4,
          participationAttitude: 5,
          overallComment: "Hoàn thành tốt",
          recommendations: "Tiếp tục phát huy"
        }
      ]
    }

    const waitingApproval = computeStudentAdvisoryJourney(
      makeBaseInput({ ...completeUpTo7, journeyState: { rubricApprovalStatus: "PENDING_APPROVAL", isPublishedToParent: 0 } })
    )
    expect(waitingApproval.currentStageNumber).toBe(8)
    expect(waitingApproval.journeyState.rubricApprovalStatus).toBe("PENDING_APPROVAL")
    expect(waitingApproval.journeyState.isPublishedToParent).toBe(false)

    const approvedNotPublished = computeStudentAdvisoryJourney(
      makeBaseInput({ ...completeUpTo7, journeyState: { rubricApprovalStatus: "APPROVED", isPublishedToParent: 0 } })
    )
    expect(approvedNotPublished.currentStageNumber).toBe(8)
    expect(approvedNotPublished.journeyState.rubricApprovalStatus).toBe("APPROVED")
    expect(approvedNotPublished.journeyState.isPublishedToParent).toBe(false)

    const published = computeStudentAdvisoryJourney(
      makeBaseInput({ ...completeUpTo7, journeyState: { rubricApprovalStatus: "APPROVED", isPublishedToParent: 1 } })
    )
    expect(published.currentStageNumber).toBe(8)
    expect(published.stages[7].status).toBe("COMPLETED")
    expect(published.journeyState.isPublishedToParent).toBe(true)
  })

  it("normalizes grade tokens and deployed grades list deterministically", () => {
    expect(normalizeGradeToken("K9", "9.1_CS1")).toBe("9")
    expect(normalizeGradeToken("", "10INT_CS3")).toBe("10")
    expect(normalizeDeployedGradesList(["K12", "9", "K10", "11", "9"])).toEqual(["9", "10", "11", "12"])
  })

  it("evaluates evidence-based student progress rate without false positives from initial goal signing", () => {
    // Goal exists but NO evaluation / tracking / explicit outcome -> INSUFFICIENT_DATA (NOT MAKING_PROGRESS!)
    expect(
      evaluateStudentProgressOutcome({
        goals: [{ achievementLevel: null, progressOutcome: null }],
        trackingLogs: [],
        termEvaluations: [],
        term: "HK1"
      })
    ).toBe("INSUFFICIENT_DATA")

    // Rubric >= 4 -> ACHIEVED
    expect(
      evaluateStudentProgressOutcome({
        goals: [{ achievementLevel: null, progressOutcome: null }],
        termEvaluations: [{ term: "HK1", goalCompletionLevel: 4 }],
        term: "HK1"
      })
    ).toBe("ACHIEVED")

    // Tracking ON_TRACK -> MAKING_PROGRESS
    expect(
      evaluateStudentProgressOutcome({
        goals: [{ achievementLevel: null, progressOutcome: null }],
        trackingLogs: [{ progressStatus: "ON_TRACK" }],
        term: "HK1"
      })
    ).toBe("MAKING_PROGRESS")

    // Rubric <= 2 -> NO_PROGRESS
    expect(
      evaluateStudentProgressOutcome({
        goals: [{ achievementLevel: null, progressOutcome: null }],
        termEvaluations: [{ term: "HK1", goalCompletionLevel: 2 }],
        term: "HK1"
      })
    ).toBe("NO_PROGRESS")

    // Aggregation separates evaluated denominator from totalStudents
    const summary = aggregateProgressSummary([
      { hasGoals: true, progressOutcome: "ACHIEVED" },
      { hasGoals: true, progressOutcome: "MAKING_PROGRESS" },
      { hasGoals: true, progressOutcome: "NO_PROGRESS" },
      { hasGoals: true, progressOutcome: "INSUFFICIENT_DATA" },
      { hasGoals: false, progressOutcome: "INSUFFICIENT_DATA" }
    ])
    expect(summary.totalStudents).toBe(5)
    expect(summary.withGoalsCount).toBe(4)
    expect(summary.evaluatedCount).toBe(3)
    expect(summary.progressedCount).toBe(2)
    expect(summary.progressRateOnEvaluated).toBe(67) // 2/3
    expect(summary.evaluationCoverageRate).toBe(75) // 3/4
  })
})
