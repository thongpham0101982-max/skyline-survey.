import { buildDefaultPeriodTimes } from "./scopeResolver"
import {
  buildLearnedScheduleMemory,
  computeTeacherMultiCampusPriority,
  scoreCandidateWithMemory,
  type CampusMetaForMemory,
} from "./learnedScheduleMemory"
import { areFixedSlotSubjectsEquivalent } from "./quotaReconciler"
import { buildCombinedGroupIndex, isCombinedLessonPair } from "./combinedGroups"
import type { QuotaReconcileItem } from "./types"
import {
  doWeekTypesOverlap,
  periodTimesForCampus,
  resolvePeriodWindow,
  validateTimetable,
  type BusySlotInput,
  type ExternalActiveSlot,
  type RoomInput,
  type TravelRuleInput,
} from "./validator"
import type {
  AutoScheduleOutcome,
  AutoScheduleResult,
  DayOfWeekCode,
  SessionCode,
  SlotRecord,
  TimetableConfigParsed,
  UnscheduledActivity,
  WeekTypeCode,
} from "./types"

export interface AutoScheduleInput {
  campusId: string
  campusName?: string
  academicYearId: string
  semester: number
  versionId?: string | null
  config: TimetableConfigParsed
  classes: Array<{
    id: string
    className: string
    grade: string
    level: string
    campusId?: string | null
    homeroomTeacherId?: string | null
  }>
  teachers: Array<{
    id: string
    teacherCode?: string | null
    teacherName: string
  }>
  quotaItems: QuotaReconcileItem[]
  existingSlots: SlotRecord[]
  baselineSlots?: SlotRecord[]
  campuses?: CampusMetaForMemory[]
  teacherAssignmentsMeta?: Array<{
    teacherId: string
    campusId: string
    level?: string | null
  }>
  rooms?: RoomInput[]
  busySlots?: BusySlotInput[]
  travelRules?: TravelRuleInput[]
  externalActiveSlots?: ExternalActiveSlot[]
  timeLimitMs?: number
}

interface PlacementUnit {
  unitId: string
  campusId: string
  classId: string
  className: string
  grade: string
  level: string
  subjectId: string
  subjectCode: string
  subjectName: string
  weeklyQuota: number
  teacherId: string
  teacherCode: string
  teacherName: string
  coTeacherId: string | null
  coTeacherCode: string | null
  coTeacherName: string | null
  weekType: WeekTypeCode
  blockSize: 1 | 2
  isHardBlockRule?: boolean
  /** Buổi dạy ghép: các lớp học chung tiết này (gồm cả lớp chính). */
  combinedGroupId?: string
  combinedGroupName?: string
  memberClasses?: Array<{ classId: string; className: string; grade: string; level: string; campusId: string }>
}

interface CandidateCell {
  dayOfWeek: DayOfWeekCode
  session: SessionCode
  periodNumber: number
  roomId: string | null
  roomCode: string | null
  roomName: string | null
}

const OUTCOME_LABELS: Record<AutoScheduleOutcome, string> = {
  COMPLETED: "Đã xếp đủ 100% số tiết hợp lệ theo đúng phân công",
  PARTIAL: "Đã xếp một phần — còn hoạt động bị chặn bởi ràng buộc hoặc thiếu phân công",
  TIME_LIMIT_REACHED: "Hết thời gian tìm kiếm cho phép (chưa kết luận vô nghiệm)",
  UNFEASIBLE: "Không tồn tại phương án thỏa mãn đồng thời các ràng buộc cứng",
}

const SUBJECT_PALETTE = [
  "#F0FDFA",
  "#ECFDF5",
  "#F8FAFC",
  "#FEFCE8",
  "#F0F9FF",
  "#FDF2F8",
]

function pickPaletteColor(codeOrName: string): string {
  let hash = 0
  for (let i = 0; i < codeOrName.length; i++) {
    hash = (hash * 31 + codeOrName.charCodeAt(i)) >>> 0
  }
  return SUBJECT_PALETTE[hash % SUBJECT_PALETTE.length]
}

/**
 * Modern 3-Stage High-School / K-12 Timetabling Engine for Sky-Line Education:
 * - Stage 1: Constraint Propagation + Dynamic MRV / Brelaz Saturation Degree + Empirical Memory Scoring
 * - Stage 2: Kempe-Chain & Ejection-Chain Repair (Intra-class block/single relocation + Cross-class teacher swap)
 * - Stage 3: Iterated Local Search / Tabu Soft-Quality Polish (Alternating pair consolidation, clean T1-T2/T3-T4 blocks, multi-campus day clustering)
 */
