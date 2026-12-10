import { describe, expect, it } from "vitest"
import { TEACHER_NAV, type TeacherNavContext } from "@/components/teacher-nav/TeacherNav"

const base: TeacherNavContext = {
  pathname: "/teacher",
  tab: null,
  type: null,
  subject: null,
  isGVCN: false,
  isPreschoolRole: false,
  hasPreschoolAssessment: false,
  hasGeneralAssessment: false,
  showK12Observation: true,
  showPreschoolObservation: false,
  hasCtqtAccess: false,
  hasWorkhub: false,
  hasSkylineJourneyAccess: false,
  specialSubjectCodes: [],
}

function visibleItems(ctx: TeacherNavContext) {
  return TEACHER_NAV.filter((g) => !g.visible || g.visible(ctx)).flatMap((g) =>
    g.items.filter((i) => !i.visible || i.visible(ctx))
  )
}
const ids = (ctx: TeacherNavContext) => visibleItems(ctx).map((i) => i.id)
const activeIds = (ctx: TeacherNavContext) => visibleItems(ctx).filter((i) => i.active(ctx)).map((i) => i.id)

describe("Teacher navigation", () => {
  it("has unique item ids", () => {
    const all = TEACHER_NAV.flatMap((g) => g.items.map((i) => i.id))
    expect(new Set(all).size).toBe(all.length)
  })

  it("hides homeroom group for non-GVCN and shows standalone advisory instead", () => {
    const list = ids(base)
    expect(list).not.toContain("classes")
    expect(list).not.toContain("homeroom-grades")
    expect(list).toContain("advisory")
    expect(list).not.toContain("advisory-gvcn")
  })

  it("shows homeroom group for GVCN without duplicating advisory", () => {
    const list = ids({ ...base, isGVCN: true })
    expect(list).toEqual(expect.arrayContaining(["classes", "homeroom-grades", "highlight-remarks", "advisory-gvcn"]))
    expect(list).not.toContain("advisory")
  })

  it("gates CTQT gradebook, WorkHub and special subjects by assignment", () => {
    expect(ids(base)).not.toContain("gradebook-ctqt")
    expect(ids(base)).not.toContain("workhub")
    expect(ids(base).some((id) => id.startsWith("special-"))).toBe(false)
    const ctx = { ...base, hasCtqtAccess: true, hasWorkhub: true, specialSubjectCodes: ["FIN_EDU"] }
    expect(ids(ctx)).toEqual(expect.arrayContaining(["gradebook-ctqt", "workhub", "special-FIN_EDU"]))
    expect(ids(ctx)).not.toContain("special-CXXH")
  })

  it("adapts to preschool teachers", () => {
    const ctx = { ...base, isPreschoolRole: true, showK12Observation: false, showPreschoolObservation: true }
    const list = ids(ctx)
    expect(list).not.toContain("gradebook-moet")
    expect(list).not.toContain("obs-k12")
    expect(list).toContain("obs-preschool")
    expect(list).toContain("entrance-preschool")
    expect(list).not.toContain("entrance-general")
  })

  const singleActiveCases: [string, Partial<TeacherNavContext>, string][] = [
    ["/teacher", {}, "overview"],
    ["/teacher/nps-tu-hao-skl", { isGVCN: true }, "pride-nps"],
    ["/teacher/nps", {}, "parent-feedback"],
    ["/teacher/du-gio", {}, "obs-k12"],
    ["/teacher/du-gio-gvnn", {}, "obs-bilingual"],
    ["/teacher/co-van-hoc-tap", { isGVCN: true }, "advisory-gvcn"],
    ["/teacher/co-van-hoc-tap", { tab: "companion_support" }, "companion"],
    ["/teacher/ho-so-hoc-sinh", {}, "student-cv"],
    ["/teacher/ho-so-hoc-sinh", { tab: "academic" }, "student-academic"],
    ["/teacher/ho-so-cho-ky", {}, "signature"],
    ["/teacher/special-subjects/eval", { subject: "GDHN", specialSubjectCodes: ["GDHN"] }, "special-GDHN"],
    ["/teacher/input-assessments", { type: "general", hasGeneralAssessment: true }, "entrance-general"],
  ]

  it.each(singleActiveCases)("%s activates exactly one item", (pathname, extra, expected) => {
    expect(activeIds({ ...base, pathname, ...extra })).toEqual([expected])
  })
})
