import { prisma } from "@/lib/db"
import { ensureRewardsSchema } from "./schemaInit"
import type {
  LockedRewardSnapshot,
  RewardScopeType,
  SnapshotCategory,
  SnapshotEntry,
} from "./types"

interface RawBatchRow {
  id: string
  batchCode: string
  name: string
  academicYearId: string
  academicYearName: string
  eventDate: string | Date | null
  scopeType: string
  campusId: string | null
  campusName: string | null
  description: string | null
  status: string
  lockedVersion: number
  lockedAt: string | Date | null
  lockedById: string | null
  lockedByName: string | null
}

function toIsoOrNull(val: string | Date | null | undefined): string | null {
  if (!val) return null
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString()
  const d = new Date(val)
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString()
}

/**
 * Loads a reward batch with academic year & campus metadata using raw SQL so it works seamlessly
 * across both local SQLite and Turso Cloud regardless of Prisma client generation timing.
 */
export async function findRewardBatchByIdOrCode(idOrCode: string): Promise<RawBatchRow | null> {
  await ensureRewardsSchema()
  const key = String(idOrCode || "").trim()
  if (!key) return null

  const rows = (await prisma.$queryRawUnsafe(
    `SELECT
      b.id,
      b.batchCode,
      b.name,
      b.academicYearId,
      COALESCE(ay.name, b.academicYearId) AS academicYearName,
      b.eventDate,
      b.scopeType,
      b.campusId,
      c.campusName AS campusName,
      b.description,
      b.status,
      b.lockedVersion,
      b.lockedAt,
      b.lockedById,
      b.lockedByName
    FROM "RewardBatch" b
    LEFT JOIN "AcademicYear" ay ON ay.id = b.academicYearId
    LEFT JOIN "Campus" c ON c.id = b.campusId
    WHERE b.id = ? OR b.batchCode = ?
    LIMIT 1`,
    key,
    key
  )) as RawBatchRow[]

  return rows[0] || null
}

/**
 * Builds an immutable LockedRewardSnapshot payload directly from current non-withdrawn batch rows.
 * Used both when locking a batch (to persist RewardBatchSnapshot) and as backward-compatible fallback
 * if a legacy locked batch has no RewardBatchSnapshot row.
 */
export async function buildSnapshotFromLiveBatch(
  batch: RawBatchRow,
  version: number,
  lockedByName: string,
  lockedAtIso: string
): Promise<LockedRewardSnapshot> {
  const categories = (await prisma.$queryRawUnsafe(
    `SELECT id, code, name, sortOrder, presenterName, presenterTitle, description
     FROM "RewardCategory"
     WHERE batchId = ?
     ORDER BY sortOrder ASC, name ASC`,
    batch.id
  )) as SnapshotCategory[]

  const rawEntries = (await prisma.$queryRawUnsafe(
    `SELECT
      e.id,
      e.categoryId,
      e.awardOrder,
      e.studentId,
      COALESCE(s.studentName, 'Chưa rõ họ tên') AS studentName,
      COALESCE(cl.className, 'Chưa phân lớp') AS className,
      COALESCE(s.campusId, b.campusId) AS campusId,
      COALESCE(sc.campusName, bc.campusName, 'Hệ thống Sky-Line') AS campusName,
      e.awardTitle,
      e.examName,
      e.examLevel,
      e.presenterName,
      e.presenterTitle
    FROM "RewardEntry" e
    INNER JOIN "RewardBatch" b ON b.id = e.batchId
    LEFT JOIN "Student" s ON s.id = e.studentId
    LEFT JOIN "Class" cl ON cl.id = s.classId
    LEFT JOIN "Campus" sc ON sc.id = s.campusId
    LEFT JOIN "Campus" bc ON bc.id = b.campusId
    WHERE e.batchId = ? AND (e.isWithdrawn = 0 OR e.isWithdrawn IS NULL)
    ORDER BY e.awardOrder ASC, e.createdAt ASC, e.id ASC`,
    batch.id
  )) as Array<{
    id: string
    categoryId: string
    awardOrder: number
    studentId: string
    studentName: string
    className: string
    campusId: string | null
    campusName: string
    awardTitle: string
    examName: string | null
    examLevel: string | null
    presenterName: string | null
    presenterTitle: string | null
  }>

  const entries: SnapshotEntry[] = rawEntries.map((r) => ({
    id: String(r.id),
    categoryId: String(r.categoryId),
    awardOrder: Number(r.awardOrder || 1),
    studentId: String(r.studentId),
    studentName: String(r.studentName || ""),
    className: String(r.className || ""),
    campusId: r.campusId ? String(r.campusId) : null,
    campusName: String(r.campusName || ""),
    awardTitle: String(r.awardTitle || ""),
    examName: r.examName ? String(r.examName) : null,
    examLevel: r.examLevel ? String(r.examLevel) : null,
    presenterName: r.presenterName ? String(r.presenterName) : null,
    presenterTitle: r.presenterTitle ? String(r.presenterTitle) : null,
  }))

  return {
    version,
    lockedAt: lockedAtIso,
    lockedByName,
    batch: {
      id: batch.id,
      batchCode: batch.batchCode,
      name: batch.name,
      academicYearId: batch.academicYearId,
      academicYearName: batch.academicYearName,
      eventDate: toIsoOrNull(batch.eventDate),
      scopeType: (batch.scopeType === "SYSTEM" ? "SYSTEM" : "CAMPUS") as RewardScopeType,
      campusId: batch.campusId || null,
      campusName: batch.campusName || null,
      description: batch.description || null,
      lockedVersion: version,
      lockedAt: lockedAtIso,
      lockedByName,
    },
    categories: categories.map((c) => ({
      id: String(c.id),
      code: String(c.code),
      name: String(c.name),
      sortOrder: Number(c.sortOrder || 1),
      presenterName: c.presenterName ? String(c.presenterName) : null,
      presenterTitle: c.presenterTitle ? String(c.presenterTitle) : null,
      description: c.description ? String(c.description) : null,
    })),
    entries,
  }
}