export function runAutoScheduler(input: AutoScheduleInput): AutoScheduleResult {
  const startedAt = Date.now()
  const timeLimitMs = Math.max(500, Math.min(25_000, input.timeLimitMs ?? 6_000))

  const teachersById = new Map(input.teachers.map((t) => [t.id, t]))
  const classById = new Map(input.classes.map((c) => [c.id, c]))

  const quotaByClass = new Map<string, QuotaReconcileItem[]>()
  const quotaByClassSub = new Map<string, QuotaReconcileItem>()
  for (const q of input.quotaItems) {
    const list = quotaByClass.get(q.classId) || []
    list.push(q)
    quotaByClass.set(q.classId, list)
    quotaByClassSub.set(`${q.classId}::${q.subjectId}`, q)
  }

  const workingDays: DayOfWeekCode[] =
    input.config.workingDays?.length > 0
      ? input.config.workingDays
      : ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"]
  const morningCount = input.config.morningPeriods || 4
  const afternoonCount = input.config.afternoonPeriods ?? 4
  const periodTimes =
    input.config.periodTimes?.length > 0
      ? input.config.periodTimes
      : buildDefaultPeriodTimes(input.config.scopeGroup, morningCount, afternoonCount)

  const travelMap = new Map<string, TravelRuleInput>()
  for (const tr of input.travelRules || []) {
    travelMap.set(`${tr.fromCampusId}::${tr.toCampusId}`, tr)
  }

  const resolveClassCampusId = (classId: string, fallback?: string | null): string =>
    classById.get(classId)?.campusId || fallback || input.campusId

  const periodTimesCache = new Map<string, typeof periodTimes>()
  const campusPeriodTimes = (campusId: string | null | undefined) => {
    const key = campusId || ""
    let cached = periodTimesCache.get(key)
    if (!cached) {
      cached = input.config.periodTimesByCampus?.[key]?.length ? periodTimesForCampus(input.config, key) : periodTimes
      periodTimesCache.set(key, cached)
    }
    return cached
  }

  // 1. Preserve locked slots + materialize configured fixed slots with exact assignment fidelity
  const placedSlots: SlotRecord[] = []
  let lockedPreservedCount = 0

  for (const s of input.existingSlots) {
    if (s.isLocked && (s.subjectId || s.subjectName)) {
      placedSlots.push({
        ...s,
        campusId: resolveClassCampusId(s.classId, s.campusId),
      })
      lockedPreservedCount++
    }
  }

  for (const fr of input.config.fixedSlots || []) {
    for (const cls of input.classes) {
      if (
        fr.appliesToGrades &&
        fr.appliesToGrades.length > 0 &&
        !fr.appliesToGrades.includes(cls.grade)
      ) {
        continue
      }
      const alreadyOccupied = placedSlots.some(
        (p) =>
          p.classId === cls.id &&
          p.dayOfWeek === fr.dayOfWeek &&
          p.session === fr.session &&
          Number(p.periodNumber) === Number(fr.periodNumber)
      )
      if (alreadyOccupied) continue

      const classQuotas = quotaByClass.get(cls.id) || []
      const matchedFixedQuota = classQuotas.find(
        (q) =>
          q.weeklyQuota > 0 &&
          ((fr.subjectId && q.subjectId === fr.subjectId) ||
            areFixedSlotSubjectsEquivalent(
              fr.subjectId,
              fr.subjectName,
              q.subjectId,
              q.subjectCode || q.subjectName
            ))
      )

      const homeroomId = String(cls.homeroomTeacherId || "")
        .split(",")[0]
        ?.trim()
      const hrTeacher = homeroomId ? teachersById.get(homeroomId) : undefined

      let assignedFixedTeacher =
        matchedFixedQuota?.primaryTeacherId &&
        (fr.assignHomeroomTeacher || matchedFixedQuota.assignmentSource !== "HOMEROOM")
          ? teachersById.get(matchedFixedQuota.primaryTeacherId)
          : undefined
      if (!assignedFixedTeacher && fr.assignHomeroomTeacher && hrTeacher) {
        assignedFixedTeacher = hrTeacher
      }

      placedSlots.push({
        versionId: input.versionId || null,
        academicYearId: input.academicYearId,
        semester: input.semester,
        campusId: cls.campusId || input.campusId,
        level: cls.level,
        grade: cls.grade,
        classId: cls.id,
        className: cls.className,
        dayOfWeek: fr.dayOfWeek,
        session: fr.session,
        periodNumber: fr.periodNumber,
        subjectId: matchedFixedQuota?.subjectId || fr.subjectId || null,
        subjectCode: matchedFixedQuota?.subjectCode || null,
        subjectName: matchedFixedQuota?.subjectName || fr.subjectName,
        teacherId: assignedFixedTeacher?.id || null,
        teacherCode: assignedFixedTeacher?.teacherCode || null,
        teacherName: assignedFixedTeacher?.teacherName || null,
        coTeacherId: matchedFixedQuota?.coTeacherId || null,
        coTeacherCode: matchedFixedQuota?.coTeacherCode || null,
        coTeacherName: matchedFixedQuota?.coTeacherName || null,
        weekType: fr.weekType || "ALL",
        isLocked: true,
        colorCode: "#F0FDFA",
      })
    }
  }

  const combinedIndex = buildCombinedGroupIndex(input.config.combinedGroups)
  /** Tiết do bộ xếp lịch tạo cho buổi dạy ghép: không được tách lẻ khi đổi chỗ / tối ưu. */
  const combinedSlotSet = new WeakSet<SlotRecord>()

  // 1b. Phát hiện tiết khóa đang trùng GV (giữa các tiết khóa, hoặc với lịch đã ban hành của phạm vi khác).
  // Thuật toán không tự gỡ tiết khóa; số này được báo để người xếp lịch xử lý trước.
  let lockedConflictCount = 0
  {
    type LockedOcc = { start: number; end: number; weekType: string; external: boolean; slot: SlotRecord; teacherId: string }
    const occ = new Map<string, LockedOcc[]>()
    const push = (tid: string | null | undefined, day: string, weekType: string, start: number, end: number, external: boolean, slot: SlotRecord) => {
      if (!tid) return
      const key = `${tid}::${day}`
      const list = occ.get(key) || []
      list.push({ start, end, weekType, external, slot, teacherId: tid })
      occ.set(key, list)
    }
    for (const s of placedSlots) {
      const win = resolvePeriodWindow(campusPeriodTimes(resolveClassCampusId(s.classId, s.campusId)), s.session, s.periodNumber)
      const wt = String(s.weekType || "ALL").toUpperCase()
      for (const tid of new Set([s.teacherId, s.coTeacherId, s.assistantTeacherId])) {
        push(tid, s.dayOfWeek, wt, win.startMinutes, win.endMinutes, false, s)
      }
      if (s.altTeacherId) {
        push(s.altTeacherId, s.dayOfWeek, wt === "ODD" ? "EVEN" : wt === "EVEN" ? "ODD" : "ALL", win.startMinutes, win.endMinutes, false, s)
      }
    }
    for (const ext of input.externalActiveSlots || []) {
      if (ext.isDraft) continue
      const s = ext.slot
      const wt = String(s.weekType || "ALL").toUpperCase()
      for (const tid of new Set([s.teacherId, s.coTeacherId, s.assistantTeacherId])) {
        push(tid, s.dayOfWeek, wt, ext.startMinutes, ext.endMinutes, true, s)
      }
    }
    for (const [, list] of occ) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]
          const b = list[j]
          if (a.external && b.external) continue
          if (!doWeekTypesOverlap(a.weekType, b.weekType)) continue
          if (isCombinedLessonPair(combinedIndex, a.teacherId, a.slot, b.slot)) continue
          if (a.start < b.end && b.start < a.end) lockedConflictCount++
        }
      }
    }
  }

  // 2. Calculate already-placed weekly weight per (classId, subjectId) and per (classId, subjectId, teacherId)
  // including fixed-slot subject equivalence (e.g. locked HĐTN&HN counting toward HTT quota=1)
  const placedWeight = new Map<string, number>()
  const placedByTeacher = new Map<string, number>()

  const creditPlacedSubject = (
    classId: string,
    subId: string | null | undefined,
    subCodeOrName: string | null | undefined,
    teacherId: string | null | undefined,
    weight: number
  ) => {
    let targetSubId = subId || null
    const directQ = targetSubId ? quotaByClassSub.get(`${classId}::${targetSubId}`) : undefined
    if (!directQ || directQ.weeklyQuota <= 0) {
      const equivQ = (quotaByClass.get(classId) || []).find(
        (q) =>
          q.weeklyQuota > 0 &&
          areFixedSlotSubjectsEquivalent(
            subId,
            subCodeOrName,
            q.subjectId,
            q.subjectCode || q.subjectName
          )
      )
      if (equivQ) {
        targetSubId = equivQ.subjectId
      }
    }
    if (!targetSubId) return
    const key = `${classId}::${targetSubId}`
    placedWeight.set(key, (placedWeight.get(key) || 0) + weight)
    if (teacherId) {
      const tk = `${classId}::${targetSubId}::${teacherId}`
      placedByTeacher.set(tk, (placedByTeacher.get(tk) || 0) + weight)
    }
  }

  for (const s of placedSlots) {
    const wt = String(s.weekType || "ALL").toUpperCase()
    const isHalf = wt === "EVEN" || wt === "ODD"
    const w = isHalf ? 0.5 : 1
    creditPlacedSubject(s.classId, s.subjectId, s.subjectCode || s.subjectName, s.teacherId, w)
    if (isHalf && (s.altSubjectId || s.altSubjectName)) {
      creditPlacedSubject(s.classId, s.altSubjectId, s.altSubjectName, s.altTeacherId, 0.5)
    }
  }

  const unscheduledActivities: UnscheduledActivity[] = []
  const unitsToPlace: PlacementUnit[] = []
  let requiredUnitCount = 0

  const learnedMemory = buildLearnedScheduleMemory({
    dragDropSlots: input.existingSlots,
    baselineSlots: input.baselineSlots,
    externalSlots: input.externalActiveSlots,
    campuses: input.campuses,
    teacherAssignmentsMeta: input.teacherAssignmentsMeta,
  })

  const blockRuleBySubId = new Map<string, { minConsecutive: number }>()
  for (const br of input.config.blockRules || []) {
    if (br.subjectId && br.minConsecutive >= 2) {
      blockRuleBySubId.set(br.subjectId, { minConsecutive: 2 })
    }
  }

  const pushTeacherUnits = (
    cls: { id: string; className: string; grade: string; level: string; campusId?: string | null },
    q: QuotaReconcileItem,
    teacherId: string,
    teacherCode: string,
    teacherName: string,
    coTeacherId: string | null,
    coTeacherCode: string | null,
    coTeacherName: string | null,
    periodsToPlace: number,
    unitSuffix: string
  ) => {
    let rem = Math.round(periodsToPlace * 100) / 100
    if (rem <= 0) return
    // Phần tiết đã dành cho buổi dạy ghép của GV này với lớp này thì không xếp lẻ nữa.
    const reserveKey = `${q.classId}::${q.subjectId}::${teacherId}`
    const reserved = combinedReserved.get(reserveKey) || 0
    if (reserved > 0) {
      const take = Math.min(reserved, rem)
      rem = Math.round((rem - take) * 100) / 100
      combinedReserved.set(reserveKey, Math.round((reserved - take) * 100) / 100)
    }
    if (rem <= 0) return
    const blockRule = blockRuleBySubId.get(q.subjectId)
    const normCode = String(q.subjectCode || "").trim().toUpperCase()
    const learnedHabit = learnedMemory.subjectHabits.get(normCode)
    const preferSoftDouble = Boolean(!blockRule && learnedHabit?.preferDoubleBlock)
    const resolvedCampusId = cls.campusId || input.campusId

    let blockIdx = 0
    if (blockRule && rem >= 2) {
      unitsToPlace.push({
        unitId: `${q.classId}::${q.subjectId}::${unitSuffix}::BLOCK_${blockIdx++}`,
        campusId: resolvedCampusId,
        classId: q.classId,
        className: q.className,
        grade: cls.grade,
        level: cls.level,
        subjectId: q.subjectId,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
        weeklyQuota: q.weeklyQuota,
        teacherId,
        teacherCode,
        teacherName,
        coTeacherId,
        coTeacherCode,
        coTeacherName,
        weekType: "ALL",
        blockSize: 2,
        isHardBlockRule: true,
      })
      requiredUnitCount += 2
      rem = Math.round((rem - 2) * 100) / 100
    }

    while ((blockRule || preferSoftDouble) && rem >= 2) {
      unitsToPlace.push({
        unitId: `${q.classId}::${q.subjectId}::${unitSuffix}::SOFT_BLOCK_${blockIdx++}`,
        campusId: resolvedCampusId,
        classId: q.classId,
        className: q.className,
        grade: cls.grade,
        level: cls.level,
        subjectId: q.subjectId,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
        weeklyQuota: q.weeklyQuota,
        teacherId,
        teacherCode,
        teacherName,
        coTeacherId,
        coTeacherCode,
        coTeacherName,
        weekType: "ALL",
        blockSize: 2,
        isHardBlockRule: false,
      })
      requiredUnitCount += 2
      rem = Math.round((rem - 2) * 100) / 100
    }

    let singleIdx = 0
    while (rem >= 1) {
      unitsToPlace.push({
        unitId: `${q.classId}::${q.subjectId}::${unitSuffix}::S_${singleIdx++}`,
        campusId: resolvedCampusId,
        classId: q.classId,
        className: q.className,
        grade: cls.grade,
        level: cls.level,
        subjectId: q.subjectId,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
        weeklyQuota: q.weeklyQuota,
        teacherId,
        teacherCode,
        teacherName,
        coTeacherId,
        coTeacherCode,
        coTeacherName,
        weekType: "ALL",
        blockSize: 1,
      })
      requiredUnitCount += 1
      rem = Math.round((rem - 1) * 100) / 100
    }

    if (rem >= 0.5) {
      unitsToPlace.push({
        unitId: `${q.classId}::${q.subjectId}::${unitSuffix}::HALF`,
        campusId: resolvedCampusId,
        classId: q.classId,
        className: q.className,
        grade: cls.grade,
        level: cls.level,
        subjectId: q.subjectId,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
        weeklyQuota: q.weeklyQuota,
        teacherId,
        teacherCode,
        teacherName,
        coTeacherId,
        coTeacherCode,
        coTeacherName,
        weekType: "ODD",
        blockSize: 1,
      })
      requiredUnitCount += 1
    }
  }

  // 2b. Buổi dạy ghép: dành trước số tiết chung cho các lớp trong nhóm, mỗi buổi là một hoạt động
  // đặt đồng thời cho mọi lớp (cùng GV, cùng môn, cùng ô tiết).
  const combinedReserved = new Map<string, number>()
  const combinedUnits: PlacementUnit[] = []
  for (const g of combinedIndex.groups) {
    const eligible: Array<{ id: string; className: string; grade: string; level: string; campusId?: string | null }> = []
    let minRemaining = Number.POSITIVE_INFINITY
    for (const classId of g.classIds) {
      const cls = classById.get(classId)
      if (!cls) continue
      const q = quotaByClassSub.get(`${classId}::${g.subjectId}`)
      if (!q || q.weeklyQuota <= 0) continue
      const allocs = (q.teacherAllocations || []).filter((a) => a.assignedPeriods > 0)
      const teacherShare =
        allocs.find((a) => a.teacherId === g.teacherId)?.assignedPeriods ??
        (q.primaryTeacherId === g.teacherId ? q.weeklyQuota : 0)
      if (teacherShare <= 0) continue
      const alreadyByTeacher = placedByTeacher.get(`${classId}::${g.subjectId}::${g.teacherId}`) || 0
      const remaining = Math.floor(Math.round((teacherShare - alreadyByTeacher) * 100) / 100)
      if (remaining <= 0) continue
      eligible.push(cls)
      minRemaining = Math.min(minRemaining, remaining)
    }
    if (eligible.length < 2 || !Number.isFinite(minRemaining)) continue
    const sessions = Math.min(g.weeklyPeriods > 0 ? Math.floor(g.weeklyPeriods) : minRemaining, minRemaining)
    if (sessions <= 0) continue

    const teacher = teachersById.get(g.teacherId)
    const first = eligible[0]
    const q0 = quotaByClassSub.get(`${first.id}::${g.subjectId}`)!
    const memberClasses = eligible.map((c) => ({
      classId: c.id,
      className: c.className,
      grade: c.grade,
      level: c.level,
      campusId: c.campusId || input.campusId,
    }))
    for (const c of eligible) {
      const key = `${c.id}::${g.subjectId}::${g.teacherId}`
      combinedReserved.set(key, (combinedReserved.get(key) || 0) + sessions)
    }
    for (let i = 0; i < sessions; i++) {
      combinedUnits.push({
        unitId: `COMBINED_${g.id}_${i}`,
        campusId: first.campusId || input.campusId,
        classId: first.id,
        className: first.className,
        grade: first.grade,
        level: first.level,
        subjectId: g.subjectId,
        subjectCode: q0.subjectCode,
        subjectName: q0.subjectName,
        weeklyQuota: q0.weeklyQuota,
        teacherId: g.teacherId,
        teacherCode: teacher?.teacherCode || g.teacherId,
        teacherName: teacher?.teacherName || g.teacherId,
        coTeacherId: null,
        coTeacherCode: null,
        coTeacherName: null,
        weekType: "ALL",
        blockSize: 1,
        combinedGroupId: g.id,
        combinedGroupName: g.name,
        memberClasses,
      })
      requiredUnitCount += memberClasses.length
    }
  }

  for (const q of input.quotaItems) {
    if (q.weeklyQuota <= 0) continue
    const cls = classById.get(q.classId)
    if (!cls) continue

    const already = placedWeight.get(`${q.classId}::${q.subjectId}`) || 0
    const remainingTotal = Math.round((q.weeklyQuota - already) * 100) / 100
    if (remainingTotal <= 0) continue

    const allocs = (q.teacherAllocations || []).filter((a) => a.assignedPeriods > 0)
    const hasSplitMode =
      (allocs.length > 1 && q.assignmentSource !== "CTQT_ASSIGNMENT") ||
      (q.quotaGvvnPeriods != null && q.quotaGvnnPeriods != null)

    if (hasSplitMode && allocs.length > 0) {
      let scheduledBudgetLeft = remainingTotal
      for (const alloc of allocs) {
        if (scheduledBudgetLeft <= 0) break
        const alreadyForT =
          placedByTeacher.get(`${q.classId}::${q.subjectId}::${alloc.teacherId}`) || 0
        const remForT = Math.min(
          scheduledBudgetLeft,
          Math.max(0, Math.round((alloc.assignedPeriods - alreadyForT) * 100) / 100)
        )
        if (remForT > 0) {
          pushTeacherUnits(
            cls,
            q,
            alloc.teacherId,
            alloc.teacherCode || alloc.teacherId,
            alloc.teacherName,
            null,
            null,
            null,
            remForT,
            `T_${alloc.teacherId}`
          )
          scheduledBudgetLeft = Math.max(
            0,
            Math.round((scheduledBudgetLeft - remForT) * 100) / 100
          )
        }
      }

      if (scheduledBudgetLeft > 0) {
        const missingSide =
          q.quotaGvnnPeriods && q.quotaGvnnPeriods > 0 && !q.gvnnTeacherId
            ? "GVNN (Giáo viên Nước ngoài)"
            : q.quotaGvvnPeriods && q.quotaGvvnPeriods > 0 && !q.gvvnTeacherId
            ? "GVVN (Giáo viên Việt Nam)"
            : "giáo viên phụ trách phần tiết còn lại"
        requiredUnitCount += Math.ceil(scheduledBudgetLeft)
        unscheduledActivities.push({
          classId: q.classId,
          className: q.className,
          subjectId: q.subjectId,
          subjectName: q.subjectName,
          teacherId: null,
          teacherCode: null,
          teacherName: null,
          weekType: scheduledBudgetLeft % 1 !== 0 ? "ODD" : "ALL",
          missingPeriods: scheduledBudgetLeft,
          reasonCode: "MISSING_TEACHER_ASSIGNMENT",
          reasonDetail: `Môn ${q.subjectName} còn ${scheduledBudgetLeft} tiết/tuần chưa được phân công ${missingSide}.`,
        })
      }
      continue
    }

    if (!q.primaryTeacherId) {
      const missingCount = Math.ceil(remainingTotal)
      requiredUnitCount += missingCount
      unscheduledActivities.push({
        classId: q.classId,
        className: q.className,
        subjectId: q.subjectId,
        subjectName: q.subjectName,
        teacherId: null,
        teacherCode: null,
        teacherName: null,
        weekType: remainingTotal % 1 !== 0 ? "ODD" : "ALL",
        missingPeriods: remainingTotal,
        reasonCode: "MISSING_TEACHER_ASSIGNMENT",
        reasonDetail: `Môn ${q.subjectName} (định mức ${q.weeklyQuota} tiết/tuần) chưa được phân công giáo viên giảng dạy.`,
      })
      continue
    }

    pushTeacherUnits(
      cls,
      q,
      q.primaryTeacherId,
      q.primaryTeacherCode || q.primaryTeacherId,
      q.primaryTeacherName || q.primaryTeacherId,
      q.coTeacherId,
      q.coTeacherCode,
      q.coTeacherName,
      remainingTotal,
      "MAIN"
    )
  }

  unitsToPlace.push(...combinedUnits)

  const allCells: Array<{ dayOfWeek: DayOfWeekCode; session: SessionCode; periodNumber: number }> =
    []
  for (const day of workingDays) {
    for (let p = 1; p <= morningCount; p++) {
      allCells.push({ dayOfWeek: day, session: "MORNING", periodNumber: p })
    }
    for (let p = 1; p <= afternoonCount; p++) {
      allCells.push({ dayOfWeek: day, session: "AFTERNOON", periodNumber: p })
    }
  }

  const maxSubPerDay = input.config.limitsAndPriorities?.maxPeriodsPerDayPerSubject || 2
  const functionalRoomsBySubject = new Map<string, RoomInput[]>()
  for (const r of input.rooms || []) {
    if (r.allowedSubjectIds && r.allowedSubjectIds.length > 0) {
      for (const sid of r.allowedSubjectIds) {
        const list = functionalRoomsBySubject.get(sid) || []
        list.push(r)
        functionalRoomsBySubject.set(sid, list)
      }
    }
  }

  function violatesCampusTravel(
    fromCampusId: string,
    toCampusId: string,
    candidateSession: SessionCode,
    candidateWin: { startMinutes: number; endMinutes: number },
    otherSession: SessionCode,
    otherWin: { startMinutes: number; endMinutes: number }
  ): boolean {
    if (!fromCampusId || !toCampusId || fromCampusId === toCampusId) return false
    const rule =
      travelMap.get(`${fromCampusId}::${toCampusId}`) ||
      travelMap.get(`${toCampusId}::${fromCampusId}`) || {
        fromCampusId,
        toCampusId,
        minTravelMinutes: 40,
        allowSameSession: false,
        allowSameDay: true,
      }

    if (!rule.allowSameDay) return true
    if (!rule.allowSameSession && otherSession === candidateSession) return true

    const firstStart = Math.min(candidateWin.startMinutes, otherWin.startMinutes)
    const firstEnd =
      firstStart === candidateWin.startMinutes ? candidateWin.endMinutes : otherWin.endMinutes
    const secondStart =
      firstStart === candidateWin.startMinutes ? otherWin.startMinutes : candidateWin.startMinutes

    return secondStart - firstEnd < rule.minTravelMinutes
  }

  function findFreeFunctionalRoom(
    subjectId: string,
    dayOfWeek: DayOfWeekCode,
    session: SessionCode,
    startPeriod: number,
    blockSize: 1 | 2,
    weekType: WeekTypeCode,
    currentSlots: SlotRecord[]
  ): { required: boolean; room: RoomInput | null } {
    const candidateRooms = functionalRoomsBySubject.get(subjectId)
    if (!candidateRooms || candidateRooms.length === 0) {
      return { required: false, room: null }
    }
    const freeRoom =
      candidateRooms.find((rm) => {
        for (let offset = 0; offset < blockSize; offset++) {
          const p = startPeriod + offset
          const roomBusy = (input.busySlots || []).some(
            (bs) =>
              bs.targetType === "ROOM" &&
              bs.targetId === rm.id &&
              bs.dayOfWeek === dayOfWeek &&
              bs.session === session &&
              Number(bs.periodNumber) === p &&
              doWeekTypesOverlap(bs.weekType, weekType)
          )
          if (roomBusy) return false
          const roomTaken = currentSlots.some(
            (s) =>
              s.roomId === rm.id &&
              s.dayOfWeek === dayOfWeek &&
              s.session === session &&
              Number(s.periodNumber) === p &&
              doWeekTypesOverlap(s.weekType, weekType)
          )
          if (roomTaken) return false
        }
        return true
      }) || null
    return { required: true, room: freeRoom }
  }

  function checkSingleCellFeasibility(
    unit: PlacementUnit,
    dayOfWeek: DayOfWeekCode,
    session: SessionCode,
    periodNumber: number,
    currentSlots: SlotRecord[],
    addedSameDayCount: number = 1,
    skipRoomCheck: boolean = false
  ): { ok: boolean; room?: RoomInput | null; reason?: UnscheduledActivity["reasonCode"] } {
    // 1. Class cell free
    const classHit = currentSlots.find(
      (s) =>
        s.classId === unit.classId &&
        s.dayOfWeek === dayOfWeek &&
        s.session === session &&
        Number(s.periodNumber) === periodNumber &&
        doWeekTypesOverlap(s.weekType, unit.weekType)
    )
    if (classHit) return { ok: false, reason: "CLASS_FULL" }

    // 2. Busy slot check (class & teachers)
    const unitTeacherIds = [unit.teacherId, unit.coTeacherId].filter(Boolean) as string[]
    for (const bs of input.busySlots || []) {
      if (
        bs.dayOfWeek !== dayOfWeek ||
        bs.session !== session ||
        Number(bs.periodNumber) !== periodNumber
      ) {
        continue
      }
      if (!doWeekTypesOverlap(bs.weekType, unit.weekType)) continue
      if (bs.targetType === "CLASS" && bs.targetId === unit.classId) {
        return { ok: false, reason: "CLASS_FULL" }
      }
      if (bs.targetType === "TEACHER" && unitTeacherIds.includes(bs.targetId)) {
        return { ok: false, reason: "TEACHER_BUSY_OR_CONFLICT" }
      }
    }

    // 3. Adaptive daily subject ceiling (enforced for BOTH blockSize=2 and blockSize=1)
    if (addedSameDayCount > 0) {
      const effectiveMaxPerDay = Math.max(
        maxSubPerDay,
        Math.ceil((unit.weeklyQuota || 1) / Math.max(1, workingDays.length))
      )
      let sameSubToday = 0
      for (const s of currentSlots) {
        if (s.classId !== unit.classId || s.dayOfWeek !== dayOfWeek) continue
        const sWt = String(s.weekType || "ALL").toUpperCase()
        const sAltWt: WeekTypeCode = sWt === "ODD" ? "EVEN" : sWt === "EVEN" ? "ODD" : "ALL"
        const hitMain =
          s.subjectId === unit.subjectId && doWeekTypesOverlap(s.weekType, unit.weekType)
        const hitAlt =
          s.altSubjectId === unit.subjectId && doWeekTypesOverlap(sAltWt, unit.weekType)
        if (hitMain || hitAlt) sameSubToday++
      }
      if (sameSubToday + addedSameDayCount > effectiveMaxPerDay) {
        return { ok: false, reason: "DAILY_LIMIT_REACHED" }
      }
    }

    // 4. Teacher conflict & inter-campus travel check (BOTH intra-version currentSlots AND externalActiveSlots)
    const unitCampusId = unit.campusId || input.campusId
    // Giờ thực của tiết theo khung giờ của cơ sở chứa lớp (không dùng chung khung giờ cơ sở đang xếp).
    const candidateWin = resolvePeriodWindow(campusPeriodTimes(unitCampusId), session, periodNumber)

    for (const tid of unitTeacherIds) {
      // 4a. Intra-version slots (covers multi-campus drafts & ALL-campus runs!)
      for (const s of currentSlots) {
        if (s.dayOfWeek !== dayOfWeek) continue
        const sWt = String(s.weekType || "ALL").toUpperCase()
        const sAltWt: WeekTypeCode = sWt === "ODD" ? "EVEN" : sWt === "EVEN" ? "ODD" : "ALL"
        const mainOverlap =
          (s.teacherId === tid || s.coTeacherId === tid || s.assistantTeacherId === tid) &&
          doWeekTypesOverlap(s.weekType, unit.weekType)
        const altOverlap = s.altTeacherId === tid && doWeekTypesOverlap(sAltWt, unit.weekType)
        if (!mainOverlap && !altOverlap) continue

        const sCampusId = resolveClassCampusId(s.classId, s.campusId)
        const sWin = resolvePeriodWindow(campusPeriodTimes(sCampusId), s.session, s.periodNumber)
        if (
          candidateWin.startMinutes < sWin.endMinutes &&
          sWin.startMinutes < candidateWin.endMinutes
        ) {
          return { ok: false, reason: "TEACHER_BUSY_OR_CONFLICT" }
        }

        if (
          violatesCampusTravel(
            unitCampusId,
            sCampusId,
            session,
            candidateWin,
            s.session as SessionCode,
            sWin
          )
        ) {
          return { ok: false, reason: "TRAVEL_TIME_CONFLICT" }
        }
      }

      // 4b. External system-wide active slots (cross-level & cross-campus)
      for (const ext of input.externalActiveSlots || []) {
        if (ext.slot.dayOfWeek !== dayOfWeek) continue
        const extWt = String(ext.slot.weekType || "ALL").toUpperCase()
        const extAltWt: WeekTypeCode = extWt === "ODD" ? "EVEN" : extWt === "EVEN" ? "ODD" : "ALL"
        const extMainOverlap =
          (ext.slot.teacherId === tid ||
            ext.slot.coTeacherId === tid ||
            ext.slot.assistantTeacherId === tid) &&
          doWeekTypesOverlap(ext.slot.weekType, unit.weekType)
        const extAltOverlap =
          ext.slot.altTeacherId === tid && doWeekTypesOverlap(extAltWt, unit.weekType)
        if (!extMainOverlap && !extAltOverlap) continue

        if (
          candidateWin.startMinutes < ext.endMinutes &&
          ext.startMinutes < candidateWin.endMinutes
        ) {
          return { ok: false, reason: "TEACHER_BUSY_OR_CONFLICT" }
        }

        if (
          violatesCampusTravel(
            unitCampusId,
            ext.campusId,
            session,
            candidateWin,
            ext.slot.session as SessionCode,
            { startMinutes: ext.startMinutes, endMinutes: ext.endMinutes }
          )
        ) {
          return { ok: false, reason: "TRAVEL_TIME_CONFLICT" }
        }
      }
    }

    // 5. Functional room requirement
    if (!skipRoomCheck) {
      const roomRes = findFreeFunctionalRoom(
        unit.subjectId,
        dayOfWeek,
        session,
        periodNumber,
        1,
        unit.weekType,
        currentSlots
      )
      if (roomRes.required && !roomRes.room) {
        return { ok: false, reason: "NO_SUITABLE_ROOM" }
      }
      return { ok: true, room: roomRes.room }
    }

    return { ok: true, room: null }
  }

  /** Buổi dạy ghép: ô tiết phải trống và hợp lệ với MỌI lớp trong nhóm. */
  function checkCombinedAt(
    unit: PlacementUnit,
    dayOfWeek: DayOfWeekCode,
    session: SessionCode,
    periodNumber: number,
    currentSlots: SlotRecord[]
  ): { ok: boolean; room?: RoomInput | null; reason?: UnscheduledActivity["reasonCode"] } {
    let room: RoomInput | null = null
    for (const m of unit.memberClasses || []) {
      const memberUnit: PlacementUnit = {
        ...unit,
        classId: m.classId,
        className: m.className,
        grade: m.grade,
        level: m.level,
        campusId: m.campusId,
        memberClasses: undefined,
      }
      const r = checkSingleCellFeasibility(memberUnit, dayOfWeek, session, periodNumber, currentSlots, 1, false)
      if (!r.ok) return r
      if (!room && r.room) room = r.room
    }
    return { ok: true, room }
  }

  function checkBlockFeasibilityAt(
    unit: PlacementUnit,
    dayOfWeek: DayOfWeekCode,
    session: SessionCode,
    startPeriod: number,
    currentSlots: SlotRecord[]
  ): { ok: boolean; room: RoomInput | null; reason?: UnscheduledActivity["reasonCode"] } {
    if (unit.blockSize === 1) {
      const r = checkSingleCellFeasibility(
        unit,
        dayOfWeek,
        session,
        startPeriod,
        currentSlots,
        1,
        false
      )
      return { ok: r.ok, room: r.room || null, reason: r.reason }
    }

    const maxP = session === "MORNING" ? morningCount : afternoonCount
    if (startPeriod + 1 > maxP) {
      return { ok: false, room: null, reason: "BLOCK_CONSTRAINT_UNSATISFIED" }
    }

    const c1 = checkSingleCellFeasibility(
      unit,
      dayOfWeek,
      session,
      startPeriod,
      currentSlots,
      2,
      true
    )
    if (!c1.ok) return { ok: false, room: null, reason: c1.reason }

    const c2 = checkSingleCellFeasibility(
      unit,
      dayOfWeek,
      session,
      startPeriod + 1,
      currentSlots,
      0,
      true
    )
    if (!c2.ok) return { ok: false, room: null, reason: c2.reason }

    const roomRes = findFreeFunctionalRoom(
      unit.subjectId,
      dayOfWeek,
      session,
      startPeriod,
      2,
      unit.weekType,
      currentSlots
    )
    if (roomRes.required && !roomRes.room) {
      return { ok: false, room: null, reason: "NO_SUITABLE_ROOM" }
    }
    return { ok: true, room: roomRes.room }
  }

  const preferMorning = input.config.limitsAndPriorities?.preferMorningForCoreSubjects !== false
  const maxTeacherPerDay = input.config.limitsAndPriorities?.maxPeriodsPerDayPerTeacher || 7
  const maxTeacherConsecutive = input.config.limitsAndPriorities?.maxConsecutivePeriodsPerTeacher || 4

  /** Tiết của GV trong ngày (toàn hệ thống: cùng phiên bản + phạm vi khác), chia theo buổi. */
  function teacherDayLoad(
    teacherId: string,
    dayOfWeek: DayOfWeekCode,
    weekType: WeekTypeCode,
    currentSlots: SlotRecord[]
  ): { count: number; periods: Record<SessionCode, Set<number>> } {
    const periods: Record<SessionCode, Set<number>> = { MORNING: new Set(), AFTERNOON: new Set() }
    let count = 0
    const consider = (s: SlotRecord) => {
      if (s.dayOfWeek !== dayOfWeek) return
      const sWt = String(s.weekType || "ALL").toUpperCase()
      const sAltWt: WeekTypeCode = sWt === "ODD" ? "EVEN" : sWt === "EVEN" ? "ODD" : "ALL"
      const main =
        (s.teacherId === teacherId || s.coTeacherId === teacherId || s.assistantTeacherId === teacherId) &&
        doWeekTypesOverlap(s.weekType, weekType)
      const alt = s.altTeacherId === teacherId && doWeekTypesOverlap(sAltWt, weekType)
      if (!main && !alt) return
      const sess = (s.session === "AFTERNOON" ? "AFTERNOON" : "MORNING") as SessionCode
      periods[sess].add(Number(s.periodNumber))
    }
    for (const s of currentSlots) consider(s)
    for (const ext of input.externalActiveSlots || []) consider(ext.slot)
    // Đếm theo ô tiết (buổi dạy ghép nhiều lớp chỉ tính 1 tiết của GV).
    count = periods.MORNING.size + periods.AFTERNOON.size
    return { count, periods }
  }

  /** Giới hạn tiết/ngày và tiết liên tiếp của GV (R09). Ưu tiên tuân thủ; chỉ nới khi không còn ô nào khác. */
  function withinTeacherLimits(
    unit: PlacementUnit,
    cell: CandidateCell,
    currentSlots: SlotRecord[],
    cache: Map<string, ReturnType<typeof teacherDayLoad>>
  ): boolean {
    const teacherIds = [unit.teacherId, unit.coTeacherId].filter(Boolean) as string[]
    for (const tid of teacherIds) {
      const key = `${tid}::${cell.dayOfWeek}`
      let load = cache.get(key)
      if (!load) {
        load = teacherDayLoad(tid, cell.dayOfWeek, unit.weekType, currentSlots)
        cache.set(key, load)
      }
      if (load.count + unit.blockSize > maxTeacherPerDay) return false
      const sessionPeriods = new Set(load.periods[cell.session])
      for (let k = 0; k < unit.blockSize; k++) sessionPeriods.add(cell.periodNumber + k)
      const sorted = Array.from(sessionPeriods).sort((a, b) => a - b)
      let streak = 1
      for (let k = 1; k < sorted.length; k++) {
        streak = sorted[k] === sorted[k - 1] + 1 ? streak + 1 : 1
        if (streak > maxTeacherConsecutive) return false
      }
    }
    return true
  }

  function listCandidatesForUnit(
    unit: PlacementUnit,
    currentSlots: SlotRecord[]
  ): { candidates: CandidateCell[]; dominantFailureReason: UnscheduledActivity["reasonCode"] } {
    const candidates: CandidateCell[] = []
    const reasonTally = new Map<UnscheduledActivity["reasonCode"], number>()

    if (unit.blockSize === 2) {
      for (const day of workingDays) {
        for (const sess of ["MORNING", "AFTERNOON"] as SessionCode[]) {
          const maxP = sess === "MORNING" ? morningCount : afternoonCount
          for (let p = 1; p < maxP; p++) {
            const res = checkBlockFeasibilityAt(unit, day, sess, p, currentSlots)
            if (!res.ok) {
              if (res.reason) reasonTally.set(res.reason, (reasonTally.get(res.reason) || 0) + 1)
              continue
            }
            candidates.push({
              dayOfWeek: day,
              session: sess,
              periodNumber: p,
              roomId: res.room?.id || null,
              roomCode: res.room?.roomCode || null,
              roomName: res.room?.roomName || null,
            })
          }
        }
      }
    } else {
      for (const cell of allCells) {
        const res = unit.memberClasses
          ? checkCombinedAt(unit, cell.dayOfWeek, cell.session, cell.periodNumber, currentSlots)
          : checkSingleCellFeasibility(
              unit,
              cell.dayOfWeek,
              cell.session,
              cell.periodNumber,
              currentSlots,
              1,
              false
            )
        if (res.ok) {
          candidates.push({
            dayOfWeek: cell.dayOfWeek,
            session: cell.session,
            periodNumber: cell.periodNumber,
            roomId: res.room?.id || null,
            roomCode: res.room?.roomCode || null,
            roomName: res.room?.roomName || null,
          })
        } else if (res.reason) {
          reasonTally.set(res.reason, (reasonTally.get(res.reason) || 0) + 1)
        }
      }
    }

    // Ưu tiên các ô không làm GV vượt giới hạn tiết/ngày, tiết liên tiếp; nếu không còn thì mới nới.
    const loadCache = new Map<string, ReturnType<typeof teacherDayLoad>>()
    const limitOk = candidates.filter((c) => withinTeacherLimits(unit, c, currentSlots, loadCache))
    if (limitOk.length > 0 && limitOk.length < candidates.length) {
      candidates.length = 0
      candidates.push(...limitOk)
    }

    const scoreByKey = new Map<CandidateCell, number>()
    for (const c of candidates) {
      scoreByKey.set(
        c,
        scoreCandidateWithMemory({
          memory: learnedMemory,
          campusId: unit.campusId,
          classId: unit.classId,
          subjectId: unit.subjectId,
          subjectCode: unit.subjectCode,
          teacherId: unit.teacherId,
          coTeacherId: unit.coTeacherId,
          blockSize: unit.blockSize,
          weekType: unit.weekType,
          dayOfWeek: c.dayOfWeek,
          session: c.session,
          periodNumber: c.periodNumber,
          currentSlots,
          externalSlots: input.externalActiveSlots,
          preferMorningDefault: preferMorning,
        })
      )
    }
    candidates.sort((a, b) => {
      const diff = (scoreByKey.get(b) || 0) - (scoreByKey.get(a) || 0)
      if (diff !== 0) return diff
      if (preferMorning && a.session !== b.session) {
        return a.session === "MORNING" ? -1 : 1
      }
      return a.periodNumber - b.periodNumber
    })

    let dominant: UnscheduledActivity["reasonCode"] =
      unit.blockSize === 2 ? "BLOCK_CONSTRAINT_UNSATISFIED" : "TEACHER_BUSY_OR_CONFLICT"
    let bestCount = 0
    for (const [r, cnt] of reasonTally) {
      if (cnt > bestCount) {
        bestCount = cnt
        dominant = r
      }
    }

    return { candidates, dominantFailureReason: dominant }
  }

  function instantiateUnitSlots(unit: PlacementUnit, chosen: CandidateCell): SlotRecord[] {
    if (unit.memberClasses && unit.memberClasses.length > 0) {
      const combined: SlotRecord[] = unit.memberClasses.map((m) => ({
        versionId: input.versionId || null,
        academicYearId: input.academicYearId,
        semester: input.semester,
        campusId: m.campusId,
        level: m.level,
        grade: m.grade,
        classId: m.classId,
        className: m.className,
        dayOfWeek: chosen.dayOfWeek,
        session: chosen.session,
        periodNumber: chosen.periodNumber,
        subjectId: unit.subjectId,
        subjectCode: unit.subjectCode,
        subjectName: unit.subjectName,
        teacherId: unit.teacherId,
        teacherCode: unit.teacherCode,
        teacherName: unit.teacherName,
        roomId: chosen.roomId,
        roomCode: chosen.roomCode,
        roomName: chosen.roomName,
        weekType: "ALL",
        isLocked: false,
        blockGroupId: null,
        notes: `Lớp ghép: ${unit.combinedGroupName || unit.memberClasses!.map((x) => x.className).join(", ")}`,
        colorCode: pickPaletteColor(unit.subjectCode || unit.subjectName),
      }))
      for (const s of combined) combinedSlotSet.add(s)
      return combined
    }
    const blockGroupId =
      unit.blockSize === 2
        ? `BLK_${unit.classId}_${unit.subjectId}_${chosen.dayOfWeek}_${chosen.session}_${chosen.periodNumber}`
        : null
    const created: SlotRecord[] = []
    for (let offset = 0; offset < unit.blockSize; offset++) {
      created.push({
        versionId: input.versionId || null,
        academicYearId: input.academicYearId,
        semester: input.semester,
        campusId: unit.campusId,
        level: unit.level,
        grade: unit.grade,
        classId: unit.classId,
        className: unit.className,
        dayOfWeek: chosen.dayOfWeek,
        session: chosen.session,
        periodNumber: chosen.periodNumber + offset,
        subjectId: unit.subjectId,
        subjectCode: unit.subjectCode,
        subjectName: unit.subjectName,
        teacherId: unit.teacherId,
        teacherCode: unit.teacherCode,
        teacherName: unit.teacherName,
        coTeacherId: unit.coTeacherId,
        coTeacherCode: unit.coTeacherCode,
        coTeacherName: unit.coTeacherName,
        roomId: chosen.roomId,
        roomCode: chosen.roomCode,
        roomName: chosen.roomName,
        weekType: unit.weekType,
        isLocked: false,
        blockGroupId,
        colorCode: pickPaletteColor(unit.subjectCode || unit.subjectName),
      })
    }
    return created
  }

  function extractAtomicGroupAndUnit(
    seedSlot: SlotRecord,
    board: SlotRecord[]
  ): { groupSlots: SlotRecord[]; unit: PlacementUnit } | null {
    if (
      seedSlot.isLocked ||
      seedSlot.altSubjectId ||
      !seedSlot.subjectId ||
      !seedSlot.teacherId ||
      combinedSlotSet.has(seedSlot)
    ) {
      return null
    }
    let groupSlots = [seedSlot]
    if (seedSlot.blockGroupId) {
      groupSlots = board
        .filter((s) => s.classId === seedSlot.classId && s.blockGroupId === seedSlot.blockGroupId)
        .sort((a, b) => a.periodNumber - b.periodNumber)
      if (groupSlots.some((s) => s.isLocked || s.altSubjectId)) return null
      if (groupSlots.length !== 1 && groupSlots.length !== 2) return null
    }
    const qItem = quotaByClassSub.get(`${seedSlot.classId}::${seedSlot.subjectId}`)
    const unit: PlacementUnit = {
      unitId: `EVICT_${seedSlot.classId}_${seedSlot.subjectId}_${seedSlot.dayOfWeek}_${seedSlot.periodNumber}`,
      campusId: resolveClassCampusId(seedSlot.classId, seedSlot.campusId),
      classId: seedSlot.classId,
      className: seedSlot.className,
      grade: seedSlot.grade,
      level: seedSlot.level,
      subjectId: seedSlot.subjectId,
      subjectCode: seedSlot.subjectCode || qItem?.subjectCode || "",
      subjectName: seedSlot.subjectName || qItem?.subjectName || "",
      weeklyQuota: qItem?.weeklyQuota || groupSlots.length,
      teacherId: seedSlot.teacherId,
      teacherCode: seedSlot.teacherCode || seedSlot.teacherId,
      teacherName: seedSlot.teacherName || seedSlot.teacherId,
      coTeacherId: seedSlot.coTeacherId || null,
      coTeacherCode: seedSlot.coTeacherCode || null,
      coTeacherName: seedSlot.coTeacherName || null,
      weekType: (seedSlot.weekType as WeekTypeCode) || "ALL",
      blockSize: groupSlots.length === 2 ? 2 : 1,
    }
    return { groupSlots, unit }
  }

  /**
   * Stage 2: Kempe-Chain & Ejection-Chain Repair
   * - Operator 2A: Intra-class ejection chain (evicts 1–2 unlocked groups on `unit.classId` and relocates them, depth <= 2)
   * - Operator 2B: Cross-class teacher Kempe swap (when `unit.classId` is free at a cell/pair, relocates the conflicting unlocked slot/block of `unit.teacherId` on another class)
   */
  function tryKempeEjectionRepair(unit: PlacementUnit, currentSlots: SlotRecord[]): boolean {
    if (Date.now() - startedAt >= timeLimitMs) return false

    const targetPositions: Array<{ dayOfWeek: DayOfWeekCode; session: SessionCode; periodNumber: number }> = []
    if (unit.blockSize === 2) {
      // Prefer clean pairs (p=1, p=3) before straddling break (p=2)
      for (const preferredPass of [true, false]) {
        for (const day of workingDays) {
          for (const sess of ["MORNING", "AFTERNOON"] as SessionCode[]) {
            const maxP = sess === "MORNING" ? morningCount : afternoonCount
            for (let p = 1; p < maxP; p++) {
              const isCleanPair = p === 1 || p === 3
              if (isCleanPair === preferredPass) {
                targetPositions.push({ dayOfWeek: day, session: sess, periodNumber: p })
              }
            }
          }
        }
      }
    } else {
      targetPositions.push(...allCells)
    }

    // Operator 2A: Intra-class ejection chain (depth <= 2)
    for (const pos of targetPositions) {
      if (Date.now() - startedAt >= timeLimitMs) break

      const occupyingRaw = currentSlots.filter(
        (s) =>
          s.classId === unit.classId &&
          s.dayOfWeek === pos.dayOfWeek &&
          s.session === pos.session &&
          Number(s.periodNumber) >= pos.periodNumber &&
          Number(s.periodNumber) < pos.periodNumber + unit.blockSize &&
          doWeekTypesOverlap(s.weekType, unit.weekType)
      )
      if (occupyingRaw.length === 0) continue

      const evictedGroups: Array<{ groupSlots: SlotRecord[]; unit: PlacementUnit }> = []
      const evictedSet = new Set<SlotRecord>()
      let canEvictAll = true

      for (const occ of occupyingRaw) {
        if (evictedSet.has(occ)) continue
        const extracted = extractAtomicGroupAndUnit(occ, currentSlots)
        if (!extracted) {
          canEvictAll = false
          break
        }
        evictedGroups.push(extracted)
        for (const gs of extracted.groupSlots) evictedSet.add(gs)
      }
      if (!canEvictAll || evictedGroups.length === 0 || evictedGroups.length > 2) continue

      const boardWithoutEvicted = currentSlots.filter((s) => !evictedSet.has(s))
      const placeCheck = checkBlockFeasibilityAt(
        unit,
        pos.dayOfWeek,
        pos.session,
        pos.periodNumber,
        boardWithoutEvicted
      )
      if (!placeCheck.ok) continue

      const newlyPlacedForUnit = instantiateUnitSlots(unit, {
        dayOfWeek: pos.dayOfWeek,
        session: pos.session,
        periodNumber: pos.periodNumber,
        roomId: placeCheck.room?.id || null,
        roomCode: placeCheck.room?.roomCode || null,
        roomName: placeCheck.room?.roomName || null,
      })
      const protectedSet = new Set<SlotRecord>(newlyPlacedForUnit)
      let workingBoard: SlotRecord[] = [...boardWithoutEvicted, ...newlyPlacedForUnit]

      let allRelocated = true
      for (const ev of evictedGroups) {
        const directReloc = listCandidatesForUnit(ev.unit, workingBoard)
        if (directReloc.candidates.length > 0) {
          const placedEv = instantiateUnitSlots(ev.unit, directReloc.candidates[0])
          for (const pe of placedEv) protectedSet.add(pe)
          workingBoard.push(...placedEv)
          continue
        }

        // Depth-2 hop for single-period evicted unit
        let secondHopOk = false
        if (ev.unit.blockSize === 1 && evictedGroups.length === 1) {
          const secondTargets = workingBoard.filter(
            (s) =>
              s.classId === ev.unit.classId &&
              !s.isLocked &&
              !s.blockGroupId &&
              !s.altSubjectId &&
              !protectedSet.has(s)
          )
          for (const s2 of secondTargets) {
            const ext2 = extractAtomicGroupAndUnit(s2, workingBoard)
            if (!ext2 || ext2.unit.blockSize !== 1) continue
            const boardMinusS2 = workingBoard.filter((x) => x !== s2)
            const evAtS2 = checkBlockFeasibilityAt(
              ev.unit,
              s2.dayOfWeek as DayOfWeekCode,
              s2.session as SessionCode,
              Number(s2.periodNumber),
              boardMinusS2
            )
            if (!evAtS2.ok) continue
            const placedEvAtS2 = instantiateUnitSlots(ev.unit, {
              dayOfWeek: s2.dayOfWeek as DayOfWeekCode,
              session: s2.session as SessionCode,
              periodNumber: Number(s2.periodNumber),
              roomId: evAtS2.room?.id || null,
              roomCode: evAtS2.room?.roomCode || null,
              roomName: evAtS2.room?.roomName || null,
            })
            const boardWithEv = [...boardMinusS2, ...placedEvAtS2]
            const relocS2 = listCandidatesForUnit(ext2.unit, boardWithEv)
            if (relocS2.candidates.length > 0) {
              workingBoard = [...boardWithEv, ...instantiateUnitSlots(ext2.unit, relocS2.candidates[0])]
              secondHopOk = true
              break
            }
          }
        }

        if (!secondHopOk) {
          allRelocated = false
          break
        }
      }

      if (allRelocated) {
        currentSlots.length = 0
        currentSlots.push(...workingBoard)
        return true
      }
    }

    // Operator 2B: Cross-class teacher Kempe swap (relocates 1 unlocked conflicting teacher group on another class)
    const unitTeacherIds = [unit.teacherId, unit.coTeacherId].filter(Boolean) as string[]
    for (const pos of targetPositions) {
      if (Date.now() - startedAt >= timeLimitMs) break

      // Target class cells must already be empty
      const classBusyHere = currentSlots.some(
        (s) =>
          s.classId === unit.classId &&
          s.dayOfWeek === pos.dayOfWeek &&
          s.session === pos.session &&
          Number(s.periodNumber) >= pos.periodNumber &&
          Number(s.periodNumber) < pos.periodNumber + unit.blockSize &&
          doWeekTypesOverlap(s.weekType, unit.weekType)
      )
      if (classBusyHere) continue

      // Find conflicting teacher slots on other classes in this window
      const conflictingTeacherSlots = currentSlots.filter((s) => {
        if (s.classId === unit.classId || s.dayOfWeek !== pos.dayOfWeek) return false
        const involvesUnitTeacher =
          unitTeacherIds.includes(s.teacherId || "") ||
          unitTeacherIds.includes(s.coTeacherId || "")
        if (!involvesUnitTeacher || !doWeekTypesOverlap(s.weekType, unit.weekType)) return false

        for (let offset = 0; offset < unit.blockSize; offset++) {
          const candWin = resolvePeriodWindow(periodTimes, pos.session, pos.periodNumber + offset)
          const sWin = resolvePeriodWindow(periodTimes, s.session, s.periodNumber)
          if (candWin.startMinutes < sWin.endMinutes && sWin.startMinutes < candWin.endMinutes) {
            return true
          }
        }
        return false
      })

      if (conflictingTeacherSlots.length === 0) continue

      const extractedConflicts: Array<{ groupSlots: SlotRecord[]; unit: PlacementUnit }> = []
      const conflictSlotSet = new Set<SlotRecord>()
      let canExtractConflict = true
      for (const cs of conflictingTeacherSlots) {
        if (conflictSlotSet.has(cs)) continue
        const ext = extractAtomicGroupAndUnit(cs, currentSlots)
        if (!ext) {
          canExtractConflict = false
          break
        }
        extractedConflicts.push(ext)
        for (const gs of ext.groupSlots) conflictSlotSet.add(gs)
      }
      if (!canExtractConflict || extractedConflicts.length !== 1) continue

      const [conflictGroup] = extractedConflicts
      const boardWithoutConflict = currentSlots.filter((s) => !conflictSlotSet.has(s))
      const placeUnitCheck = checkBlockFeasibilityAt(
        unit,
        pos.dayOfWeek,
        pos.session,
        pos.periodNumber,
        boardWithoutConflict
      )
      if (!placeUnitCheck.ok) continue

      const placedUnit = instantiateUnitSlots(unit, {
        dayOfWeek: pos.dayOfWeek,
        session: pos.session,
        periodNumber: pos.periodNumber,
        roomId: placeUnitCheck.room?.id || null,
        roomCode: placeUnitCheck.room?.roomCode || null,
        roomName: placeUnitCheck.room?.roomName || null,
      })
      const boardWithUnit = [...boardWithoutConflict, ...placedUnit]
      const relocConflict = listCandidatesForUnit(conflictGroup.unit, boardWithUnit)
      if (relocConflict.candidates.length > 0) {
        currentSlots.length = 0
        currentSlots.push(
          ...boardWithUnit,
          ...instantiateUnitSlots(conflictGroup.unit, relocConflict.candidates[0])
        )
        return true
      }
    }

    return false
  }

  /**
   * Stage 3: Iterated Local Search / Tabu Soft-Quality Polish
   * Strictly preserves hard constraints while upgrading soft schedule quality:
   * - Pass 3A: Merge any unpaired ODD/EVEN half-week unlocked slots on the same class
   * - Pass 3B: Slide straddling (T2-T3) double-blocks into clean (T1-T2) or (T3-T4) pairs
   * - Pass 3C: Tabu swap to consolidate isolated 1-slot campus visits for multi-campus teachers
   */
  function polishScheduleWithTabuSearch(currentSlots: SlotRecord[]) {
    const polishDeadline = Math.min(startedAt + timeLimitMs, Date.now() + 350)
    if (Date.now() >= polishDeadline) return

    // Pass 3A: Merge remaining unpaired half-week unlocked slots per class
    for (const cls of input.classes) {
      if (Date.now() >= polishDeadline) break
      const unpairedHalves = currentSlots.filter((s) => {
        if (s.classId !== cls.id || s.isLocked || s.blockGroupId) return false
        const wt = String(s.weekType || "ALL").toUpperCase()
        return (wt === "ODD" || wt === "EVEN") && !s.altSubjectId && !s.altSubjectName
      })
      const consumed = new Set<SlotRecord>()
      for (let i = 0; i < unpairedHalves.length; i++) {
        const host = unpairedHalves[i]
        if (consumed.has(host)) continue
        const hostCode = String(host.subjectCode || "").trim().toUpperCase()
        const prefSet = learnedMemory.learnedAlternatingPartners.get(hostCode)

        const guests = unpairedHalves
          .slice(i + 1)
          .filter((g) => !consumed.has(g) && g.subjectId !== host.subjectId && g.teacherId)
          .sort((a, b) => {
            const aPref = prefSet?.has(String(a.subjectCode || "").trim().toUpperCase()) ? 1 : 0
            const bPref = prefSet?.has(String(b.subjectCode || "").trim().toUpperCase()) ? 1 : 0
            return bPref - aPref
          })

        for (const guest of guests) {
          const extGuest = extractAtomicGroupAndUnit(guest, currentSlots)
          if (!extGuest) continue
          const oppositeWt: WeekTypeCode =
            String(host.weekType).toUpperCase() === "ODD" ? "EVEN" : "ODD"
          const boardWithoutGuest = currentSlots.filter((x) => x !== guest)
          // Temporarily check guest teacher/daily/travel feasibility on host cell with oppositeWt
          const boardWithoutHostToo = boardWithoutGuest.filter((x) => x !== host)
          const guestUnitOpposite: PlacementUnit = { ...extGuest.unit, weekType: oppositeWt }
          const feasible = checkSingleCellFeasibility(
            guestUnitOpposite,
            host.dayOfWeek as DayOfWeekCode,
            host.session as SessionCode,
            Number(host.periodNumber),
            boardWithoutHostToo,
            1,
            false
          )
          // Also ensure host & guest don't share the exact same teacher if weekType overlapped (they are oppositeWt so they never overlap)
          if (feasible.ok) {
            host.altSubjectId = guest.subjectId || null
            host.altSubjectName = guest.subjectName || null
            host.altTeacherId = guest.teacherId || null
            host.altTeacherCode = guest.teacherCode || null
            host.altTeacherName = guest.teacherName || null
            if (feasible.room && !host.altRoomId) {
              host.altRoomId = feasible.room.id
              host.altRoomName = feasible.room.roomName
            }
            const idx = currentSlots.indexOf(guest)
            if (idx >= 0) currentSlots.splice(idx, 1)
            consumed.add(host)
            consumed.add(guest)
            break
          }
        }
      }
    }

    // Pass 3B: Upgrade straddling (T2-T3) double-blocks into clean (T1-T2) or (T3-T4) pairs
    const seenBlockIds = new Set<string>()
    for (const s of [...currentSlots]) {
      if (Date.now() >= polishDeadline) break
      if (!s.blockGroupId || s.isLocked || seenBlockIds.has(s.blockGroupId)) continue
      seenBlockIds.add(s.blockGroupId)

      const blockPair = currentSlots
        .filter((x) => x.classId === s.classId && x.blockGroupId === s.blockGroupId)
        .sort((a, b) => a.periodNumber - b.periodNumber)
      if (blockPair.length !== 2) continue
      if (blockPair[0].periodNumber !== 2 || blockPair[1].periodNumber !== 3) continue

      const extBlock = extractAtomicGroupAndUnit(blockPair[0], currentSlots)
      if (!extBlock) continue

      const day = blockPair[0].dayOfWeek as DayOfWeekCode
      const sess = blockPair[0].session as SessionCode
      const maxP = sess === "MORNING" ? morningCount : afternoonCount

      // Try sliding to (1,2) by moving single at p=1 -> p=3, or sliding to (3,4) by moving single at p=4 -> p=2
      const slideOptions: Array<{ singlePeriod: number; blockNewStart: number; singleNewPeriod: number }> = [
        { singlePeriod: 1, blockNewStart: 1, singleNewPeriod: 3 },
      ]
      if (maxP >= 4) {
        slideOptions.push({ singlePeriod: 4, blockNewStart: 3, singleNewPeriod: 2 })
      }

      for (const opt of slideOptions) {
        const adjSlot = currentSlots.find(
          (x) =>
            x.classId === s.classId &&
            x.dayOfWeek === day &&
            x.session === sess &&
            Number(x.periodNumber) === opt.singlePeriod &&
            !x.isLocked &&
            !x.blockGroupId &&
            !x.altSubjectId
        )
        const boardWithoutBlockAndAdj = currentSlots.filter(
          (x) => x !== blockPair[0] && x !== blockPair[1] && x !== adjSlot
        )

        const blockOk = checkBlockFeasibilityAt(
          extBlock.unit,
          day,
          sess,
          opt.blockNewStart,
          boardWithoutBlockAndAdj
        )
        if (!blockOk.ok) continue

        const newBlockSlots = instantiateUnitSlots(extBlock.unit, {
          dayOfWeek: day,
          session: sess,
          periodNumber: opt.blockNewStart,
          roomId: blockOk.room?.id || null,
          roomCode: blockOk.room?.roomCode || null,
          roomName: blockOk.room?.roomName || null,
        })
        const boardWithMovedBlock = [...boardWithoutBlockAndAdj, ...newBlockSlots]

        if (!adjSlot) {
          currentSlots.length = 0
          currentSlots.push(...boardWithMovedBlock)
          break
        }

        const extAdj = extractAtomicGroupAndUnit(adjSlot, currentSlots)
        if (!extAdj || extAdj.unit.blockSize !== 1) continue
        const adjOk = checkBlockFeasibilityAt(
          extAdj.unit,
          day,
          sess,
          opt.singleNewPeriod,
          boardWithMovedBlock
        )
        if (adjOk.ok) {
          const newAdjSlots = instantiateUnitSlots(extAdj.unit, {
            dayOfWeek: day,
            session: sess,
            periodNumber: opt.singleNewPeriod,
            roomId: adjOk.room?.id || null,
            roomCode: adjOk.room?.roomCode || null,
            roomName: adjOk.room?.roomName || null,
          })
          currentSlots.length = 0
          currentSlots.push(...boardWithMovedBlock, ...newAdjSlots)
          break
        }
      }
    }

    // Pass 3C: Tabu-guided multi-campus day consolidation for unlocked single slots
    const tabuKeys = new Set<string>()
    for (const s of [...currentSlots]) {
      if (Date.now() >= polishDeadline) break
      if (s.isLocked || s.blockGroupId || s.altSubjectId || !s.teacherId || !s.subjectId) continue
      const mcPriority = computeTeacherMultiCampusPriority(learnedMemory, s.teacherId)
      if (mcPriority <= 0) continue

      const slotKey = `${s.classId}::${s.dayOfWeek}::${s.session}::${s.periodNumber}`
      if (tabuKeys.has(slotKey)) continue

      const sCampus = resolveClassCampusId(s.classId, s.campusId)
      const sameDaySameCampusCount = currentSlots.filter(
        (x) =>
          x.teacherId === s.teacherId &&
          x.dayOfWeek === s.dayOfWeek &&
          resolveClassCampusId(x.classId, x.campusId) === sCampus
      ).length
      if (sameDaySameCampusCount > 1) continue

      const extS = extractAtomicGroupAndUnit(s, currentSlots)
      if (!extS || extS.unit.blockSize !== 1) continue

      const boardMinusS = currentSlots.filter((x) => x !== s)
      const curScore = scoreCandidateWithMemory({
        memory: learnedMemory,
        campusId: extS.unit.campusId,
        classId: extS.unit.classId,
        subjectId: extS.unit.subjectId,
        subjectCode: extS.unit.subjectCode,
        teacherId: extS.unit.teacherId,
        coTeacherId: extS.unit.coTeacherId,
        blockSize: 1,
        weekType: extS.unit.weekType,
        dayOfWeek: s.dayOfWeek as DayOfWeekCode,
        session: s.session as SessionCode,
        periodNumber: Number(s.periodNumber),
        currentSlots: boardMinusS,
        externalSlots: input.externalActiveSlots,
        preferMorningDefault: preferMorning,
      })

      const swapCandidates = currentSlots.filter(
        (o) =>
          o.classId === s.classId &&
          o.dayOfWeek !== s.dayOfWeek &&
          !o.isLocked &&
          !o.blockGroupId &&
          !o.altSubjectId &&
          o.subjectId !== s.subjectId
      )

      for (const o of swapCandidates) {
        const extO = extractAtomicGroupAndUnit(o, currentSlots)
        if (!extO || extO.unit.blockSize !== 1) continue
        const boardMinusBoth = currentSlots.filter((x) => x !== s && x !== o)

        const sAtO = checkBlockFeasibilityAt(
          extS.unit,
          o.dayOfWeek as DayOfWeekCode,
          o.session as SessionCode,
          Number(o.periodNumber),
          boardMinusBoth
        )
        if (!sAtO.ok) continue

        const placedSAtO = instantiateUnitSlots(extS.unit, {
          dayOfWeek: o.dayOfWeek as DayOfWeekCode,
          session: o.session as SessionCode,
          periodNumber: Number(o.periodNumber),
          roomId: sAtO.room?.id || null,
          roomCode: sAtO.room?.roomCode || null,
          roomName: sAtO.room?.roomName || null,
        })
        const boardWithSAtO = [...boardMinusBoth, ...placedSAtO]
        const oAtS = checkBlockFeasibilityAt(
          extO.unit,
          s.dayOfWeek as DayOfWeekCode,
          s.session as SessionCode,
          Number(s.periodNumber),
          boardWithSAtO
        )
        if (!oAtS.ok) continue

        const oldOScore = scoreCandidateWithMemory({
          memory: learnedMemory,
          campusId: extO.unit.campusId,
          classId: extO.unit.classId,
          subjectId: extO.unit.subjectId,
          subjectCode: extO.unit.subjectCode,
          teacherId: extO.unit.teacherId,
          coTeacherId: extO.unit.coTeacherId,
          blockSize: 1,
          weekType: extO.unit.weekType,
          dayOfWeek: o.dayOfWeek as DayOfWeekCode,
          session: o.session as SessionCode,
          periodNumber: Number(o.periodNumber),
          currentSlots: boardMinusBoth,
          externalSlots: input.externalActiveSlots,
          preferMorningDefault: preferMorning,
        })
        const newSScore = scoreCandidateWithMemory({
          memory: learnedMemory,
          campusId: extS.unit.campusId,
          classId: extS.unit.classId,
          subjectId: extS.unit.subjectId,
          subjectCode: extS.unit.subjectCode,
          teacherId: extS.unit.teacherId,
          coTeacherId: extS.unit.coTeacherId,
          blockSize: 1,
          weekType: extS.unit.weekType,
          dayOfWeek: o.dayOfWeek as DayOfWeekCode,
          session: o.session as SessionCode,
          periodNumber: Number(o.periodNumber),
          currentSlots: boardMinusBoth,
          externalSlots: input.externalActiveSlots,
          preferMorningDefault: preferMorning,
        })
        const newOScore = scoreCandidateWithMemory({
          memory: learnedMemory,
          campusId: extO.unit.campusId,
          classId: extO.unit.classId,
          subjectId: extO.unit.subjectId,
          subjectCode: extO.unit.subjectCode,
          teacherId: extO.unit.teacherId,
          coTeacherId: extO.unit.coTeacherId,
          blockSize: 1,
          weekType: extO.unit.weekType,
          dayOfWeek: s.dayOfWeek as DayOfWeekCode,
          session: s.session as SessionCode,
          periodNumber: Number(s.periodNumber),
          currentSlots: boardWithSAtO,
          externalSlots: input.externalActiveSlots,
          preferMorningDefault: preferMorning,
        })

        if (newSScore + newOScore >= curScore + oldOScore + 15) {
          const placedOAtS = instantiateUnitSlots(extO.unit, {
            dayOfWeek: s.dayOfWeek as DayOfWeekCode,
            session: s.session as SessionCode,
            periodNumber: Number(s.periodNumber),
            roomId: oAtS.room?.id || null,
            roomCode: oAtS.room?.roomCode || null,
            roomName: oAtS.room?.roomName || null,
          })
          currentSlots.length = 0
          currentSlots.push(...boardWithSAtO, ...placedOAtS)
          tabuKeys.add(`${o.classId}::${o.dayOfWeek}::${o.session}::${o.periodNumber}`)
          break
        }
      }
    }
  }

  // Initial Brelaz / Multi-Campus ordering
  const teacherRemainingLoad = new Map<string, number>()
  for (const u of unitsToPlace) {
    teacherRemainingLoad.set(u.teacherId, (teacherRemainingLoad.get(u.teacherId) || 0) + u.blockSize)
  }

  const remainingUnits = [...unitsToPlace].sort((a, b) => {
    const mcA = computeTeacherMultiCampusPriority(learnedMemory, a.teacherId)
    const mcB = computeTeacherMultiCampusPriority(learnedMemory, b.teacherId)
    if (mcA !== mcB) return mcB - mcA
    if (a.blockSize !== b.blockSize) return b.blockSize - a.blockSize
    return (teacherRemainingLoad.get(b.teacherId) || 0) - (teacherRemainingLoad.get(a.teacherId) || 0)
  })

  let timedOut = false
  let placedUnitPeriods = 0

  // Stage 1 + Stage 2 Main Solver Loop
  while (remainingUnits.length > 0) {
    if (Date.now() - startedAt >= timeLimitMs) {
      timedOut = true
      break
    }

    // Dynamic MRV + Brelaz Saturation Degree tie-breaking
    let bestIdx = 0
    let bestEval = listCandidatesForUnit(remainingUnits[0], placedSlots)

    const scanLimit = Math.min(remainingUnits.length, 60)
    for (let i = 1; i < scanLimit; i++) {
      const ev = listCandidatesForUnit(remainingUnits[i], placedSlots)
      if (ev.candidates.length < bestEval.candidates.length) {
        bestIdx = i
        bestEval = ev
        if (ev.candidates.length === 0) break
      } else if (ev.candidates.length === bestEval.candidates.length) {
        const uCur = remainingUnits[bestIdx]
        const uCand = remainingUnits[i]
        const mcCur = computeTeacherMultiCampusPriority(learnedMemory, uCur.teacherId)
        const mcCand = computeTeacherMultiCampusPriority(learnedMemory, uCand.teacherId)
        if (mcCand > mcCur || (mcCand === mcCur && uCand.blockSize > uCur.blockSize)) {
          bestIdx = i
          bestEval = ev
        }
      }
    }

    const [unit] = remainingUnits.splice(bestIdx, 1)

    // Smart half-week pairing: prefer learned alternating partners (e.g. TOA/NVA <-> GDCD, TOA <-> NVA, CLB <-> GCX)
    if (unit.blockSize === 1 && unit.weekType !== "ALL") {
      const normUnitCode = String(unit.subjectCode || "").trim().toUpperCase()
      const preferredPartners = learnedMemory.learnedAlternatingPartners.get(normUnitCode)
      const candidateHalfSlots = placedSlots
        .filter((s) => {
          if (s.classId !== unit.classId) return false
          const sWt = String(s.weekType || "ALL").toUpperCase()
          if (sWt !== "ODD" && sWt !== "EVEN") return false
          if (s.altSubjectId || s.altSubjectName) return false
          if (s.subjectId === unit.subjectId) return false
          return true
        })
        .sort((a, b) => {
          const aCode = String(a.subjectCode || "").trim().toUpperCase()
          const bCode = String(b.subjectCode || "").trim().toUpperCase()
          const aPref = preferredPartners?.has(aCode) ? 1 : 0
          const bPref = preferredPartners?.has(bCode) ? 1 : 0
          return bPref - aPref
        })

      let pairedOk = false
      for (const pairableSlot of candidateHalfSlots) {
        const oppositeWt: WeekTypeCode =
          String(pairableSlot.weekType).toUpperCase() === "ODD" ? "EVEN" : "ODD"
        const boardMinusPairable = placedSlots.filter((x) => x !== pairableSlot)
        const pairFeasible = checkSingleCellFeasibility(
          { ...unit, weekType: oppositeWt },
          pairableSlot.dayOfWeek as DayOfWeekCode,
          pairableSlot.session as SessionCode,
          Number(pairableSlot.periodNumber),
          boardMinusPairable,
          1,
          false
        )
        if (pairFeasible.ok) {
          pairableSlot.altSubjectId = unit.subjectId
          pairableSlot.altSubjectName = unit.subjectName
          pairableSlot.altTeacherId = unit.teacherId
          pairableSlot.altTeacherCode = unit.teacherCode
          pairableSlot.altTeacherName = unit.teacherName
          if (pairFeasible.room && !pairableSlot.altRoomId) {
            pairableSlot.altRoomId = pairFeasible.room.id
            pairableSlot.altRoomName = pairFeasible.room.roomName
          }
          placedUnitPeriods += 1
          teacherRemainingLoad.set(
            unit.teacherId,
            Math.max(0, (teacherRemainingLoad.get(unit.teacherId) || 0) - 1)
          )
          pairedOk = true
          break
        }
      }
      if (pairedOk) continue
    }

    // Direct MRV placement
    if (bestEval.candidates.length > 0) {
      const chosen = bestEval.candidates[0]
      placedSlots.push(...instantiateUnitSlots(unit, chosen))
      placedUnitPeriods += unit.blockSize * (unit.memberClasses?.length || 1)
      teacherRemainingLoad.set(
        unit.teacherId,
        Math.max(0, (teacherRemainingLoad.get(unit.teacherId) || 0) - unit.blockSize)
      )
      continue
    }

    // Stage 2: Kempe-Chain & Ejection-Chain Repair (supports BOTH blockSize=2 and blockSize=1!)
    if (!unit.memberClasses && tryKempeEjectionRepair(unit, placedSlots)) {
      placedUnitPeriods += unit.blockSize
      teacherRemainingLoad.set(
        unit.teacherId,
        Math.max(0, (teacherRemainingLoad.get(unit.teacherId) || 0) - unit.blockSize)
      )
      continue
    }

    // Graceful fallback: if a soft learned double-block could neither place directly nor relocate as a contiguous block, split into 2 single-period units
    if (unit.blockSize === 2 && !unit.isHardBlockRule) {
      remainingUnits.unshift(
        { ...unit, unitId: `${unit.unitId}_S1`, blockSize: 1 },
        { ...unit, unitId: `${unit.unitId}_S2`, blockSize: 1 }
      )
      continue
    }

    // Record accurate failure diagnostics
    const reasonMessages: Record<UnscheduledActivity["reasonCode"], string> = {
      MISSING_TEACHER_ASSIGNMENT: "Chưa có phân công giáo viên.",
      TEACHER_BUSY_OR_CONFLICT: `GV ${unit.teacherName} (${unit.teacherCode}) bị kẹt lịch dạy hoặc lịch báo bận ở tất cả các tiết trống còn lại của Lớp ${unit.className}.`,
      TRAVEL_TIME_CONFLICT: `GV ${unit.teacherName} (${unit.teacherCode}) không đủ thời gian di chuyển liên cơ sở cho các ô tiết còn trống của Lớp ${unit.className}.`,
      CLASS_FULL: `Lớp ${unit.className} không còn ô tiết trống trong khung cấu hình.`,
      NO_SUITABLE_ROOM: `Không còn phòng chức năng phù hợp còn trống cho môn ${unit.subjectName}.`,
      BLOCK_CONSTRAINT_UNSATISFIED: `Không tìm được 2 tiết liên tiếp cùng buổi còn trống đồng thời cho Lớp ${unit.className} và GV ${unit.teacherName}.`,
      DAILY_LIMIT_REACHED: `Các ngày còn tiết trống đều đã chạm giới hạn số tiết/ngày của môn ${unit.subjectName}.`,
      TIME_LIMIT_EXHAUSTED: "Hết thời gian tìm kiếm trước khi xếp hoạt động này.",
    }

    unscheduledActivities.push({
      classId: unit.classId,
      className: unit.memberClasses ? unit.memberClasses.map((m) => m.className).join(", ") : unit.className,
      subjectId: unit.subjectId,
      subjectName: unit.subjectName,
      teacherId: unit.teacherId,
      teacherCode: unit.teacherCode,
      teacherName: unit.teacherName,
      weekType: unit.weekType,
      missingPeriods: unit.weekType === "ALL" ? unit.blockSize : 0.5,
      reasonCode: bestEval.dominantFailureReason,
      reasonDetail: unit.memberClasses
        ? `Buổi dạy ghép "${unit.combinedGroupName || ""}": không còn ô tiết trống đồng thời cho mọi lớp trong nhóm và GV ${unit.teacherName}. ${reasonMessages[bestEval.dominantFailureReason]}`
        : reasonMessages[bestEval.dominantFailureReason],
    })
  }

  // Record remaining units if timed out
  if (timedOut && remainingUnits.length > 0) {
    for (const u of remainingUnits) {
      unscheduledActivities.push({
        classId: u.classId,
        className: u.className,
        subjectId: u.subjectId,
        subjectName: u.subjectName,
        teacherId: u.teacherId,
        teacherCode: u.teacherCode,
        teacherName: u.teacherName,
        weekType: u.weekType,
        missingPeriods: u.weekType === "ALL" ? u.blockSize : 0.5,
        reasonCode: "TIME_LIMIT_EXHAUSTED",
        reasonDetail: `Hết giới hạn thời gian tìm kiếm (${timeLimitMs} ms) trước khi duyệt tới hoạt động này.`,
      })
    }
  }

  // Stage 3: Iterated Local Search / Tabu Polish within remaining time budget
  if (!timedOut && placedSlots.length > 0) {
    polishScheduleWithTabuSearch(placedSlots)
  }

  const elapsedMs = Date.now() - startedAt

  // Recompute live quota completion counts from newly generated placedSlots so validationReport R05 reflects actual result
  const finalPlacedWeight = new Map<string, number>()
  const addFinalWeight = (
    classId: string,
    subId: string | null | undefined,
    subCodeOrName: string | null | undefined,
    w: number
  ) => {
    let targetSubId = subId || null
    const directQ = targetSubId ? quotaByClassSub.get(`${classId}::${targetSubId}`) : undefined
    if (!directQ || directQ.weeklyQuota <= 0) {
      const equivQ = (quotaByClass.get(classId) || []).find(
        (q) =>
          q.weeklyQuota > 0 &&
          areFixedSlotSubjectsEquivalent(
            subId,
            subCodeOrName,
            q.subjectId,
            q.subjectCode || q.subjectName
          )
      )
      if (equivQ) targetSubId = equivQ.subjectId
    }
    if (!targetSubId) return
    const k = `${classId}::${targetSubId}`
    finalPlacedWeight.set(k, (finalPlacedWeight.get(k) || 0) + w)
  }

  for (const s of placedSlots) {
    const wt = String(s.weekType || "ALL").toUpperCase()
    const isHalf = wt === "EVEN" || wt === "ODD"
    addFinalWeight(s.classId, s.subjectId, s.subjectCode || s.subjectName, isHalf ? 0.5 : 1)
    if (isHalf && (s.altSubjectId || s.altSubjectName)) {
      addFinalWeight(s.classId, s.altSubjectId, s.altSubjectName, 0.5)
    }
  }

  const postScheduleQuotaItems: QuotaReconcileItem[] = input.quotaItems.map((q) => {
    const schedEq =
      Math.round((finalPlacedWeight.get(`${q.classId}::${q.subjectId}`) || 0) * 100) / 100
    const diff = Math.round((q.weeklyQuota - schedEq) * 100) / 100
    const missing = diff > 0 ? diff : 0
    const over = diff < 0 ? Math.abs(diff) : 0
    const nextStatus: QuotaReconcileItem["status"] =
      q.status === "MISSING_TEACHER" || q.status === "NO_QUOTA_DEFINED"
        ? q.status
        : missing > 0
        ? "UNDER_SCHEDULED"
        : over > 0
        ? "OVER_SCHEDULED"
        : "OK"
    return {
      ...q,
      scheduledWeeklyEquivalent: schedEq,
      missingWeeklyPeriods: missing,
      overScheduledWeeklyPeriods: over,
      status: nextStatus,
    }
  })

  const validationReport = validateTimetable({
    slots: placedSlots,
    config: input.config,
    campusId: input.campusId,
    campusName: input.campusName,
    classes: input.classes,
    teachersById,
    quotaItems: postScheduleQuotaItems,
    rooms: input.rooms,
    busySlots: input.busySlots,
    travelRules: input.travelRules,
    externalActiveSlots: input.externalActiveSlots,
  })

  let outcome: AutoScheduleOutcome = "COMPLETED"
  if (timedOut) {
    outcome = "TIME_LIMIT_REACHED"
  } else if (unscheduledActivities.length > 0) {
    outcome = placedUnitPeriods > 0 ? "PARTIAL" : "UNFEASIBLE"
  }

  return {
    outcome,
    outcomeLabel: OUTCOME_LABELS[outcome],
    elapsedMs,
    generatedSlots: placedSlots,
    placedCount: placedUnitPeriods,
    requiredCount: requiredUnitCount,
    lockedPreservedCount,
    lockedConflictCount,
    unscheduledActivities,
    validationReport,
  }
}
