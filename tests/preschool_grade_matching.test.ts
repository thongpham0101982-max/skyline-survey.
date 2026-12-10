import { describe, expect, it } from "vitest";
import {
  expandPreschoolGradeAliases,
  getProbationAgeGroup,
  getSurveyFormAgeGroup,
  matchesPreschoolGrade,
  normalizePreschoolGradeKey,
} from "@/lib/preschool";

describe("Preschool grade normalization & matching", () => {
  it("normalizes all Nhà trẻ and Mẫu giáo variants into canonical keys", () => {
    expect(normalizePreschoolGradeKey("12 đến 18 tháng")).toBe("NT_12_18");
    expect(normalizePreschoolGradeKey("Nhà trẻ 12-18 tháng")).toBe("NT_12_18");
    expect(normalizePreschoolGradeKey("Nhà trẻ 12–18 tháng")).toBe("NT_12_18");

    expect(normalizePreschoolGradeKey("18 đến 24 tháng")).toBe("NT_18_24");
    expect(normalizePreschoolGradeKey("Nhà trẻ 18-24 tháng")).toBe("NT_18_24");
    expect(normalizePreschoolGradeKey("NT 18-24")).toBe("NT_18_24");

    expect(normalizePreschoolGradeKey("24 đến 36 tháng")).toBe("NT_24_36");
    expect(normalizePreschoolGradeKey("Nhà trẻ 24-36 tháng")).toBe("NT_24_36");

    expect(normalizePreschoolGradeKey("Mẫu giáo bé")).toBe("MG_BE");
    expect(normalizePreschoolGradeKey("3 đến 4 tuổi")).toBe("MG_BE");
    expect(normalizePreschoolGradeKey("3-4 tuổi")).toBe("MG_BE");

    expect(normalizePreschoolGradeKey("Mẫu giáo nhỡ")).toBe("MG_NHO");
    expect(normalizePreschoolGradeKey("4 đến 5 tuổi")).toBe("MG_NHO");

    expect(normalizePreschoolGradeKey("Mẫu giáo lớn")).toBe("MG_LON");
    expect(normalizePreschoolGradeKey("5 đến 6 tuổi")).toBe("MG_LON");

    expect(normalizePreschoolGradeKey("Nhà trẻ")).toBe("NT_ALL");
    expect(normalizePreschoolGradeKey("Y_TE_B4A")).toBe("");
  });

  it("matches student grade '18 đến 24 tháng' with assignment 'Nhà trẻ 18-24 tháng' (regression)", () => {
    expect(matchesPreschoolGrade("18 đến 24 tháng", "Nhà trẻ 18-24 tháng")).toBe(true);
    expect(matchesPreschoolGrade("12 đến 18 tháng", "Nhà trẻ 12-18 tháng")).toBe(true);
    expect(matchesPreschoolGrade("24 đến 36 tháng", "Nhà trẻ 24-36 tháng")).toBe(true);
    expect(matchesPreschoolGrade("3 đến 4 tuổi", "Mẫu giáo bé")).toBe(true);
    expect(matchesPreschoolGrade("4 đến 5 tuổi", "Mẫu giáo nhỡ")).toBe(true);
    expect(matchesPreschoolGrade("5 đến 6 tuổi", "Mẫu giáo lớn")).toBe(true);
  });

  it("supports strict mode without cross-age false positives (e.g. 24-36m vs 3-4t)", () => {
    expect(matchesPreschoolGrade("24 đến 36 tháng", "Mẫu giáo bé", { allowStageShift: false })).toBe(false);
    expect(matchesPreschoolGrade("24 đến 36 tháng", "3 đến 4 tuổi", { allowStageShift: false })).toBe(false);
    expect(matchesPreschoolGrade("18 đến 24 tháng", "Nhà trẻ 18-24 tháng", { allowStageShift: false })).toBe(true);
    expect(matchesPreschoolGrade("18 đến 24 tháng", "Y_TE_B4A")).toBe(false);
  });

  it("expands aliases bidirectionally for SQL IN filters", () => {
    const fromAssign = expandPreschoolGradeAliases("Nhà trẻ 18-24 tháng");
    expect(fromAssign).toContain("Nhà trẻ 18-24 tháng");
    expect(fromAssign).toContain("18 đến 24 tháng");

    const fromStudent = expandPreschoolGradeAliases("18 đến 24 tháng");
    expect(fromStudent).toContain("Nhà trẻ 18-24 tháng");
    expect(fromStudent).toContain("18 đến 24 tháng");
  });

  it("resolves survey form and probation age groups consistently across all formats", () => {
    // Stage 1 (Dec)
    expect(getSurveyFormAgeGroup("Nhà trẻ 18-24 tháng", "2026-12-08")).toBe("18 đến 24 tháng");
    expect(getSurveyFormAgeGroup("18 đến 24 tháng", "2026-12-08")).toBe("18 đến 24 tháng");
    expect(getSurveyFormAgeGroup("Nhà trẻ 24-36 tháng", "2026-12-08")).toBe("18 đến 24 tháng");
    expect(getSurveyFormAgeGroup("3 đến 4 tuổi", "2026-12-08")).toBe("24 đến 36 tháng");

    // Stage 2 (March)
    expect(getSurveyFormAgeGroup("Nhà trẻ 24-36 tháng", "2026-03-10")).toBe("24 đến 36 tháng");
    expect(getSurveyFormAgeGroup("3 đến 4 tuổi", "2026-03-10")).toBe("3 đến 4 tuổi");
    expect(getSurveyFormAgeGroup("Mẫu giáo bé", "2026-03-10")).toBe("3 đến 4 tuổi");

    // Probation
    expect(getProbationAgeGroup("Nhà trẻ 18–24 tháng")).toBe("18 đến 24 tháng");
    expect(getProbationAgeGroup("Mẫu giáo lớn")).toBe("5 đến 6 tuổi");
  });
});
