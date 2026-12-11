import { doWeekTypesOverlap, resolvePeriodWindow, type TravelRuleInput } from "./validator"
import type { CombinedGroupDef, PeriodTimeDef } from "./types"
import { buildCombinedGroupIndex, isCombinedLessonPair } from "./combinedGroups"

/**
 * Rà soát xung đột giáo viên trên TOÀN HỆ THỐNG (mọi cơ sở, mọi nhóm cấp) theo giờ thực tế:
 * - OVERLAP: một GV có hai tiết chồng giờ nhau (kể cả khác cơ sở, khác phiên bản).
 * - TRAVEL: hai tiết liền kề ở hai cơ sở khác nhau nhưng khoảng nghỉ ngắn hơn thời gian di chuyển.
 * Mỗi tiết được quy đổi ra phút theo khung giờ của đúng cơ sở + nhóm cấp chứa nó.
 */

export interface SystemConflictSlotInput {
  id: string
  versionId: string
  versionCode: string
  scopeGroup: string
  campusId: string
  classId: string
  className: string
  dayOfWeek: string
  session: string
  periodNumber: number
  weekType: string
  subjectId: string | null
  subjectName: string | null
  isLocked: boolean
  teacherId: string | null
  coTeacherId: string | null
  assistantTeacherId: string | null
  altTeacherId: string | null
  altSubjectName: string | null
}

export interface SystemConflictSide {
  slotId: string
  versionCode: string
  campusId: string
  campusName: string
  className: string
  subjectName: string
  session: string
  periodNumber: number
  startTime: string
  endTime: string
  isLocked: boolean
}

export interface SystemConflictRow {
  kind: "OVERLAP" | "TRAVEL"
  teacherId: string
  teacherName: string
  dayOfWeek: string
  a: SystemConflictSide
  b: SystemConflictSide
  crossCampus: boolean
  /** Cùng môn, cùng cơ sở, cùng ô tiết: có thể là dạy ghép nhóm có chủ đích (cần xác nhận). */
  possibleMergedLesson: boolean
  gapMinutes?: number
  requiredMinutes?: number
  /**
   * Lý do vi phạm di chuyển: DAY = cặp cơ sở bố trí theo ngày (không dạy hai cơ sở trong một ngày);
   * SESSION = bố trí theo buổi (không đổi cơ sở trong cùng buổi); GAP = thiếu phút di chuyển.
   */
  travelReason?: "DAY" | "SESSION" | "GAP"
}

export interface SystemConflictSummary {
  rows: SystemConflictRow[]
  overlapCount: number
  travelCount: number
  crossCampusCount: number
  possibleMergedCount: number
  lockedInvolvedCount: number
  teacherCount: number
  slotCount: number
  /** Số cặp tiết là buổi dạy ghép đã khai báo (không tính là xung đột). */
  declaredCombinedPairCount: number
}

const DEFAULT_TRAVEL_MINUTES = 40

function minutesToClock(m: number): string {
  const h = Math.floor(m / 60)
  const mm = m % 60
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
}

interface Occurrence {
  slot: SystemConflictSlotInput
  weekType: string
  subjectName: string
  start: number
  end: number
}

