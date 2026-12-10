import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getDefaultAcademicYear } from "@/lib/academicYear"
import { isManagementRole, resolveAdvisoryCaller } from "@/lib/advisory/rbac-guard"
import {
  getAdvisoryDeploymentConfig,
  normalizeDeployedGradesList,
  saveAdvisoryDeploymentConfig
} from "@/lib/advisory/deployment-config"

export const dynamic = "force-dynamic"

function jsonResponse(data: any, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

async function resolveAcademicYearKey(rawAcademicYear?: string | null): Promise<string> {
  const trimmed = String(rawAcademicYear || "").trim()
  if (trimmed && trimmed !== "ALL") {
    const found = await prisma.academicYear
      .findFirst({
        where: { OR: [{ id: trimmed }, { name: trimmed }] },
        select: { id: true }
      })
      .catch(() => null)
    if (found?.id) return found.id
    return trimmed
  }
  const defaultYear = await getDefaultAcademicYear(prisma).catch(() => null)
  return defaultYear?.id || "DEFAULT"
}

export async function GET(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated) {
      return jsonResponse({ error: "Chưa đăng nhập hệ thống" }, 401)
    }

    const { searchParams } = new URL(req.url)
    const yearKey = await resolveAcademicYearKey(
      searchParams.get("academicYearId") || searchParams.get("schoolYear")
    )
    const config = await getAdvisoryDeploymentConfig(yearKey)
    return jsonResponse({ success: true, ...config })
  } catch (error: any) {
    console.error("GET /api/advisory/deployment-config error:", error)
    return jsonResponse({ error: error?.message || "Lỗi tải cấu hình khối triển khai" }, 500)
  }
}

export async function PUT(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated) {
      return jsonResponse({ error: "Chưa đăng nhập hệ thống" }, 401)
    }

    const isManager = caller.actorRole === "ADMIN" || isManagementRole(caller.rawRole)
    if (!isManager) {
      return jsonResponse(
        { error: "Chỉ Ban giám hiệu hoặc Quản trị viên mới được phép cấu hình khối triển khai" },
        403
      )
    }

    const body = await req.json()
    const yearKey = await resolveAcademicYearKey(body?.academicYearId || body?.schoolYear)
    const deployedGrades = normalizeDeployedGradesList(body?.deployedGrades)
    const updatedBy = caller.userName || caller.userEmail || caller.userId || "Admin"

    const saved = await saveAdvisoryDeploymentConfig(yearKey, deployedGrades, updatedBy)
    return jsonResponse({ success: true, ...saved })
  } catch (error: any) {
    console.error("PUT /api/advisory/deployment-config error:", error)
    return jsonResponse({ error: error?.message || "Lỗi lưu cấu hình khối triển khai" }, 500)
  }
}
