import { NextResponse } from "next/server"
import {
  resolveAdvisoryCaller,
  isManagementRole,
  resolveTeacherAssignedClassIds
} from "@/lib/advisory/rbac-guard"
import {
  fetchPeriodicAdvisoryReport,
  type PeriodicReportType
} from "@/lib/advisory/periodic-report-service"

export const dynamic = "force-dynamic"

function jsonResponse(data: any, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

export async function GET(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated) {
      return jsonResponse({ error: "Chưa đăng nhập" }, 401)
    }
    if (caller.actorRole !== "ADMIN" && caller.actorRole !== "TEACHER") {
      return jsonResponse({ error: "Không có quyền truy cập báo cáo cố vấn học tập" }, 403)
    }

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId") || ""
    const campusId = searchParams.get("campusId") || "ALL"
    const classId = searchParams.get("classId") || "ALL"
    const rawGrades = (searchParams.get("grades") || searchParams.get("grade") || "").trim()
    const grades = rawGrades
      ? rawGrades.split(",").map(g => g.trim()).filter(Boolean)
      : []
    const term = (searchParams.get("term") || "ALL").toUpperCase() as "ALL" | "HK1" | "HK2"
    const periodType = (searchParams.get("periodType") || "ALL_YEAR").toUpperCase() as PeriodicReportType
    const monthParam = searchParams.get("month")
    const month = monthParam ? Number(monthParam) : null
    const fromDate = searchParams.get("fromDate") || null
    const toDate = searchParams.get("toDate") || null

    const isManager = caller.actorRole === "ADMIN" || isManagementRole(caller.rawRole)
    let allowedCampusIds: string[] | null = null
    let allowedClassIds: string[] | null = null

    if (isManager) {
      if (!caller.isFullAdmin && caller.campusIds.length > 0) {
        allowedCampusIds = caller.campusIds
      }
    } else {
      allowedClassIds = await resolveTeacherAssignedClassIds(caller, academicYearId || undefined)
      if (allowedClassIds.length === 0) {
        allowedClassIds = await resolveTeacherAssignedClassIds(caller)
      }
      if (allowedClassIds.length === 0) {
        return jsonResponse({ error: "Không tìm thấy lớp phụ trách trong phạm vi báo cáo" }, 403)
      }
    }

    const report = await fetchPeriodicAdvisoryReport({
      academicYearId,
      campusId,
      grades,
      classId,
      term,
      periodType,
      month,
      fromDate,
      toDate,
      allowedCampusIds,
      allowedClassIds
    })

    return jsonResponse(report)
  } catch (error: any) {
    console.error("GET /api/admin/advisory/periodic-report error:", error)
    return jsonResponse({ error: error.message || "Lỗi tổng hợp báo cáo định kỳ" }, 500)
  }
}
