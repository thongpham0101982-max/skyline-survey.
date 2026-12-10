"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import Link from "next/link"
import {
  Search,
  FileSpreadsheet,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Users,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  Building2,
  Filter,
  X,
} from "lucide-react"
import type {
  PortfolioRoleFilter,
  PortfolioSemesterFilter,
  TeacherDirectoryResponse,
} from "@/lib/teacher-portfolio/types"
import { EmptyState } from "@/components/ui/EmptyState"
import { useFilterCatalogs } from "@/hooks/useFilterCatalogs"

interface TeacherDirectoryViewProps {
  initialYearId?: string
  basePath?: string // default "/admin/ho-so-giao-vien"
}

export function TeacherDirectoryView({
  initialYearId = "",
  basePath = "/admin/ho-so-giao-vien",
}: TeacherDirectoryViewProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { academicYears: catalogYears, campuses: catalogCampuses, departments: catalogDepartments } = useFilterCatalogs({ loadDepartments: true })

  const [yearId, setYearId] = useState<string>(() => searchParams?.get("yearId") || "")
  const [campusId, setCampusId] = useState<string>(() => searchParams?.get("campusId") || "")
  const [level, setLevel] = useState<string>(() => searchParams?.get("level") || "")
  const [departmentId, setDepartmentId] = useState<string>(() => searchParams?.get("departmentId") || "")
  const [semester, setSemester] = useState<PortfolioSemesterFilter | "">(() => {
    const s = searchParams?.get("semester")
    return s === "HK1" || s === "HK2" ? s : ""
  })
  const [role, setRole] = useState<PortfolioRoleFilter | "">(() => {
    const r = searchParams?.get("role")
    return r === "GVCN" || r === "GVBM" || r === "TTCM" || r === "BOTH" ? r : ""
  })
  const [subjectId, setSubjectId] = useState<string>(() => searchParams?.get("subjectId") || "")
  const [searchInput, setSearchInput] = useState<string>(() => searchParams?.get("search") || "")
  const [debouncedSearch, setDebouncedSearch] = useState<string>(() => searchParams?.get("search") || "")

  const [data, setData] = useState<TeacherDirectoryResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const hasSelectedFilter = Boolean(
    yearId ||
      campusId ||
      level ||
      departmentId ||
      semester ||
      role ||
      subjectId ||
      debouncedSearch.trim()
  )

  // Listen to global AcademicYearSelector changes
  useEffect(() => {
    const handleYearChange = () => {
      const stored = localStorage.getItem("selectedAcademicYear")
      if (stored && stored !== yearId) {
        setYearId(stored)
      }
    }
    window.addEventListener("academicYearChanged", handleYearChange)
    return () => window.removeEventListener("academicYearChanged", handleYearChange)
  }, [yearId])

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250)
    return () => clearTimeout(t)
  }, [searchInput])

  // Build query string for API & URL sync
  const buildQueryString = useCallback(() => {
    const qs = new URLSearchParams()
    if (yearId) qs.set("yearId", yearId)
    if (campusId && campusId !== "ALL") qs.set("campusId", campusId)
    if (level && level !== "ALL") qs.set("level", level)
    if (departmentId && departmentId !== "ALL") qs.set("departmentId", departmentId)
    if (semester && semester !== "ALL") qs.set("semester", semester)
    if (role && role !== "ALL") qs.set("role", role)
    if (subjectId && subjectId !== "ALL") qs.set("subjectId", subjectId)
    if (debouncedSearch) qs.set("search", debouncedSearch)
    return qs.toString()
  }, [yearId, campusId, level, departmentId, semester, role, subjectId, debouncedSearch])

  const fetchDirectory = useCallback(async () => {
    if (!hasSelectedFilter) {
      setData(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const qs = buildQueryString()
      const res = await fetch(`/api/teacher-portfolio${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể tải danh sách hồ sơ giáo viên.")
      }
      setData(json)
    } catch (err: any) {
      setError(err?.message || "Đã xảy ra lỗi khi tải dữ liệu.")
    } finally {
      setLoading(false)
    }
  }, [hasSelectedFilter, buildQueryString])

  useEffect(() => {
    fetchDirectory()
  }, [fetchDirectory])

  // Sync URL query params without full page reload
  useEffect(() => {
    const qs = buildQueryString()
    const nextUrl = qs ? `${pathname}?${qs}` : pathname
    router.replace(nextUrl, { scroll: false })
  }, [buildQueryString, pathname, router])

  const handleExportExcel = async () => {
    setExporting(true)
    try {
      const qs = buildQueryString()
      const url = `/api/teacher-portfolio/export-excel${qs ? `?${qs}` : ""}`
      window.location.href = url
    } finally {
      setTimeout(() => setExporting(false), 1000)
    }
  }

  const resetFilters = () => {
    setYearId("")
    setCampusId("")
    setLevel("")
    setDepartmentId("")
    setSemester("")
    setRole("")
    setSubjectId("")
    setSearchInput("")
  }

  const hasActiveFilters =
    Boolean(yearId) ||
    Boolean(campusId) ||
    Boolean(level) ||
    Boolean(departmentId) ||
    Boolean(semester) ||
    Boolean(role) ||
    Boolean(subjectId) ||
    Boolean(searchInput.trim())

  const currentQueryString = buildQueryString()

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-[#003B3A] tracking-tight">
              Hồ sơ năng lực giáo viên
            </h1>
            {data?.appliedFilters?.academicYearName && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] tabular-nums">
                Năm học {data.appliedFilters.academicYearName}
              </span>
            )}
            {data?.scope?.roleDisplayLabel && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                Phạm vi: {data.scope.roleDisplayLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Tra cứu hồ sơ công tác, tiến độ công việc, chỉ tiêu KPI và minh chứng năng lực chuyên môn theo từng năm học.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {data?.scope?.actorTeacherId && (
            <Link
              href={`${basePath}/${data.scope.actorTeacherId}?yearId=${encodeURIComponent(yearId)}&semester=${semester}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] text-[#00736E] hover:bg-[#CCFBF1]/60 text-xs font-semibold transition-colors"
            >
              Hồ sơ của tôi
            </Link>
          )}
          {data?.scope?.canExportExcel && (
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{exporting ? "Đang xuất..." : "Xuất Excel tổ/cơ sở"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Ledger Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Tổng giáo viên trong phạm vi</span>
            <Users className="w-4 h-4 text-[#00A19A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">
              {loading && !data ? "—" : data?.summary.totalUniqueTeachers ?? 0}
            </span>
            <span className="text-xs text-slate-500">
              GV duy nhất ({data?.summary.activeTeachers ?? 0} đang công tác)
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Phân công giảng dạy</span>
            <Building2 className="w-4 h-4 text-[#00736E]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">
              {loading && !data ? "—" : data?.summary.gvbmCount ?? 0}
            </span>
            <span className="text-xs text-slate-500">
              GVBM • {data?.summary.gvcnCount ?? 0} GVCN
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Công việc quá hạn</span>
            <Clock className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                (data?.summary.totalOverdueTasks ?? 0) > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            >
              {loading && !data ? "—" : data?.summary.totalOverdueTasks ?? 0}
            </span>
            <span className="text-xs text-slate-500">việc cần đôn đốc</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Tiết dự giờ đã duyệt</span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">
              {loading && !data ? "—" : data?.summary.totalApprovedObservations ?? 0}
            </span>
            <span className="text-xs text-slate-500">tiết chuẩn hóa</span>
          </div>
        </div>
      </div>

      {/* Filter Bar: Năm học -> Cơ sở -> Bậc học -> Tổ CM + Học kỳ, Vai trò, Môn học + Tìm kiếm */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#003B3A]">
            <Filter className="w-3.5 h-3.5 text-[#00A19A]" />
            <span>Bộ lọc hồ sơ</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* 1. Năm học */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Năm học</label>
            <select
              value={yearId}
              onChange={(e) => {
                setYearId(e.target.value)
                if (typeof window !== "undefined") {
                  localStorage.setItem("selectedAcademicYear", e.target.value)
                }
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn năm học --</option>
              {(data?.filterOptions.academicYears?.length ? data.filterOptions.academicYears : catalogYears).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name} {y.status === "ACTIVE" ? "(Hiện hành)" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Cơ sở */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Cơ sở</label>
            <select
              value={campusId}
              onChange={(e) => setCampusId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn cơ sở --</option>
              <option value="ALL">Tất cả cơ sở được cấp quyền</option>
              {(data?.filterOptions.campuses?.length ? data.filterOptions.campuses : catalogCampuses).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.campusCode ? `${c.campusCode} — ` : ""}{c.campusName}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Bậc học */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Bậc học</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn bậc học --</option>
              <option value="ALL">Tất cả bậc học</option>
              {(data?.filterOptions.levels || []).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Tổ chuyên môn */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tổ chuyên môn</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn tổ chuyên môn --</option>
              <option value="ALL">Tất cả tổ chuyên môn</option>
              {(data?.filterOptions.departments?.length ? data.filterOptions.departments : catalogDepartments).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          {/* 5. Học kỳ */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Học kỳ</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as PortfolioSemesterFilter | "")}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn học kỳ --</option>
              <option value="ALL">Cả năm học</option>
              <option value="HK1">Học kỳ I</option>
              <option value="HK2">Học kỳ II</option>
            </select>
          </div>

          {/* 6. Vai trò */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Vai trò</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as PortfolioRoleFilter | "")}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn vai trò --</option>
              <option value="ALL">Tất cả vai trò</option>
              <option value="GVCN">Giáo viên chủ nhiệm (GVCN)</option>
              <option value="GVBM">Giáo viên bộ môn (GVBM)</option>
              <option value="BOTH">Kiêm nhiệm GVCN & GVBM</option>
              <option value="TTCM">Tổ trưởng / Tổ phó CM</option>
            </select>
          </div>

          {/* 7. Môn học */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Môn học</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">-- Chọn môn học --</option>
              <option value="ALL">Tất cả môn học</option>
              {(data?.filterOptions.subjects || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subjectName}
                </option>
              ))}
            </select>
          </div>

          {/* 8. Tìm kiếm */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Tìm theo họ tên hoặc mã GV
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Nhập tên (có/không dấu) hoặc mã GV..."
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#00A19A]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-rose-700 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchDirectory}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Academic Ledger Table */}
      {!hasSelectedFilter ? (
        <EmptyState
          variant="filter-required"
          description="Vui lòng chọn Năm học, Cơ sở, Tổ chuyên môn hoặc nhập từ khóa tìm kiếm trên bộ lọc phía trên để xem hồ sơ năng lực giáo viên."
        />
      ) : (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                  Giáo viên & Mã GV
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Cơ sở & Tổ CM
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Vai trò & Chủ nhiệm
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Môn & lớp giảng dạy
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">
                  Công việc
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">
                  Quá hạn
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">
                  Chỉ tiêu KPI
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">
                  Dự giờ duyệt
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-36" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-28" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-24" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-40" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-12 ml-auto" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-10 ml-auto" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-14 ml-auto" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-14 ml-auto" /></td>
                    <td className="py-3.5 px-3"><div className="h-4 bg-slate-100 rounded w-16 ml-auto" /></td>
                  </tr>
                ))
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-slate-500">
                    Không tìm thấy hồ sơ giáo viên phù hợp với bộ lọc đang chọn trong năm học này.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => {
                  const detailHref = `${basePath}/${item.teacherId}?yearId=${encodeURIComponent(
                    data.appliedFilters.academicYearId
                  )}&semester=${semester}${
                    currentQueryString ? `&returnTo=${encodeURIComponent(currentQueryString)}` : ""
                  }`

                  return (
                    <tr
                      key={item.teacherId}
                      className="transition-colors align-middle hover:bg-[#F8FAFC]"
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {item.avatarUrl ? (
                            <img
                              src={item.avatarUrl}
                              alt={item.teacherName}
                              className="w-9 h-9 rounded-full object-cover border border-[#00A19A]/40 shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-[#003B3A] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {item.teacherName
                                .trim()
                                .split(/\s+/)
                                .slice(-2)
                                .map((w) => w[0])
                                .join("")
                                .toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={detailHref}
                              className="font-semibold text-slate-900 hover:text-[#00736E] transition-colors block truncate"
                            >
                              {item.teacherName}
                            </Link>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                              <span>{item.teacherCode}</span>
                              {item.isInactiveOrTransferred && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                  Đã nghỉ / chuyển
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">
                          {item.campusesInYear.map((c) => c.code || c.name).join(", ") || item.campusName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {item.departments.map((d) => d.name).join(" • ") || item.primaryDepartmentName}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {item.rolesInYear.map((r) => (
                            <span
                              key={r}
                              className={`inline-flex px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                                r.includes("TTCM")
                                  ? "bg-[#003B3A] text-white"
                                  : r === "GVCN"
                                    ? "bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]"
                                    : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                        {item.homeroomClasses.length > 0 && (
                          <div className="text-[11px] text-[#00736E] font-medium mt-1">
                            CN: {item.homeroomClasses.map((h) => h.className).join(", ")}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-slate-800 font-medium max-w-[220px] truncate" title={item.teachingSummaryText}>
                          {item.teachingSummaryText}
                        </div>
                        {item.weeklyPeriodsAssigned !== null && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {item.weeklyPeriodsAssigned} tiết/tuần
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        {item.tasksTotal > 0 ? (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {item.tasksCompleted}/{item.tasksTotal}
                            </span>
                            {item.tasksCompletionRate !== null && (
                              <div className="text-[11px] text-slate-500">{item.tasksCompletionRate}%</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">0/0</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        {item.tasksOverdue > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                            {item.tasksOverdue} quá hạn
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>0</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        {item.kpisEvaluated > 0 ? (
                          <span className="font-semibold text-[#003B3A]">
                            {item.kpisPassed}/{item.kpisEvaluated}
                          </span>
                        ) : item.kpisTotal > 0 ? (
                          <span className="text-slate-500 text-[11px]">Chưa có KQ</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <span className="font-semibold text-slate-800">
                          {item.observationsApproved}
                          {item.observationsPlanned !== null ? `/${item.observationsPlanned}` : ""}
                        </span>
                        {item.observationsPlanned !== null && item.observationsUnit && (
                          <div className="text-[10.5px] text-slate-500">tiết/{item.observationsUnit}</div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <Link
                          href={detailHref}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#003B3A] text-[#00736E] hover:text-white border border-[#CCFBF1] hover:border-[#003B3A] text-[11px] font-semibold transition-colors"
                        >
                          <span>Mở hồ sơ</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer note */}
        {data && data.sourceNotes.length > 0 && (
          <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>{data.sourceNotes[0]}</span>
            <span className="font-medium text-slate-600 tabular-nums">
              Hiển thị {data.items.length} hồ sơ
            </span>
          </div>
        )}
      </div>
      )}
    </div>
  )
}
