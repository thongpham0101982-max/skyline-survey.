"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Download, Filter, RefreshCw, Target } from "lucide-react"
import {
  BelowStandardKpiPayload,
  CoreSubjectKey,
  HierarchyNodeRow,
  KPI_PERIOD_MAP,
  KPI_PERIODS,
  KPI_WAVE_MAP,
  KPI_WAVES,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
  StudentDrilldownItem,
} from "@/lib/below-standard-kpi/types"
import { HierarchyLedgerTable } from "./HierarchyLedgerTable"
import { KpiHeadlineCards } from "./KpiHeadlineCards"
import { KpiTrendCharts } from "./KpiTrendCharts"
import { StudentDrilldownDrawer } from "./StudentDrilldownDrawer"
import { EmptyState } from "@/components/ui/EmptyState"
import { useFilterCatalogs } from "@/hooks/useFilterCatalogs"

const LEVEL_OPTIONS: Array<{ value: LevelFilterCode; label: string }> = [
  { value: "ALL", label: "Tất cả bậc học (K-12)" },
  { value: "TIEU_HOC", label: "Tiểu học (Chuẩn ≥ 7,0)" },
  { value: "THCS", label: "THCS (Chuẩn ≥ 5,0)" },
  { value: "THPT", label: "THPT (Chuẩn ≥ 5,0)" },
]

