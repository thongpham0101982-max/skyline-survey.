import { describe, it, expect } from "vitest"
import {
  ALL_ILO_199_OCCUPATIONS,
  computeRiasecRankingAndTies,
  HOLLAND_COUNSELING_NOTE,
  RIASEC_HANDBOOK_GROUPS
} from "../career-handbook-catalog"

describe("computeRiasecRankingAndTies", () => {
  it("calculates exact scores, percentages (e.g. 9/18 = 50%), and ranks for a completed assessment", () => {
    const res = computeRiasecRankingAndTies(
      { R: 9, I: 7, A: 9, S: 9, E: 9, C: 6 },
      "RAS",
      18
    )
    expect(res.statusLabel).toBe("COMPLETE")
    expect(res.displayCode).toBe("RAS")
    expect(res.hasTieInTop3).toBe(true)

    const rItem = res.ranked.find(x => x.code === "R")!
    expect(rItem.score).toBe(9)
    expect(rItem.maxScore).toBe(18)
    expect(rItem.percentage).toBe(50)
    expect(rItem.rank).toBe(1)
    expect(rItem.isTied).toBe(true)
    expect(rItem.tiedCodes).toEqual(["R", "A", "S", "E"])
  })

  it("handles 3-way tie at 18/18 (S=18, E=18, C=18) cleanly", () => {
    const res = computeRiasecRankingAndTies(
      { R: 13, I: 11, A: 17, S: 18, E: 18, C: 18 },
      "SEC",
      18
    )
    expect(res.hasTieInTop3).toBe(true)
    expect(res.tieSummaryText).toContain("Đồng hạng #1: S, E, C (18/18 — 100%)")
    expect(res.topGroups.map(g => g.code)).toEqual(["S", "E", "C"])
    const aItem = res.ranked.find(x => x.code === "A")!
    expect(aItem.rank).toBe(4)
  })

  it("falls back gracefully when legacy attempt has scores but no saved hollandCode", () => {
    const res = computeRiasecRankingAndTies(
      { R: 14, I: 12, A: 8, S: 6, E: 4, C: 2 },
      "",
      18
    )
    expect(res.statusLabel).toBe("NO_CODE_FALLBACK")
    expect(res.hasSavedCode).toBe(false)
    expect(res.displayCode).toBe("RIA")
    expect(res.ranked[0].code).toBe("R")
  })

  it("returns NO_RESULT when submitted attempt has no scores and no saved code", () => {
    const res = computeRiasecRankingAndTies(null, null, 18)
    expect(res.statusLabel).toBe("NO_RESULT")
    expect(res.displayCode).toBeNull()
    expect(res.ranked).toHaveLength(0)
  })

  it("provides all 6 RIASEC handbook groups and official counseling note", () => {
    expect(Object.keys(RIASEC_HANDBOOK_GROUPS)).toEqual(["R", "I", "A", "S", "E", "C"])
    expect(HOLLAND_COUNSELING_NOTE).toBe(
      "Kết quả phản ánh nhóm sở thích nghề nghiệp của học sinh tại thời điểm khảo sát."
    )
    for (const code of ["R", "I", "A", "S", "E", "C"] as const) {
      const totalInGroup = RIASEC_HANDBOOK_GROUPS[code].industryGroups.reduce(
        (sum, g) => sum + g.occupations.length,
        0
      )
      expect(totalInGroup).toBeGreaterThan(0)
    }
  })

  it("loads all 199 ILO occupations with exact metadata and PDF page links", () => {
    expect(ALL_ILO_199_OCCUPATIONS).toHaveLength(199)
    const lawyer = ALL_ILO_199_OCCUPATIONS.find(o => o.indexNumber === 8)!
    expect(lawyer).toBeDefined()
    expect(lawyer.name).toBe("Luật sư")
    expect(lawyer.englishName).toBe("Lawyer")
    expect(lawyer.iscoCode).toBe("2611")
    expect(lawyer.hollandCode).toBe("S • A • E")
    expect(lawyer.pdfSourcePage).toBe(23)
    expect(lawyer.pdfUrl).toBe("/docs/sach-tra-cuu-nghe-ilo.pdf")
    expect(lawyer.mainTasks && lawyer.mainTasks.length).toBeGreaterThan(0)
    expect(lawyer.vietnamUniversities && lawyer.vietnamUniversities.length).toBeGreaterThan(0)
  })
})
