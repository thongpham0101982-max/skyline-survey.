import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { logActivity } from "@/lib/audit"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import {
  canAccessRewardBatch,
  canManageRewardBatch,
  resolveRewardAccessContext,
} from "@/lib/rewards/access"
import { findRewardBatchByIdOrCode } from "@/lib/rewards/snapshotService"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) {
      return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    }

    if (!canAccessRewardBatch(ctx, batch)) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền xem đợt khen thưởng này." },
        { status: 403 }
      )
    }

    const [categories, entries, snapshots] = await Promise.all([
      prisma.$queryRawUnsafe(
        `SELECT id, batchId, code, name, sortOrder, presenterName, presenterTitle, description, createdAt, updatedAt
         FROM "RewardCategory"
         WHERE batchId = ?
         ORDER BY sortOrder ASC, name ASC`,
        batch.id
      ) as Promise<Array<Record<string, unknown>>>,
      prisma.$queryRawUnsafe(
        `SELECT
          e.id,
          e.batchId,
          e.categoryId,
          e.studentId,
          COALESCE(s.studentCode, '') AS studentCode,
          COALESCE(s.studentName, 'Chưa rõ họ tên') AS studentName,
          COALESCE(cl.className, 'Chưa phân lớp') AS className,
          COALESCE(sc.campusName, bc.campusName, '') AS campusName,
          e.awardOrder,
          e.awardTitle,
          e.examName,
          e.examLevel,
          e.achievementId,
          e.certificateNo,
          e.rewardItem,
          e.presenterName,
          e.presenterTitle,
          e.deliveryStatus,
          e.note,
          e.isWithdrawn,
          e.createdAt,
          e.updatedAt
        FROM "RewardEntry" e
        INNER JOIN "RewardBatch" b ON b.id = e.batchId
        LEFT JOIN "Student" s ON s.id = e.studentId
        LEFT JOIN "Class" cl ON cl.id = s.classId
        LEFT JOIN "Campus" sc ON sc.id = s.campusId
        LEFT JOIN "Campus" bc ON bc.id = b.campusId
        WHERE e.batchId = ?
        ORDER BY e.awardOrder ASC, e.createdAt ASC`,
        batch.id
      ) as Promise<Array<Record<string, unknown>>>,
      prisma.$queryRawUnsafe(
        `SELECT id, version, isActive, lockedById, lockedByName, lockedAt, note
         FROM "RewardBatchSnapshot"
         WHERE batchId = ?
         ORDER BY version DESC`,
        batch.id
      ) as Promise<Array<Record<string, unknown>>>,
    ])

    return NextResponse.json({
      batch,
      categories: categories.map((c) => ({
        ...c,
        sortOrder: Number(c.sortOrder || 1),
      })),
      entries: entries.map((e) => ({
        ...e,
        awardOrder: Number(e.awardOrder || 1),
        isWithdrawn: Boolean(e.isWithdrawn),
      })),
      snapshots: snapshots.map((s) => ({
        ...s,
        version: Number(s.version || 1),
        isActive: Boolean(s.isActive),
      })),
      permissions: {
        canManage: canManageRewardBatch(ctx, batch),
        canAccessSystemScope: ctx.canAccessSystemScope,
      },
    })
  } catch (error) {
    console.error("[API] GET /api/admin/rewards/batches/[id] error:", error)
    return NextResponse.json(
      { error: "Không thể tải chi tiết đợt khen thưởng." },
      { status: 500 }
    )
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) {
      return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    }
    if (!canManageRewardBatch(ctx, batch)) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền chỉnh sửa đợt khen thưởng này." },
        { status: 403 }
      )
    }

    const body = await req.json()

    if (batch.status === "LOCKED") {
      return NextResponse.json(
        { error: "Đợt khen thưởng đang khóa (Đã chốt). Vui lòng mở khóa trước khi chỉnh sửa hoặc lưu trữ đợt." },
        { status: 400 }
      )
    }

    if (body?.status === "ARCHIVED") {
      const nowIso = new Date().toISOString()
      await prisma.$executeRawUnsafe(
        `UPDATE "RewardBatch" SET status = 'ARCHIVED', updatedById = ?, updatedByName = ?, updatedAt = ? WHERE id = ?`,
        ctx.userId,
        ctx.userName,
        nowIso,
        batch.id
      )
      await logActivity(ctx.userId, ctx.userEmail, "REWARD_BATCH_ARCHIVED", "RewardBatch", batch.id, { status: batch.status }, { status: "ARCHIVED" })
      return NextResponse.json({ ok: true, status: "ARCHIVED" })
    }

    const name = body?.name !== undefined ? String(body.name).trim() : batch.name
    const description =
      body?.description !== undefined
        ? body.description
          ? String(body.description).trim()
          : null
        : batch.description
    const eventDate =
      body?.eventDate !== undefined
        ? body.eventDate && !Number.isNaN(new Date(body.eventDate).getTime())
          ? new Date(body.eventDate).toISOString()
          : null
        : batch.eventDate
          ? String(batch.eventDate)
          : null

    if (!name || name.length < 3) {
      return NextResponse.json({ error: "Tên đợt khen thưởng tối thiểu 3 ký tự." }, { status: 400 })
    }

    const nowIso = new Date().toISOString()
    await prisma.$executeRawUnsafe(
      `UPDATE "RewardBatch"
       SET name = ?, eventDate = ?, description = ?, updatedById = ?, updatedByName = ?, updatedAt = ?
       WHERE id = ?`,
      name,
      eventDate,
      description,
      ctx.userId,
      ctx.userName,
      nowIso,
      batch.id
    )

    await logActivity(ctx.userId, ctx.userEmail, "REWARD_BATCH_UPDATED", "RewardBatch", batch.id, { name: batch.name }, { name, eventDate, description })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] PATCH /api/admin/rewards/batches/[id] error:", error)
    return NextResponse.json({ error: "Không thể cập nhật đợt khen thưởng." }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) {
      return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    }
    if (!canManageRewardBatch(ctx, batch)) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền xóa đợt khen thưởng này." },
        { status: 403 }
      )
    }
    if (batch.status === "LOCKED") {
      return NextResponse.json(
        { error: "Không thể xóa đợt khen thưởng đã chốt. Vui lòng mở khóa trước." },
        { status: 400 }
      )
    }

    await prisma.$executeRawUnsafe(`DELETE FROM "RewardBatch" WHERE id = ?`, batch.id)
    await logActivity(ctx.userId, ctx.userEmail, "REWARD_BATCH_DELETED", "RewardBatch", batch.id, { batchCode: batch.batchCode, name: batch.name }, null)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] DELETE /api/admin/rewards/batches/[id] error:", error)
    return NextResponse.json({ error: "Không thể xóa đợt khen thưởng." }, { status: 500 })
  }
}