export type ActiveSnapshotResolution =
  | {
      ok: true
      batch: RawBatchRow
      snapshot: LockedRewardSnapshot
    }
  | {
      ok: false
      reason: "NOT_FOUND" | "NOT_LOCKED" | "EMPTY_SNAPSHOT"
      message: string
      batch?: RawBatchRow
    }

/**
 * Resolves the active locked snapshot for a reward batch.
 * - Rejects DRAFT or ARCHIVED batches with a clear reason.
 * - Reads the active RewardBatchSnapshot record (isActive = 1).
 * - Falls back to live locked rows for legacy locked batches without a snapshot row.
 */
export async function resolveActiveLockedSnapshot(
  idOrCode: string
): Promise<ActiveSnapshotResolution> {
  const batch = await findRewardBatchByIdOrCode(idOrCode)
  if (!batch) {
    return {
      ok: false,
      reason: "NOT_FOUND",
      message: "Không tìm thấy đợt khen thưởng yêu cầu.",
    }
  }

  if (batch.status !== "LOCKED" || Number(batch.lockedVersion || 0) <= 0) {
    return {
      ok: false,
      reason: "NOT_LOCKED",
      message:
        batch.status === "ARCHIVED"
          ? "Đợt khen thưởng đã lưu trữ và không còn hiệu lực trình chiếu."
          : "Đợt khen thưởng đang ở trạng thái nháp (chưa chốt danh sách). Vui lòng chốt danh sách trong phân hệ Quản lý khen thưởng trước khi trình chiếu hoặc xuất PowerPoint.",
      batch,
    }
  }

  const snapRows = (await prisma.$queryRawUnsafe(
    `SELECT id, version, lockedByName, lockedAt, payloadJson
     FROM "RewardBatchSnapshot"
     WHERE batchId = ? AND isActive = 1
     ORDER BY version DESC
     LIMIT 1`,
    batch.id
  )) as Array<{
    id: string
    version: number
    lockedByName: string
    lockedAt: string | Date
    payloadJson: string
  }>

  let snapshot: LockedRewardSnapshot | null = null
  if (snapRows[0]?.payloadJson) {
    try {
      const parsed = JSON.parse(snapRows[0].payloadJson) as LockedRewardSnapshot
      if (parsed && Array.isArray(parsed.entries) && Array.isArray(parsed.categories)) {
        snapshot = parsed
      }
    } catch {
      snapshot = null
    }
  }

  // Backward compatibility for legacy locked batches without a snapshot row
  if (!snapshot) {
    snapshot = await buildSnapshotFromLiveBatch(
      batch,
      Number(batch.lockedVersion || 1),
      batch.lockedByName || "Hệ thống SSM",
      toIsoOrNull(batch.lockedAt) || new Date().toISOString()
    )
  }

  if (!snapshot.entries || snapshot.entries.length === 0) {
    return {
      ok: false,
      reason: "EMPTY_SNAPSHOT",
      message:
        "Bản chốt của đợt khen thưởng hiện chưa có học sinh nào để vinh danh. Vui lòng cập nhật và chốt lại danh sách trong phân hệ Quản lý khen thưởng.",
      batch,
    }
  }

  return {
    ok: true,
    batch,
    snapshot,
  }
}
