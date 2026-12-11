import { describe, expect, it } from "vitest"
import { runAutoScheduler } from "@/lib/timetable/autoScheduler"
import { validateTimetable } from "@/lib/timetable/validator"
import { analyzeSystemTeacherConflicts } from "@/lib/timetable/systemConflicts"
import { buildCombinedGroupIndex, isCombinedLessonPair, parseCombinedGroupRow } from "@/lib/timetable/combinedGroups"
import { buildDefaultPeriodTimes } from "@/lib/timetable/scopeResolver"
import type { CombinedGroupDef, QuotaReconcileItem, SlotRecord, TimetableConfigParsed } from "@/lib/timetable/types"

const group: CombinedGroupDef = {
  id: "g1",
  name: "ESL khối 6 nhóm A",
  campusId: "cs1",
  scopeGroup: "TRUNG_HOC",
  subjectId: "esl",
  teacherId: "gv",
  classIds: ["a", "b", "c"],
  weeklyPeriods: 2,
}

function cfg(overrides: Partial<TimetableConfigParsed> = {}): TimetableConfigParsed {
  return {
    academicYearId: "ay",
    semester: 1,
    campusId: "cs1",
    scopeGroup: "TRUNG_HOC",
    levelCode: "ALL",
    workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY"],
    morningPeriods: 4,
    afternoonPeriods: 0,
    periodTimes: buildDefaultPeriodTimes("TRUNG_HOC", 4, 0),
    cycleWeeks: 1,
    cycleAnchorDate: null,
    fixedSlots: [],
    blockRules: [],
    limitsAndPriorities: {},
    effectiveFrom: null,
    effectiveTo: null,
    ...overrides,
  }
}

function quota(classId: string, subjectId: string, teacherId: string, weeklyQuota: number): QuotaReconcileItem {
  return {
    classId,
    className: classId.toUpperCase(),
    grade: "6",
    level: "THCS",
    educationSystem: "I",
    studyProgram: "Hệ I",
    subjectId,
    subjectCode: subjectId.toUpperCase(),
    subjectName: subjectId.toUpperCase(),
    weeklyQuota,
    cycleQuota: weeklyQuota,
    cycleWeeks: 1,
    scheduledWeeklyEquivalent: 0,
    missingWeeklyPeriods: weeklyQuota,
    overScheduledWeeklyPeriods: 0,
    primaryTeacherId: teacherId,
    primaryTeacherCode: teacherId,
    primaryTeacherName: teacherId,
    coTeacherId: null,
    coTeacherCode: null,
    coTeacherName: null,
    assignmentSource: "TEACHING_ASSIGNMENT",
    status: "UNDER_SCHEDULED",
  }
}

const slot = (p: Partial<SlotRecord>): SlotRecord => ({
  level: "THCS",
  grade: "6",
  classId: "a",
  className: "A",
  dayOfWeek: "MONDAY",
  session: "MORNING",
  periodNumber: 1,
  weekType: "ALL",
  subjectId: "esl",
  subjectName: "ESL",
  teacherId: "gv",
  teacherName: "GV",
  campusId: "cs1",
  ...p,
})

describe("G2 — nhận diện lớp ghép", () => {
  it("chỉ coi là dạy ghép khi đúng GV, đúng môn, cùng ô tiết và cả hai lớp trong nhóm", () => {
    const idx = buildCombinedGroupIndex([group])
    const a = { classId: "a", subjectId: "esl", dayOfWeek: "MONDAY", session: "MORNING", periodNumber: 1 }
    expect(isCombinedLessonPair(idx, "gv", a, { ...a, classId: "b" })).toBe(true)
    expect(isCombinedLessonPair(idx, "gv-khac", a, { ...a, classId: "b" })).toBe(false)
    expect(isCombinedLessonPair(idx, "gv", a, { ...a, classId: "d" })).toBe(false)
    expect(isCombinedLessonPair(idx, "gv", a, { ...a, classId: "b", subjectId: "toan" })).toBe(false)
    expect(isCombinedLessonPair(idx, "gv", a, { ...a, classId: "b", periodNumber: 2 })).toBe(false)
  })

  it("đọc bản ghi CSDL, bỏ qua classIdsJson hỏng", () => {
    expect(parseCombinedGroupRow({ id: "x", classIdsJson: '["a","b"]', weeklyPeriods: "2" }).classIds).toEqual(["a", "b"])
    expect(parseCombinedGroupRow({ id: "x", classIdsJson: "{hỏng" }).classIds).toEqual([])
  })

  it("bộ kiểm tra không tính tiết dạy ghép đã khai báo là trùng GV / trùng phòng", () => {
    const run = (groups: CombinedGroupDef[]) =>
      validateTimetable({
        slots: [
          slot({ classId: "a", className: "A", roomId: "r1", roomCode: "P1" }),
          slot({ classId: "b", className: "B", roomId: "r1", roomCode: "P1" }),
        ],
        config: cfg({ combinedGroups: groups }),
        campusId: "cs1",
        classes: [
          { id: "a", className: "A", grade: "6", level: "THCS" },
          { id: "b", className: "B", grade: "6", level: "THCS" },
        ],
        teachersById: new Map([["gv", { id: "gv", teacherCode: "GV", teacherName: "GV" }]]),
      })
    const without = run([])
    expect(without.allIssues.some((i) => i.ruleCode === "R01_TEACHER_CONFLICT" && i.severity === "ERROR")).toBe(true)
    expect(without.allIssues.some((i) => i.ruleCode === "R04_ROOM_CONFLICT_AND_FIT")).toBe(true)

    const withGroup = run([group])
    expect(withGroup.allIssues.some((i) => i.ruleCode === "R01_TEACHER_CONFLICT")).toBe(false)
    expect(withGroup.allIssues.some((i) => i.ruleCode === "R04_ROOM_CONFLICT_AND_FIT")).toBe(false)
  })
})

