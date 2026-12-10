import { NextRequest, NextResponse } from "next/server"
import { canAccessRewardBatch, resolveRewardAccessContext } from "@/lib/rewards/access"
import { resolveActiveLockedSnapshot } from "@/lib/rewards/snapshotService"
import { buildHonorDeck } from "@/lib/rewards/slideBuilder"
import type { HonorLayoutMode } from "@/lib/rewards/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    if (!ctx.canReadHonors) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền xem bản xem trước vinh danh." },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)
    const batchIdOrCode =
      searchParams.get("batchId")?.trim() || searchParams.get("batchCode")?.trim() || ""
    const layoutRaw = searchParams.get("layout")?.trim().toLowerCase()
    const layoutMode: HonorLayoutMode = layoutRaw === "group" ? "group" : "individual"
    const categoryId = searchParams.get("categoryId")?.trim() || null

    if (!batchIdOrCode) {
      return NextResponse.json({ error: "Vui lòng chọn đợt khen thưởng." }, { status: 400 })
    }

    const resolved = await resolveActiveLockedSnapshot(batchIdOrCode)

    if (!resolved.ok) {
      if (resolved.reason === "NOT_FOUND") {
        return NextResponse.json({ error: resolved.message }, { status: 404 })
      }
      // Enforce campus permission even for non-locked/empty batches so no metadata leaks
      if (resolved.batch && !canAccessRewardBatch(ctx, resolved.batch)) {
        return NextResponse.json(
          { error: "Forbidden: Bạn không có quyền truy cập đợt khen thưởng này." },
          { status: 403 }
        )
      }

      return NextResponse.json({
        ready: false,
        reason: resolved.reason,
        message: resolved.message,
        batch: resolved.batch
          ? {
              id: resolved.batch.id,
              batchCode: resolved.batch.batchCode,
              name: resolved.batch.name,
              academicYearId: resolved.batch.academicYearId,
              academicYearName: resolved.batch.academicYearName,
              scopeType: resolved.batch.scopeType,
              campusId: resolved.batch.campusId,
              campusName: resolved.batch.campusName,
              status: resolved.batch.status,
              lockedVersion: Number(resolved.batch.lockedVersion || 0),
              lockedAt: resolved.batch.lockedAt,
              lockedByName: resolved.batch.lockedByName,
            }
          : null,
        categories: [],
        deck: null,
      })
    }

    if (!canAccessRewardBatch(ctx, resolved.batch)) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền truy cập đợt khen thưởng này." },
        { status: 403 }
      )
    }

    const deck = buildHonorDeck(resolved.snapshot, { layoutMode, categoryId })

    // Compute categories list with non-empty counts from the locked snapshot
    const categoryEntryCounts = new Map<string, number>()
    for (const e of resolved.snapshot.entries) {
      categoryEntryCounts.set(e.categoryId, (categoryEntryCounts.get(e.categoryId) || 0) + 1)
    }
    const categories = [...resolved.snapshot.categories]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "vi"))
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        sortOrder: c.sortOrder,
        entryCount: categoryEntryCounts.get(c.id) || 0,
      }))

    if (deck.slides.length === 0) {
      return NextResponse.json({
        ready: false,
        reason: "EMPTY_CATEGORY",
        message: "Hạng mục đang chọn hiện không có học sinh nào trong bản chốt.",
        batch: {
          id: resolved.batch.id,
          batchCode: resolved.batch.batchCode,
          name: resolved.batch.name,
          academicYearId: resolved.batch.academicYearId,
          academicYearName: resolved.batch.academicYearName,
          scopeType: resolved.batch.scopeType,
          campusId: resolved.batch.campusId,
          campusName: resolved.batch.campusName,
          status: resolved.batch.status,
          lockedVersion: resolved.snapshot.version,
          lockedAt: resolved.snapshot.lockedAt,
          lockedByName: resolved.snapshot.lockedByName,
        },
        categories,
        deck,
      })
    }

    return NextResponse.json({
      ready: true,
      batch: {
        id: resolved.batch.id,
        batchCode: resolved.batch.batchCode,
        name: resolved.batch.name,
        academicYearId: resolved.batch.academicYearId,
        academicYearName: resolved.batch.academicYearName,
        scopeType: resolved.batch.scopeType,
        campusId: resolved.batch.campusId,
        campusName: resolved.batch.campusName,
        status: resolved.batch.status,
        lockedVersion: resolved.snapshot.version,
        lockedAt: resolved.snapshot.lockedAt,
        lockedByName: resolved.snapshot.lockedByName,
      },
      categories,
      deck,
    })
  } catch (error) {
    console.error("[API] GET /api/admin/honors/preview error:", error)
    return NextResponse.json(
      { error: "Không thể tạo bản xem trước slide vinh danh." },
      { status: 500 }
    )
  }
}
