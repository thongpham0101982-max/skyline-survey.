import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { prisma } from "@/lib/db"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import { canManageRewardBatch, resolveRewardAccessContext } from "@/lib/rewards/access"
import { findRewardBatchByIdOrCode } from "@/lib/rewards/snapshotService"
import { resolveAchievementLevelLabel } from "@/lib/achievementFormatters"

export const dynamic = "force-dynamic"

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
        { error: "Đợt đã chốt. Vui lòng mở khóa trước khi thêm học sinh vào danh sách xét khen." },
        { status: 400 }
      )
    }

    const body = await req.json()
    const categoryId = String(body?.categoryId || "").trim()
    if (!categoryId) {
      return NextResponse.json({ error: "Vui lòng chọn hạng mục khen thưởng." }, { status: 400 })
    }

    const catCheck = (await prisma.$queryRawUnsafe(
      `SELECT id FROM "RewardCategory" WHERE id = ? AND batchId = ? LIMIT 1`,
      categoryId,
      batch.id
    )) as Array<{ id: string }>
    if (catCheck.length === 0) {
      return NextResponse.json({ error: "Hạng mục không thuộc đợt khen thưởng này." }, { status: 400 })
    }

    const nowIso = new Date().toISOString()

    // Mode 1: Import from existing SSM StudentAchievement records
    if (body?.mode === "import_achievements") {
      const studentAchievementIds: string[] = Array.isArray(body?.studentAchievementIds)
        ? body.studentAchievementIds.map((x: unknown) => String(x || "").trim()).filter(Boolean)
        : []
      if (studentAchievementIds.length === 0) {
        return NextResponse.json(
          { error: "Vui lòng chọn ít nhất một thành tích để kéo vào đợt khen thưởng." },
          { status: 400 }
        )
      }

      const records = await prisma.studentAchievement.findMany({
        where: { id: { in: studentAchievementIds } },
        include: {
          student: { select: { id: true, campusId: true } },
          achievement: {
            include: {
              exam: { include: { category: true, round: true } },
            },
          },
        },
      })

      const maxOrderRows = (await prisma.$queryRawUnsafe(
        `SELECT COALESCE(MAX(awardOrder), 0) AS maxOrder FROM "RewardEntry" WHERE batchId = ? AND categoryId = ?`,
        batch.id,
        categoryId
      )) as Array<{ maxOrder: number }>
      let nextOrder = Number(maxOrderRows[0]?.maxOrder || 0)
      let inserted = 0

      for (const rec of records) {
        if (batch.scopeType === "CAMPUS" && batch.campusId && rec.student.campusId !== batch.campusId) {
          continue
        }
        nextOrder += 1
        const entryId = `re_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
        const ach = rec.achievement
        const levelLabel = resolveAchievementLevelLabel(ach.level, ach.category)
        const awardTitle = ach.name?.trim() || levelLabel
        const examName = ach.exam?.name || null
        const examLevel = ach.exam?.round?.name || ach.exam?.category?.name || null

        await prisma.$executeRawUnsafe(
          `INSERT INTO "RewardEntry" (
            id, batchId, categoryId, studentId, awardOrder, awardTitle, examName, examLevel,
            achievementId, deliveryStatus, isWithdrawn, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?)`,
          entryId,
          batch.id,
          categoryId,
          rec.studentId,
          nextOrder,
          awardTitle,
          examName,
          examLevel,
          ach.id,
          nowIso,
          nowIso
        )
        inserted += 1
      }

      return NextResponse.json({ ok: true, inserted }, { status: 201 })
    }

    // Mode 1.5: Bulk add students from class roster with optional per-student end-of-year award title
    if (body?.mode === "bulk_students") {
      const items: Array<{ studentId: string; awardTitle?: string | null }> = Array.isArray(
        body?.items
      )
        ? body.items
        : []
      const defaultAwardTitle = String(body?.awardTitle || "").trim()
      const useSameOrder = Boolean(body?.sameAwardOrder)

      if (items.length === 0) {
        return NextResponse.json(
          { error: "Vui lòng chọn ít nhất một học sinh từ danh sách lớp." },
          { status: 400 }
        )
      }

      const studentIds = items.map((i) => String(i.studentId || "").trim()).filter(Boolean)
      const students = await prisma.student.findMany({
        where: { id: { in: studentIds } },
        select: { id: true, campusId: true },
      })
      const studentMap = new Map(students.map((s) => [s.id, s]))

      const maxOrderRows = (await prisma.$queryRawUnsafe(
        `SELECT COALESCE(MAX(awardOrder), 0) AS maxOrder FROM "RewardEntry" WHERE batchId = ? AND categoryId = ?`,
        batch.id,
        categoryId
      )) as Array<{ maxOrder: number }>
      const startOrder = Math.max(
        1,
        Number(body?.awardOrder || Number(maxOrderRows[0]?.maxOrder || 0) + 1)
      )

      const examName = body?.examName ? String(body.examName).trim() : null
      const examLevel = body?.examLevel ? String(body.examLevel).trim() : null
      const certificateNo = body?.certificateNo ? String(body.certificateNo).trim() : null
      const rewardItem = body?.rewardItem ? String(body.rewardItem).trim() : null
      const presenterName = body?.presenterName ? String(body.presenterName).trim() : null
      const presenterTitle = body?.presenterTitle ? String(body.presenterTitle).trim() : null
      const note = body?.note ? String(body.note).trim() : null

      let inserted = 0
      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx]
        const stu = studentMap.get(String(item.studentId || "").trim())
        if (!stu) continue
        if (batch.scopeType === "CAMPUS" && batch.campusId && stu.campusId !== batch.campusId) {
          continue
        }
        const resolvedTitle = String(item.awardTitle || defaultAwardTitle || "").trim()
        if (!resolvedTitle) continue

        const orderVal = useSameOrder ? startOrder : startOrder + inserted
        const entryId = `re_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
        await prisma.$executeRawUnsafe(
          `INSERT INTO "RewardEntry" (
            id, batchId, categoryId, studentId, awardOrder, awardTitle, examName, examLevel,
            certificateNo, rewardItem, presenterName, presenterTitle, deliveryStatus, note, isWithdrawn, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, 0, ?, ?)`,
          entryId,
          batch.id,
          categoryId,
          stu.id,
          orderVal,
          resolvedTitle,
          examName,
          examLevel,
          certificateNo,
          rewardItem,
          presenterName,
          presenterTitle,
          note,
          nowIso,
          nowIso
        )
        inserted += 1
      }

      if (inserted === 0) {
        return NextResponse.json(
          { error: "Chưa thêm được học sinh nào. Vui lòng nhập giải thưởng / danh hiệu mặc định." },
          { status: 400 }
        )
      }

      return NextResponse.json({ ok: true, inserted }, { status: 201 })
    }

    // Mode 2: Manual entry
    const studentId = String(body?.studentId || "").trim()
    const awardTitle = String(body?.awardTitle || "").trim()
    if (!studentId || !awardTitle) {
      return NextResponse.json(
        { error: "Vui lòng chọn học sinh và nhập giải thưởng / danh hiệu." },
        { status: 400 }
      )
    }

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, campusId: true },
    })
    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy học sinh trong hệ thống SSM." }, { status: 404 })
    }
    if (batch.scopeType === "CAMPUS" && batch.campusId && student.campusId !== batch.campusId) {
      return NextResponse.json(
        { error: "Học sinh không thuộc cơ sở của đợt khen thưởng này." },
        { status: 400 }
      )
    }

    const maxOrderRows = (await prisma.$queryRawUnsafe(
      `SELECT COALESCE(MAX(awardOrder), 0) AS maxOrder FROM "RewardEntry" WHERE batchId = ? AND categoryId = ?`,
      batch.id,
      categoryId
    )) as Array<{ maxOrder: number }>
    const awardOrder = Math.max(
      1,
      Number(body?.awardOrder || Number(maxOrderRows[0]?.maxOrder || 0) + 1)
    )

    const entryId = `re_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
    await prisma.$executeRawUnsafe(
      `INSERT INTO "RewardEntry" (
        id, batchId, categoryId, studentId, awardOrder, awardTitle, examName, examLevel,
        certificateNo, rewardItem, presenterName, presenterTitle, deliveryStatus, note, isWithdrawn, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      entryId,
      batch.id,
      categoryId,
      studentId,
      awardOrder,
      awardTitle,
      body?.examName ? String(body.examName).trim() : null,
      body?.examLevel ? String(body.examLevel).trim() : null,
      body?.certificateNo ? String(body.certificateNo).trim() : null,
      body?.rewardItem ? String(body.rewardItem).trim() : null,
      body?.presenterName ? String(body.presenterName).trim() : null,
      body?.presenterTitle ? String(body.presenterTitle).trim() : null,
      ["PENDING", "AWARDED", "ABSENT"].includes(String(body?.deliveryStatus || ""))
        ? String(body.deliveryStatus)
        : "PENDING",
      body?.note ? String(body.note).trim() : null,
      nowIso,
      nowIso
    )

    return NextResponse.json({ id: entryId, awardOrder }, { status: 201 })
  } catch (error) {
    console.error("[API] POST /api/admin/rewards/batches/[id]/entries error:", error)
    return NextResponse.json({ error: "Không thể thêm học sinh vào đợt khen thưởng." }, { status: 500 })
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

    const body = await req.json()
    const entryId = String(body?.entryId || "").trim()
    if (!entryId) {
      return NextResponse.json({ error: "Thiếu mã lượt khen cần cập nhật." }, { status: 400 })
    }

    const existingRows = (await prisma.$queryRawUnsafe(
      `SELECT * FROM "RewardEntry" WHERE id = ? AND batchId = ? LIMIT 1`,
      entryId,
      batch.id
    )) as Array<Record<string, unknown>>
    const existing = existingRows[0]
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy lượt khen." }, { status: 404 })
    }

    const nowIso = new Date().toISOString()

    // While LOCKED, only delivery tracking (kết quả trao, số giấy khen, phần thưởng, ghi chú) can be updated
    if (batch.status === "LOCKED") {
      const hasRestrictedChange =
        body?.awardTitle !== undefined ||
        body?.examName !== undefined ||
        body?.examLevel !== undefined ||
        body?.awardOrder !== undefined ||
        body?.categoryId !== undefined ||
        body?.isWithdrawn !== undefined

      if (hasRestrictedChange) {
        return NextResponse.json(
          {
            error:
              "Đợt đã chốt. Vui lòng mở khóa đợt để chỉnh sửa thành tích, thứ tự trao hoặc rút học sinh.",
          },
          { status: 400 }
        )
      }

      const deliveryStatus = ["PENDING", "AWARDED", "ABSENT"].includes(String(body?.deliveryStatus || ""))
        ? String(body.deliveryStatus)
        : String(existing.deliveryStatus || "PENDING")
      const certificateNo =
        body?.certificateNo !== undefined
          ? body.certificateNo
            ? String(body.certificateNo).trim()
            : null
          : existing.certificateNo
      const rewardItem =
        body?.rewardItem !== undefined
          ? body.rewardItem
            ? String(body.rewardItem).trim()
            : null
          : existing.rewardItem
      const note =
        body?.note !== undefined
          ? body.note
            ? String(body.note).trim()
            : null
          : existing.note

      await prisma.$executeRawUnsafe(
        `UPDATE "RewardEntry"
         SET deliveryStatus = ?, certificateNo = ?, rewardItem = ?, note = ?, updatedAt = ?
         WHERE id = ? AND batchId = ?`,
        deliveryStatus,
        certificateNo,
        rewardItem,
        note,
        nowIso,
        entryId,
        batch.id
      )

      return NextResponse.json({ ok: true })
    }

    // In DRAFT mode: full editing allowed
    const categoryId = body?.categoryId ? String(body.categoryId).trim() : String(existing.categoryId)
    if (body?.categoryId && categoryId !== String(existing.categoryId)) {
      const validCats = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id FROM "RewardCategory" WHERE id = ? AND batchId = ? LIMIT 1`,
        categoryId,
        batch.id
      )
      if (!validCats[0]) {
        return NextResponse.json({ error: "Hạng mục khen thưởng không thuộc đợt này." }, { status: 400 })
      }
    }
    const awardOrder = Math.max(1, Number(body?.awardOrder ?? existing.awardOrder ?? 1))
    const awardTitle =
      body?.awardTitle !== undefined ? String(body.awardTitle).trim() : String(existing.awardTitle)
    if (!awardTitle) {
      return NextResponse.json({ error: "Nội dung giải thưởng / danh hiệu không được trống." }, { status: 400 })
    }

    const examName =
      body?.examName !== undefined
        ? body.examName
          ? String(body.examName).trim()
          : null
        : existing.examName
    const examLevel =
      body?.examLevel !== undefined
        ? body.examLevel
          ? String(body.examLevel).trim()
          : null
        : existing.examLevel
    const certificateNo =
      body?.certificateNo !== undefined
        ? body.certificateNo
          ? String(body.certificateNo).trim()
          : null
        : existing.certificateNo
    const rewardItem =
      body?.rewardItem !== undefined
        ? body.rewardItem
          ? String(body.rewardItem).trim()
          : null
        : existing.rewardItem
    const presenterName =
      body?.presenterName !== undefined
        ? body.presenterName
          ? String(body.presenterName).trim()
          : null
        : existing.presenterName
    const presenterTitle =
      body?.presenterTitle !== undefined
        ? body.presenterTitle
          ? String(body.presenterTitle).trim()
          : null
        : existing.presenterTitle
    const deliveryStatus = ["PENDING", "AWARDED", "ABSENT"].includes(String(body?.deliveryStatus || ""))
      ? String(body.deliveryStatus)
      : String(existing.deliveryStatus || "PENDING")
    const note =
      body?.note !== undefined
        ? body.note
          ? String(body.note).trim()
          : null
        : existing.note
    const isWithdrawn =
      body?.isWithdrawn !== undefined ? (body.isWithdrawn ? 1 : 0) : existing.isWithdrawn ? 1 : 0

    await prisma.$executeRawUnsafe(
      `UPDATE "RewardEntry"
       SET categoryId = ?, awardOrder = ?, awardTitle = ?, examName = ?, examLevel = ?,
           certificateNo = ?, rewardItem = ?, presenterName = ?, presenterTitle = ?,
           deliveryStatus = ?, note = ?, isWithdrawn = ?, updatedAt = ?
       WHERE id = ? AND batchId = ?`,
      categoryId,
      awardOrder,
      awardTitle,
      examName,
      examLevel,
      certificateNo,
      rewardItem,
      presenterName,
      presenterTitle,
      deliveryStatus,
      note,
      isWithdrawn,
      nowIso,
      entryId,
      batch.id
    )

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] PATCH /api/admin/rewards/batches/[id]/entries error:", error)
    return NextResponse.json({ error: "Không thể cập nhật lượt khen thưởng." }, { status: 500 })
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
        { error: "Đợt đã chốt. Vui lòng mở khóa trước khi xóa lượt khen." },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(req.url)
    const entryId = searchParams.get("entryId")?.trim() || ""
    if (!entryId) {
      return NextResponse.json({ error: "Thiếu mã lượt khen cần xóa." }, { status: 400 })
    }

    await prisma.$executeRawUnsafe(
      `DELETE FROM "RewardEntry" WHERE id = ? AND batchId = ?`,
      entryId,
      batch.id
    )

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[API] DELETE /api/admin/rewards/batches/[id]/entries error:", error)
    return NextResponse.json({ error: "Không thể xóa lượt khen." }, { status: 500 })
  }
}