export function BelowStandardKpiClient() {
  const { academicYears: catalogYears, campuses: catalogCampuses } = useFilterCatalogs()
  const [academicYearId, setAcademicYearId] = useState<string>("")
  const [campusId, setCampusId] = useState<string>("")
  const [level, setLevel] = useState<LevelFilterCode | "">("")
  const [grade, setGrade] = useState<string>("")
  const [classId, setClassId] = useState<string>("")
  const [evaluationPeriod, setEvaluationPeriod] = useState<KpiPeriodCode>("GK1")
  const [wave, setWave] = useState<KpiWaveCode>("DOT_1")
  const [kpiTarget, setKpiTarget] = useState<number>(70)

  const [data, setData] = useState<BelowStandardKpiPayload | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState<boolean>(false)

  const hasSelectedFilter = Boolean(academicYearId || campusId || level || grade || classId)
  const effectiveLevel: LevelFilterCode = (level || "ALL") as LevelFilterCode

  // Drilldown Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTitle, setDrawerTitle] = useState("")
  const [drawerSubtitle, setDrawerSubtitle] = useState("")
  const [drawerLoading, setDrawerLoading] = useState(false)
  const [drawerItems, setDrawerItems] = useState<StudentDrilldownItem[]>([])

  const buildQueryParams = useCallback(
    (extra?: Record<string, string>) => {
      const params = new URLSearchParams()
      if (academicYearId) params.set("academicYearId", academicYearId)
      if (campusId && campusId !== "ALL") params.set("campusId", campusId)
      if (level && level !== "ALL") params.set("level", level)
      if (grade && grade !== "ALL") params.set("grade", grade)
      if (classId && classId !== "ALL") params.set("classId", classId)
      params.set("evaluationPeriod", evaluationPeriod)
      params.set("wave", wave)
      params.set("kpiTarget", String(kpiTarget))
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (v !== undefined && v !== "") params.set(k, v)
        }
      }
      return params
    },
    [academicYearId, campusId, level, grade, classId, evaluationPeriod, wave, kpiTarget]
  )

  const fetchSummary = useCallback(async () => {
    if (!hasSelectedFilter) {
      setData(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const qs = buildQueryParams({ view: "summary" })
      const res = await fetch(`/api/admin/below-standard-kpi?${qs.toString()}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải dữ liệu thống kê KPI")
      }
      const payload = json.data as BelowStandardKpiPayload
      setData(payload)
    } catch (err: any) {
      setError(err?.message || "Lỗi kết nối máy chủ")
    } finally {
      setLoading(false)
    }
  }, [buildQueryParams, hasSelectedFilter])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  const openDrilldown = async (params: {
    subjectKey: CoreSubjectKey | "ALL"
    mode: "BELOW_PERIOD" | "WAVE_COHORT" | "WAVE_IMPROVED" | "WAVE_STILL_BELOW"
    title: string
    subtitle?: string
    targetCampusId?: string
    targetGradeNumber?: number
    targetClassId?: string
  }) => {
    setDrawerOpen(true)
    setDrawerTitle(params.title)
    setDrawerSubtitle(params.subtitle || "")
    setDrawerLoading(true)
    setDrawerItems([])
    try {
      const extra: Record<string, string> = {
        view: "drilldown",
        subjectKey: params.subjectKey,
        mode: params.mode,
      }
      if (params.targetCampusId) extra.targetCampusId = params.targetCampusId
      if (params.targetGradeNumber !== undefined) {
        extra.targetGradeNumber = String(params.targetGradeNumber)
      }
      if (params.targetClassId) extra.targetClassId = params.targetClassId

      const qs = buildQueryParams(extra)
      const res = await fetch(`/api/admin/below-standard-kpi?${qs.toString()}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải danh sách học sinh")
      }
      setDrawerItems(json.data?.items || [])
    } catch (err) {
      console.error(err)
      setDrawerItems([])
    } finally {
      setDrawerLoading(false)
    }
  }

  const handleOpenRowDrilldown = ({
    node,
    subjectKey,
    mode,
  }: {
    node: HierarchyNodeRow
    subjectKey: CoreSubjectKey | "ALL"
    mode: "BELOW_PERIOD" | "WAVE_COHORT"
  }) => {
    const periodLabel = KPI_PERIOD_MAP[evaluationPeriod].label
    const waveLabel = KPI_WAVE_MAP[wave].label
    const subText =
      subjectKey === "MATH"
        ? "Môn Toán"
        : subjectKey === "LIT"
          ? "Môn Tiếng Việt / Ngữ văn"
          : subjectKey === "ENG"
            ? "Môn Tiếng Anh"
            : "3 môn cốt lõi"

    openDrilldown({
      subjectKey,
      mode,
      title: `${node.label} — ${subText}`,
      subtitle:
        mode === "BELOW_PERIOD"
          ? `Danh sách HS có điểm dưới chuẩn tại ${periodLabel}`
          : `Danh sách HS dưới chuẩn kỳ gốc theo dõi tiến bộ (${waveLabel})`,
      targetCampusId: node.campusId,
      targetGradeNumber: node.gradeNumber,
      targetClassId: node.classId,
    })
  }

  const handleExportExcel = async () => {
    setExporting(true)
    try {
      const qs = buildQueryParams()
      const res = await fetch(`/api/admin/below-standard-kpi/export?${qs.toString()}`)
      if (!res.ok) throw new Error("Không thể xuất file Excel")
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `KPI_HS_DuoiChuan_TienBo_${evaluationPeriod}_${wave}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error(err)
    } finally {
      setExporting(false)
    }
  }

  const availableClassesForSelectedGrade = (data?.availableFilters.classes || []).filter((c) => {
    if (grade && grade !== "ALL" && c.grade !== `Khối ${grade}`) return false
    return true
  })
  const yearOptions = data?.availableFilters.academicYears?.length ? data.availableFilters.academicYears : catalogYears
  const campusOptions = data?.availableFilters.campuses?.length ? data.availableFilters.campuses : catalogCampuses

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-6 space-y-5">
      {/* Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-xs p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#008B85]">
              Phân tích tổng hợp · Chỉ tiêu KPI học thuật Sky-Line
            </div>
            <h1 className="text-xl font-bold text-[#003B3A] mt-1">
              Thống kê học sinh dưới chuẩn &amp; Tỷ lệ tiến bộ theo môn học
            </h1>
            <p className="text-xs text-slate-600 mt-1 max-w-3xl">
              Đo lường độc lập 3 môn cốt lõi (Toán, Tiếng Việt / Ngữ văn, Tiếng Anh —{" "}
              <strong className="text-slate-800">CS3 quy đổi ESL về thang 10 chuẩn Tiếng Anh</strong>) theo chuẩn{" "}
              <strong className="text-slate-800">Tiểu học ≥ 7,0</strong> ·{" "}
              <strong className="text-slate-800">THCS / THPT ≥ 5,0</strong>. Tỷ lệ tiến bộ chỉ tính
              trên nhóm HS có điểm dưới chuẩn ở kỳ gốc và đạt/vượt chuẩn ở kỳ đối sánh.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {data?.scope.canExportExcel && (
              <button
                type="button"
                disabled={exporting || loading}
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-medium hover:bg-[#002928] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting ? "Đang xuất..." : "Xuất Excel đa sheet"}
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={fetchSummary}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-slate-700 text-xs font-medium hover:border-[#00A19A] hover:text-[#003B3A] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Tải lại
            </button>
          </div>
        </div>

        {/* Filter Strip */}
        <div className="mt-4 pt-4 border-t border-[#F1F5F9] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            {/* Năm học */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Năm học
              </label>
              <select
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value)
                  setGrade("")
                  setClassId("")
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
              >
                <option value="">-- Chọn năm học --</option>
                {yearOptions.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Cơ sở */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Cơ sở
              </label>
              <select
                value={campusId}
                disabled={Boolean(
                  data?.scope.isCampusRestricted &&
                    (data?.availableFilters.campuses.length || 0) <= 1
                )}
                onChange={(e) => {
                  setCampusId(e.target.value)
                  setClassId("")
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A] disabled:bg-slate-50"
              >
                <option value="">-- Chọn cơ sở --</option>
                {!data?.scope.isCampusRestricted && <option value="ALL">Toàn hệ thống</option>}
                {campusOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.campusCode ? `${c.campusCode} — ` : ""}{c.campusName}
                  </option>
                ))}
              </select>
            </div>

            {/* Bậc học */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Bậc học
              </label>
              <select
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value as LevelFilterCode | "")
                  setGrade("")
                  setClassId("")
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
              >
                <option value="">-- Chọn bậc học --</option>
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Khối */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Khối lớp
              </label>
              <select
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value)
                  setClassId("")
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
              >
                <option value="">-- Chọn khối --</option>
                <option value="ALL">Tất cả khối</option>
                {(data?.availableFilters.grades || []).map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Lớp */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Lớp học
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
              >
                <option value="">-- Chọn lớp --</option>
                <option value="ALL">Tất cả lớp</option>
                {availableClassesForSelectedGrade.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.className} ({cls.campusCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Mục tiêu KPI */}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Chỉ tiêu KPI tiến bộ (%)
              </label>
              <div className="relative">
                <Target className="w-3.5 h-3.5 text-[#008B85] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <select
                  value={kpiTarget}
                  onChange={(e) => setKpiTarget(Number(e.target.value))}
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A] tabular-nums"
                >
                  {[50, 60, 65, 70, 75, 80, 85, 90].map((v) => (
                    <option key={v} value={v}>
                      Mục tiêu ≥ {v}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Segmented Selectors: Kỳ thống kê dưới chuẩn + Đợt đối sánh KPI tiến bộ */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                <Filter className="w-3.5 h-3.5 text-[#008B85]" />
                Kỳ thống kê dưới chuẩn:
              </span>
              <div className="inline-flex flex-wrap rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 text-xs">
                {KPI_PERIODS.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => setEvaluationPeriod(p.code)}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      evaluationPeriod === p.code
                        ? "bg-[#003B3A] text-white"
                        : "text-slate-600 hover:text-[#003B3A]"
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-600">
                Đợt đối sánh KPI tiến bộ:
              </span>
              <div className="inline-flex flex-wrap rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 text-xs">
                {KPI_WAVES.map((w) => (
                  <button
                    key={w.code}
                    type="button"
                    onClick={() => setWave(w.code)}
                    title={w.description}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      wave === w.code
                        ? "bg-[#00A19A] text-white"
                        : "text-slate-600 hover:text-[#003B3A]"
                    }`}
                  >
                    {w.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-[#E11D48] rounded-2xl p-4 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-52 bg-white rounded-2xl border border-[#E2E8F0] p-5 animate-pulse"
            >
              <div className="h-4 w-1/2 bg-slate-200 rounded mb-4" />
              <div className="h-8 w-2/3 bg-slate-200 rounded mb-3" />
              <div className="h-4 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Blank Filter Prompt */}
      {!hasSelectedFilter && (
        <EmptyState
          variant="filter-required"
          description="Vui lòng chọn Năm học, Cơ sở hoặc Bậc học trên thanh bộ lọc phía trên để xem thống kê học sinh dưới chuẩn và KPI tiến bộ."
        />
      )}

      {/* Main Dashboard Content */}
      {hasSelectedFilter && data && (
        <>
          <KpiHeadlineCards
            systemNode={data.systemNode}
            selectedPeriod={evaluationPeriod}
            selectedWave={wave}
            level={effectiveLevel}
            kpiTarget={kpiTarget}
            onOpenDrilldown={(p) =>
              openDrilldown({
                ...p,
                subtitle: `${data.filters.academicYearName} · Bấm chọn từng dòng để rà soát điểm 5 kỳ`,
              })
            }
          />

          <KpiTrendCharts
            periodTrend={data.periodTrend}
            campusComparison={data.campusComparison}
            gradeComparison={data.gradeComparison}
            selectedWave={wave}
            level={effectiveLevel}
            kpiTarget={kpiTarget}
          />

          <HierarchyLedgerTable
            systemNode={data.systemNode}
            campusRows={data.campusRows}
            gradeRows={data.gradeRows}
            classRows={data.classRows}
            selectedPeriod={evaluationPeriod}
            selectedWave={wave}
            level={effectiveLevel}
            kpiTarget={kpiTarget}
            onOpenRowDrilldown={handleOpenRowDrilldown}
          />
        </>
      )}

      {/* Student Drilldown Drawer */}
      <StudentDrilldownDrawer
        open={drawerOpen}
        title={drawerTitle}
        subtitle={drawerSubtitle}
        loading={drawerLoading}
        items={drawerItems}
        selectedPeriod={evaluationPeriod}
        selectedWave={wave}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  )
}
