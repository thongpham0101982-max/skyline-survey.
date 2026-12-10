import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import {
  assertDepartmentQualityScopeAccess,
  resolveDepartmentQualityScope,
} from "@/lib/department-quality/scope"
import { generateDepartmentQualityReport } from "@/lib/department-quality/service"
import type { DepartmentQualityFilterInput } from "@/lib/department-quality/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Vui lòng đăng nhập để xem báo cáo." },
        { status: 401 }
      )
    }

    const sp = new URL(req.url).searchParams
    const filters: DepartmentQualityFilterInput = {
      academicYearId: sp.get("academicYearId") || undefined,
      departmentId: sp.get("departmentId") || undefined,
      campusId: sp.get("campusId") || "ALL",
      level: sp.get("level") || "ALL",
      subjectId: sp.get("subjectId") || "ALL",
      grade: sp.get("grade") || "ALL",
      evaluationPeriod: sp.get("evaluationPeriod") || "AUTO",
      teacherId: sp.get("teacherId") || "ALL",
      classId: sp.get("classId") || "ALL",
    }

    const sessionUser = session.user as { id?: string; role?: string; email?: string | null; name?: string | null }
    const userId = sessionUser.id || ""
    const userRole = sessionUser.role || ""
    const scope = await resolveDepartmentQualityScope(userId, userRole, filters.academicYearId, {
      email: sessionUser.email,
      name: sessionUser.name,
    })

    const accessCheck = assertDepartmentQualityScopeAccess(filters, scope)
    if (accessCheck.forbidden) {
      return NextResponse.json(
        {
          success: false,
          forbidden: true,
          error: accessCheck.reason || "Bạn không có quyền truy cập phạm vi báo cáo này.",
        },
        { status: 403 }
      )
    }

    const data = await generateDepartmentQualityReport(filters, scope)
    return NextResponse.json({ success: true, data })
  } catch (error: unknown) {
    console.error("GET /api/admin/department-quality error:", error)
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Lỗi máy chủ khi tải báo cáo chất lượng tổ bộ môn.",
      },
      { status: 500 }
    )
  }
}
