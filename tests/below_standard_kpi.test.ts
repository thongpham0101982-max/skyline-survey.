import { describe, expect, it } from "vitest"
import {
  buildBelowStandardAnalytics,
  buildStudentDrilldownList,
  classifyCoreSubject,
  classifyCoreSubjectForCampus,
  getStandardThreshold,
  isScoreBelowStandard,
  isScoreMeetingStandard,
  normalizeKpiPeriodCode,
  normalizeScoreTo10Scale,
} from "@/lib/below-standard-kpi/calculations"
import { StudentCoreRecordInput } from "@/lib/below-standard-kpi/types"

describe("Below-Standard & Progress KPI Engine (Pure Functions)", () => {
  it("applies exact standard thresholds: Primary >= 7.0, THCS/THPT >= 5.0", () => {
    expect(getStandardThreshold("TIEU_HOC")).toBe(7.0)
    expect(getStandardThreshold("THCS")).toBe(5.0)
    expect(getStandardThreshold("THPT")).toBe(5.0)

    // Primary boundary
    expect(isScoreBelowStandard(6.9, "TIEU_HOC")).toBe(true)
    expect(isScoreBelowStandard(0, "TIEU_HOC")).toBe(true)
    expect(isScoreBelowStandard(7.0, "TIEU_HOC")).toBe(false)
    expect(isScoreMeetingStandard(7.0, "TIEU_HOC")).toBe(true)

    // THCS boundary
    expect(isScoreBelowStandard(4.9, "THCS")).toBe(true)
    expect(isScoreBelowStandard(5.0, "THCS")).toBe(false)
    expect(isScoreMeetingStandard(5.0, "THCS")).toBe(true)

    // Null / undefined are never counted as below or meeting
    expect(isScoreBelowStandard(null, "TIEU_HOC")).toBe(false)
    expect(isScoreMeetingStandard(null, "THCS")).toBe(false)
  })

  it("normalizes all 5 evaluation period variants", () => {
    expect(normalizeKpiPeriodCode("KSĐN")).toBe("KSĐN")
    expect(normalizeKpiPeriodCode("KSDN")).toBe("KSĐN")
    expect(normalizeKpiPeriodCode("Đầu năm")).toBe("KSĐN")
    expect(normalizeKpiPeriodCode("GIUA_KY_1")).toBe("GK1")
    expect(normalizeKpiPeriodCode("CUOI_KY_1")).toBe("CK1")
    expect(normalizeKpiPeriodCode("GIUA_KY_2")).toBe("GK2")
    expect(normalizeKpiPeriodCode("CUOI_KY_2")).toBe("CK2")
  })

  it("classifies exactly the 3 core subjects and excludes non-core subjects", () => {
    expect(classifyCoreSubject("Toán", "TOAN")).toBe("MATH")
    expect(classifyCoreSubject("Tiếng Việt", "TV")).toBe("LIT")
    expect(classifyCoreSubject("Ngữ văn", "NV")).toBe("LIT")
    expect(classifyCoreSubject("Tiếng Anh", "TA")).toBe("ENG")
    expect(classifyCoreSubject("Khoa học tự nhiên", "KHTN")).toBeNull()
    expect(classifyCoreSubject("Lịch sử và Địa lí", "LSDL")).toBeNull()
    expect(classifyCoreSubject("Mathematics CTQT", "MATH_CTQT")).toBeNull()
  })

  it("maps ESL + Tieng Anh to unified ENG at CS3 and normalizes 100-scale ESL scores to 10-scale", () => {
    expect(classifyCoreSubjectForCampus("ESL", "ESL", "CS3", "CS3")).toBe("ENG")
    expect(classifyCoreSubjectForCampus("Tiếng Anh", "TA", "CS3", "CS3")).toBe("ENG")
    expect(classifyCoreSubjectForCampus("Toán", "TOAN", "CS3", "CS3")).toBe("MATH")

    expect(classifyCoreSubjectForCampus("ESL", "ESL", "CS1", "CS1")).toBeNull()
    expect(classifyCoreSubjectForCampus("Tiếng Anh", "TA", "CS1", "CS1")).toBe("ENG")

    // ESL score normalization (100-scale -> 10-scale, 10-scale stays 10-scale)
    expect(normalizeScoreTo10Scale(98, { isEsl: true })).toBe(9.8)
    expect(normalizeScoreTo10Scale(65, { isEsl: true })).toBe(6.5)
    expect(normalizeScoreTo10Scale(48, { isEsl: true })).toBe(4.8)
    expect(normalizeScoreTo10Scale(8.65, { isEsl: true })).toBe(8.65)
    expect(normalizeScoreTo10Scale(0, { isEsl: true })).toBe(0)
    expect(normalizeScoreTo10Scale(null, { isEsl: true })).toBeNull()
  })

  it("computes below-standard & 4-wave progress strictly on baseline-below cohort across 4 hierarchy levels", () => {
    const mockRecords: StudentCoreRecordInput[] = [
      // Tiểu học (chuẩn >= 7.0) - CS1 - 5A1
      {
        studentId: "s1",
        studentCode: "HS001",
        studentName: "Nguyễn An",
        classId: "c5a1",
        classCode: "5A1",
        className: "5A1",
        grade: "Khối 5",
        gradeNumber: 5,
        level: "TIEU_HOC",
        campusId: "cs1",
        campusCode: "CS1",
        campusName: "Cơ sở 1",
        subjectTeachers: { MATH: "GV Toán A", LIT: "GV TV A", ENG: "GV Anh A" },
        scores: {
          // Toán: KSĐN=6 (<7), GK1=7.5 (>=7 -> Vượt Đ1), CK1=6.5 (<7 -> Chưa vượt Đ2), GK2=7.0 (>=7 -> Vượt Đ3), CK2=8.0 (>=7 -> Vượt Đ4)
          MATH: { KSĐN: 6.0, GK1: 7.5, CK1: 6.5, GK2: 7.0, CK2: 8.0 },
          // TV: KSĐN=8 (đạt -> KHÔNG tính vào cohort tiến bộ dù GK1 tụt 6.0)
          LIT: { KSĐN: 8.0, GK1: 6.0, CK1: 8.0, GK2: 8.5, CK2: 9.0 },
          // Anh: KSĐN=5 (<7), GK1=null (thiếu điểm), CK1=7.0 (Vượt Đ2)
          ENG: { KSĐN: 5.0, GK1: null, CK1: 7.0, GK2: 7.5, CK2: 8.0 },
        },
      },
      {
        studentId: "s2",
        studentCode: "HS002",
        studentName: "Trần Bình",
        classId: "c5a1",
        classCode: "5A1",
        className: "5A1",
        grade: "Khối 5",
        gradeNumber: 5,
        level: "TIEU_HOC",
        campusId: "cs1",
        campusCode: "CS1",
        campusName: "Cơ sở 1",
        subjectTeachers: { MATH: "GV Toán A", LIT: "GV TV A", ENG: "GV Anh A" },
        scores: {
          // Toán: KSĐN=5.5 (<7), GK1=6.5 (<7 -> Chưa vượt Đ1), CK1=7.5 (>=7 -> Vượt Đ2)
          MATH: { KSĐN: 5.5, GK1: 6.5, CK1: 7.5, GK2: 8.0, CK2: 8.5 },
          // TV: KSĐN=6.0 (<7), GK1=7.0 (Vượt Đ1), CK1=7.5 (Vượt Đ2)
          LIT: { KSĐN: 6.0, GK1: 7.0, CK1: 7.5, GK2: 8.0, CK2: 8.0 },
          // Anh: KSĐN=8.0 (đạt), GK1=8.0, CK1=8.0
          ENG: { KSĐN: 8.0, GK1: 8.0, CK1: 8.0, GK2: 8.0, CK2: 8.0 },
        },
      },
      // THCS (chuẩn >= 5.0) - CS2 - 6A1
      {
        studentId: "s3",
        studentCode: "HS003",
        studentName: "Lê Chi",
        classId: "c6a1",
        classCode: "6A1",
        className: "6A1",
        grade: "Khối 6",
        gradeNumber: 6,
        level: "THCS",
        campusId: "cs2",
        campusCode: "CS2",
        campusName: "Cơ sở 2",
        subjectTeachers: { MATH: "GV Toán B", LIT: "GV Văn B", ENG: "GV Anh B" },
        scores: {
          // Toán: KSĐN=4.5 (<5), GK1=5.0 (>=5 -> Vượt Đ1), CK1=4.8 (<5 -> Chưa vượt Đ2), GK2=4.5 (<5 -> Chưa vượt Đ3), CK2=6.0 (>=5 -> Vượt Đ4)
          MATH: { KSĐN: 4.5, GK1: 5.0, CK1: 4.8, GK2: 4.5, CK2: 6.0 },
          // Văn: KSĐN=6.0 (đạt), GK1=6.0, CK1=6.0
          LIT: { KSĐN: 6.0, GK1: 6.0, CK1: 6.0, GK2: 6.0, CK2: 6.0 },
          // Anh: KSĐN=4.0 (<5), GK1=4.5 (<5 -> Chưa vượt Đ1), CK1=5.5 (>=5 -> Vượt Đ2)
          ENG: { KSĐN: 4.0, GK1: 4.5, CK1: 5.5, GK2: 6.0, CK2: 6.5 },
        },
      },
    ]

    const res = buildBelowStandardAnalytics({
      records: mockRecords,
      selectedPeriod: "GK1",
      selectedWave: "DOT_1",
    })

    // System totals at GK1
    // MATH at GK1: s1=7.5 (ok), s2=6.5 (<7 below), s3=5.0 (ok) => 1/3 below (33.3%)
    expect(res.systemNode.periodMetrics.MATH.testedCount).toBe(3)
    expect(res.systemNode.periodMetrics.MATH.belowCount).toBe(1)
    expect(res.systemNode.periodMetrics.MATH.belowRate).toBe(33.3)

    // Wave DOT_1 (GK1 vs KSĐN) - MATH:
    // Baseline below: s1 (6.0), s2 (5.5), s3 (4.5) => cohort = 3
    // Improved at GK1: s1 (7.5), s3 (5.0) => improved = 2/3 (66.7%)
    expect(res.systemNode.waveProgress.MATH.cohortCount).toBe(3)
    expect(res.systemNode.waveProgress.MATH.improvedCount).toBe(2)
    expect(res.systemNode.waveProgress.MATH.stillBelowCount).toBe(1)
    expect(res.systemNode.waveProgress.MATH.progressRate).toBe(66.7)

    // Wave DOT_1 (GK1 vs KSĐN) - LIT:
    // ONLY s2 was below at KSĐN (6.0 < 7.0) and reached 7.0 at GK1 => 1/1 (100%)
    // s1 had KSĐN=8.0 (above), dropped to 6.0 at GK1 -> MUST NOT be included in progress cohort!
    expect(res.systemNode.waveProgress.LIT.cohortCount).toBe(1)
    expect(res.systemNode.waveProgress.LIT.improvedCount).toBe(1)
    expect(res.systemNode.waveProgress.LIT.progressRate).toBe(100)

    // Wave DOT_1 - ENG:
    // s1 KSĐN=5.0 (<7) but GK1=null => missingTargetCount = 1
    // s3 KSĐN=4.0 (<5), GK1=4.5 (<5) => cohort = 1, improved = 0
    expect(res.systemNode.waveProgress.ENG.baselineBelowTotal).toBe(2)
    expect(res.systemNode.waveProgress.ENG.missingTargetCount).toBe(1)
    expect(res.systemNode.waveProgress.ENG.cohortCount).toBe(1)
    expect(res.systemNode.waveProgress.ENG.improvedCount).toBe(0)
    expect(res.systemNode.waveProgress.ENG.progressRate).toBe(0)

    // Wave DOT_4 (CK2 vs CK1) - MATH:
    // Below at CK1: s1 (6.5 < 7), s3 (4.8 < 5) => cohort = 2
    // Improved at CK2: s1 (8.0 >= 7), s3 (6.0 >= 5) => improved = 2/2 (100%)
    expect(res.systemNode.allWaveProgress.DOT_4.MATH.cohortCount).toBe(2)
    expect(res.systemNode.allWaveProgress.DOT_4.MATH.improvedCount).toBe(2)
    expect(res.systemNode.allWaveProgress.DOT_4.MATH.progressRate).toBe(100)

    // Hierarchy integrity: 2 campuses, 2 grades, 2 classes
    expect(res.campusRows).toHaveLength(2)
    expect(res.gradeRows).toHaveLength(2)
    expect(res.classRows).toHaveLength(2)

    // Drilldown strictly returns only cohort students for WAVE_COHORT
    const litCohort = buildStudentDrilldownList({
      records: mockRecords,
      selectedPeriod: "GK1",
      selectedWave: "DOT_1",
      subjectKey: "LIT",
      mode: "WAVE_COHORT",
    })
    expect(litCohort).toHaveLength(1)
    expect(litCohort[0].studentCode).toBe("HS002")
    expect(litCohort[0].waveStatus).toBe("IMPROVED")
  })
})
