import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { ensureTimetableSchema } from "./schemaInit"
import { parseCombinedGroupRow } from "./combinedGroups"
import type { CombinedGroupDef } from "./types"

/**
 * Truy cập bảng timetable_combined_groups (tạo bằng schemaInit, không có model Prisma,
 * nên dùng SQL có tham số thay vì Prisma client).
 */

type RawClient = {
  $queryRawUnsafe: <T = unknown>(sql: string, ...params: unknown[]) => Promise<T>
  $executeRawUnsafe: (sql: string, ...params: unknown[]) => Promise<number>
}
const db = prisma as unknown as RawClient

export interface CombinedGroupRecord extends CombinedGroupDef {
  academicYearId: string
  semester: number
  notes: string | null
  updatedAt: string | null
}

function toRecord(row: Record<string, unknown>): CombinedGroupRecord {
  return {
    ...parseCombinedGroupRow(row),
    academicYearId: String(row.academicYearId || ""),
    semester: Number(row.semester) || 1,
    notes: row.notes ? String(row.notes) : null,
    updatedAt: row.updatedAt ? String(row.updatedAt) : null,
  }
}

export async function listCombinedGroups(filter: {
  academicYearId: string
  semester: number
  scopeGroup?: string
  campusIds?: string[]
}): Promise<CombinedGroupRecord[]> {
  if (!filter.academicYearId) return []
  await ensureTimetableSchema()
  const where: string[] = [`"academicYearId" = ?`, `"semester" = ?`, `"status" = 'ACTIVE'`]
  const params: unknown[] = [filter.academicYearId, filter.semester]
  if (filter.scopeGroup) {
    where.push(`"scopeGroup" = ?`)
    params.push(filter.scopeGroup)
  }
  if (filter.campusIds && filter.campusIds.length > 0) {
    where.push(`"campusId" IN (${filter.campusIds.map(() => "?").join(",")})`)
    params.push(...filter.campusIds)
  }
  const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "timetable_combined_groups" WHERE ${where.join(" AND ")} ORDER BY "name" ASC`,
    ...params
  )
  return (rows || []).map(toRecord)
}

export async function getCombinedGroup(id: string): Promise<CombinedGroupRecord | null> {
  await ensureTimetableSchema()
  const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "timetable_combined_groups" WHERE "id" = ? LIMIT 1`,
    id
  )
  return rows && rows[0] ? toRecord(rows[0]) : null
}

export async function upsertCombinedGroup(input: {
  id?: string | null
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: string
  name: string
  subjectId: string
  teacherId: string
  classIds: string[]
  weeklyPeriods: number
  notes?: string | null
  actorId: string
}): Promise<string> {
  await ensureTimetableSchema()
  const classIdsJson = JSON.stringify(Array.from(new Set(input.classIds)))
  const now = new Date().toISOString()
  if (input.id) {
    await db.$executeRawUnsafe(
      `UPDATE "timetable_combined_groups" SET "name" = ?, "subjectId" = ?, "teacherId" = ?, "classIdsJson" = ?,
        "weeklyPeriods" = ?, "notes" = ?, "updatedAt" = ? WHERE "id" = ?`,
      input.name,
      input.subjectId,
      input.teacherId,
      classIdsJson,
      input.weeklyPeriods,
      input.notes || null,
      now,
      input.id
    )
    return input.id
  }
  const id = randomUUID()
  await db.$executeRawUnsafe(
    `INSERT INTO "timetable_combined_groups"
      ("id", "academicYearId", "semester", "campusId", "scopeGroup", "name", "subjectId", "teacherId",
       "classIdsJson", "weeklyPeriods", "status", "notes", "createdById", "createdAt", "updatedAt")
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)`,
    id,
    input.academicYearId,
    input.semester,
    input.campusId,
    input.scopeGroup,
    input.name,
    input.subjectId,
    input.teacherId,
    classIdsJson,
    input.weeklyPeriods,
    input.notes || null,
    input.actorId,
    now,
    now
  )
  return id
}

/** Xóa mềm: giữ lại bản ghi để truy vết. */
export async function archiveCombinedGroup(id: string): Promise<void> {
  await ensureTimetableSchema()
  await db.$executeRawUnsafe(
    `UPDATE "timetable_combined_groups" SET "status" = 'ARCHIVED', "updatedAt" = ? WHERE "id" = ?`,
    new Date().toISOString(),
    id
  )
}
