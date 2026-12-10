import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { prisma } from "@/lib/db"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import { canManageRewardBatch, resolveRewardAccessContext } from "@/lib/rewards/access"
import { findRewardBatchByIdOrCode } from "@/lib/rewards/snapshotService"

export const dynamic = "force-dynamic"

function normalizeCatCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_")
    .replace(/[^A-Z0-9_-]/g, "")
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    if (!canManageRewardBatch(ctx, batch)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    if (batch.status === "LOCKED") {
      return NextResponse.json(
        { error: "Đợt đã chốt. Vui lòng mở khóa để thêm hạng mục." },
        { status: 400 }
      )
    }

    const body = await req.json()
    const name = String(body?.name || "").trim()
    if (!name) {
      return NextResponse.json({ error: "Vui lòng nhập tên hạng mục." }, { status: 400 })
    }

    const countRows = (await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS cnt FROM "RewardCategory" WHERE batchId = ?`,
      batch.id
    )) as Array<{ cnt: number }>
    const nextOrder = Number(body?.sortOrder || Number(countRows[0]?.cnt || 0) + 1)
    const code =
      normalizeCatCode(body?.code || "") ||
      `HM_${nextOrder}_${crypto.randomBytes(2).toString("hex").toUpperCase()}`
    const presenterName = body?.presenterName ? String(body.presenterName).trim() : null
    const presenterTitle = body?.presenterTitle ? String(body.presenterTitle).trim() : null
    const description = body?.description ? String(body.description).trim() : null
    const catId = `rc_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
    const nowIso = new Date().toISOString()

    await prisma.$executeRawUnsafe(
      `INSERT INTO "RewardCategory" (id, batchId, code, name, sortOrder, presenterName, presenterTitle, description, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      catId,
      batch.id,
      code,
      name,
      nextOrder,
      presenterName,
      presenterTitle,
      description,
      nowIso,
      nowIso
    )

    return NextResponse.json({ id: catId, code, name, sortOrder: nextOrder }, { status: 201 })
  } catch (error) {
    console.error("[API] POST /api/admin/rewards/batches/[id]/categories error:", error)
    return NextResponse.json({ error: "Không thể thêm hạng mục." }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    if (!canManageRewardBatch(ctx, batch)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    if (batch.status === "LOCKED") {
      return NextResponse.json(
        { error: "Đợt đã chốt. Vui lòng mở khóa để chỉnh sửa hạng mục." },
        { status: 400 }
      )
    }

    const body = await req.json()
    const categoryId = String(body?.categoryId || "").trim()
    const name = String(body?.name || "").trim()
    if (!categoryId || !name) {
      return NextResponse.json({ error: "Thiếu mã hạng mục hoặc tên hạng mục." }, { status: 400 })
    }

    const sortOrder = Math.max(1, Number(body?.sortOrder || 1))
    const presenterName = body?.presenterName ? String(body.presenterName).trim() : null
    const presenterTitle = body?.presenterTitle ? String(body.presenterTitle).trim() : null
    const description = body?.description ? String(body.description).trim() : null
    const nowIso = new Date().toISOString()

    await prisma.$executeRawUnsafe(
      `UPDATE "RewardCategory"
       SET name = ?, sortOrder = ?, presenterName = ?, presenterTitle = ?, description = ?, updatedAt = ?
       WHERE id = ? AND batchId = ?`,
      name,
      sortOrder,
      presenterName,
      presenterTitle,
      description,
      nowIso,
      categoryId,
      batch.id
    )

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] PATCH /api/admin/rewards/batches/[id]/categories error:", error)
    return NextResponse.json({ error: "Không thể cập nhật hạng mục." }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    await ensureRewardsSchema()
    const { id } = await context.params
    const batch = await findRewardBatchByIdOrCode(id)
    if (!batch) return NextResponse.json({ error: "Không tìm thấy đợt khen thưởng." }, { status: 404 })
    if (!canManageRewardBatch(ctx, batch)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    if (batch.status === "LOCKED") {
      return NextResponse.json(
        { error: "Đợt đã chốt. Vui lòng mở khóa để xóa hạng mục." },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(req.url)
    const categoryId = searchParams.get("categoryId")?.trim() || ""
    if (!categoryId) {
      return NextResponse.json({ error: "Thiếu mã hạng mục cần xóa." }, { status: 400 })
    }

    await prisma.$executeRawUnsafe(
      `DELETE FROM "RewardCategory" WHERE id = ? AND batchId = ?`,
      categoryId,
      batch.id
    )
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] DELETE /api/admin/rewards/batches/[id]/categories error:", error)
    return NextResponse.json({ error: "Không thể xóa hạng mục." }, { status: 500 })
  }
}
