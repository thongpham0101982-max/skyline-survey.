import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { ensureRewardsSchema } from "@/lib/rewards/schemaInit"
import { resolveRewardAccessContext } from "@/lib/rewards/access"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    if (!ctx.canReadHonors) {
      return NextResponse.json(
        { error: "Forbidden: Bạn không có quyền truy cập phân hệ Vinh danh học sinh" },
        { status: 403 }
      )
    }

    await ensureRewardsSchema()

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId")?.trim() || ""
    const campusId = searchParams.get("campusId")?.trim() || ""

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
          canAccessSystemScope: false,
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
            { error: "Forbidden: Bạn không có quyền truy cập đợt toàn hệ thống" },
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
        b.status,
        b.lockedVersion,
        b.lockedAt,
        b.lockedByName
      FROM "RewardBatch" b
      LEFT JOIN "AcademicYear" ay ON ay.id = b.academicYearId
      LEFT JOIN "Campus" c ON c.id = b.campusId
      WHERE ${whereClauses.join(" AND ")}
      ORDER BY
        CASE WHEN b.status = 'LOCKED' THEN 0 WHEN b.status = 'DRAFT' THEN 1 ELSE 2 END ASC,
        b.updatedAt DESC`,
      ...params
    )) as Array<Record<string, unknown>>

    return NextResponse.json({
      batches: rows.map((r) => ({
        id: String(r.id),
        batchCode: String(r.batchCode),
        name: String(r.name),
        academicYearId: String(r.academicYearId),
        academicYearName: String(r.academicYearName || ""),
        eventDate: r.eventDate ? String(r.eventDate) : null,
        scopeType: String(r.scopeType || "CAMPUS"),
        campusId: r.campusId ? String(r.campusId) : null,
        campusName: r.campusName ? String(r.campusName) : null,
        status: String(r.status || "DRAFT"),
        lockedVersion: Number(r.lockedVersion || 0),
        lockedAt: r.lockedAt ? String(r.lockedAt) : null,
        lockedByName: r.lockedByName ? String(r.lockedByName) : null,
      })),
      academicYears,
      campuses: visibleCampuses,
      canAccessSystemScope: ctx.canAccessSystemScope,
    })
  } catch (error) {
    console.error("[API] GET /api/admin/honors/batches error:", error)
    return NextResponse.json(
      { error: "Không thể tải danh sách đợt khen thưởng cho phân hệ vinh danh." },
      { status: 500 }
    )
  }
}