export function analyzeSystemTeacherConflicts(input: {
  slots: SystemConflictSlotInput[]
  periodTimesFor: (campusId: string, scopeGroup: string) => PeriodTimeDef[]
  travelRules?: TravelRuleInput[]
  campusNameById?: Record<string, string>
  teacherNameById?: Record<string, string>
  combinedGroups?: CombinedGroupDef[]
}): SystemConflictSummary {
  const combinedIndex = buildCombinedGroupIndex(input.combinedGroups)
  let declaredCombinedPairCount = 0
  const travelMap = new Map<string, TravelRuleInput>()
  for (const tr of input.travelRules || []) {
    travelMap.set(`${tr.fromCampusId}::${tr.toCampusId}`, tr)
  }
  // Cặp chưa khai báo: giống bộ xếp lịch và bộ kiểm tra (40 phút, không đổi cơ sở trong cùng buổi).
  const travelRuleFor = (from: string, to: string): TravelRuleInput =>
    travelMap.get(`${from}::${to}`) ??
    travelMap.get(`${to}::${from}`) ?? {
      fromCampusId: from,
      toCampusId: to,
      minTravelMinutes: DEFAULT_TRAVEL_MINUTES,
      allowSameSession: false,
      allowSameDay: true,
    }

  const byTeacherDay = new Map<string, Occurrence[]>()
  const push = (tid: string | null, occ: Occurrence) => {
    if (!tid) return
    const key = `${tid}::${occ.slot.dayOfWeek}`
    const list = byTeacherDay.get(key) || []
    // Cùng một tiết, GV vừa là GV chính vừa là đồng giảng: chỉ tính một lần.
    if (list.some((o) => o.slot.id === occ.slot.id && o.weekType === occ.weekType)) return
    list.push(occ)
    byTeacherDay.set(key, list)
  }

  for (const s of input.slots) {
    const win = resolvePeriodWindow(input.periodTimesFor(s.campusId, s.scopeGroup), s.session, s.periodNumber)
    const wt = String(s.weekType || "ALL").toUpperCase()
    const base: Omit<Occurrence, "weekType" | "subjectName"> = { slot: s, start: win.startMinutes, end: win.endMinutes }
    const subject = s.subjectName || ""
    for (const tid of [s.teacherId, s.coTeacherId, s.assistantTeacherId]) {
      push(tid, { ...base, weekType: wt, subjectName: subject })
    }
    if (s.altTeacherId) {
      const altWt = wt === "ODD" ? "EVEN" : wt === "EVEN" ? "ODD" : "ALL"
      push(s.altTeacherId, { ...base, weekType: altWt, subjectName: s.altSubjectName || subject })
    }
  }

  const side = (o: Occurrence): SystemConflictSide => ({
    slotId: o.slot.id,
    versionCode: o.slot.versionCode,
    campusId: o.slot.campusId,
    campusName: input.campusNameById?.[o.slot.campusId] || o.slot.campusId,
    className: o.slot.className,
    subjectName: o.subjectName,
    session: o.slot.session,
    periodNumber: o.slot.periodNumber,
    startTime: minutesToClock(o.start),
    endTime: minutesToClock(o.end),
    isLocked: o.slot.isLocked,
  })

  const rows: SystemConflictRow[] = []
  for (const [key, list] of byTeacherDay) {
    const teacherId = key.split("::")[0]
    const teacherName = input.teacherNameById?.[teacherId] || teacherId
    const sorted = [...list].sort((x, y) => x.start - y.start || x.end - y.end)

    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i]
        const b = sorted[j]
        if (b.start >= a.end + 240) break // quá xa nhau, không thể chồng giờ hay thiếu thời gian di chuyển
        if (a.slot.id === b.slot.id) continue
        if (!doWeekTypesOverlap(a.weekType, b.weekType)) continue
        const crossCampus = a.slot.campusId !== b.slot.campusId

        if (a.start < b.end && b.start < a.end) {
          if (
            !crossCampus &&
            isCombinedLessonPair(
              combinedIndex,
              teacherId,
              { ...a.slot, subjectId: a.slot.subjectId },
              { ...b.slot, subjectId: b.slot.subjectId }
            )
          ) {
            declaredCombinedPairCount++
            continue
          }
          rows.push({
            kind: "OVERLAP",
            teacherId,
            teacherName,
            dayOfWeek: a.slot.dayOfWeek,
            a: side(a),
            b: side(b),
            crossCampus,
            possibleMergedLesson:
              !crossCampus &&
              Boolean(a.slot.subjectId) &&
              a.slot.subjectId === b.slot.subjectId &&
              a.slot.session === b.slot.session &&
              a.slot.periodNumber === b.slot.periodNumber,
          })
          continue
        }

        if (crossCampus) {
          const gap = b.start - a.end
          const rule = travelRuleFor(a.slot.campusId, b.slot.campusId)
          const required = rule.minTravelMinutes
          // Chỉ xét cặp liền kề: giữa a và b không có tiết nào khác của GV.
          const hasBetween = sorted.some((o, k) => k > i && k < j && o.start >= a.end && o.end <= b.start)
          const travelReason: SystemConflictRow["travelReason"] = !rule.allowSameDay
            ? "DAY"
            : !rule.allowSameSession && a.slot.session === b.slot.session
            ? "SESSION"
            : gap < required
            ? "GAP"
            : undefined
          if (!hasBetween && gap >= 0 && travelReason) {
            rows.push({
              kind: "TRAVEL",
              teacherId,
              teacherName,
              dayOfWeek: a.slot.dayOfWeek,
              a: side(a),
              b: side(b),
              crossCampus: true,
              possibleMergedLesson: false,
              gapMinutes: gap,
              requiredMinutes: required,
              travelReason,
            })
          }
        }
      }
    }
  }

  const DAY_ORDER = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]
  rows.sort(
    (x, y) =>
      Number(x.possibleMergedLesson) - Number(y.possibleMergedLesson) ||
      Number(y.crossCampus) - Number(x.crossCampus) ||
      x.teacherName.localeCompare(y.teacherName, "vi") ||
      DAY_ORDER.indexOf(x.dayOfWeek) - DAY_ORDER.indexOf(y.dayOfWeek) ||
      x.a.startTime.localeCompare(y.a.startTime)
  )

  return {
    rows,
    overlapCount: rows.filter((r) => r.kind === "OVERLAP").length,
    travelCount: rows.filter((r) => r.kind === "TRAVEL").length,
    crossCampusCount: rows.filter((r) => r.crossCampus).length,
    possibleMergedCount: rows.filter((r) => r.possibleMergedLesson).length,
    lockedInvolvedCount: rows.filter((r) => r.a.isLocked || r.b.isLocked).length,
    teacherCount: new Set(rows.map((r) => r.teacherId)).size,
    slotCount: input.slots.length,
    declaredCombinedPairCount,
  }
}
