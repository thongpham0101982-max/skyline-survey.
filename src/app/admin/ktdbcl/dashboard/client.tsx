"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import {
  BarChart3,
  Trophy,
  Users,
  Award,
  CheckCircle2,
  Search,
  X,
  Download,
  RotateCcw,
  AlertCircle,
  Loader2,
  Building2,
  Layers,
  Calendar,
  ChevronRight,
  Info,
  ShieldAlert,
  ExternalLink,
} from "lucide-react"
import type {
  AwardTierStatRow,
  CampusStatRow,
  ExamDashboardTableRow,
  ExamDetailAwardItem,
  ScopeKey,
  ScopeStatRow,
} from "@/lib/ktdbcl/exam-dashboard-engine"
import {
  AwardStructurePieChart,
  CampusComparisonChart,
  ScopeHorizontalBarChart,
} from "./charts"
import { EmptyState } from "@/components/ui/EmptyState"

interface DashboardApiResponse {
  kpis: {
    totalExams: number
    totalAwardedStudents: number
    totalAwards: number
    examsWithAwards: number
  }
  scopeStats: ScopeStatRow[]
  otherScopeStats: ScopeStatRow[]
  unclassifiedScopeStat: ScopeStatRow | null
  campusStats: CampusStatRow[]
  awardStructure: AwardTierStatRow[]
  table: {
    rows: ExamDashboardTableRow[]
    total: number
    page: number
    pageSize: number
    totalPages: number
  }
  dataQuality: {
    unclassifiedScopeExamCount: number
    unclassifiedAwardTierCount: number
    unassignedCampusExamCount: number
    campusHistoryNote: string
    multiScopeExplanation: string
  }
  meta: {
    academicYearId: string
    academicYearName: string
    campusId: string
    campusScopeLabel: string
    isCampusRestricted: boolean
    canViewStudentList: boolean
  }
  filterOptions: {
    academicYears: { id: string; name: string; status: string }[]
    campuses: { id: string; campusCode: string; campusName: string }[]
    categories: { id: string; name: string; code: string }[]
  }
}

interface ExamDetailResponse {
  exam: {
    id: string
    code: string
    name: string
    categoryName: string
    scopes: { key: ScopeKey; label: string; originalLabel: string }[]
    statusLabel: string
    isCompleted: boolean
    registeredCount: number
  }
  summary: {
    totalAwards: number
    totalAwardedStudents: number
    individualAwards: number
    teamAwards: number
  }
  awards: ExamDetailAwardItem[]
  canViewStudentList: boolean
}

interface ExamDashboardClientProps {
  initialYearId: string
  initialCampusId: string
  academicYears: { id: string; name: string; status: string }[]
}

const STATUS_BADGE_CLASS: Record<ExamDashboardTableRow["statusKey"], string> = {
  COMPLETED: "bg-emerald-50 text-[#059669] border-emerald-200",
  ACTIVE: "bg-[#F0FDFA] text-[#00736E] border-[#CCFBF1]",
  UPCOMING: "bg-amber-50 text-[#D97706] border-amber-200",
  ENDED: "bg-slate-100 text-slate-600 border-slate-200",
  UNSCHEDULED: "bg-slate-50 text-slate-500 border-slate-200",
}

