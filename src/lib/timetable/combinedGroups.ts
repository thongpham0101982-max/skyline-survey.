import type { CombinedGroupDef } from "./types"

/**
 * Lớp ghép / nhóm học: một GV dạy một môn cho nhiều lớp trong cùng một tiết
 * (ESL chia trình độ, câu lạc bộ, GDTC ghép lớp...). Mỗi lớp vẫn có một dòng tiết riêng;
 * hai tiết được coi là "cùng một buổi dạy ghép" khi cùng GV, cùng môn, cùng ô tiết và
 * cả hai lớp đều thuộc một nhóm đã khai báo với đúng GV và môn đó.
 */

export interface CombinedGroupIndex {
  groups: CombinedGroupDef[]
  /** Nhóm chứa cả hai lớp, đúng GV và môn; null nếu không có. */
  findGroup(teacherId: string, subjectId: string, classIdA: string, classIdB: string): CombinedGroupDef | null
  /** Nhóm (đúng GV và môn) có chứa lớp này. */
  groupsForClass(teacherId: string, subjectId: string, classId: string): CombinedGroupDef[]
}

export function buildCombinedGroupIndex(groups: CombinedGroupDef[] | null | undefined): CombinedGroupIndex {
  const list = (groups || []).filter(
    (g) => g && g.teacherId && g.subjectId && Array.isArray(g.classIds) && g.classIds.length >= 2
  )
  const byTeacherSubject = new Map<string, Array<{ group: CombinedGroupDef; classSet: Set<string> }>>()
  for (const g of list) {
    const key = `${g.teacherId}::${g.subjectId}`
    const arr = byTeacherSubject.get(key) || []
    arr.push({ group: g, classSet: new Set(g.classIds) })
    byTeacherSubject.set(key, arr)
  }
  return {
    groups: list,
    findGroup(teacherId, subjectId, classIdA, classIdB) {
      if (!teacherId || !subjectId || !classIdA || !classIdB || classIdA === classIdB) return null
      const arr = byTeacherSubject.get(`${teacherId}::${subjectId}`)
      if (!arr) return null
      const hit = arr.find((x) => x.classSet.has(classIdA) && x.classSet.has(classIdB))
      return hit ? hit.group : null
    },
    groupsForClass(teacherId, subjectId, classId) {
      const arr = byTeacherSubject.get(`${teacherId}::${subjectId}`)
      return arr ? arr.filter((x) => x.classSet.has(classId)).map((x) => x.group) : []
    },
  }
}

export interface CombinedPairSide {
  classId: string
  subjectId?: string | null
  dayOfWeek: string
  session: string
  periodNumber: number
}

/** Hai tiết của cùng một GV là một buổi dạy ghép hợp lệ (không tính là trùng lịch). */
export function isCombinedLessonPair(
  index: CombinedGroupIndex,
  teacherId: string,
  a: CombinedPairSide,
  b: CombinedPairSide
): boolean {
  if (index.groups.length === 0) return false
  if (!a.subjectId || a.subjectId !== b.subjectId) return false
  if (a.dayOfWeek !== b.dayOfWeek || a.session !== b.session || Number(a.periodNumber) !== Number(b.periodNumber)) {
    return false
  }
  return index.findGroup(teacherId, a.subjectId, a.classId, b.classId) !== null
}

export function parseCombinedGroupRow(row: Record<string, unknown>): CombinedGroupDef {
  let classIds: string[] = []
  try {
    const parsed = JSON.parse(String(row.classIdsJson || "[]"))
    if (Array.isArray(parsed)) classIds = parsed.map(String).filter(Boolean)
  } catch {
    classIds = []
  }
  return {
    id: String(row.id),
    name: String(row.name || ""),
    campusId: String(row.campusId || ""),
    scopeGroup: String(row.scopeGroup || ""),
    subjectId: String(row.subjectId || ""),
    teacherId: String(row.teacherId || ""),
    classIds,
    weeklyPeriods: Number(row.weeklyPeriods) || 0,
  }
}
