import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import {
  buildTtcmEmailPreviews,
  dispatchTtcmReportEmails,
  listTtcmEmailHistory,
  retryFailedTtcmEmail,
} from "@/lib/department-quality/emailService"
import {
  assertDepartmentQualityScopeAccess,
  resolveDepartmentQualityScope,
} from "@/lib/department-quality/scope"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Vui lòng đăng nhập." },
        { status: 401 }
      )
    }

    const sp = new URL(req.url).searchParams
    const academicYearId = sp.get("academicYearId") || undefined
    const departmentId = sp.get("departmentId") || undefined
    const evaluationPeriod = sp.get("evaluationPeriod") || undefined

    const sessionUser = session.user as { id?: string; role?: string; email?: string | null; name?: string | null }
    const userId = sessionUser.id || ""
    const userRole = sessionUser.role || ""
    const scope = await resolveDepartmentQualityScope(userId, userRole, academicYearId, {
      email: sessionUser.email,
      name: sessionUser.name,
    })

    if (!scope.canViewReport) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Bạn không có quyền xem lịch sử gửi báo cáo." },
        { status: 403 }
      )
    }

    if (departmentId && departmentId !== "ALL") {
      const check = assertDepartmentQualityScopeAccess({ departmentId }, scope)
      if (check.forbidden) {
        return NextResponse.json(
          { success: false, error: check.reason || "Forbidden" },
          { status: 403 }
        )
      }
    }

    const logs = await listTtcmEmailHistory({
      academicYearId,
      departmentId,
      evaluationPeriod,
      scope,
    })

    return NextResponse.json({ success: true, logs })
  } catch (error: unknown) {
    console.error("GET /api/admin/department-quality/email error:", error)
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Lỗi máy chủ khi tải lịch sử gửi email.",
      },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Vui lòng đăng nhập." },
        { status: 401 }
      )
    }

    const body = await req.json()
    const action = String(body?.action || "preview").toLowerCase()
    const generalFilters = body?.generalFilters || {}
    const academicYearId = generalFilters.academicYearId || body?.academicYearId

    const sessionUser = session.user as { id?: string; role?: string; email?: string | null; name?: string | null }
    const userId = sessionUser.id || ""
    const userRole = sessionUser.role || ""
    const scope = await resolveDepartmentQualityScope(userId, userRole, academicYearId, {
      email: sessionUser.email,
      name: sessionUser.name,
    })

    if (!scope.canSendEmail) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Forbidden: Chỉ Ban KT&ĐBCL hoặc tài khoản được cấp quyền mới có thể gửi báo cáo qua email cho TTCM.",
        },
        { status: 403 }
      )
    }

    if (action === "retry") {
      const logId = String(body?.logId || "").trim()
      if (!logId) {
        return NextResponse.json(
          { success: false, error: "Thiếu mã bản ghi lịch sử (logId) để gửi lại." },
          { status: 400 }
        )
      }
      const res = await retryFailedTtcmEmail({
        logId,
        scope,
        clientRequestId: body?.clientRequestId,
      })
      return NextResponse.json(res, { status: res.success ? 200 : 400 })
    }

    const departmentIds: string[] = Array.isArray(body?.departmentIds)
      ? body.departmentIds.filter((id: unknown): id is string => typeof id === "string" && id.length > 0 && id !== "ALL")
      : body?.departmentId && body.departmentId !== "ALL"
        ? [String(body.departmentId)]
        : []

    if (departmentIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chọn ít nhất một Tổ chuyên môn để gửi báo cáo." },
        { status: 400 }
      )
    }

    // Verify sender scope for every requested department and campus
    for (const deptId of departmentIds) {
      const check = assertDepartmentQualityScopeAccess(
        {
          departmentId: deptId,
          campusId: generalFilters.campusId,
          subjectId: generalFilters.subjectId,
        },
        scope
      )
      if (check.forbidden) {
        return NextResponse.json(
          { success: false, error: check.reason || "Phạm vi gửi email vượt quá phân quyền." },
          { status: 403 }
        )
      }
    }

    if (action === "preview") {
      const previews = await buildTtcmEmailPreviews({
        departmentIds,
        generalFilters: {
          academicYearId: generalFilters.academicYearId,
          campusId: generalFilters.campusId || "ALL",
          level: generalFilters.level || "ALL",
          subjectId: generalFilters.subjectId || "ALL",
          grade: generalFilters.grade || "ALL",
          evaluationPeriod: generalFilters.evaluationPeriod || "AUTO",
        },
        scope,
      })
      return NextResponse.json({ success: true, previews })
    }

    if (action === "send") {
      const extraEmailsByDepartment: Record<string, string[]> =
        body?.extraEmailsByDepartment && typeof body.extraEmailsByDepartment === "object"
          ? body.extraEmailsByDepartment
          : {}
      const globalExtraEmails: string[] = Array.isArray(body?.globalExtraEmails)
        ? body.globalExtraEmails.filter((e: unknown): e is string => typeof e === "string")
        : []

      const { results } = await dispatchTtcmReportEmails({
        departmentIds,
        generalFilters: {
          academicYearId: generalFilters.academicYearId,
          campusId: generalFilters.campusId || "ALL",
          level: generalFilters.level || "ALL",
          subjectId: generalFilters.subjectId || "ALL",
          grade: generalFilters.grade || "ALL",
          evaluationPeriod: generalFilters.evaluationPeriod || "AUTO",
        },
        scope,
        clientRequestId: body?.clientRequestId,
        extraEmailsByDepartment,
        globalExtraEmails,
      })
      return NextResponse.json({ success: true, results })
    }

    return NextResponse.json(
      { success: false, error: `Hành động không hợp lệ: ${action}` },
      { status: 400 }
    )
  } catch (error: unknown) {
    console.error("POST /api/admin/department-quality/email error:", error)
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Lỗi máy chủ khi xử lý gửi email báo cáo TTCM.",
      },
      { status: 500 }
    )
  }
}