export function ExamDashboardClient({
  initialYearId,
  initialCampusId,
  academicYears: initialAcademicYears,
}: ExamDashboardClientProps) {
  const [yearId, setYearId] = useState<string>("")
  const [campusId, setCampusId] = useState<string>("")
  const [scope, setScope] = useState<string>("")
  const [categoryId, setCategoryId] = useState<string>("")
  const [searchInput, setSearchInput] = useState<string>("")
  const [debouncedSearch, setDebouncedSearch] = useState<string>("")
  const [page, setPage] = useState<number>(1)
  const pageSize = 20

  const [data, setData] = useState<DashboardApiResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string>("")

  // Detail modal state (preserves all filters when opened/closed)
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null)
  const [detailData, setDetailData] = useState<ExamDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState<boolean>(false)
  const [detailError, setDetailError] = useState<string>("")

  const abortRef = useRef<AbortController | null>(null)
  const hasSelectedFilter = Boolean(yearId || campusId || scope || categoryId || debouncedSearch)

  // Listen to explicit user-driven global SSM academic year changes (Blank-First: no auto-hydration on mount)
  useEffect(() => {
    const syncYear = () => {
      try {
        const stored = localStorage.getItem("selectedAcademicYear")
        if (stored && initialAcademicYears.some((y) => y.id === stored)) {
          setYearId(stored)
          setPage(1)
        }
      } catch {}
    }
    window.addEventListener("academicYearChanged", syncYear)
    return () => window.removeEventListener("academicYearChanged", syncYear)
  }, [initialAcademicYears])

  // Debounce table-only search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchDashboard = useCallback(async () => {
    if (!hasSelectedFilter) {
      setData(null)
      setLoading(false)
      return
    }
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setErrorMsg("")
    try {
      const params = new URLSearchParams()
      if (yearId && yearId !== "ALL") params.set("yearId", yearId)
      if (campusId && campusId !== "ALL") params.set("campusId", campusId)
      if (scope && scope !== "ALL") params.set("scope", scope)
      if (categoryId && categoryId !== "ALL") params.set("categoryId", categoryId)
      if (debouncedSearch) params.set("search", debouncedSearch)
      params.set("page", String(page))
      params.set("pageSize", String(pageSize))

      const res = await fetch(`/api/admin/ktdbcl/exam-dashboard?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể tải dữ liệu Dashboard kỳ thi.")
      }
      setData(json)
      if (json?.meta?.isCampusRestricted && json?.meta?.campusId && json.meta.campusId !== campusId) {
        setCampusId(json.meta.campusId)
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return
      setErrorMsg(err?.message || "Đã xảy ra lỗi khi tải dữ liệu.")
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [yearId, campusId, scope, categoryId, debouncedSearch, page, hasSelectedFilter])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  const handleYearChange = (nextYearId: string) => {
    setYearId(nextYearId)
    setCategoryId("")
    setPage(1)
    try {
      localStorage.setItem("selectedAcademicYear", nextYearId)
      document.cookie = `selectedAcademicYear=${nextYearId}; path=/; max-age=31536000; SameSite=Lax`
      window.dispatchEvent(new Event("academicYearChanged"))
    } catch {}
  }

  const handleResetFilters = () => {
    setYearId("")
    setCampusId("")
    setScope("")
    setCategoryId("")
    setSearchInput("")
    setDebouncedSearch("")
    setPage(1)
  }

  const handleToggleScopeFromChart = (clickedScope: ScopeKey) => {
    setScope((prev) => (prev === clickedScope ? "ALL" : clickedScope))
    setPage(1)
  }

  const canSwitchCampus = !(data?.meta?.isCampusRestricted && (data?.filterOptions?.campuses?.length || 0) <= 1)

  const handleToggleCampusFromChart = (clickedCampusId: string) => {
    if (!canSwitchCampus) return
    setCampusId((prev) => (prev === clickedCampusId ? "ALL" : clickedCampusId))
    setPage(1)
  }

  const handleExportCsv = () => {
    const params = new URLSearchParams()
    params.set("mode", "csv")
    if (yearId) params.set("yearId", yearId)
    if (campusId && campusId !== "ALL") params.set("campusId", campusId)
    if (scope && scope !== "ALL") params.set("scope", scope)
    if (categoryId) params.set("categoryId", categoryId)
    if (debouncedSearch) params.set("search", debouncedSearch)
    window.location.href = `/api/admin/ktdbcl/exam-dashboard?${params.toString()}`
  }

  const openExamDetail = async (examId: string) => {
    setSelectedExamId(examId)
    setDetailData(null)
    setDetailError("")
    setDetailLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("mode", "detail")
      params.set("examId", examId)
      if (yearId) params.set("yearId", yearId)
      if (campusId && campusId !== "ALL") params.set("campusId", campusId)
      if (scope && scope !== "ALL") params.set("scope", scope)

      const res = await fetch(`/api/admin/ktdbcl/exam-dashboard?${params.toString()}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể tải chi tiết kỳ thi.")
      }
      setDetailData(json)
    } catch (err: any) {
      setDetailError(err?.message || "Không thể tải chi tiết kỳ thi.")
    } finally {
      setDetailLoading(false)
    }
  }

  const hasActiveFilters =
    (campusId !== "ALL" && !(data?.meta?.isCampusRestricted && data?.filterOptions?.campuses?.length === 1)) ||
    scope !== "ALL" ||
    Boolean(categoryId) ||
    Boolean(debouncedSearch)

  const academicYears = data?.filterOptions?.academicYears || initialAcademicYears
  const campuses = data?.filterOptions?.campuses || []
  const categories = data?.filterOptions?.categories || []

  const allScopeBars: ScopeStatRow[] = [
    ...(data?.scopeStats || []),
    ...(data?.otherScopeStats || []),
    ...(data?.unclassifiedScopeStat ? [data.unclassifiedScopeStat] : []),
  ]
  const maxScopeMetric = Math.max(
    1,
    ...allScopeBars.map((s) => Math.max(s.awardCount, s.studentCount, s.examCount))
  )

  const campusStats = data?.campusStats || []
  const maxCampusMetric = Math.max(
    1,
    ...campusStats.map((c) => Math.max(c.awardCount, c.studentCount))
  )
  const totalCampusAwardsSum = Math.max(
    1,
    campusStats.reduce((acc, c) => acc + c.awardCount, 0)
  )

  const awardTiers = (data?.awardStructure || []).filter(
    (t) => t.key !== "CHUA_PHAN_LOAI" || t.count > 0
  )
  const totalAwardTiers = Math.max(
    1,
    awardTiers.reduce((acc, t) => acc + t.count, 0)
  )
  const examWithAwardsPct =
    data && data.kpis.totalExams > 0
      ? Math.round((data.kpis.examsWithAwards / data.kpis.totalExams) * 100)
      : 0

  return (
    <div className="space-y-4">
      {/* 1. Top Filter Bar (Academic Ledger Card) */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#003B3A] flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 text-[#008B85]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#003B3A]">
                Dashboard kỳ thi &amp; Thành tích học sinh
              </h2>
              <p className="text-xs text-slate-500">
                Tổng hợp dữ liệu chính thức theo năm học, cơ sở và cấp thi
                {data?.meta?.campusScopeLabel ? ` • Phạm vi: ${data.meta.campusScopeLabel}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || !data}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#002928] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              title="Xuất toàn bộ danh sách kỳ thi khớp bộ lọc và tìm kiếm sang CSV UTF-8"
            >
              <Download className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="space-y-1">
            <label htmlFor="exam-dash-year" className="flex items-center gap-1.5 font-medium text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-[#008B85]" aria-hidden="true" />
              <span>Năm học</span>
            </label>
            <select
              id="exam-dash-year"
              value={yearId}
              onChange={(e) => handleYearChange(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00A19A] focus:bg-white rounded-xl px-3 py-2 font-semibold text-[#003B3A] outline-none"
            >
              <option value="">-- Chọn năm học --</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  Năm học {y.name} {y.status === "ACTIVE" ? "(Hiện hành)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exam-dash-campus" className="flex items-center gap-1.5 font-medium text-slate-600">
              <Building2 className="w-3.5 h-3.5 text-[#008B85]" aria-hidden="true" />
              <span>Cơ sở</span>
            </label>
            <select
              id="exam-dash-campus"
              value={campusId}
              disabled={Boolean(data?.meta?.isCampusRestricted && campuses.length <= 1)}
              onChange={(e) => {
                setCampusId(e.target.value)
                setPage(1)
              }}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00A19A] focus:bg-white rounded-xl px-3 py-2 font-medium text-slate-800 outline-none disabled:opacity-75 disabled:cursor-not-allowed"
            >
              <option value="">-- Chọn cơ sở --</option>
              {(!data?.meta?.isCampusRestricted || campuses.length > 1) && (
                <option value="ALL">
                  {data?.meta?.isCampusRestricted
                    ? `Tất cả cơ sở được cấp quyền (${campuses.length})`
                    : "Toàn hệ thống"}
                </option>
              )}
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.campusName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exam-dash-scope" className="flex items-center gap-1.5 font-medium text-slate-600">
              <Award className="w-3.5 h-3.5 text-[#008B85]" aria-hidden="true" />
              <span>Cấp thi</span>
            </label>
            <select
              id="exam-dash-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value)
                setPage(1)
              }}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00A19A] focus:bg-white rounded-xl px-3 py-2 font-medium text-slate-800 outline-none"
            >
              <option value="">-- Chọn cấp thi --</option>
              <option value="ALL">Tất cả cấp thi</option>
              <option value="TRUONG">Trường</option>
              <option value="PHUONG_XA">Phường/Xã</option>
              <option value="THANH_PHO">Thành phố</option>
              <option value="QUOC_GIA">Quốc gia</option>
              <option value="CAP_KHAC">Cấp khác (Quốc tế, Khu vực...)</option>
              <option value="CHUA_PHAN_LOAI">Chưa phân loại</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exam-dash-category" className="flex items-center gap-1.5 font-medium text-slate-600">
              <Layers className="w-3.5 h-3.5 text-[#008B85]" aria-hidden="true" />
              <span>Danh mục</span>
            </label>
            <select
              id="exam-dash-category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                setPage(1)
              }}
              className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00A19A] focus:bg-white rounded-xl px-3 py-2 font-medium text-slate-800 outline-none"
            >
              <option value="">-- Chọn danh mục --</option>
              <option value="ALL">Tất cả danh mục</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Error State */}
      {errorMsg && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-[#E11D48]">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchDashboard}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-[#E11D48] font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {!hasSelectedFilter ? (
        <EmptyState
          variant="filter-required"
          title="Chọn tiêu chí lọc để xem Dashboard kỳ thi"
          description="Vui lòng chọn Năm học, Cơ sở, Cấp thi hoặc Danh mục để tải số liệu tổng hợp, biểu đồ và bảng kỳ thi."
        />
      ) : (
      <>
      {/* 2. KPI Strip (4 Key Indicators with Academic Ledger left accent) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        {[
          {
            label: "Số kỳ thi",
            value: data?.kpis.totalExams ?? 0,
            sub:
              data && data.kpis.totalExams > 0 && data.kpis.totalAwards === 0
                ? "Chưa có giải chính thức"
                : "Trong phạm vi đang lọc",
            icon: Layers,
            accent: "text-[#003B3A]",
            borderAccent: "border-l-[#003B3A]",
            iconBg: "bg-[#F0FDFA] border-[#CCFBF1]",
            showProgress: false,
          },
          {
            label: "Số học sinh đạt giải",
            value: data?.kpis.totalAwardedStudents ?? 0,
            sub: "Học sinh duy nhất (đã loại trùng)",
            icon: Users,
            accent: "text-[#00736E]",
            borderAccent: "border-l-[#00A19A]",
            iconBg: "bg-[#F0FDFA] border-[#CCFBF1]",
            showProgress: false,
          },
          {
            label: "Tổng số giải",
            value: data?.kpis.totalAwards ?? 0,
            sub: "Giải chính thức (đồng đội tính 1 giải)",
            icon: Trophy,
            accent: "text-[#059669]",
            borderAccent: "border-l-[#059669]",
            iconBg: "bg-emerald-50 border-emerald-200",
            showProgress: false,
          },
          {
            label: "Kỳ thi có giải",
            value: data?.kpis.examsWithAwards ?? 0,
            sub:
              data && data.kpis.totalExams > 0
                ? `${examWithAwardsPct}% tổng số kỳ thi`
                : "Tỷ lệ kỳ thi đã có kết quả",
            icon: CheckCircle2,
            accent: "text-[#008B85]",
            borderAccent: "border-l-[#008B85]",
            iconBg: "bg-[#F0FDFA] border-[#CCFBF1]",
            showProgress: true,
          },
        ].map((kpi) => {
          const Icon = kpi.icon
          return (
            <div
              key={kpi.label}
              className={`bg-white rounded-2xl border border-[#E2E8F0] border-l-4 ${kpi.borderAccent} shadow-xs p-4 flex flex-col justify-between gap-2`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                  <div className={`text-2xl font-bold mt-1 ${kpi.accent}`}>
                    {loading && !data ? "—" : kpi.value.toLocaleString("vi-VN")}
                  </div>
                </div>
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${kpi.iconBg}`}
                >
                  <Icon className={`w-4 h-4 ${kpi.accent}`} />
                </div>
              </div>
              <div className="space-y-1">
                {kpi.showProgress && (
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#008B85] rounded-full transition-all duration-300"
                      style={{ width: `${examWithAwardsPct}%` }}
                    />
                  </div>
                )}
                <p className="text-[11px] text-slate-500 truncate" title={kpi.sub}>
                  {kpi.sub}
                </p>
              </div>
            </div>
          )
        })}
      </section>

      {/* Data Quality / Missing Classification Banner */}
      {data &&
        (data.dataQuality.unclassifiedScopeExamCount > 0 ||
          data.dataQuality.unclassifiedAwardTierCount > 0 ||
          (campusId !== "ALL" && data.dataQuality.unassignedCampusExamCount > 0)) && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-900 tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#D97706]">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Ghi chú phân loại dữ liệu:</span>
            </span>
            {data.dataQuality.unclassifiedScopeExamCount > 0 && (
              <span>
                <strong>{data.dataQuality.unclassifiedScopeExamCount}</strong> kỳ thi chưa phân loại cấp thi
              </span>
            )}
            {data.dataQuality.unclassifiedAwardTierCount > 0 && (
              <span>
                <strong>{data.dataQuality.unclassifiedAwardTierCount}</strong> giải thưởng thiếu hạng giải
              </span>
            )}
            {campusId !== "ALL" && data.dataQuality.unassignedCampusExamCount > 0 && (
              <span>
                <strong>{data.dataQuality.unassignedCampusExamCount}</strong> kỳ thi ngoài hệ thống chưa khai báo phạm vi cơ sở (không gán tùy ý)
              </span>
            )}
          </div>
        )}

      {/* 3. Interactive Colorful Bar Chart — Thống kê thành tích theo Cơ sở */}
      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs py-12 flex items-center justify-center text-slate-400 text-xs gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
          <span>Đang tổng hợp biểu đồ theo cơ sở...</span>
        </div>
      ) : (
        <CampusComparisonChart
          campusStats={campusStats}
          selectedCampusId={campusId}
          canSwitchCampus={canSwitchCampus}
          onSelectCampus={handleToggleCampusFromChart}
          onResetCampus={() => {
            setCampusId("ALL")
            setPage(1)
          }}
        />
      )}

      {/* 4. Charts Row: Biểu đồ ngang Cấp thi + Biểu đồ Donut Cơ cấu giải thưởng */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          {loading && !data ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs py-14 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
              <span>Đang tải biểu đồ cấp thi...</span>
            </div>
          ) : (
            <ScopeHorizontalBarChart
              scopeBars={allScopeBars}
              selectedScope={scope}
              onToggleScope={handleToggleScopeFromChart}
              onResetScope={() => {
                setScope("ALL")
                setPage(1)
              }}
              explanation={data?.dataQuality.multiScopeExplanation}
            />
          )}
        </div>

        <div className="lg:col-span-6">
          {loading && !data ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs py-14 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
              <span>Đang tải biểu đồ cơ cấu giải...</span>
            </div>
          ) : (
            <AwardStructurePieChart
              awardTiers={awardTiers}
              totalAwards={data?.kpis.totalAwards ?? 0}
              totalExams={data?.kpis.totalExams ?? 0}
            />
          )}
        </div>
      </section>

      {/* 4. Danh sách kỳ thi (Sky-Line Academic Ledger Table) */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">Danh sách kỳ thi</h3>
            <p className="text-[11px] text-slate-500">
              Bấm vào một kỳ thi để xem chi tiết giải theo vòng/cấp và danh sách học sinh đạt giải
            </p>
          </div>

          {/* Table-only search input */}
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên hoặc mã kỳ thi (có dấu / không dấu)..."
              className="w-full pl-8.5 pr-8 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#00A19A] focus:bg-white rounded-xl text-xs text-slate-800 outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="py-14 flex items-center justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
            <span>Đang tải danh sách kỳ thi...</span>
          </div>
        ) : !data || data.table.rows.length === 0 ? (
          <div className="py-14 text-center px-4">
            <Layers className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              {debouncedSearch
                ? `Không tìm thấy kỳ thi khớp với "${debouncedSearch}"`
                : "Không có kỳ thi nào trong phạm vi lọc"}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Thử thay đổi năm học, cơ sở, cấp thi hoặc xóa bộ lọc để xem toàn bộ danh sách.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse tabular-nums">
                <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                    <th className="py-3 px-3 text-white">Mã và tên kỳ thi</th>
                    <th className="py-3 px-3 text-teal-100">Danh mục</th>
                    <th className="py-3 px-3 text-teal-100">Cấp thi</th>
                    <th className="py-3 px-3 text-center text-[#5EEAD4]">Trạng thái</th>
                    <th className="py-3 px-3 text-right text-[#5EEAD4]">Số học sinh đạt giải</th>
                    <th className="py-3 px-3 text-right text-[#5EEAD4]">Số giải</th>
                    <th className="py-3 px-3 text-right text-white">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                  {data.table.rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => openExamDetail(row.id)}
                      className="transition-colors align-middle hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3 px-3 align-middle max-w-[360px]">
                        <div className="font-semibold text-slate-900 hover:text-[#008B85] line-clamp-2">
                          {row.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {row.code}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-middle text-slate-700 font-medium">
                        {row.categoryName}
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <div className="flex flex-wrap gap-1">
                          {row.scopes.map((sc, i) => (
                            <span
                              key={`${sc.key}-${i}`}
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                                sc.key === "CHUA_PHAN_LOAI"
                                  ? "bg-amber-50 border-amber-200 text-[#D97706]"
                                  : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-700"
                              }`}
                              title={sc.originalLabel}
                            >
                              {sc.label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-middle text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            STATUS_BADGE_CLASS[row.statusKey]
                          }`}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-middle text-right font-semibold text-[#00736E]">
                        {row.awardedStudentCount.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3 px-3 align-middle text-right font-bold text-[#003B3A]">
                        {row.awardCount.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openExamDetail(row.id)
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F0FDFA] hover:border-[#00A19A]/40 text-[#003B3A] text-[11px] font-semibold cursor-pointer"
                        >
                          <span>Xem</span>
                          <ChevronRight className="w-3 h-3 text-[#008B85]" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {data.table.totalPages > 1 && (
              <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-slate-500">
                  Hiển thị{" "}
                  <strong className="text-slate-800">
                    {(data.table.page - 1) * data.table.pageSize + 1}–
                    {Math.min(data.table.page * data.table.pageSize, data.table.total)}
                  </strong>{" "}
                  / <strong className="text-slate-800">{data.table.total}</strong> kỳ thi
                </span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: data.table.totalPages }, (_, i) => i + 1)
                    .filter(
                      (p) =>
                        p === 1 || p === data.table.totalPages || Math.abs(p - data.table.page) <= 1
                    )
                    .map((p, idx, arr) => (
                      <div key={p} className="flex items-center">
                        {idx > 0 && arr[idx - 1] !== p - 1 && (
                          <span className="px-1 text-slate-400">…</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setPage(p)}
                          className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            data.table.page === p
                              ? "bg-[#003B3A] text-white"
                              : "text-slate-600 hover:bg-white border border-transparent hover:border-[#E2E8F0]"
                          }`}
                        >
                          {p}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
      </>
      )}

      {/* 5. Exam Detail Modal (preserves filters on open & close) */}
      {selectedExamId && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedExamId(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-4xl w-full overflow-hidden flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003B3A] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-bold text-sm truncate">
                  {detailData?.exam.name || "Chi tiết kỳ thi & giải thưởng"}
                </h3>
                {detailData && (
                  <p className="text-[11px] text-teal-100 mt-0.5">
                    {detailData.exam.code} • {detailData.exam.categoryName} •{" "}
                    {detailData.exam.statusLabel}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/admin/ktdbcl/results?examId=${selectedExamId}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors"
                >
                  <span>Mở trang nhập kết quả</span>
                  <ExternalLink className="w-3 h-3 text-[#5EEAD4]" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedExamId(null)}
                  className="text-white/75 hover:text-white hover:bg-white/10 p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs tabular-nums">
              {detailLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
                  <span>Đang tải chi tiết giải thưởng...</span>
                </div>
              ) : detailError ? (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-[#E11D48] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              ) : detailData ? (
                <>
                  {/* Detail summary strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
                      <div className="text-[11px] text-slate-500">Tổng số giải</div>
                      <div className="text-lg font-bold text-[#003B3A]">
                        {detailData.summary.totalAwards}
                      </div>
                    </div>
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
                      <div className="text-[11px] text-slate-500">Học sinh đạt giải</div>
                      <div className="text-lg font-bold text-[#00736E]">
                        {detailData.summary.totalAwardedStudents}
                      </div>
                    </div>
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
                      <div className="text-[11px] text-slate-500">Giải cá nhân</div>
                      <div className="text-lg font-bold text-slate-800">
                        {detailData.summary.individualAwards}
                      </div>
                    </div>
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
                      <div className="text-[11px] text-slate-500">Giải đồng đội</div>
                      <div className="text-lg font-bold text-[#059669]">
                        {detailData.summary.teamAwards}
                      </div>
                    </div>
                  </div>

                  {!detailData.canViewStudentList && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-amber-900 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0" />
                      <span>
                        Vai trò hiện tại chỉ xem số liệu tổng hợp, danh sách học sinh chi tiết được ẩn theo phân quyền SSM.
                      </span>
                    </div>
                  )}

                  {detailData.awards.length === 0 ? (
                    <div className="py-10 text-center text-slate-400 border border-dashed border-[#E2E8F0] rounded-xl">
                      Kỳ thi này chưa có giải thưởng chính thức trong phạm vi đang lọc.
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse tabular-nums">
                          <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                            <tr className="text-[11px] font-semibold whitespace-nowrap">
                              <th className="py-2.5 px-3 text-white">Giải thưởng / Tên giải gốc</th>
                              <th className="py-2.5 px-3 text-teal-100">Vòng / Cấp</th>
                              <th className="py-2.5 px-3 text-teal-100">Hình thức</th>
                              <th className="py-2.5 px-3 text-center text-[#5EEAD4]">Hạng quy chuẩn</th>
                              <th className="py-2.5 px-3 text-right text-[#5EEAD4]">Số HS</th>
                              {detailData.canViewStudentList && (
                                <th className="py-2.5 px-3 text-white">Học sinh đạt giải</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                            {detailData.awards.map((aw) => (
                              <tr key={aw.id} className="align-top hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-slate-900">
                                    {aw.levelOriginalLabel}
                                  </div>
                                  <div className="text-[11px] text-slate-500">{aw.name}</div>
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                  <div>{aw.scopeLabel}</div>
                                  <div className="text-[11px] text-slate-400">{aw.roundName}</div>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                                      aw.type === "DONG_DOI"
                                        ? "bg-[#F0FDFA] border-[#CCFBF1] text-[#00736E]"
                                        : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-700"
                                    }`}
                                  >
                                    {aw.typeLabel}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                                    {aw.tierLabel}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold text-[#003B3A]">
                                  {aw.studentCount}
                                </td>
                                {detailData.canViewStudentList && (
                                  <td className="py-2.5 px-3">
                                    <div className="space-y-0.5">
                                      {aw.students.map((st) => (
                                        <div key={st.studentId} className="text-[11px] text-slate-700">
                                          <span className="font-medium text-slate-900">
                                            {st.studentName}
                                          </span>{" "}
                                          <span className="text-slate-400">
                                            ({st.studentCode} • {st.className} • {st.campusName})
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
