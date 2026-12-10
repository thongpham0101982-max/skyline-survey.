"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import * as XLSX from "xlsx"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts"
import {
  FileText,
  Printer,
  Download,
  RefreshCw,
  Loader2,
  Users,
  Target,
  MessageSquare,
  Compass,
  Award,
  HeartHandshake,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Building2,
  Search,
  SlidersHorizontal
} from "lucide-react"
import type {
  PeriodicAdvisoryReportData,
  PeriodicReportType
} from "@/lib/advisory/periodic-report-service"

interface Props {
  academicYearId: string
  campusId: string
  appliedGrades: string[]
  availableGrades: string[]
}

const PERIOD_OPTIONS: Array<{ value: PeriodicReportType; label: string }> = [
  { value: "ALL_YEAR", label: "Lũy kế năm học" },
  { value: "MONTHLY", label: "Định kỳ theo tháng" },
  { value: "MID_HK1", label: "Giữa Học kỳ I" },
  { value: "END_HK1", label: "Cuối Học kỳ I" },
  { value: "MID_HK2", label: "Giữa Học kỳ II" },
  { value: "END_YEAR", label: "Tổng kết năm học" },
  { value: "CUSTOM", label: "Tùy chọn khoảng ngày" }
]

const SCHOOL_MONTHS = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5]

function fmtRate(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—"
  return `${v.toFixed(1).replace(/\.0$/, "")}%`
}

function rateToneClass(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return "text-slate-500"
  if (rate >= 85) return "text-emerald-700"
  if (rate >= 55) return "text-amber-700"
  return "text-rose-700"
}

function barColorClass(rate: number): string {
  if (rate >= 85) return "bg-emerald-600"
  if (rate >= 55) return "bg-amber-500"
  return "bg-rose-600"
}