describe("G2 — bộ xếp lịch đặt buổi dạy ghép cho mọi lớp cùng lúc", () => {
  const base = () => ({
    campusId: "cs1",
    academicYearId: "ay",
    semester: 1,
    classes: ["a", "b", "c"].map((id) => ({ id, className: id.toUpperCase(), grade: "6", level: "THCS", campusId: "cs1" })),
    teachers: [{ id: "gv", teacherCode: "GV", teacherName: "GV" }],
    existingSlots: [] as SlotRecord[],
  })

  it("xếp 2 buổi ghép (3 lớp cùng ô tiết) và phần còn lại xếp riêng", () => {
    const res = runAutoScheduler({
      ...base(),
      config: cfg({ combinedGroups: [group] }),
      quotaItems: ["a", "b", "c"].map((id) => quota(id, "esl", "gv", 3)),
    })
    expect(res.outcome).toBe("COMPLETED")
    expect(res.generatedSlots).toHaveLength(9)

    const byCell = new Map<string, SlotRecord[]>()
    for (const s of res.generatedSlots) {
      const k = `${s.dayOfWeek}-${s.session}-${s.periodNumber}`
      byCell.set(k, [...(byCell.get(k) || []), s])
    }
    const combinedCells = [...byCell.values()].filter((list) => list.length === 3)
    expect(combinedCells).toHaveLength(2)
    for (const list of combinedCells) {
      expect(new Set(list.map((s) => s.classId))).toEqual(new Set(["a", "b", "c"]))
      expect(list.every((s) => String(s.notes || "").startsWith("Lớp ghép"))).toBe(true)
    }
    // 3 tiết lẻ còn lại (mỗi lớp 1) không được trùng ô của nhau vì cùng một GV
    const singles = [...byCell.values()].filter((list) => list.length !== 3)
    expect(singles.every((list) => list.length === 1)).toBe(true)
    expect(res.validationReport.allIssues.some((i) => i.ruleCode === "R01_TEACHER_CONFLICT")).toBe(false)
  })

  it("buổi ghép chỉ vào ô trống của MỌI lớp trong nhóm", () => {
    const busy = (classId: string, day: string): SlotRecord =>
      slot({ classId, className: classId.toUpperCase(), dayOfWeek: day, subjectId: "toan", subjectName: "Toán", teacherId: "gv-toan", isLocked: true })
    // Lớp B bận cả buổi sáng Thứ 2, lớp C bận cả buổi sáng Thứ 3 → chỉ còn Thứ 4 trống chung.
    const locked = [1, 2, 3, 4].flatMap((p) => [
      { ...busy("b", "MONDAY"), periodNumber: p },
      { ...busy("c", "TUESDAY"), periodNumber: p },
    ])
    const res = runAutoScheduler({
      ...base(),
      config: cfg({ combinedGroups: [{ ...group, weeklyPeriods: 1 }] }),
      teachers: [
        { id: "gv", teacherCode: "GV", teacherName: "GV" },
        { id: "gv-toan", teacherCode: "GVT", teacherName: "GV Toán" },
      ],
      quotaItems: [...["a", "b", "c"].map((id) => quota(id, "esl", "gv", 1)), ...["b", "c"].map((id) => quota(id, "toan", "gv-toan", 4))],
      existingSlots: locked,
    })
    const esl = res.generatedSlots.filter((s) => s.subjectId === "esl")
    expect(esl).toHaveLength(3)
    expect(new Set(esl.map((s) => s.dayOfWeek))).toEqual(new Set(["WEDNESDAY"]))
    expect(new Set(esl.map((s) => s.periodNumber)).size).toBe(1)
  })
})

describe("G2 — rà soát toàn hệ thống bỏ qua buổi dạy ghép đã khai báo", () => {
  it("không liệt kê cặp dạy ghép đã khai báo", () => {
    const mk = (id: string, classId: string) => ({
      id,
      versionId: "v",
      versionCode: "V",
      scopeGroup: "TRUNG_HOC",
      campusId: "cs1",
      classId,
      className: classId.toUpperCase(),
      dayOfWeek: "MONDAY",
      session: "MORNING",
      periodNumber: 1,
      weekType: "ALL",
      subjectId: "esl",
      subjectName: "ESL",
      isLocked: false,
      teacherId: "gv",
      coTeacherId: null,
      assistantTeacherId: null,
      altTeacherId: null,
      altSubjectName: null,
    })
    const times = buildDefaultPeriodTimes("TRUNG_HOC", 4, 4)
    const res = analyzeSystemTeacherConflicts({
      slots: [mk("1", "a"), mk("2", "b"), mk("3", "z")],
      periodTimesFor: () => times,
      combinedGroups: [group],
    })
    expect(res.declaredCombinedPairCount).toBe(1)
    // a–z và b–z vẫn là trùng (z không thuộc nhóm)
    expect(res.overlapCount).toBe(2)
  })
})
