import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { prisma } from "@/lib/db"
import { logActivity } from "@/lib/audit"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import {
  canManageRewardBatch,
  resolveRewardAccessContext,
} from "@/lib/rewards/access"
import {
  buildSnapshotFromLiveBatch,
  findRewardBatchByIdOrCode,
} from "@/lib/rewards/snapshotService"

export const dynamic = "force-dynamic"

export async function POST(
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
        { error: "Forbidden: Bạn không có quyền chốt/mở khóa đợt khen thưởng này." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const action = String(body?.action || "LOCK").toUpperCase()
    const note = body?.note ? String(body.note).trim() : null
    const nowIso = new Date().toISOString()

    if (action === "UNLOCK") {
      await prisma.$executeRawUnsafe(
        `UPDATE "RewardBatch"
         SET status = 'DRAFT', updatedById = ?, updatedByName = ?, updatedAt = ?
         WHERE id = ?`,
        ctx.userId,
        ctx.userName,
        nowIso,
        batch.id
      )

      await logActivity(
        ctx.userId,
        ctx.userEmail,
        "REWARD_BATCH_UNLOCKED",
        "RewardBatch",
        batch.id,
        { status: batch.status, lockedVersion: batch.lockedVersion },
        { status: "DRAFT", note }
      )

      return NextResponse.json({
        ok: true,
        status: "DRAFT",
        lockedVersion: Number(batch.lockedVersion || 0),
      })
    }

    // LOCK action: create next immutable snapshot version
    const nextVersion = Number(batch.lockedVersion || 0) + 1
    const snapshot = await buildSnapshotFromLiveBatch(batch, nextVersion, ctx.userName, nowIso)

    if (!snapshot.entries || snapshot.entries.length === 0) {
      return NextResponse.json(
        {
          error:
            "Không thể chốt danh sách rỗng. Vui lòng thêm ít nhất một học sinh (chưa rút) trước khi chốt đợt.",
        },
        { status: 400 }
      )
    }

    const snapId = `rbs_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
    const prevVersion = Number(batch.lockedVersion || 0)
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `UPDATE "RewardBatchSnapshot" SET isActive = 0 WHERE batchId = ?`,
        batch.id
      )
      await tx.$executeRawUnsafe(
        `INSERT INTO "RewardBatchSnapshot" (id, batchId, version, isActive, lockedById, lockedByName, lockedAt, note, payloadJson)
         VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`,
        snapId,
        batch.id,
        nextVersion,
        ctx.userId,
        ctx.userName,
        nowIso,
        note,
        JSON.stringify(snapshot)
      )
      await tx.$executeRawUnsafe(
        `UPDATE "RewardBatch"
         SET status = 'LOCKED', lockedVersion = ?, lockedAt = ?, lockedById = ?, lockedByName = ?, updatedById = ?, updatedByName = ?, updatedAt = ?
         WHERE id = ? AND COALESCE(lockedVersion, 0) = ?`,
        nextVersion,
        nowIso,
        ctx.userId,
        ctx.userName,
        ctx.userId,
        ctx.userName,
        nowIso,
        batch.id,
        prevVersion
      )
    })

    await logActivity(
      ctx.userId,
      ctx.userEmail,
      "REWARD_BATCH_LOCKED",
      "RewardBatch",
      batch.id,
      { status: batch.status, lockedVersion: batch.lockedVersion },
      {
        status: "LOCKED",
        lockedVersion: nextVersion,
        entriesCount: snapshot.entries.length,
        categoriesCount: snapshot.categories.length,
        note,
      }
    )

    return NextResponse.json({
      ok: true,
      status: "LOCKED",
      lockedVersion: nextVersion,
      lockedAt: nowIso,
      entriesCount: snapshot.entries.length,
    })
  } catch (error) {
    console.error("[API] POST /api/admin/rewards/batches/[id]/lock error:", error)
    return NextResponse.json(
      { error: "Không thể cập nhật trạng thái chốt của đợt khen thưởng." },
      { status: 500 }
    )
  }
}
