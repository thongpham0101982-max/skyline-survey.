import { describe, expect, it } from "vitest"
import { runAutoScheduler } from "@/lib/timetable/autoScheduler"
import { periodTimesForCampus, validateTimetable, type ExternalActiveSlot } from "@/lib/timetable/validator"
import { analyzeSystemTeacherConflicts, type SystemConflictSlotInput } from "@/lib/timetable/systemConflicts"
import { buildDefaultPeriodTimes } from "@/lib/timetable/scopeResolver"
import type { PeriodTimeDef, QuotaReconcileItem, SlotRecord, TimetableConfigParsed } from "@/lib/timetable/types"

function cfg(overrides: Partial<TimetableConfigParsed> = {}): TimetableConfigParsed {
  return {
    academicYearId: "ay",
    semester: 1,
    campusId: "cs1",
    scopeGroup: "TRUNG_HOC",
    levelCode: "ALL",
    workingDays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
    morningPeriods: 4,
    afternoonPeriods: 4,
    periodTimes: buildDefaultPeriodTimes("TRUNG_HOC", 4, 4),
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
    className: classId,
    grade: "6",
    level: "THCS",
    educationSystem: "S",
    studyProgram: "Hệ S",
    subjectId,
    subjectCode: subjectId.toUpperCase(),
    subjectName: subjectId,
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

const morningAt = (startHour: number, count: number): PeriodTimeDef[] =>
  Array.from({ length: count }, (_, i) => {
    const start = startHour * 60 + i * 50
    const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
    return { session: "MORNING", periodNumber: i + 1, label: `T${i + 1}`, startTime: fmt(start), endTime: fmt(start + 45) }
  })

function slot(partial: Partial<SlotRecord>): SlotRecord {
  return {
    level: "THCS",
    grade: "6",
    classId: "c1",
    className: "6A1",
    dayOfWeek: "MONDAY",
    session: "MORNING",
    periodNumber: 1,
    weekType: "ALL",
    subjectId: "toan",
    subjectName: "Toán",
    teacherId: "gv1",
    teacherName: "GV 1",
    ...partial,
  }
}

describe("G1 — khung giờ theo cơ sở", () => {
  it("periodTimesForCampus dùng khung giờ riêng của cơ sở, thiếu thì dùng khung giờ chung", () => {
    const own = morningAt(10, 2)
    const config = cfg({ periodTimesByCampus: { cs3: own } })
    expect(periodTimesForCampus(config, "cs3")).toBe(own)
    expect(periodTimesForCampus(config, "cs2")).toBe(config.periodTimes)
    expect(periodTimesForCampus(config, null)).toBe(config.periodTimes)
  })

  it("bộ xếp lịch quy đổi tiết của cơ sở khác theo giờ của chính cơ sở đó", () => {
    // Một GV, hai lớp ở hai cơ sở, chỉ có 1 ô tiết (Thứ 2, Sáng T1).
    // CS1 vào học 07:00, CS3 vào học 10:00 → cùng "Tiết 1" nhưng khác giờ, đủ thời gian di chuyển.
    const base = {
      campusId: "cs1",
      academicYearId: "ay",
      semester: 1,
      classes: [
        { id: "a", className: "6A_CS1", grade: "6", level: "THCS", campusId: "cs1" },
        { id: "b", className: "6B_CS3", grade: "6", level: "THCS", campusId: "cs3" },
      ],
      teachers: [{ id: "gv", teacherCode: "GV", teacherName: "GV" }],
      quotaItems: [quota("a", "toan", "gv", 1), quota("b", "toan", "gv", 1)],
      existingSlots: [],
      travelRules: [
        { fromCampusId: "cs1", toCampusId: "cs3", minTravelMinutes: 30, allowSameSession: true, allowSameDay: true },
      ],
    }
    const frame = { workingDays: ["MONDAY" as const], morningPeriods: 1, afternoonPeriods: 0 }

    const sameClock = runAutoScheduler({ ...base, config: cfg({ ...frame, periodTimes: morningAt(7, 1) }) })
    expect(sameClock.placedCount).toBe(1)

    const perCampus = runAutoScheduler({
      ...base,
      config: cfg({ ...frame, periodTimes: morningAt(7, 1), periodTimesByCampus: { cs1: morningAt(7, 1), cs3: morningAt(10, 1) } }),
    })
    expect(perCampus.placedCount).toBe(2)
    expect(perCampus.outcome).toBe("COMPLETED")
  })
})

describe("G1 — giới hạn tiết của giáo viên trong bộ xếp lịch", () => {
  it("ưu tiên không vượt số tiết/ngày của GV khi còn ô hợp lệ khác", () => {
    const res = runAutoScheduler({
      campusId: "cs1",
      academicYearId: "ay",
      semester: 1,
      config: cfg({
        workingDays: ["MONDAY", "TUESDAY"],
        morningPeriods: 4,
        afternoonPeriods: 0,
        limitsAndPriorities: { maxPeriodsPerDayPerTeacher: 2, maxPeriodsPerDayPerSubject: 2 },
      }),
      classes: [
        { id: "a", className: "6A", grade: "6", level: "THCS", campusId: "cs1" },
        { id: "b", className: "6B", grade: "6", level: "THCS", campusId: "cs1" },
      ],
      teachers: [{ id: "gv", teacherCode: "GV", teacherName: "GV" }],
      quotaItems: [quota("a", "toan", "gv", 2), quota("b", "ly", "gv", 2)],
      existingSlots: [],
    })
    expect(res.outcome).toBe("COMPLETED")
    const perDay = new Map<string, number>()
    for (const s of res.generatedSlots) perDay.set(String(s.dayOfWeek), (perDay.get(String(s.dayOfWeek)) || 0) + 1)
    expect(perDay.get("MONDAY")).toBe(2)
    expect(perDay.get("TUESDAY")).toBe(2)
  })

  it("báo số tiết khóa đang trùng giáo viên", () => {
    const res = runAutoScheduler({
      campusId: "cs1",
      academicYearId: "ay",
      semester: 1,
      config: cfg(),
      classes: [
        { id: "a", className: "6A", grade: "6", level: "THCS", campusId: "cs1" },
        { id: "b", className: "6B", grade: "6", level: "THCS", campusId: "cs1" },
      ],
      teachers: [{ id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }],
      quotaItems: [],
      existingSlots: [
        slot({ classId: "a", className: "6A", isLocked: true }),
        slot({ classId: "b", className: "6B", isLocked: true }),
      ],
    })
    expect(res.lockedConflictCount).toBe(1)
  })
})

describe("G1 — bản nháp giữ chỗ và chặn duyệt ngoại lệ", () => {
  const external = (isDraft: boolean): ExternalActiveSlot => ({
    slot: slot({ classId: "x", className: "7X_CS2", campusId: "cs2" }),
    campusId: "cs2",
    campusName: "CS2",
    scopeGroup: "TRUNG_HOC",
    startMinutes: 7 * 60,
    endMinutes: 7 * 60 + 45,
    isDraft,
    versionCode: isDraft ? "NHAP-CS2" : "BH-CS2",
  })
  const run = (ext: ExternalActiveSlot) =>
    validateTimetable({
      slots: [slot({ campusId: "cs1" })],
      config: cfg({ periodTimes: morningAt(7, 4) }),
      campusId: "cs1",
      classes: [{ id: "c1", className: "6A1", grade: "6", level: "THCS" }],
      teachersById: new Map([["gv1", { id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }]]),
      externalActiveSlots: [ext],
    })

  it("trùng GV với lịch đã ban hành: lỗi va chạm, không được duyệt ngoại lệ", () => {
    const report = run(external(false))
    const r1 = report.allIssues.filter((i) => i.ruleCode === "R01_TEACHER_CONFLICT")
    expect(r1.some((i) => i.severity === "ERROR" && i.blocking)).toBe(true)
    expect(report.hasBlockingViolations).toBe(true)
  })

  it("trùng GV với bản nháp của cơ sở khác: chỉ cảnh báo giữ chỗ, không chặn", () => {
    const report = run(external(true))
    const r1 = report.allIssues.filter((i) => i.ruleCode === "R01_TEACHER_CONFLICT")
    expect(r1).toHaveLength(1)
    expect(r1[0].severity).toBe("WARNING")
    expect(r1[0].message).toContain("NHAP-CS2")
    expect(report.hasBlockingViolations).toBe(false)
  })

  it("bộ xếp lịch tránh giờ đã được bản nháp cơ sở khác giữ chỗ", () => {
    const res = runAutoScheduler({
      campusId: "cs1",
      academicYearId: "ay",
      semester: 1,
      config: cfg({ workingDays: ["MONDAY"], morningPeriods: 2, afternoonPeriods: 0, periodTimes: morningAt(7, 2) }),
      classes: [{ id: "a", className: "6A", grade: "6", level: "THCS", campusId: "cs1" }],
      teachers: [{ id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }],
      quotaItems: [quota("a", "toan", "gv1", 1)],
      existingSlots: [],
      travelRules: [
        { fromCampusId: "cs1", toCampusId: "cs2", minTravelMinutes: 0, allowSameSession: true, allowSameDay: true },
      ],
      externalActiveSlots: [external(true)],
    })
    expect(res.placedCount).toBe(1)
    expect(res.generatedSlots[0].periodNumber).toBe(2)
  })
})

describe("G1 — rà soát xung đột toàn hệ thống", () => {
  const s = (p: Partial<SystemConflictSlotInput>): SystemConflictSlotInput => ({
    id: Math.random().toString(36).slice(2),
    versionId: "v1",
    versionCode: "V1",
    scopeGroup: "TRUNG_HOC",
    campusId: "cs1",
    classId: "c1",
    className: "6A",
    dayOfWeek: "MONDAY",
    session: "MORNING",
    periodNumber: 1,
    weekType: "ALL",
    subjectId: "toan",
    subjectName: "Toán",
    isLocked: false,
    teacherId: "gv",
    coTeacherId: null,
    assistantTeacherId: null,
    altTeacherId: null,
    altSubjectName: null,
    ...p,
  })
  const times: Record<string, PeriodTimeDef[]> = { cs1: morningAt(7, 4), cs3: morningAt(8, 4) }
  const periodTimesFor = (campusId: string) => times[campusId] || times.cs1

  it("phát hiện trùng giờ liên cơ sở theo giờ thực và cặp thiếu thời gian di chuyển", () => {
    const res = analyzeSystemTeacherConflicts({
      slots: [
        s({ id: "a1", campusId: "cs1", periodNumber: 2 }), // 07:50–08:35
        s({ id: "b1", campusId: "cs3", className: "6B", periodNumber: 1 }), // 08:00–08:45 → chồng giờ
        s({ id: "a2", campusId: "cs1", periodNumber: 4, dayOfWeek: "TUESDAY" }), // 09:30–10:15
        s({ id: "b2", campusId: "cs3", className: "6B", periodNumber: 3, dayOfWeek: "TUESDAY" }), // 09:40 → chồng
        s({ id: "a3", campusId: "cs1", periodNumber: 1, dayOfWeek: "WEDNESDAY" }), // 07:00–07:45
        s({ id: "b3", campusId: "cs3", className: "6B", periodNumber: 1, dayOfWeek: "WEDNESDAY" }), // 08:00 → nghỉ 15'
      ],
      periodTimesFor,
      travelRules: [{ fromCampusId: "cs1", toCampusId: "cs3", minTravelMinutes: 30, allowSameSession: true, allowSameDay: true }],
    })
    expect(res.overlapCount).toBe(2)
    expect(res.travelCount).toBe(1)
    expect(res.rows.find((r) => r.kind === "TRAVEL")?.gapMinutes).toBe(15)
    expect(res.crossCampusCount).toBe(3)
  })

  it("cùng tiết số nhưng khác giờ giữa hai cơ sở thì không tính trùng", () => {
    const res = analyzeSystemTeacherConflicts({
      slots: [
        s({ id: "a", campusId: "cs1", periodNumber: 1 }), // 07:00–07:45
        s({ id: "b", campusId: "cs3", className: "6B", periodNumber: 3 }), // 09:40–10:25
      ],
      periodTimesFor,
      travelRules: [{ fromCampusId: "cs1", toCampusId: "cs3", minTravelMinutes: 30, allowSameSession: true, allowSameDay: true }],
    })
    expect(res.overlapCount).toBe(0)
    expect(res.travelCount).toBe(0)
    // Cặp chưa khai báo: giống bộ xếp lịch, mặc định không đổi cơ sở trong cùng buổi.
    const undeclared = analyzeSystemTeacherConflicts({ slots: [
      s({ id: "a", campusId: "cs1", periodNumber: 1 }),
      s({ id: "b", campusId: "cs3", className: "6B", periodNumber: 3 }),
    ], periodTimesFor })
    expect(undeclared.rows.map((r) => r.travelReason)).toEqual(["SESSION"])
  })

  it("đánh dấu khả năng dạy ghép nhóm khi cùng môn, cùng cơ sở, cùng tiết", () => {
    const res = analyzeSystemTeacherConflicts({
      slots: [s({ id: "a" }), s({ id: "b", classId: "c2", className: "6B" })],
      periodTimesFor,
    })
    expect(res.overlapCount).toBe(1)
    expect(res.possibleMergedCount).toBe(1)
  })
})

describe("G1 — dạy ghép nhóm chưa được mô hình hóa", () => {
  it("cùng GV, cùng môn, cùng tiết, cùng cơ sở: vẫn là lỗi nhưng không chặn duyệt ngoại lệ", () => {
    const report = validateTimetable({
      slots: [
        slot({ classId: "c1", className: "6A1", campusId: "cs1", subjectId: "esl", subjectName: "ESL" }),
        slot({ classId: "c2", className: "6A2", campusId: "cs1", subjectId: "esl", subjectName: "ESL" }),
      ],
      config: cfg({ periodTimes: morningAt(7, 4) }),
      campusId: "cs1",
      classes: [
        { id: "c1", className: "6A1", grade: "6", level: "THCS" },
        { id: "c2", className: "6A2", grade: "6", level: "THCS" },
      ],
      teachersById: new Map([["gv1", { id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }]]),
    })
    const r1 = report.allIssues.filter((i) => i.ruleCode === "R01_TEACHER_CONFLICT")
    expect(r1).toHaveLength(1)
    expect(r1[0].severity).toBe("ERROR")
    expect(r1[0].blocking).toBe(false)
    expect(report.hasBlockingViolations).toBe(false)
    expect(report.canPublish).toBe(false)
  })
})

describe("Bố trí liên cơ sở theo buổi / theo ngày", () => {
  const ext = (session: "MORNING" | "AFTERNOON" = "MORNING"): ExternalActiveSlot => ({
    slot: slot({ classId: "h", className: "6H_CS4", campusId: "cs4", session, teacherId: "gv1" }),
    campusId: "cs4",
    campusName: "CS4",
    scopeGroup: "TRUNG_HOC",
    startMinutes: 7 * 60,
    endMinutes: 7 * 60 + 45,
    versionCode: "BH-CS4",
  })
  const rule = (allowSameSession: boolean, allowSameDay: boolean) => [
    { fromCampusId: "cs1", toCampusId: "cs4", minTravelMinutes: 0, allowSameSession, allowSameDay },
  ]
  const schedule = (travelRules: ReturnType<typeof rule>, workingDays: TimetableConfigParsed["workingDays"]) =>
    runAutoScheduler({
      campusId: "cs1",
      academicYearId: "ay",
      semester: 1,
      config: cfg({ workingDays, morningPeriods: 2, afternoonPeriods: 2 }),
      classes: [{ id: "a", className: "6A", grade: "6", level: "THCS", campusId: "cs1" }],
      teachers: [{ id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }],
      quotaItems: [quota("a", "toan", "gv1", 1)],
      existingSlots: [],
      travelRules,
      externalActiveSlots: [ext()],
    })

  it("theo ngày: GV đã dạy CS4 thứ Hai thì không xếp CS1 vào thứ Hai", () => {
    const res = schedule(rule(false, false), ["MONDAY", "TUESDAY"])
    expect(res.placedCount).toBe(1)
    expect(res.generatedSlots[0].dayOfWeek).toBe("TUESDAY")
  })

  it("theo buổi: GV dạy CS4 buổi sáng thì chỉ xếp CS1 vào buổi chiều cùng ngày", () => {
    const res = schedule(rule(false, true), ["MONDAY"])
    expect(res.placedCount).toBe(1)
    expect(res.generatedSlots[0].session).toBe("AFTERNOON")
  })

  it("bộ kiểm tra báo lỗi khi dạy hai cơ sở trong ngày với cặp bố trí theo ngày", () => {
    const report = validateTimetable({
      slots: [slot({ campusId: "cs1", session: "AFTERNOON", periodNumber: 1 })],
      config: cfg(),
      campusId: "cs1",
      classes: [{ id: "c1", className: "6A1", grade: "6", level: "THCS" }],
      teachersById: new Map([["gv1", { id: "gv1", teacherCode: "GV1", teacherName: "GV 1" }]]),
      externalActiveSlots: [ext()],
      travelRules: rule(false, false),
    })
    const r2 = report.allIssues.filter((i) => i.ruleCode === "R02_CAMPUS_TRAVEL")
    expect(r2.some((i) => i.message.includes("không di chuyển trong ngày"))).toBe(true)
  })

  it("rà soát toàn hệ thống nêu rõ lý do theo ngày / theo buổi", () => {
    const s = (p: Partial<SystemConflictSlotInput>): SystemConflictSlotInput => ({
      id: Math.random().toString(36).slice(2),
      versionId: "v1",
      versionCode: "V1",
      scopeGroup: "TRUNG_HOC",
      campusId: "cs1",
      classId: "c1",
      className: "6A",
      dayOfWeek: "MONDAY",
      session: "MORNING",
      periodNumber: 1,
      weekType: "ALL",
      subjectId: "toan",
      subjectName: "Toán",
      isLocked: false,
      teacherId: "gv",
      coTeacherId: null,
      assistantTeacherId: null,
      altTeacherId: null,
      altSubjectName: null,
      ...p,
    })
    const periodTimesFor = () => buildDefaultPeriodTimes("TRUNG_HOC", 4, 4)
    const slots = [
      s({ id: "m", campusId: "cs1", periodNumber: 1 }),
      s({ id: "x", campusId: "cs4", className: "6H", periodNumber: 4 }),
    ]
    const byDay = analyzeSystemTeacherConflicts({ slots, periodTimesFor, travelRules: rule(false, false) })
    expect(byDay.rows.map((r) => r.travelReason)).toEqual(["DAY"])
    const bySession = analyzeSystemTeacherConflicts({ slots, periodTimesFor, travelRules: rule(false, true) })
    expect(bySession.rows.map((r) => r.travelReason)).toEqual(["SESSION"])
    const byTime = analyzeSystemTeacherConflicts({ slots, periodTimesFor, travelRules: rule(true, true) })
    expect(byTime.rows).toHaveLength(0)
  })
})
