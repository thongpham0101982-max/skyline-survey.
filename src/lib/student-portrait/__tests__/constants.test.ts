import { describe, it, expect } from "vitest"
import {
  buildTimepointOptions,
  extractNumericGrade,
  getEducationLevelFromGrade,
  sanitizeEvaluationInput,
  summarizeFiveValues,
  type PortraitEvaluationRecord,
  type PortraitEvidenceRecord,
} from "../constants"

describe("Student Portrait Tầng 6 — Pure Business Rules", () => {
  it("extracts numeric grade and maps education level correctly", () => {
    expect(extractNumericGrade("Khối 6", "6S2")).toBe("6")
    expect(extractNumericGrade("", "12A1")).toBe("12")
    expect(getEducationLevelFromGrade("4")).toMatchObject({ code: "TIEU_HOC", endGrade: "5" })
    expect(getEducationLevelFromGrade("6")).toMatchObject({ code: "THCS", endGrade: "9" })
    expect(getEducationLevelFromGrade("10")).toMatchObject({ code: "THPT", endGrade: "12" })
  })

  it("builds semester (comment-only) and end-of-level (rating) timepoints", () => {
    const tps = buildTimepointOptions({
      grade: "6",
      academicYearId: "ay_2025",
      academicYearName: "2025-2026",
    })
    expect(tps).toHaveLength(3)
    expect(tps[0].allowsLevelRating).toBe(false)
    expect(tps[1].allowsLevelRating).toBe(false)
    expect(tps[1].label).toContain("Học kỳ II lớp 6: nhận xét, không xếp mức")
    expect(tps[2].allowsLevelRating).toBe(true)
    expect(tps[2].checkpointType).toBe("END_OF_LEVEL")
    expect(tps[2].label).toContain("cuối lớp 9")
  })

  it("computes 5-value readiness thresholds matching the Layer 6 spec", () => {
    const tps = buildTimepointOptions({ grade: "6", academicYearId: "ay_2025" })
    const hk2 = tps[1]

    const makeEv = (id: string, valueCodes: PortraitEvidenceRecord["valueCodes"]): PortraitEvidenceRecord => ({
      id,
      studentId: "st1",
      studentCode: "SKL001",
      academicYearId: "ay_2025",
      academicYearName: "2025-2026",
      grade: "6",
      semester: "HK2",
      valueCodes,
      title: `Evidence ${id}`,
      description: null,
      evidenceDate: "2026-04-10",
      evidenceUrl: null,
      sourceType: "MANUAL",
      sourceId: null,
      status: "VERIFIED",
      createdByName: "GVCN",
      verifiedByName: "GVCN",
      createdAt: "2026-04-10T00:00:00.000Z",
    })

    // Mirror example counts: Chính trực 2, Trách nhiệm 1, Tự chủ 3, Đổi mới 2, Thấu cảm 1
    const evidences: PortraitEvidenceRecord[] = [
      makeEv("1", ["CHINH_TRUC", "TU_CHU"]),
      makeEv("2", ["CHINH_TRUC", "DOI_MOI"]),
      makeEv("3", ["TRACH_NHIEM", "TU_CHU"]),
      makeEv("4", ["TU_CHU", "DOI_MOI"]),
      makeEv("5", ["THAU_CAM"]),
    ]

    const evaluations: PortraitEvaluationRecord[] = [
      {
        id: "ev1",
        checkpointKey: hk2.key,
        checkpointType: "SEMESTER",
        valueCode: "CHINH_TRUC",
        comment: "Trung thực trong học tập",
        portraitLevel: "DAT_CHUAN", // Even if corrupted in DB, semester mode must strip rating
        evidenceCountAtEval: 2,
        status: "SUBMITTED",
        evaluatedByName: "GVCN",
        approvedByName: null,
        updatedAt: "2026-04-10T00:00:00.000Z",
      },
    ]

    const summaries = summarizeFiveValues(evidences, evaluations, hk2)
    const byCode = Object.fromEntries(summaries.map((s) => [s.value.code, s]))

    expect(byCode.CHINH_TRUC.evidenceCount).toBe(2)
    expect(byCode.CHINH_TRUC.readinessLabel).toBe("Đủ để nhận xét")
    expect(byCode.CHINH_TRUC.evaluation?.portraitLevel).toBeNull()

    expect(byCode.TRACH_NHIEM.evidenceCount).toBe(1)
    expect(byCode.TRACH_NHIEM.readinessLabel).toBe("Cần thêm minh chứng")

    expect(byCode.TU_CHU.evidenceCount).toBe(3)
    expect(byCode.TU_CHU.readinessLabel).toBe("Đủ để nhận xét")

    expect(byCode.DOI_MOI.evidenceCount).toBe(2)
    expect(byCode.DOI_MOI.readinessLabel).toBe("Đủ để nhận xét")

    expect(byCode.THAU_CAM.evidenceCount).toBe(1)
    expect(byCode.THAU_CAM.readinessLabel).toBe("Cần thêm minh chứng")
  })

  it("enforces no level rating in SEMESTER mode and validates END_OF_LEVEL rating", () => {
    const semRes = sanitizeEvaluationInput({
      checkpointType: "SEMESTER",
      valueCode: "TU_CHU",
      comment: "  Tự giác hoàn thành bài tập  ",
      portraitLevel: "NOI_BAT",
    })
    expect(semRes.ok).toBe(true)
    if (semRes.ok) {
      expect(semRes.portraitLevel).toBeNull()
      expect(semRes.comment).toBe("Tự giác hoàn thành bài tập")
    }

    const endRes = sanitizeEvaluationInput({
      checkpointType: "END_OF_LEVEL",
      valueCode: "TU_CHU",
      comment: "Đạt chuẩn cuối cấp THCS",
      portraitLevel: "DAT_CHUAN",
    })
    expect(endRes.ok).toBe(true)
    if (endRes.ok) {
      expect(endRes.portraitLevel).toBe("DAT_CHUAN")
    }

    const invalidRes = sanitizeEvaluationInput({
      checkpointType: "END_OF_LEVEL",
      valueCode: "TU_CHU",
      comment: "Test",
      portraitLevel: "INVALID_LEVEL",
    })
    expect(invalidRes.ok).toBe(false)
  })
})
