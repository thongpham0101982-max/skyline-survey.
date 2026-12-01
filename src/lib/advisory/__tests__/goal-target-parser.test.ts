import { describe, it, expect } from "vitest"
import {
  parseStudentGoalTargets,
  resolveTargetForSubject
} from "../goal-target-parser"

describe("goal-target-parser", () => {
  it("parses real Sky-Line student goal 'đạt 6.0 ielts,hsxs,đậu vào kinh tế' under category '1. Mục tiêu học tập'", () => {
    const parsed = parseStudentGoalTargets(
      [
        {
          category: "1. Mục tiêu học tập",
          targetText: "đạt 6.0 ielts,hsxs,đậu vào kinh tế"
        }
      ],
      "GK1",
      "GIUA_KY_1",
      "K12"
    )

    expect(parsed.hasAcademicGoal).toBe(true)
    expect(parsed.generalTargetGpa).toBe(9.0)
    expect(parsed.generalTargetSource).toBe("Từ mục tiêu: HS Xuất sắc")

    const en = resolveTargetForSubject("Tiếng Anh", "TA", parsed)
    expect(en.targetScore).toBe(9.0)
    expect(en.targetSource).toBe("Từ mục tiêu IELTS 6")

    const math = resolveTargetForSubject("Toán học", "TOAN", parsed)
    expect(math.targetScore).toBe(9.0)
    expect(math.targetSource).toBe("Từ mục tiêu: HS Xuất sắc")
  })

  it("parses multi-subject and individual subject scores including Vật lí, Hóa học, Ngữ Văn, Tiếng Nhật", () => {
    const parsed = parseStudentGoalTargets(
      [
        {
          category: "Mục tiêu học tập",
          targetText: "Toán, Lý, Hóa >= 8.5; Ngữ Văn đạt 7.5; đạt 9.0 môn Tiếng Nhật; ĐTB >= 8.2"
        }
      ],
      "GK1",
      "GIUA_KY_1",
      "K12"
    )

    expect(resolveTargetForSubject("Toán học", "TOAN", parsed)).toEqual({
      targetScore: 8.5,
      targetSource: "Từ mục tiêu môn",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Vật lí", "VL", parsed)).toEqual({
      targetScore: 8.5,
      targetSource: "Từ mục tiêu môn",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Hóa học", "HH", parsed)).toEqual({
      targetScore: 8.5,
      targetSource: "Từ mục tiêu môn",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Ngữ Văn", "NV", parsed)).toEqual({
      targetScore: 7.5,
      targetSource: "Từ mục tiêu môn",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Tiếng Nhật", "TN", parsed)).toEqual({
      targetScore: 9.0,
      targetSource: "Từ mục tiêu môn",
      isGoalSubject: true
    })
    // Unmentioned subject uses general GPA from goal (8.2)
    expect(resolveTargetForSubject("Lịch sử", "LS", parsed)).toEqual({
      targetScore: 8.2,
      targetSource: "Từ mục tiêu ĐTB (8.2)",
      isGoalSubject: true
    })
  })

  it("ONLY includes Tiếng Anh and excludes unrelated subjects when goal is strictly 'Đạt 6.5 IELTS'", () => {
    const parsed = parseStudentGoalTargets(
      [
        {
          category: "1. Mục tiêu học tập",
          targetText: "Đạt 6.5 IELTS"
        }
      ],
      "GK1",
      "GIUA_KY_1",
      "K12"
    )

    expect(parsed.isSubjectScopedOnly).toBe(true)
    expect(parsed.generalTargetGpa).toBeNull()

    expect(resolveTargetForSubject("Tiếng Anh", "TA", parsed)).toEqual({
      targetScore: 9.0,
      targetSource: "Từ mục tiêu IELTS 6.5",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Hóa học", "HH", parsed)).toEqual({
      targetScore: null,
      targetSource: "Không thuộc mục tiêu",
      isGoalSubject: false
    })
    expect(resolveTargetForSubject("Toán học", "TOAN", parsed)).toEqual({
      targetScore: null,
      targetSource: "Không thuộc mục tiêu",
      isGoalSubject: false
    })
  })

  it("prioritizes structured smartMeasurable JSON per-period targets", () => {
    const parsed = parseStudentGoalTargets(
      [
        {
          category: "HOC_TAP",
          targetText: "Đạt HSG",
          smartMeasurable: JSON.stringify([
            { subjectName: "Toán học", overallTarget: 8.5, targetScores: { GK1: 8.8 } },
            { subjectName: "Sinh học", overallTarget: 7.5 }
          ])
        }
      ],
      "GK1",
      "GIUA_KY_1",
      "K12"
    )

    expect(resolveTargetForSubject("Toán học", "TOAN", parsed)).toEqual({
      targetScore: 8.8,
      targetSource: "Mục tiêu môn (SMART)",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Sinh học", "SH", parsed)).toEqual({
      targetScore: 7.5,
      targetSource: "Mục tiêu môn (SMART)",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Lịch sử", "LS", parsed)).toEqual({
      targetScore: 8.0,
      targetSource: "Từ mục tiêu: HS Giỏi",
      isGoalSubject: true
    })
  })

  it("handles JLPT N3 and HSK 4 language targets and HS Khá fallback", () => {
    const parsed = parseStudentGoalTargets(
      [
        {
          category: "1. Mục tiêu học tập",
          targetText: "Đạt học sinh khá, thi đỗ JLPT N3"
        }
      ],
      "GK1",
      "GIUA_KY_1",
      "K12"
    )

    expect(resolveTargetForSubject("Tiếng Nhật", "TN", parsed)).toEqual({
      targetScore: 9.0,
      targetSource: "Từ mục tiêu JLPT N3",
      isGoalSubject: true
    })
    expect(resolveTargetForSubject("Toán học", "TOAN", parsed)).toEqual({
      targetScore: 7.0,
      targetSource: "Từ mục tiêu: HS Khá",
      isGoalSubject: true
    })
  })

  it("falls back cleanly when student has no academic goal", () => {
    const parsed = parseStudentGoalTargets([], "GK1", "GIUA_KY_1", "K12")
    expect(parsed.hasAcademicGoal).toBe(false)
    expect(resolveTargetForSubject("Toán học", "TOAN", parsed)).toEqual({
      targetScore: 8.0,
      targetSource: "Mặc định chuẩn trường",
      isGoalSubject: true
    })
  })
})
