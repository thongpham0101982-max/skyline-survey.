import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { prisma } from "@/lib/db"
import { logActivity } from "@/lib/audit"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import {
  canManageRewardBatch,
  resolveRewardAccessContext,
} from "@/lib/rewards/access"

export const dynamic = "force-dynamic"

function normalizeBatchCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "")
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    if (!ctx.canReadRewards && !ctx.canReadHonors) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền truy cập phân hệ Quản lý khen thưởng" },
        { status: 403 }
      )
    }

    await ensureRewardsSchema()

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId")?.trim() || ""
    const campusId = searchParams.get("campusId")?.trim() || ""
    const status = searchParams.get("status")?.trim().toUpperCase() || ""
    const search = searchParams.get("search")?.trim().toLowerCase() || ""

    const [academicYears, allCampuses] = await Promise.all([
      prisma.academicYear.findMany({
        orderBy: { startDate: "desc" },
        select: { id: true, name: true, status: true },
      }),
      prisma.campus.findMany({
        orderBy: { campusName: "asc" },
        select: { id: true, campusCode: true, campusName: true, status: true },
      }),
    ])

    const visibleCampuses = ctx.canAccessSystemScope
      ? allCampuses
      : allCampuses.filter((c) => ctx.allowedCampusIds.includes(c.id))

    const whereClauses: string[] = ["1=1"]
    const params: unknown[] = []

    if (!ctx.canAccessSystemScope) {
      if (ctx.allowedCampusIds.length === 0) {
        return NextResponse.json({
          batches: [],
          academicYears,
          campuses: [],
          permissions: {
            canManageRewards: ctx.canManageRewards,
            canAccessSystemScope: ctx.canAccessSystemScope,
          },
        })
      }
      const placeholders = ctx.allowedCampusIds.map(() => "?").join(", ")
      whereClauses.push(`b.scopeType = 'CAMPUS' AND b.campusId IN (${placeholders})`)
      params.push(...ctx.allowedCampusIds)
    }

    if (academicYearId) {
      whereClauses.push("b.academicYearId = ?")
      params.push(academicYearId)
    }

    if (campusId) {
      if (campusId === "SYSTEM") {
        if (!ctx.canAccessSystemScope) {
          return NextResponse.json(
            { error: "Forbidden: Tài khoản cơ sở không được xem đợt toàn hệ thống" },
            { status: 403 }
          )
        }
        whereClauses.push("b.scopeType = 'SYSTEM'")
      } else {
        if (!ctx.canAccessSystemScope && !ctx.allowedCampusIds.includes(campusId)) {
          return NextResponse.json(
            { error: "Forbidden: Bạn không có quyền truy cập cơ sở này" },
            { status: 403 }
          )
        }
        whereClauses.push("b.campusId = ?")
        params.push(campusId)
      }
    }

    if (status && ["DRAFT", "LOCKED", "ARCHIVED"].includes(status)) {
      whereClauses.push("b.status = ?")
      params.push(status)
    }

    const rawBatches = (await prisma.$queryRawUnsafe(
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
        b.lockedByName,
        b.createdByName,
        b.createdAt,
        b.updatedAt,
        (SELECT COUNT(*) FROM "RewardCategory" rc WHERE rc.batchId = b.id) AS categoryCount,
        (SELECT COUNT(*) FROM "RewardEntry" re WHERE re.batchId = b.id AND (re.isWithdrawn = 0 OR re.isWithdrawn IS NULL)) AS entryCount,
        (SELECT COUNT(DISTINCT re.studentId) FROM "RewardEntry" re WHERE re.batchId = b.id AND (re.isWithdrawn = 0 OR re.isWithdrawn IS NULL)) AS uniqueStudentCount
      FROM "RewardBatch" b
      LEFT JOIN "AcademicYear" ay ON ay.id = b.academicYearId
      LEFT JOIN "Campus" c ON c.id = b.campusId
      WHERE ${whereClauses.join(" AND ")}
      ORDER BY b.createdAt DESC`,
      ...params
    )) as Array<Record<string, unknown>>

    const batches = rawBatches
      .map((row) => ({
        id: String(row.id),
        batchCode: String(row.batchCode),
        name: String(row.name),
        academicYearId: String(row.academicYearId),
        academicYearName: String(row.academicYearName || ""),
        eventDate: row.eventDate ? String(row.eventDate) : null,
        scopeType: String(row.scopeType || "CAMPUS"),
        campusId: row.campusId ? String(row.campusId) : null,
        campusName: row.campusName ? String(row.campusName) : null,
        description: row.description ? String(row.description) : null,
        status: String(row.status || "DRAFT"),
        lockedVersion: Number(row.lockedVersion || 0),
        lockedAt: row.lockedAt ? String(row.lockedAt) : null,
        lockedByName: row.lockedByName ? String(row.lockedByName) : null,
        createdByName: row.createdByName ? String(row.createdByName) : null,
        createdAt: String(row.createdAt || ""),
        updatedAt: String(row.updatedAt || ""),
        categoryCount: Number(row.categoryCount || 0),
        entryCount: Number(row.entryCount || 0),
        uniqueStudentCount: Number(row.uniqueStudentCount || 0),
      }))
      .filter((b) => {
        if (!search) return true
        return (
          b.batchCode.toLowerCase().includes(search) ||
          b.name.toLowerCase().includes(search) ||
          (b.campusName || "").toLowerCase().includes(search)
        )
      })

    return NextResponse.json({
      batches,
      academicYears,
      campuses: visibleCampuses,
      permissions: {
        canManageRewards: ctx.canManageRewards,
        canAccessSystemScope: ctx.canAccessSystemScope,
      },
    })
  } catch (error) {
    console.error("[API] GET /api/admin/rewards/batches error:", error)
    return NextResponse.json(
      { error: "Không thể tải danh sách đợt khen thưởng." },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    if (!ctx.canManageRewards) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền tạo đợt khen thưởng" },
        { status: 403 }
      )
    }

    await ensureRewardsSchema()

    const body = await req.json()
    const name = String(body?.name || "").trim()
    const academicYearId = String(body?.academicYearId || "").trim()
    const scopeType = body?.scopeType === "SYSTEM" ? "SYSTEM" : "CAMPUS"
    const campusId = scopeType === "SYSTEM" ? null : String(body?.campusId || "").trim() || null
    const eventDateRaw = body?.eventDate ? String(body.eventDate).trim() : null
    const description = body?.description ? String(body.description).trim() : null

    if (!name || name.length < 3) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên đợt khen thưởng (tối thiểu 3 ký tự)." },
        { status: 400 }
      )
    }
    if (!academicYearId) {
      return NextResponse.json({ error: "Vui lòng chọn năm học." }, { status: 400 })
    }
    if (scopeType === "CAMPUS" && !campusId) {
      return NextResponse.json({ error: "Vui lòng chọn cơ sở áp dụng." }, { status: 400 })
    }

    if (!canManageRewardBatch(ctx, { scopeType, campusId })) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền tạo đợt khen thưởng cho phạm vi này." },
        { status: 403 }
      )
    }

    let batchCode = normalizeBatchCode(body?.batchCode || "")
    if (!batchCode) {
      const yearPart = new Date().getFullYear()
      const suffix = crypto.randomBytes(2).toString("hex").toUpperCase()
      batchCode = `KT-${yearPart}-${suffix}`
    }

    const existing = (await prisma.$queryRawUnsafe(
      `SELECT id FROM "RewardBatch" WHERE batchCode = ? LIMIT 1`,
      batchCode
    )) as Array<{ id: string }>
    if (existing.length > 0) {
      return NextResponse.json(
        { error: `Mã đợt "${batchCode}" đã tồn tại. Vui lòng chọn mã khác.` },
        { status: 409 }
      )
    }

    const id = `rb_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`
    const nowIso = new Date().toISOString()
    const eventDateIso = eventDateRaw && !Number.isNaN(new Date(eventDateRaw).getTime())
      ? new Date(eventDateRaw).toISOString()
      : null

    await prisma.$executeRawUnsafe(
      `INSERT INTO "RewardBatch" (
        id, batchCode, name, academicYearId, eventDate, scopeType, campusId, description,
        status, lockedVersion, createdById, createdByName, updatedById, updatedByName, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?, ?, ?, ?, ?, ?)`,
      id,
      batchCode,
      name,
      academicYearId,
      eventDateIso,
      scopeType,
      campusId,
      description,
      ctx.userId,
      ctx.userName,
      ctx.userId,
      ctx.userName,
      nowIso,
      nowIso
    )

    // Optional initial categories if provided
    const initialCategories = Array.isArray(body?.categories) ? body.categories : []
    for (let i = 0; i < initialCategories.length; i++) {
      const cat = initialCategories[i]
      const catName = String(cat?.name || "").trim()
      if (!catName) continue
      const catId = `rc_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`
      const catCode = normalizeBatchCode(cat?.code || `HM${i + 1}`) || `HM${i + 1}`
      await prisma.$executeRawUnsafe(
        `INSERT INTO "RewardCategory" (id, batchId, code, name, sortOrder, presenterName, presenterTitle, description, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        catId,
        id,
        catCode,
        catName,
        Number(cat?.sortOrder || i + 1),
        cat?.presenterName ? String(cat.presenterName).trim() : null,
        cat?.presenterTitle ? String(cat.presenterTitle).trim() : null,
        cat?.description ? String(cat.description).trim() : null,
        nowIso,
        nowIso
      )
    }

    await logActivity(ctx.userId, ctx.userEmail, "REWARD_BATCH_CREATED", "RewardBatch", id, null, {
      batchCode,
      name,
      academicYearId,
      scopeType,
      campusId,
    })

    return NextResponse.json({ id, batchCode, name, status: "DRAFT" }, { status: 201 })
  } catch (error) {
    console.error("[API] POST /api/admin/rewards/batches error:", error)
    return NextResponse.json(
      { error: "Không thể tạo đợt khen thưởng mới." },
      { status: 500 }
    )
  }
}
