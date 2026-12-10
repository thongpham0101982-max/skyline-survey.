import { describe, it, expect, vi } from "vitest"

vi.mock("@/lib/db", () => ({
  prisma: {
    $executeRawUnsafe: vi.fn(),
    $queryRawUnsafe: vi.fn(),
  },
}))

import {
  GRADE_ENTRY_TYPE_OPTIONS,
  STUDY_TERMS_OPTIONS,
  inferDefaultGradeEntryType,
  normalizeGradeEntryType,
  normalizeStudyTerms,
  parseWeightNumber,
} from "@/lib/class-subject-config-db"

describe("class-subject-config-db helpers", () => {
  it("exposes exact 3 GradeEntryType options: CT Bộ, Nội bộ, Song ngữ", () => {
    expect(GRADE_ENTRY_TYPE_OPTIONS).toEqual([
      { value: "CT_BO", label: "CT Bộ" },
      { value: "NOI_BO", label: "Nội bộ" },
      { value: "SONG_NGU", label: "Song ngữ" },
    ])
  })

  it("exposes study term options", () => {
    expect(STUDY_TERMS_OPTIONS.map((o) => o.value)).toEqual(["BOTH", "HK1", "HK2"])
  })

  it("infers default grade entry type from subject category and code", () => {
    expect(inferDefaultGradeEntryType("MOET", "TOAN")).toBe("CT_BO")
    expect(inferDefaultGradeEntryType("SKL", "GDGT")).toBe("NOI_BO")
    expect(inferDefaultGradeEntryType("BILINGUAL", "MAT")).toBe("SONG_NGU")
    expect(inferDefaultGradeEntryType("INTERNATIONAL", "ENG")).toBe("SONG_NGU")
    expect(inferDefaultGradeEntryType("MOET", "INT-SCI")).toBe("SONG_NGU")
  })

  it("normalizes grade entry type values safely", () => {
    expect(normalizeGradeEntryType("CT_BO")).toBe("CT_BO")
    expect(normalizeGradeEntryType("NOI_BO")).toBe("NOI_BO")
    expect(normalizeGradeEntryType("Nội bộ")).toBe("NOI_BO")
    expect(normalizeGradeEntryType("SONG_NGU")).toBe("SONG_NGU")
    expect(normalizeGradeEntryType("Song ngữ")).toBe("SONG_NGU")
    expect(normalizeGradeEntryType("unknown")).toBe("CT_BO")
  })

  it("normalizes study terms and weight numbers safely", () => {
    expect(normalizeStudyTerms("HK1")).toBe("HK1")
    expect(normalizeStudyTerms("HK2")).toBe("HK2")
    expect(normalizeStudyTerms("BOTH")).toBe("BOTH")
    expect(normalizeStudyTerms("invalid")).toBe("BOTH")

    expect(parseWeightNumber(2)).toBe(2)
    expect(parseWeightNumber("1.5")).toBe(1.5)
    expect(parseWeightNumber(-3, 1)).toBe(1)
    expect(parseWeightNumber("abc", 1)).toBe(1)
  })
})
