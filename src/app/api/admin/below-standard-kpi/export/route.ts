import { NextRequest, NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { auth } from "@/lib/auth"
import { resolveCampusQualityScope } from "@/lib/campus-quality/scope"
import {
  buildBelowStandardAnalytics,
  buildStudentDrilldownList,
} from "@/lib/below-standard-kpi/calculations"
import { loadBelowStandardContext } from "@/lib/below-standard-kpi/service"
import {
  BelowStandardKpiFilterInput,
  HierarchyNodeRow,
  KPI_PERIOD_MAP,
  KPI_WAVE_MAP,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
} from "@/lib/below-standard-kpi/types"

export const dynamic = "force-dynamic"

function fmtRate(rate: number | null): string {
  return rate === null ? "—" : `${rate.toFixed(1)}%`
}

function fmtWaveStatus(status: string): string {
  if (status === "IMPROVED") return "Đã vượt chuẩn (Tiến bộ)"
  if (status === "STILL_BELOW") return "Chưa vượt chuẩn"
  if (status === "MISSING_TARGET") return "Chưa có điểm kỳ đối sánh"
  return "—"
}

function mapHierarchyRowToExcel(row: HierarchyNodeRow, levelLabel: string) {
  return {
    "Cấp đơn vị": levelLabel,
    "Đơn vị": row.label,
    "Cơ sở": row.campusName || (row.nodeType === "SYSTEM" ? "Toàn hệ thống" : ""),
    "Khối": row.grade || "",
    "Sĩ số HS": row.activeStudentCount,
    "HS dưới chuẩn (>=1 môn)": row.distinctBelow.belowAnyCount,
    "Tỷ lệ HS dưới chuẩn (>=1 môn)": fmtRate(row.distinctBelow.belowAnyRate),
    "Toán - Dưới chuẩn (SL)": row.periodMetrics.MATH.belowCount,
    "Toán - Dự thi (SL)": row.periodMetrics.MATH.testedCount,
    "Toán - Tỷ lệ dưới chuẩn": fmtRate(row.periodMetrics.MATH.belowRate),
    "Toán - Tiến bộ (Vượt/Mẫu)": `${row.waveProgress.MATH.improvedCount}/${row.waveProgress.MATH.cohortCount}`,
    "Toán - KPI Tiến bộ (%)": fmtRate(row.waveProgress.MATH.progressRate),
    "TV/Văn - Dưới chuẩn (SL)": row.periodMetrics.LIT.belowCount,
    "TV/Văn - Dự thi (SL)": row.periodMetrics.LIT.testedCount,
    "TV/Văn - Tỷ lệ dưới chuẩn": fmtRate(row.periodMetrics.LIT.belowRate),
    "TV/Văn - Tiến bộ (Vượt/Mẫu)": `${row.waveProgress.LIT.improvedCount}/${row.waveProgress.LIT.cohortCount}`,
    "TV/Văn - KPI Tiến bộ (%)": fmtRate(row.waveProgress.LIT.progressRate),
    "Tiếng Anh - Dưới chuẩn (SL)": row.periodMetrics.ENG.belowCount,
    "Tiếng Anh - Dự thi (SL)": row.periodMetrics.ENG.testedCount,
    "Tiếng Anh - Tỷ lệ dưới chuẩn": fmtRate(row.periodMetrics.ENG.belowRate),
    "Tiếng Anh - Tiến bộ (Vượt/Mẫu)": `${row.waveProgress.ENG.improvedCount}/${row.waveProgress.ENG.cohortCount}`,
    "Tiếng Anh - KPI Tiến bộ (%)": fmtRate(row.waveProgress.ENG.progressRate),
    "KPI Tiến bộ chung 3 môn (%)": fmtRate(row.overallProgress.progressRate),
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    }

    const sp = new URL(req.url).searchParams
    const filter: BelowStandardKpiFilterInput = {
      academicYearId: sp.get("academicYearId") || undefined,
      campusId: sp.get("campusId") || undefined,
      level: (sp.get("level") as LevelFilterCode) || "ALL",
      grade: sp.get("grade") || "ALL",
      classId: sp.get("classId") || "ALL",
      evaluationPeriod: (sp.get("evaluationPeriod") as KpiPeriodCode) || "GK1",
      wave: (sp.get("wave") as KpiWaveCode) || "DOT_1",
      kpiTarget: sp.get("kpiTarget") ? Number(sp.get("kpiTarget")) : 70,
    }

    const userId = (session.user as any)?.id || ""
    const userRole = (session.user as any)?.role || ""
    const scope = await resolveCampusQualityScope(userId, userRole, filter.academicYearId)

    if (!scope.canViewReport || !scope.canExportExcel) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Không có quyền xuất báo cáo Excel" },
        { status: 403 }
      )
    }

    const ctx = await loadBelowStandardContext(filter, scope)
    if (ctx.forbiddenCampus) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 })
    }

    const analytics = buildBelowStandardAnalytics({
      records: ctx.records,
      selectedPeriod: ctx.evaluationPeriod,
      selectedWave: ctx.wave,
    })

    const cohortStudents = buildStudentDrilldownList({
      records: ctx.records,
      selectedPeriod: ctx.evaluationPeriod,
      selectedWave: ctx.wave,
      subjectKey: "ALL",
      mode: "WAVE_COHORT",
    })

    const belowPeriodStudents = buildStudentDrilldownList({
      records: ctx.records,
      selectedPeriod: ctx.evaluationPeriod,
      selectedWave: ctx.wave,
      subjectKey: "ALL",
      mode: "BELOW_PERIOD",
    })

    const wb = XLSX.utils.book_new()

    // Sheet 1: Hệ thống & Cơ sở
    const sheet1Rows = [
      mapHierarchyRowToExcel(analytics.systemNode, "Hệ thống"),
      ...analytics.campusRows.map((c) => mapHierarchyRowToExcel(c, "Cơ sở")),
    ]
    const ws1 = XLSX.utils.json_to_sheet(sheet1Rows)
    XLSX.utils.book_append_sheet(wb, ws1, "TongHop_HeThong_CS")

    // Sheet 2: Chi tiết Khối & Lớp
    const sheet2Rows = [
      ...analytics.gradeRows.map((g) => mapHierarchyRowToExcel(g, "Khối")),
      ...analytics.classRows.map((cls) => ({
        ...mapHierarchyRowToExcel(cls, "Lớp"),
        "GVBM Toán": cls.subjectTeachers?.MATH || "",
        "GVBM TV/Văn": cls.subjectTeachers?.LIT || "",
        "GVBM Tiếng Anh": cls.subjectTeachers?.ENG || "",
      })),
    ]
    const ws2 = XLSX.utils.json_to_sheet(sheet2Rows)
    XLSX.utils.book_append_sheet(wb, ws2, "ChiTiet_Khoi_Lop")

    // Sheet 3: Danh sách HS theo dõi tiến bộ theo Đợt (dưới chuẩn kỳ gốc -> kỳ đối sánh)
    const waveMeta = KPI_WAVE_MAP[ctx.wave]
    const periodMeta = KPI_PERIOD_MAP[ctx.evaluationPeriod]

    const sheet3Rows = cohortStudents.map((st, idx) => ({
      STT: idx + 1,
      "Mã HS": st.studentCode,
      "Họ và tên": st.studentName,
      "Cơ sở": st.campusName,
      "Khối": st.grade,
      "Lớp": st.className,
      "Môn học": st.subjectLabel,
      "Ngưỡng chuẩn": st.threshold,
      "GVBM phụ trách": st.subjectTeacherName,
      "KSĐN": st.scores.KSĐN ?? "",
      "GK1": st.scores.GK1 ?? "",
      "CK1": st.scores.CK1 ?? "",
      "GK2": st.scores.GK2 ?? "",
      "CK2": st.scores.CK2 ?? "",
      [`Kỳ gốc (${waveMeta.baselinePeriod})`]: st.baselineScore ?? "",
      [`Kỳ đối sánh (${waveMeta.targetPeriod})`]: st.targetScore ?? "",
      "Chênh lệch (Δ)": st.delta ?? "",
      "Kết quả tiến bộ": fmtWaveStatus(st.waveStatus),
    }))
    const ws3 = XLSX.utils.json_to_sheet(
      sheet3Rows.length > 0
        ? sheet3Rows
        : [{ "Thông báo": `Không có học sinh dưới chuẩn ở kỳ gốc ${waveMeta.baselinePeriod}` }]
    )
    XLSX.utils.book_append_sheet(wb, ws3, `DS_TienBo_${ctx.wave}`)

    // Sheet 4: Danh sách HS dưới chuẩn ở kỳ đang chọn
    const sheet4Rows = belowPeriodStudents.map((st, idx) => ({
      STT: idx + 1,
      "Mã HS": st.studentCode,
      "Họ và tên": st.studentName,
      "Cơ sở": st.campusName,
      "Khối": st.grade,
      "Lớp": st.className,
      "Môn học": st.subjectLabel,
      "Ngưỡng chuẩn": st.threshold,
      "GVBM phụ trách": st.subjectTeacherName,
      [`Điểm ${periodMeta.shortLabel}`]: st.selectedPeriodScore ?? "",
      "KSĐN": st.scores.KSĐN ?? "",
      "GK1": st.scores.GK1 ?? "",
      "CK1": st.scores.CK1 ?? "",
      "GK2": st.scores.GK2 ?? "",
      "CK2": st.scores.CK2 ?? "",
    }))
    const ws4 = XLSX.utils.json_to_sheet(
      sheet4Rows.length > 0
        ? sheet4Rows
        : [{ "Thông báo": `Không có học sinh dưới chuẩn tại kỳ ${periodMeta.label}` }]
    )
    XLSX.utils.book_append_sheet(wb, ws4, `DS_DuoiChuan_${periodMeta.shortLabel}`)

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
    const safeYear = ctx.academicYearName.replace(/[^a-zA-Z0-9_-]/g, "_")
    const filename = `KPI_HS_DuoiChuan_TienBo_${safeYear}_${ctx.evaluationPeriod}_${ctx.wave}.xlsx`

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (err: any) {
    console.error("[GET /api/admin/below-standard-kpi/export]", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xuất báo cáo Excel" },
      { status: 500 }
    )
  }
}
