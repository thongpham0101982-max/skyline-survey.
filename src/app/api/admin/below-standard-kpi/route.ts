import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveCampusQualityScope } from "@/lib/campus-quality/scope"
import {
  getBelowStandardDrilldown,
  getBelowStandardKpiSummary,
} from "@/lib/below-standard-kpi/service"
import {
  BelowStandardKpiFilterInput,
  CoreSubjectKey,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
} from "@/lib/below-standard-kpi/types"

export const dynamic = "force-dynamic"

function parseFilter(sp: URLSearchParams): BelowStandardKpiFilterInput {
  const targetNum = sp.get("kpiTarget") ? Number(sp.get("kpiTarget")) : undefined
  return {
    academicYearId: sp.get("academicYearId") || undefined,
    campusId: sp.get("campusId") || undefined,
    level: (sp.get("level") as LevelFilterCode) || "ALL",
    grade: sp.get("grade") || "ALL",
    classId: sp.get("classId") || "ALL",
    evaluationPeriod: (sp.get("evaluationPeriod") as KpiPeriodCode) || "GK1",
    wave: (sp.get("wave") as KpiWaveCode) || "DOT_1",
    kpiTarget: targetNum !== undefined && !Number.isNaN(targetNum) ? targetNum : 70,
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Vui lòng đăng nhập" },
        { status: 401 }
      )
    }

    const sp = new URL(req.url).searchParams
    const view = sp.get("view") || "summary"
    const filter = parseFilter(sp)

    const userId = (session.user as any)?.id || ""
    const userRole = (session.user as any)?.role || ""
    const scope = await resolveCampusQualityScope(userId, userRole, filter.academicYearId)

    if (!scope.canViewReport) {
      return NextResponse.json(
        {
          success: false,
          error: "Forbidden: Tài khoản không có quyền truy cập Thống kê HS dưới chuẩn & KPI Tiến bộ",
        },
        { status: 403 }
      )
    }

    if (view === "drilldown") {
      const subjectKey = (sp.get("subjectKey") as CoreSubjectKey | "ALL") || "ALL"
      const mode =
        (sp.get("mode") as
          | "BELOW_PERIOD"
          | "WAVE_COHORT"
          | "WAVE_IMPROVED"
          | "WAVE_STILL_BELOW") || "BELOW_PERIOD"
      const targetCampusId = sp.get("targetCampusId") || undefined
      const targetGradeNumberRaw = sp.get("targetGradeNumber")
      const targetGradeNumber =
        targetGradeNumberRaw && !Number.isNaN(Number(targetGradeNumberRaw))
          ? Number(targetGradeNumberRaw)
          : undefined
      const targetClassId = sp.get("targetClassId") || undefined

      const { items, forbiddenCampus } = await getBelowStandardDrilldown(filter, scope, {
        subjectKey,
        mode,
        targetCampusId,
        targetGradeNumber,
        targetClassId,
      })

      if (forbiddenCampus) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Không có quyền truy cập cơ sở này" },
          { status: 403 }
        )
      }

      return NextResponse.json({ success: true, view: "drilldown", data: { items, total: items.length } })
    }

    const { payload, forbiddenCampus } = await getBelowStandardKpiSummary(filter, scope)
    if (forbiddenCampus) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Bạn chỉ được phép xem dữ liệu thuộc cơ sở được phân quyền" },
        { status: 403 }
      )
    }

    return NextResponse.json({ success: true, view: "summary", data: payload })
  } catch (err: any) {
    console.error("[GET /api/admin/below-standard-kpi]", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi hệ thống khi tổng hợp KPI dưới chuẩn" },
      { status: 500 }
    )
  }
}
