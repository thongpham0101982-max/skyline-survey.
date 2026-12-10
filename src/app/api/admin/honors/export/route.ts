import { NextRequest, NextResponse } from "next/server"
import { logActivity } from "@/lib/audit"
import { canAccessRewardBatch, resolveRewardAccessContext } from "@/lib/rewards/access"
import { resolveActiveLockedSnapshot } from "@/lib/rewards/snapshotService"
import { buildHonorDeck } from "@/lib/rewards/slideBuilder"
import { buildHonorPptxFileName, generateHonorPptxBuffer } from "@/lib/rewards/pptxExporter"
import type { HonorLayoutMode } from "@/lib/rewards/types"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    if (!ctx.canExportHonors) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền xuất PowerPoint vinh danh." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const batchIdOrCode = String(body?.batchId || body?.batchCode || "").trim()
    const expectedVersion = Number(body?.expectedVersion || 0)
    const layoutMode: HonorLayoutMode = body?.layoutMode === "group" ? "group" : "individual"
    const categoryId = body?.categoryId ? String(body.categoryId).trim() : null

    if (!batchIdOrCode) {
      return NextResponse.json({ error: "Thiếu mã đợt khen thưởng cần xuất." }, { status: 400 })
    }

    const resolved = await resolveActiveLockedSnapshot(batchIdOrCode)
    if (!resolved.ok) {
      if (resolved.reason === "NOT_FOUND") {
        return NextResponse.json({ error: resolved.message }, { status: 404 })
      }
      if (resolved.batch && !canAccessRewardBatch(ctx, resolved.batch)) {
        return NextResponse.json(
          { error: "Forbidden: Bạn không có quyền xuất đợt khen thưởng này." },
          { status: 403 }
        )
      }
      return NextResponse.json(
        { error: resolved.message, code: resolved.reason },
        { status: 422 }
      )
    }

    // Re-check campus/system scope on every export request
    if (!canAccessRewardBatch(ctx, resolved.batch)) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền xuất đợt khen thưởng thuộc phạm vi này." },
        { status: 403 }
      )
    }

    // Re-check locked version against preview version
    if (!expectedVersion || expectedVersion !== resolved.snapshot.version) {
      return NextResponse.json(
        {
          error: `Danh sách đợt khen thưởng đã được chốt lại phiên bản mới (v${resolved.snapshot.version}). Vui lòng tải phiên bản mới trước khi xuất PowerPoint.`,
          code: "VERSION_MISMATCH",
          expectedVersion,
          currentVersion: resolved.snapshot.version,
        },
        { status: 409 }
      )
    }

    const deck = buildHonorDeck(resolved.snapshot, { layoutMode, categoryId })
    if (deck.slides.length === 0) {
      return NextResponse.json(
        {
          error: "Phạm vi hạng mục đang chọn không có học sinh nào để xuất PowerPoint.",
          code: "EMPTY_CATEGORY",
        },
        { status: 422 }
      )
    }

    const pptxBuffer = await generateHonorPptxBuffer(deck)
    const fileName = buildHonorPptxFileName(deck.batchCode, deck.lockedVersion)
    const categoryScopeName = categoryId
      ? resolved.snapshot.categories.find((c) => c.id === categoryId)?.name || categoryId
      : "Tất cả hạng mục"

    // Write export audit log via SSM's standard AuditLog mechanism
    await logActivity(
      ctx.userId,
      ctx.userEmail,
      "HONORS_PPTX_EXPORT",
      "RewardBatch",
      resolved.batch.id,
      null,
      {
        exportedById: ctx.userId,
        exportedByEmail: ctx.userEmail,
        exportedByName: ctx.userName,
        exportedAt: new Date().toISOString(),
        batchCode: deck.batchCode,
        batchName: deck.batchName,
        lockedVersion: deck.lockedVersion,
        layoutMode,
        categoryId: categoryId || "ALL",
        categoryScope: categoryScopeName,
        totalSlides: deck.stats.totalSlides,
        uniqueStudents: deck.stats.uniqueStudents,
        totalAwards: deck.stats.totalAwards,
        fileName,
      }
    )

    return new NextResponse(new Uint8Array(pptxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Honors-Version": String(deck.lockedVersion),
        "X-Honors-FileName": fileName,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("[API] POST /api/admin/honors/export error:", error)
    return NextResponse.json(
      { error: "Đã xảy ra lỗi khi xuất tệp PowerPoint. Vui lòng thử lại." },
      { status: 500 }
    )
  }
}
