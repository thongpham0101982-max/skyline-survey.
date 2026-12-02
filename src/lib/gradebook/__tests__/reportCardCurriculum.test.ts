import { describe, it, expect } from "vitest"
import {
  countSubjectsByCurriculum,
  filterSubjectsForClassProgram,
  getClassProgramLabel,
  groupSubjectsByCurriculum,
  resolveClassProgramType,
  resolveSubjectCurriculumGroup,
} from "../reportCardCurriculum"

describe("reportCardCurriculum — Sky-Line Curriculum Classification & Filtering", () => {
  it("classifies MOET, BILINGUAL, and SKL subjects accurately even when DB category defaults to MOET", () => {
    // MOET subjects
    expect(resolveSubjectCurriculumGroup({ subjectCode: "TOA", subjectName: "Toán học", category: "MOET" })).toBe("MOET")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "NVA", subjectName: "Ngữ Văn", category: "MOET" })).toBe("MOET")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "TA", subjectName: "Tiếng Anh", category: "MOET" })).toBe("MOET")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "ICT", subjectName: "Tin học / ICT", category: "MOET" })).toBe("MOET")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "SCI", subjectName: "Khoa học", category: "MOET" })).toBe("MOET")

    // BILINGUAL / International subjects
    expect(resolveSubjectCurriculumGroup({ subjectCode: "ESL", subjectName: "ESL", category: "MOET" })).toBe("BILINGUAL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "MAT", subjectName: "Mathematics", category: "MOET" })).toBe("BILINGUAL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "SCI", subjectName: "Science", category: "MOET" })).toBe("BILINGUAL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "INT-GLOBAL", subjectName: "Global Studies", category: "INTERNATIONAL" })).toBe("BILINGUAL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "INT-IELTS", subjectName: "IELTS", category: "BILINGUAL" })).toBe("BILINGUAL")

    // SKL special subjects
    expect(resolveSubjectCurriculumGroup({ subjectCode: "STE", subjectName: "STEM", category: "MOET" })).toBe("SKL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "HNG", subjectName: "Hướng nghiệp", category: "MOET" })).toBe("SKL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "TLY", subjectName: "Tâm lý", category: "MOET" })).toBe("SKL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "CXXH", subjectName: "CXXH", category: "MOET" })).toBe("SKL")
    expect(resolveSubjectCurriculumGroup({ subjectCode: "GDGT", subjectName: "Giáo dục giới tính", category: "SKL" })).toBe("SKL")
  })

  it("detects BILINGUAL vs MOET classes from educationSystem and Sky-Line className conventions", () => {
    expect(resolveClassProgramType({ className: "9UK_CS3", educationSystem: "" })).toBe("BILINGUAL")
    expect(resolveClassProgramType({ className: "5SB", educationSystem: "" })).toBe("BILINGUAL")
    expect(resolveClassProgramType({ className: "6I1", educationSystem: "" })).toBe("BILINGUAL")
    expect(resolveClassProgramType({ className: "8/1", educationSystem: "Hệ I (Song bằng)" })).toBe("BILINGUAL")
    expect(resolveClassProgramType({ className: "9/1", educationSystem: "Hệ S" })).toBe("MOET")
    expect(resolveClassProgramType({ className: "6.2_CS1", educationSystem: "" })).toBe("MOET")
    expect(getClassProgramLabel("BILINGUAL")).toContain("Song ngữ")
    expect(getClassProgramLabel("MOET")).toContain("Bộ GD&ĐT")
  })

  it("filters out unassigned BILINGUAL subjects for pure MOET classes while preserving MOET + SKL", () => {
    const subjects = [
      { id: "s1", subjectCode: "TOA", subjectName: "Toán học", category: "MOET" },
      { id: "s2", subjectCode: "MAT", subjectName: "Mathematics", category: "INTERNATIONAL" },
      { id: "s3", subjectCode: "SCI", subjectName: "Science", category: "INTERNATIONAL" },
      { id: "s4", subjectCode: "STE", subjectName: "STEM", category: "SKL" },
    ]

    const moetFiltered = filterSubjectsForClassProgram(subjects, "MOET", new Set(["s1", "s4"]))
    expect(moetFiltered.map((s) => s.id)).toEqual(["s1", "s4"])

    const bilingualFiltered = filterSubjectsForClassProgram(subjects, "BILINGUAL", new Set(["s1"]))
    expect(bilingualFiltered.map((s) => s.id)).toEqual(["s1", "s2", "s3", "s4"])
  })

  it("groups subjects cleanly in canonical MOET -> BILINGUAL -> SKL order and respects ReportProgramScope", () => {
    const mixed = [
      { id: "skl1", subjectCode: "STE", subjectName: "STEM" },
      { id: "bil1", subjectCode: "INT-GLOBAL", subjectName: "Global Studies" },
      { id: "moet2", subjectCode: "NVA", subjectName: "Ngữ Văn" },
      { id: "bil2", subjectCode: "ESL", subjectName: "ESL" },
      { id: "moet1", subjectCode: "TOA", subjectName: "Toán học" },
    ]

    const counts = countSubjectsByCurriculum(mixed)
    expect(counts).toEqual({ MOET: 2, BILINGUAL: 2, SKL: 1 })

    const allGroups = groupSubjectsByCurriculum(mixed, "ALL")
    expect(allGroups.map((g) => g.groupId)).toEqual(["MOET", "BILINGUAL", "SKL"])
    expect(allGroups[0].subjects.map((s) => s.subjectCode)).toEqual(["TOA", "NVA"])
    expect(allGroups[1].subjects.map((s) => s.subjectCode)).toEqual(["ESL", "INT-GLOBAL"])

    const onlyBilingual = groupSubjectsByCurriculum(mixed, "BILINGUAL")
    expect(onlyBilingual).toHaveLength(1)
    expect(onlyBilingual[0].groupId).toBe("BILINGUAL")
  })
})