export default function AdvisoryPeriodicReportPanel({
  academicYearId,
  campusId,
  appliedGrades,
  availableGrades
}: Props) {
  const [periodType, setPeriodType] = useState<PeriodicReportType>("ALL_YEAR")
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1)
  const [fromDate, setFromDate] = useState<string>("")
  const [toDate, setToDate] = useState<string>("")
  const [gradeFilter, setGradeFilter] = useState<string>("")
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape")
  const [includeAppendix, setIncludeAppendix] = useState<boolean>(true)

  const [report, setReport] = useState<PeriodicAdvisoryReportData | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string>("")

  const [tableTab, setTableTab] = useState<"CLASS" | "GRADE" | "CAMPUS" | "UNSUBMITTED" | "ATTENTION">("CLASS")
  const [searchTerm, setSearchTerm] = useState<string>("")

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams()
    if (academicYearId) params.set("academicYearId", academicYearId)
    if (campusId && campusId !== "ALL") params.set("campusId", campusId)
    if (gradeFilter) {
      params.set("grades", gradeFilter)
    } else if (appliedGrades.length > 0) {
      params.set("grades", appliedGrades.join(","))
    }
    params.set("periodType", periodType)
    if (periodType === "MONTHLY") params.set("month", String(selectedMonth))
    if (periodType === "CUSTOM") {
      if (fromDate) params.set("fromDate", fromDate)
      if (toDate) params.set("toDate", toDate)
    }
    return params
  }, [academicYearId, campusId, appliedGrades, gradeFilter, periodType, selectedMonth, fromDate, toDate])

  const loadReport = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = buildQueryParams()
      const res = await fetch(`/api/admin/advisory/periodic-report?${params.toString()}`, {
        cache: "no-store"
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tải báo cáo định kỳ")
      }
      setReport(data)
    } catch (e: any) {
      setError(e?.message || "Lỗi kết nối máy chủ")
    } finally {
      setLoading(false)
    }
  }, [buildQueryParams])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const handleOpenPdf = (autoDownload = false) => {
    const params = buildQueryParams()
    params.set("orientation", orientation)
    params.set("includeAppendix", includeAppendix ? "true" : "false")
    if (autoDownload) params.set("download", "true")
    window.open(`/api/admin/advisory/export-periodic-pdf?${params.toString()}`, "_blank")
  }

  const handleExportExcel = () => {
    if (!report) return
    const wb = XLSX.utils.book_new()

    const classSheetData = report.byClass.map((cls, idx) => ({
      STT: idx + 1,
      "Cơ sở": cls.campusCode,
      Lớp: cls.className,
      Khối: cls.gradeLabel,
      "GVCN / Cố vấn": cls.homeroomTeacherName,
      "Sĩ số": cls.totalStudents,
      "Đã lập MT": cls.goalsSubmittedCount,
      "Chưa lập MT": cls.goalsUnsubmittedCount,
      "Tỷ lệ lập MT (%)": cls.goalsSubmittedRate,
      "HS đã cố vấn 1:1": cls.consultedStudentsCount,
      "Tỷ lệ 1:1 (%)": cls.consultedStudentsRate,
      "Tổng lượt 1:1": cls.consultationSessionsCount,
      "Phản hồi HS": cls.feedbackTotalCount,
      "Phản hồi chờ xử lý": cls.feedbackPendingCount,
      "Khảo sát Holland": cls.hollandCompletedCount,
      "Cố vấn chuyên sâu": cls.careerIntensiveCompletedCount,
      "Tỷ lệ tiến bộ (%)": cls.progressRate ?? "",
      "HS đánh giá Rubric": cls.rubricEvaluatedCount,
      "Điểm Rubric TB": cls.avgRubricScore ?? "",
      "GVCN đã đánh giá": cls.gvcnReviewedCount,
      "PHHS đã ký": cls.parentSignedCount,
      "PHHS đồng hành": cls.parentAccompaniedCount
    }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classSheetData), "Chi_tiet_Lop")

    const unsubSheetData = report.unsubmittedStudents.map((st, idx) => ({
      STT: idx + 1,
      "Cơ sở": st.campusCode,
      Lớp: st.className,
      "Mã HS": st.studentCode,
      "Họ và tên": st.studentName,
      "GVCN phụ trách": st.homeroomTeacherName,
      "Số lượt 1:1": st.consultedSessions,
      "Khảo sát Holland": st.hollandCompleted ? "Đã làm" : "Chưa làm"
    }))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(unsubSheetData), "HS_Chua_Lap_Muc_Tieu")

    XLSX.writeFile(
      wb,
      `Bao_cao_CVHT_${report.meta.academicYearName.replace(/\s+/g, "_")}_${report.meta.periodType}.xlsx`
    )
  }

  const filteredClasses = useMemo(() => {
    if (!report) return []
    const q = searchTerm.trim().toLowerCase()
    if (!q) return report.byClass
    return report.byClass.filter(
      c =>
        c.className.toLowerCase().includes(q) ||
        c.homeroomTeacherName.toLowerCase().includes(q) ||
        c.campusCode.toLowerCase().includes(q) ||
        c.gradeLabel.toLowerCase().includes(q)
    )
  }, [report, searchTerm])

  const filteredUnsubmitted = useMemo(() => {
    if (!report) return []
    const q = searchTerm.trim().toLowerCase()
    if (!q) return report.unsubmittedStudents
    return report.unsubmittedStudents.filter(
      s =>
        s.studentName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.homeroomTeacherName.toLowerCase().includes(q)
    )
  }, [report, searchTerm])

  const filteredAttention = useMemo(() => {
    if (!report) return []
    const q = searchTerm.trim().toLowerCase()
    if (!q) return report.attentionStudents
    return report.attentionStudents.filter(
      s =>
        s.studentName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.homeroomTeacherName.toLowerCase().includes(q)
    )
  }, [report, searchTerm])

  const chartData = useMemo(() => {
    if (!report) return []
    const source = report.byGrade.length > 0 ? report.byGrade : report.byCampus
    return source.map(item => ({
      name: item.label,
      "Lập mục tiêu (%)": item.goalsSubmittedRate,
      "Cố vấn 1:1 (%)": item.consultedStudentsRate,
      "Holland (%)": item.hollandCompletedRate,
      "PHHS đồng hành (%)": item.parentAccompaniedRate
    }))
  }, [report])

  const kpi = report?.executiveKpis

  return (
    <div className="space-y-5">
      {/* Thanh điều khiển kỳ báo cáo & cấu hình xuất PDF */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 border-l-4 border-l-[#003B3A]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3.5 border-b border-[#F1F5F9]">
          <div>
            <h2 className="text-base font-bold text-[#003B3A] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#00A19A]" />
              <span>Báo cáo giám sát định kỳ & Xuất PDF Cố vấn học tập</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng hợp toàn diện 3 trụ cột (GVCN – Học sinh – Phụ huynh) trong phạm vi Khối triển khai
              {report?.meta?.appliedGrades?.length ? ` (Khối ${report.meta.appliedGrades.join(", ")})` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadReport}
              disabled={loading}
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!report || loading}
              className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenPdf(false)}
              disabled={!report || loading}
              className="px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#002B2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Xem & Xuất PDF Báo cáo</span>
            </button>
          </div>
        </div>

        {/* Hàng bộ lọc kỳ báo cáo & tùy chọn PDF */}
        <div className="pt-3.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Kỳ báo cáo định kỳ</label>
            <select
              value={periodType}
              onChange={e => setPeriodType(e.target.value as PeriodicReportType)}
              className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              {PERIOD_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {periodType === "MONTHLY" && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Tháng báo cáo</label>
              <select
                value={selectedMonth}
                onChange={e => setSelectedMonth(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
              >
                {SCHOOL_MONTHS.map(m => (
                  <option key={m} value={m}>Tháng {m}</option>
                ))}
              </select>
            </div>
          )}

          {periodType === "CUSTOM" && (
            <>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Từ ngày</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#00A19A]"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Đến ngày</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#00A19A]"
                />
              </div>
            </>
          )}

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Lọc theo khối triển khai</label>
            <select
              value={gradeFilter}
              onChange={e => setGradeFilter(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">Tất cả khối triển khai</option>
              {(availableGrades.length > 0 ? availableGrades : appliedGrades).map(g => (
                <option key={g} value={g}>Khối {g}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Khổ giấy PDF</label>
            <select
              value={orientation}
              onChange={e => setOrientation(e.target.value as "landscape" | "portrait")}
              className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="landscape">A4 Ngang (Khuyến nghị)</option>
              <option value="portrait">A4 Dọc</option>
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-2 h-9">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAppendix}
                onChange={e => setIncludeAppendix(e.target.checked)}
                className="rounded border-slate-300 text-[#003B3A] focus:ring-[#00A19A]"
              />
              <span>Kèm phụ lục HS chưa nộp & cần hỗ trợ</span>
            </label>
          </div>
        </div>
      </div>

      {/* Trạng thái tải / lỗi */}
      {loading && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 flex flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-[#00A19A]" />
          <span className="text-xs font-medium">Đang tổng hợp dữ liệu báo cáo Cố vấn học tập...</span>
        </div>
      )}

      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && report && kpi && (
        <>
          {/* TẦNG 1: UNIFIED LEDGER STRIP (6 KPI CỐT LÕI) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 tabular-nums">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-[#003B3A]">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Quy mô triển khai</span>
                <Layers className="w-4 h-4 text-[#003B3A]" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1.5">{kpi.totalClassesInDeployedGrades} lớp</div>
              <div className="text-[11px] text-slate-500 mt-1">
                {kpi.totalStudents} HS · Đạt chuẩn: <span className="font-semibold text-emerald-700">{kpi.completedClassesCount}</span> lớp
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-[#00A19A]">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Kế hoạch mục tiêu</span>
                <Target className="w-4 h-4 text-[#00A19A]" />
              </div>
              <div className={`text-2xl font-bold mt-1.5 ${rateToneClass(kpi.goalsSubmittedRate)}`}>
                {fmtRate(kpi.goalsSubmittedRate)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Đã lập: <span className="font-semibold text-slate-800">{kpi.goalsSubmittedCount}</span> · Chưa lập: <span className="font-semibold text-rose-600">{kpi.goalsUnsubmittedCount}</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-[#008B85]">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Cố vấn 1:1 & Phản hồi</span>
                <MessageSquare className="w-4 h-4 text-[#008B85]" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1.5">
                {kpi.consultedStudentsCount} <span className="text-xs font-semibold text-[#00736E]">({fmtRate(kpi.consultedStudentsRate)})</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {kpi.consultationSessionsCount} lượt ({kpi.avgSessionsPerStudent}/HS) · PH: {kpi.feedbackTotalCount}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-[#0284C7]">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Cố vấn hướng nghiệp</span>
                <Compass className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1.5">
                {kpi.hollandCompletedCount} <span className="text-xs font-semibold text-sky-700">({fmtRate(kpi.hollandCompletedRate)})</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Khảo sát Holland · Chuyên sâu: <span className="font-semibold text-slate-800">{kpi.careerIntensiveCompletedCount}/{kpi.careerIntensiveAssignedCount}</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-emerald-600">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Tiến bộ & Rubric</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <div className={`text-2xl font-bold mt-1.5 ${rateToneClass(kpi.progressRateOnEvaluated)}`}>
                {fmtRate(kpi.progressRateOnEvaluated)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Rubric: <span className="font-semibold text-slate-800">{kpi.rubricEvaluatedCount}</span> HS (TB: {kpi.avgRubricScore ?? "—"}/4)
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 border-t-4 border-t-amber-500">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>GVCN ĐG & PHHS Ký</span>
                <HeartHandshake className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1.5">
                {kpi.gvcnReviewedCount} <span className="text-xs font-semibold text-slate-500">/ {kpi.parentSignedCount} ký</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                PHHS đồng hành: <span className="font-semibold text-amber-700">{kpi.parentAccompaniedCount} ({fmtRate(kpi.parentAccompaniedRate)})</span>
              </div>
            </div>
          </div>

          {/* TẦNG 2: GIÁM SÁT 3 TRỤ CỘT (GVCN - HỌC SINH - PHỤ HUYNH) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 tabular-nums">
            {[report.triPartyPillars.gvcn, report.triPartyPillars.student, report.triPartyPillars.parent].map((pillar, idx) => (
              <div key={idx} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#F1F5F9]">
                  <h3 className="text-sm font-bold text-[#003B3A]">{pillar.title}</h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200">
                    TB: {fmtRate(pillar.overallScore)}
                  </span>
                </div>
                <div className="space-y-3">
                  {pillar.metrics.map((m, mi) => (
                    <div key={mi}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600">{m.label}</span>
                        <span className="font-semibold text-slate-900">
                          {m.value}/{m.total} <span className={rateToneClass(m.rate)}>({fmtRate(m.rate)})</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColorClass(m.rate)}`}
                          style={{ width: `${Math.min(100, m.rate)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* TẦNG 3: BIỂU ĐỒ KHOA HỌC */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 tabular-nums">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-[#003B3A]">
                  So sánh tiến độ triển khai theo {report.byGrade.length > 0 ? "Khối" : "Cơ sở"} (%)
                </h3>
                <span className="text-[11px] text-slate-500">{report.meta.periodLabel}</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748B" }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px"
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="Lập mục tiêu (%)" fill="#003B3A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Cố vấn 1:1 (%)" fill="#00A19A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Holland (%)" fill="#0284C7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="PHHS đồng hành (%)" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A] mb-3">Phân bố Hướng nghiệp Holland (RIASEC)</h3>
                <div className="space-y-2.5">
                  {report.hollandDistribution.map(item => (
                    <div key={item.code} className="flex items-center gap-2.5 text-xs">
                      <span className="w-36 text-slate-600 truncate">{item.label}</span>
                      <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00A19A] rounded-full"
                          style={{ width: `${Math.min(100, item.percent)}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-semibold text-slate-800">
                        {item.count} ({fmtRate(item.percent)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#F1F5F9]">
                <div className="text-xs font-semibold text-[#003B3A] mb-2">Kết quả tiến bộ so với mục tiêu</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-between">
                    <span className="text-emerald-800">Đạt mục tiêu</span>
                    <span className="font-bold text-emerald-900">{kpi.achievedCount} HS</span>
                  </div>
                  <div className="p-2 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-between">
                    <span className="text-teal-800">Đang tiến bộ</span>
                    <span className="font-bold text-teal-900">{kpi.makingProgressCount} HS</span>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-between">
                    <span className="text-rose-800">Chưa tiến bộ</span>
                    <span className="font-bold text-rose-900">{kpi.noProgressCount} HS</span>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-600">Chưa đủ dữ liệu</span>
                    <span className="font-bold text-slate-800">{kpi.insufficientDataCount} HS</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* TẦNG 4: BẢNG SỔ CÁI HỌC THUẬT (SKY-LINE ACADEMIC LEDGER TABLE) */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: "CLASS", label: `Chi tiết theo lớp (${report.byClass.length})` },
                  { id: "GRADE", label: `Theo khối (${report.byGrade.length})` },
                  { id: "CAMPUS", label: `Theo cơ sở (${report.byCampus.length})` },
                  { id: "UNSUBMITTED", label: `HS chưa lập mục tiêu (${report.unsubmittedStudents.length})` },
                  { id: "ATTENTION", label: `HS cần hỗ trợ (${report.attentionStudents.length})` }
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTableTab(t.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tableTab === t.id
                        ? "bg-[#003B3A] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {(tableTab === "CLASS" || tableTab === "UNSUBMITTED" || tableTab === "ATTENTION") && (
                <div className="relative w-full md:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Tìm lớp, GVCN, tên hoặc mã HS..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E2E8F0] text-xs focus:outline-none focus:border-[#00A19A]"
                  />
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              {tableTab === "CLASS" && (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-3 px-3 text-white text-center">STT</th>
                      <th className="py-3 px-3 text-white">Cơ sở</th>
                      <th className="py-3 px-3 text-white">Lớp & Khối</th>
                      <th className="py-3 px-3 text-teal-100">GVCN / Cố vấn</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Sĩ số</th>
                      <th className="py-3 px-3 text-white text-right">Đã lập mục tiêu</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Chưa lập</th>
                      <th className="py-3 px-3 text-white text-right">Cố vấn 1:1 (HS / Lượt)</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Phản hồi</th>
                      <th className="py-3 px-3 text-white text-right">Holland / Chuyên sâu</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">Tiến bộ</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">Rubric (HS / TB)</th>
                      <th className="py-3 px-3 text-teal-100 text-right">GVCN ĐG</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">PHHS Ký / Đ.hành</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {filteredClasses.map((cls, idx) => (
                      <tr key={cls.classId} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                        <td className="py-3 px-3 text-center text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-3 font-semibold text-slate-700">{cls.campusCode}</td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-[#003B3A]">{cls.className}</span>
                          <span className="ml-1.5 text-[11px] text-slate-500">({cls.gradeLabel})</span>
                        </td>
                        <td className="py-3 px-3 text-slate-700">{cls.homeroomTeacherName}</td>
                        <td className="py-3 px-3 text-right font-medium text-slate-800">{cls.totalStudents}</td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-semibold text-slate-900">{cls.goalsSubmittedCount}</span>{" "}
                          <span className={`font-semibold ${rateToneClass(cls.goalsSubmittedRate)}`}>
                            ({fmtRate(cls.goalsSubmittedRate)})
                          </span>
                        </td>
                        <td className={`py-3 px-3 text-right font-semibold ${cls.goalsUnsubmittedCount > 0 ? "text-rose-600" : "text-slate-400"}`}>
                          {cls.goalsUnsubmittedCount}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-semibold text-slate-900">{cls.consultedStudentsCount}</span>{" "}
                          <span className="text-slate-500">({fmtRate(cls.consultedStudentsRate)})</span> ·{" "}
                          <span className="font-semibold text-[#00736E]">{cls.consultationSessionsCount}</span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span>{cls.feedbackTotalCount}</span>
                          {cls.feedbackPendingCount > 0 && (
                            <span className="ml-1 text-amber-600 font-semibold">({cls.feedbackPendingCount} chờ)</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span>{cls.hollandCompletedCount}</span> /{" "}
                          <span className="font-semibold text-sky-700">{cls.careerIntensiveCompletedCount}</span>
                        </td>
                        <td className={`py-3 px-3 text-right font-bold ${rateToneClass(cls.progressRate)}`}>
                          {fmtRate(cls.progressRate)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span>{cls.rubricEvaluatedCount}</span>
                          {cls.avgRubricScore !== null && (
                            <span className="text-slate-500"> ({cls.avgRubricScore})</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {cls.gvcnReviewedCount} <span className="text-slate-500">({fmtRate(cls.gvcnReviewedRate)})</span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span>{cls.parentSignedCount}</span> /{" "}
                          <span className="font-semibold text-amber-700">{cls.parentAccompaniedCount}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {(tableTab === "GRADE" || tableTab === "CAMPUS") && (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-3 px-3 text-white">{tableTab === "GRADE" ? "Khối triển khai" : "Cơ sở"}</th>
                      <th className="py-3 px-3 text-teal-100 text-center">Số lớp</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Sĩ số</th>
                      <th className="py-3 px-3 text-white text-right">Đã lập mục tiêu</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Chưa lập</th>
                      <th className="py-3 px-3 text-white text-right">Cố vấn 1:1 (HS / Lượt)</th>
                      <th className="py-3 px-3 text-teal-100 text-right">Phản hồi</th>
                      <th className="py-3 px-3 text-white text-right">Holland / Chuyên sâu</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">Tiến bộ</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">Rubric</th>
                      <th className="py-3 px-3 text-teal-100 text-right">GVCN ĐG</th>
                      <th className="py-3 px-3 text-[#5EEAD4] text-right">PHHS Ký / Đ.hành</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {(tableTab === "GRADE" ? report.byGrade : report.byCampus).map(row => (
                      <tr key={row.key} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                        <td className="py-3 px-3 font-bold text-[#003B3A]">
                          {row.subLabel ? `${row.subLabel} — ` : ""}{row.label}
                        </td>
                        <td className="py-3 px-3 text-center font-semibold">{row.totalClasses}</td>
                        <td className="py-3 px-3 text-right">{row.totalStudents}</td>
                        <td className="py-3 px-3 text-right">
                          {row.goalsSubmittedCount}{" "}
                          <span className={`font-semibold ${rateToneClass(row.goalsSubmittedRate)}`}>
                            ({fmtRate(row.goalsSubmittedRate)})
                          </span>
                        </td>
                        <td className={`py-3 px-3 text-right font-semibold ${row.goalsUnsubmittedCount > 0 ? "text-rose-600" : "text-slate-400"}`}>
                          {row.goalsUnsubmittedCount}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {row.consultedStudentsCount} ({fmtRate(row.consultedStudentsRate)}) · <strong>{row.consultationSessionsCount}</strong>
                        </td>
                        <td className="py-3 px-3 text-right">{row.feedbackTotalCount}</td>
                        <td className="py-3 px-3 text-right">
                          {row.hollandCompletedCount} ({fmtRate(row.hollandCompletedRate)}) / <strong>{row.careerIntensiveCompletedCount}</strong>
                        </td>
                        <td className={`py-3 px-3 text-right font-bold ${rateToneClass(row.progressRate)}`}>
                          {fmtRate(row.progressRate)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {row.rubricEvaluatedCount} ({row.avgRubricScore ?? "—"})
                        </td>
                        <td className="py-3 px-3 text-right">
                          {row.gvcnReviewedCount} ({fmtRate(row.gvcnReviewedRate)})
                        </td>
                        <td className="py-3 px-3 text-right">
                          {row.parentSignedCount} / <strong className="text-amber-700">{row.parentAccompaniedCount}</strong> ({fmtRate(row.parentAccompaniedRate)})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tableTab === "UNSUBMITTED" && (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-3 px-3 text-white text-center">STT</th>
                      <th className="py-3 px-3 text-white">Cơ sở</th>
                      <th className="py-3 px-3 text-white">Lớp</th>
                      <th className="py-3 px-3 text-teal-100">Mã HS</th>
                      <th className="py-3 px-3 text-white">Họ và tên học sinh</th>
                      <th className="py-3 px-3 text-teal-100">GVCN phụ trách</th>
                      <th className="py-3 px-3 text-teal-100 text-center">Cố vấn 1:1</th>
                      <th className="py-3 px-3 text-teal-100 text-center">Holland</th>
                      <th className="py-3 px-3 text-[#5EEAD4]">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {filteredUnsubmitted.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-500">
                          Không có học sinh nào chưa lập mục tiêu trong phạm vi đang chọn.
                        </td>
                      </tr>
                    ) : (
                      filteredUnsubmitted.map((st, idx) => (
                        <tr key={st.studentId} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 text-center text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-3 font-medium">{st.campusCode}</td>
                          <td className="py-3 px-3 font-bold text-[#003B3A]">{st.className}</td>
                          <td className="py-3 px-3 text-slate-600">{st.studentCode}</td>
                          <td className="py-3 px-3 font-semibold text-slate-900">{st.studentName}</td>
                          <td className="py-3 px-3 text-slate-700">{st.homeroomTeacherName}</td>
                          <td className="py-3 px-3 text-center">{st.consultedSessions} lượt</td>
                          <td className="py-3 px-3 text-center">{st.hollandCompleted ? "Đã làm" : "Chưa làm"}</td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold text-[11px]">
                              Chưa lập mục tiêu
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {tableTab === "ATTENTION" && (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-3 px-3 text-white text-center">STT</th>
                      <th className="py-3 px-3 text-white">Cơ sở</th>
                      <th className="py-3 px-3 text-white">Lớp</th>
                      <th className="py-3 px-3 text-teal-100">Mã HS</th>
                      <th className="py-3 px-3 text-white">Họ và tên học sinh</th>
                      <th className="py-3 px-3 text-teal-100">GVCN phụ trách</th>
                      <th className="py-3 px-3 text-[#5EEAD4]">Lý do cần ưu tiên hỗ trợ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {filteredAttention.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          Không ghi nhận học sinh thuộc nhóm cảnh báo đỏ / cần hỗ trợ khẩn trong kỳ này.
                        </td>
                      </tr>
                    ) : (
                      filteredAttention.map((st, idx) => (
                        <tr key={st.studentId} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 text-center text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-3 font-medium">{st.campusCode}</td>
                          <td className="py-3 px-3 font-bold text-[#003B3A]">{st.className}</td>
                          <td className="py-3 px-3 text-slate-600">{st.studentCode}</td>
                          <td className="py-3 px-3 font-semibold text-slate-900">{st.studentName}</td>
                          <td className="py-3 px-3 text-slate-700">{st.homeroomTeacherName}</td>
                          <td className="py-3 px-3 text-rose-700">{st.reasons.join("; ")}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* TẦNG 5: NHẬN XÉT & KHUYẾN NGHỊ TỰ ĐỘNG */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] border-t-4 border-t-emerald-600 p-4 shadow-xs">
              <h4 className="text-xs font-bold text-emerald-800 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Điểm sáng nổi bật</span>
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                {report.autoInsights.highlights.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] border-t-4 border-t-amber-500 p-4 shadow-xs">
              <h4 className="text-xs font-bold text-amber-800 mb-2 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Điểm nghẽn cần lưu ý</span>
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                {report.autoInsights.bottlenecks.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#003B3A] p-4 shadow-xs">
              <h4 className="text-xs font-bold text-[#003B3A] mb-2 flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#00A19A]" />
                <span>Đề xuất hành động kỳ tới</span>
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                {report.autoInsights.recommendations.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
