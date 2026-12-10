"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import toast from "react-hot-toast"
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react"
import {
  SKY_LINE_LEVELS,
  SKY_LINE_TYPES,
  SO_NGANH_LEVELS,
  SO_NGANH_TYPES,
  STATUS_META,
  type TeacherAchievementGroup,
  type TeacherAchievementItem,
  type TeacherAchievementKpiSummary,
  type TeacherAchievementStatus,
} from "@/lib/teacher-achievements/types"
import { formatIsoDateVi } from "@/lib/teacher-achievements/utils"
import {
  AchievementFormModal,
  type AchievementFormMetadata,
} from "./AchievementFormModal"
import { AchievementDetailDrawer } from "./AchievementDetailDrawer"
import { AchievementImportModal } from "./AchievementImportModal"
import { TtcmEmailNotifyModal } from "./TtcmEmailNotifyModal"
import { EmptyState } from "@/components/ui/EmptyState"

interface TeacherAchievementsWorkspaceProps {
  profileBasePath?: string
  initialDetailId?: string | null
}

const DEFAULT_KPIS: TeacherAchievementKpiSummary = {
  soNganhConfirmedCount: 0,
  skyLineConfirmedCount: 0,
  boiDuongConfirmedUniqueResults: 0,
  boiDuongConfirmedTeachers: 0,
  boiDuongConfirmedParticipations: 0,
  pendingConfirmationCount: 0,
  totalFilteredRecords: 0,
}

export function TeacherAchievementsWorkspace({
  profileBasePath = "/admin/ho-so-giao-vien",
  initialDetailId = null,
}: TeacherAchievementsWorkspaceProps) {
  const searchParams = useSearchParams()

  const [metadata, setMetadata] = useState<AchievementFormMetadata | null>(null)
  const [metaLoading, setMetaLoading] = useState(true)
  const [metaError, setMetaError] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)

  // Filters (Blank-First)
  const [academicYearId, setAcademicYearId] = useState<string>(() => searchParams?.get("yearId") || "")
  const [campusId, setCampusId] = useState<string>("")
  const [departmentId, setDepartmentId] = useState<string>(
    () => searchParams?.get("departmentId") || ""
  )
  const [activeTab, setActiveTab] = useState<"ALL" | TeacherAchievementGroup>("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | TeacherAchievementStatus>("ALL")
  const [searchText, setSearchText] = useState<string>("")
  const [debouncedSearch, setDebouncedSearch] = useState<string>("")

  // Advanced filters
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [achievementTypeFilter, setAchievementTypeFilter] = useState("ALL")
  const [levelFilter, setLevelFilter] = useState("ALL")
  const [recognizingUnitFilter, setRecognizingUnitFilter] = useState("")
  const [competencyFilter, setCompetencyFilter] = useState("ALL")
  const [importBatchFilter, setImportBatchFilter] = useState<{ id: string; code: string } | null>(
    null
  )

  // Sort & pagination
  const [sortBy, setSortBy] = useState<"recordedDate" | "createdAt" | "teacherName" | "title" | "status">("recordedDate")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [page, setPage] = useState(1)
  const pageSize = 20

  // List data
  const [items, setItems] = useState<TeacherAchievementItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [kpis, setKpis] = useState<TeacherAchievementKpiSummary>(DEFAULT_KPIS)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  // Modals & Drawer
  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<TeacherAchievementItem | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(
    initialDetailId || searchParams?.get("detailId") || null
  )
  const [exporting, setExporting] = useState(false)

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchText)
      setPage(1)
    }, 280)
    return () => clearTimeout(t)
  }, [searchText])

  // Load metadata
  const loadMetadata = useCallback(async () => {
    setMetaLoading(true)
    setMetaError(null)
    setForbidden(false)
    try {
      const res = await fetch("/api/teacher-achievements/metadata", { cache: "no-store" })
      if (res.status === 403) {
        setForbidden(true)
        return
      }
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể tải cấu hình phân hệ.")
      setMetadata({
        scope: json.scope,
        academicYears: json.academicYears || [],
        campuses: json.campuses || [],
        departments: json.departments || [],
        teachers: json.teachers || [],
        competencies: json.competencies || [],
      })
      const urlYear = searchParams?.get("yearId") || ""
      if (urlYear && (json.academicYears || []).some((y: any) => y.id === urlYear)) {
        setAcademicYearId(urlYear)
      }
    } catch (err: any) {
      setMetaError(err?.message || "Lỗi tải dữ liệu khởi tạo.")
    } finally {
      setMetaLoading(false)
    }
  }, [searchParams])

  useEffect(() => {
    loadMetadata()
  }, [loadMetadata])

  const hasSelectedFilter = Boolean(
    academicYearId ||
      campusId ||
      departmentId ||
      activeTab !== "ALL" ||
      statusFilter !== "ALL" ||
      achievementTypeFilter !== "ALL" ||
      levelFilter !== "ALL" ||
      recognizingUnitFilter.trim() ||
      competencyFilter !== "ALL" ||
      importBatchFilter?.id ||
      debouncedSearch.trim()
  )

  const buildQueryParams = useCallback(() => {
    const qs = new URLSearchParams()
    if (academicYearId && academicYearId !== "ALL") qs.set("academicYearId", academicYearId)
    if (campusId && campusId !== "ALL") qs.set("campusId", campusId)
    if (departmentId && departmentId !== "ALL") qs.set("departmentId", departmentId)
    if (activeTab !== "ALL") qs.set("groupType", activeTab)
    if (statusFilter !== "ALL") qs.set("status", statusFilter)
    if (achievementTypeFilter !== "ALL") qs.set("achievementType", achievementTypeFilter)
    if (levelFilter !== "ALL") qs.set("recognitionLevel", levelFilter)
    if (recognizingUnitFilter.trim()) qs.set("recognizingUnit", recognizingUnitFilter.trim())
    if (competencyFilter !== "ALL") qs.set("primaryCompetencyCode", competencyFilter)
    if (importBatchFilter?.id) qs.set("importBatchId", importBatchFilter.id)
    if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim())
    qs.set("sortBy", sortBy)
    qs.set("sortDir", sortDir)
    qs.set("page", String(page))
    qs.set("pageSize", String(pageSize))
    return qs
  }, [
    academicYearId,
    campusId,
    departmentId,
    activeTab,
    statusFilter,
    achievementTypeFilter,
    levelFilter,
    recognizingUnitFilter,
    competencyFilter,
    importBatchFilter,
    debouncedSearch,
    sortBy,
    sortDir,
    page,
  ])

  const fetchList = useCallback(async () => {
    if (!metadata || !hasSelectedFilter) {
      setItems([])
      setTotal(0)
      setKpis(DEFAULT_KPIS)
      setLoadingList(false)
      return
    }
    setLoadingList(true)
    setListError(null)
    try {
      const qs = buildQueryParams()
      const res = await fetch(`/api/teacher-achievements?${qs.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể tải danh sách thành tích.")
      setItems(json.items || [])
      setTotal(Number(json.total || 0))
      setTotalPages(Number(json.totalPages || 1))
      setKpis(json.kpis || DEFAULT_KPIS)
    } catch (err: any) {
      setListError(err?.message || "Lỗi tải danh sách.")
    } finally {
      setLoadingList(false)
    }
  }, [metadata, hasSelectedFilter, buildQueryParams])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const handleExportExcel = async () => {
    setExporting(true)
    try {
      const qs = buildQueryParams()
      const res = await fetch(`/api/teacher-achievements/export?${qs.toString()}`)
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.error || "Không thể xuất báo cáo Excel.")
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Bao_Cao_Thanh_Tich_Giao_Vien_SSM_${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("Đã xuất báo cáo Excel theo bộ lọc hiện tại.")
    } catch (err: any) {
      toast.error(err?.message || "Lỗi xuất báo cáo Excel.")
    } finally {
      setExporting(false)
    }
  }

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortBy(col)
      setSortDir("desc")
    }
    setPage(1)
  }

  const allTypeOptions = useMemo(
    () => [
      ...SO_NGANH_TYPES.map((t) => ({ code: t.code, label: `[Sở, ngành] ${t.label}` })),
      ...SKY_LINE_TYPES.map((t) => ({ code: t.code, label: `[Sky-Line] ${t.label}` })),
      { code: "BOI_DUONG_HS", label: "[Bồi dưỡng] Bồi dưỡng học sinh đạt giải" },
    ],
    []
  )

  const allLevelOptions = useMemo(
    () => Array.from(new Set([...SO_NGANH_LEVELS, ...SKY_LINE_LEVELS])),
    []
  )

  const hasActiveFilters =
    Boolean(academicYearId) ||
    Boolean(campusId) ||
    Boolean(departmentId) ||
    statusFilter !== "ALL" ||
    achievementTypeFilter !== "ALL" ||
    levelFilter !== "ALL" ||
    recognizingUnitFilter.trim() !== "" ||
    competencyFilter !== "ALL" ||
    Boolean(importBatchFilter) ||
    searchText.trim() !== ""

  const clearFilters = () => {
    setAcademicYearId("")
    setCampusId("")
    setDepartmentId("")
    setActiveTab("ALL")
    setStatusFilter("ALL")
    setAchievementTypeFilter("ALL")
    setLevelFilter("ALL")
    setRecognizingUnitFilter("")
    setCompetencyFilter("ALL")
    setImportBatchFilter(null)
    setSearchText("")
    setPage(1)
  }

  if (metaLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-[#00736E]" />
        <span className="text-xs font-medium">Đang tải phân hệ Quản lý kết quả, thành tích giáo viên...</span>
      </div>
    )
  }

  if (forbidden) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-[#003B3A]">Không có quyền truy cập</h2>
        <p className="text-xs text-slate-600">
          Tài khoản hiện tại chưa được cấp quyền xem phân hệ Quản lý kết quả, thành tích giáo viên.
        </p>
      </div>
    )
  }

  if (metaError || !metadata) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3">
        <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
        <p className="text-xs text-rose-800">{metaError || "Không thể khởi tạo dữ liệu."}</p>
        <button
          type="button"
          onClick={loadMetadata}
          className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold"
        >
          Thử lại
        </button>
      </div>
    )
  }

  const scope = metadata.scope

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-[#003B3A] tracking-tight">
              Quản lý kết quả, thành tích giáo viên
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] text-[11px] font-semibold">
              {scope.roleDisplayLabel}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Theo dõi thành tích Sở, ngành, hệ thống Sky-Line và kết quả bồi dưỡng học sinh liên kết trực tiếp từ Kỳ thi & Thành tích học sinh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(scope.roleTier === "SYSTEM_QA_EXEC" || scope.roleTier === "CAMPUS_MANAGER") && (
            <button
              type="button"
              onClick={() => setEmailModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00736E] bg-[#F0FDFA] text-[#00736E] hover:bg-[#CCFBF1]/70 text-xs font-semibold shadow-2xs transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>Gửi mail TTCM</span>
            </button>
          )}
          {scope.canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditingItem(null)
                setFormOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm thành tích</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Clickable KPI Cards (Unified scope, explicit units & fixed statuses) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 tabular-nums">
        <button
          type="button"
          onClick={() => {
            setActiveTab("SO_NGANH")
            setStatusFilter("CONFIRMED")
            setPage(1)
          }}
          className={`text-left p-4 rounded-2xl bg-white border transition-all shadow-xs hover:border-[#00736E] ${
            activeTab === "SO_NGANH" && statusFilter === "CONFIRMED"
              ? "border-[#003B3A] ring-1 ring-[#003B3A]"
              : "border-[#E2E8F0]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Thành tích Sở, ngành đã xác nhận</span>
            <Award className="w-4 h-4 text-[#003B3A] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-[#003B3A]">{kpis.soNganhConfirmedCount}</span>
            <span className="text-xs text-slate-500">thành tích</span>
          </div>
          <div className="mt-1.5 text-[11px] text-emerald-700 font-medium">
            Trạng thái cố định: Đã xác nhận
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("SKY_LINE")
            setStatusFilter("CONFIRMED")
            setPage(1)
          }}
          className={`text-left p-4 rounded-2xl bg-white border transition-all shadow-xs hover:border-[#00736E] ${
            activeTab === "SKY_LINE" && statusFilter === "CONFIRMED"
              ? "border-[#003B3A] ring-1 ring-[#003B3A]"
              : "border-[#E2E8F0]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Thành tích Sky-Line đã xác nhận</span>
            <Sparkles className="w-4 h-4 text-[#00736E] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-[#003B3A]">{kpis.skyLineConfirmedCount}</span>
            <span className="text-xs text-slate-500">thành tích</span>
          </div>
          <div className="mt-1.5 text-[11px] text-emerald-700 font-medium">
            Trạng thái cố định: Đã xác nhận
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("BOI_DUONG")
            setStatusFilter("CONFIRMED")
            setPage(1)
          }}
          className={`text-left p-4 rounded-2xl bg-white border transition-all shadow-xs hover:border-[#00736E] ${
            activeTab === "BOI_DUONG" && statusFilter === "CONFIRMED"
              ? "border-[#003B3A] ring-1 ring-[#003B3A]"
              : "border-[#E2E8F0]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Kết quả bồi dưỡng đã xác nhận</span>
            <Trophy className="w-4 h-4 text-[#00A19A] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-[#003B3A]">
              {kpis.boiDuongConfirmedUniqueResults}
            </span>
            <span className="text-xs text-slate-500">kết quả</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600">
            <span className="text-emerald-700 font-medium">Đã xác nhận</span> ·{" "}
            {kpis.boiDuongConfirmedTeachers} GV · {kpis.boiDuongConfirmedParticipations} lượt tham gia
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("ALL")
            setStatusFilter("PENDING")
            setPage(1)
          }}
          className={`text-left p-4 rounded-2xl bg-white border transition-all shadow-xs hover:border-amber-500 ${
            statusFilter === "PENDING"
              ? "border-amber-600 ring-1 ring-amber-600"
              : "border-[#E2E8F0]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Hồ sơ đang chờ xác nhận</span>
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-amber-700">{kpis.pendingConfirmationCount}</span>
            <span className="text-xs text-slate-500">hồ sơ</span>
          </div>
          <div className="mt-1.5 text-[11px] text-amber-700 font-medium">
            Trạng thái cố định: Chờ xác nhận
          </div>
        </button>
      </div>

      {/* Tabs + Toolbar (Nhập Excel / Xuất Excel beside list) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Group Tabs */}
          <div
            role="tablist"
            aria-label="Nhóm thành tích giáo viên"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]"
          >
            {[
              { id: "ALL" as const, label: "Tất cả" },
              { id: "SO_NGANH" as const, label: "Sở, ngành" },
              { id: "SKY_LINE" as const, label: "Sky-Line" },
              { id: "BOI_DUONG" as const, label: "Bồi dưỡng học sinh" },
            ].map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id)
                    setPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-700 hover:bg-white/80"
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          {/* Excel Actions & Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            {scope.canImportExcel && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#00736E] bg-[#F0FDFA] text-[#00736E] hover:bg-[#CCFBF1]/60 text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Nhập Excel</span>
              </button>
            )}
            {scope.canExportExcel && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Xuất Excel</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchList}
              aria-label="Làm mới danh sách"
              className="p-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingList ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Primary Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-2">
            <label htmlFor="f-year" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Năm học
            </label>
            <select
              id="f-year"
              value={academicYearId}
              onChange={(e) => {
                setAcademicYearId(e.target.value)
                setPage(1)
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800"
            >
              <option value="">-- Chọn năm học --</option>
              <option value="ALL">Tất cả năm học</option>
              {metadata.academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="f-campus" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Cơ sở
            </label>
            <select
              id="f-campus"
              value={campusId}
              onChange={(e) => {
                setCampusId(e.target.value)
                setPage(1)
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800"
            >
              <option value="">-- Chọn cơ sở --</option>
              <option value="ALL">Tất cả cơ sở</option>
              {metadata.campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.campusCode} — {c.campusName}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="f-dept" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tổ chuyên môn
            </label>
            <select
              id="f-dept"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value)
                setPage(1)
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800"
            >
              <option value="">-- Chọn tổ chuyên môn --</option>
              <option value="ALL">Tất cả tổ chuyên môn</option>
              {metadata.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label htmlFor="f-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tìm kiếm (có dấu hoặc không dấu)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="f-search"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tên / Mã giáo viên, tên thành tích, số QĐ..."
                className="w-full h-9 pl-8 pr-8 rounded-xl border border-[#E2E8F0] bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E]"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText("")}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-1 flex items-end">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`w-full h-9 inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                showAdvanced
                  ? "border-[#003B3A] bg-[#F0FDFA] text-[#003B3A]"
                  : "border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Lọc</span>
            </button>
          </div>
        </div>

        {/* Advanced Filters */}
        {showAdvanced && (
          <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Loại thành tích</label>
              <select
                value={achievementTypeFilter}
                onChange={(e) => {
                  setAchievementTypeFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
              >
                <option value="ALL">Tất cả loại</option>
                {allTypeOptions.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cấp công nhận / ghi nhận</label>
              <select
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
              >
                <option value="ALL">Tất cả cấp</option>
                {allLevelOptions.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Đơn vị công nhận</label>
              <input
                type="text"
                value={recognizingUnitFilter}
                onChange={(e) => {
                  setRecognizingUnitFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="VD: Sở GD&ĐT, Ban KT&ĐBCL..."
                className="w-full h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Năng lực chính</label>
              <select
                value={competencyFilter}
                onChange={(e) => {
                  setCompetencyFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
              >
                <option value="ALL">Tất cả năng lực</option>
                {metadata.competencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Trạng thái</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any)
                  setPage(1)
                }}
                className="w-full h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="DRAFT">Nháp</option>
                <option value="PENDING">Chờ xác nhận</option>
                <option value="CONFIRMED">Đã xác nhận</option>
              </select>
            </div>
          </div>
        )}

        {/* Active Import Batch Banner / Clear filters */}
        {(importBatchFilter || hasActiveFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {importBatchFilter && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#003B3A] font-semibold">
                  <span>Đang xem lượt nhập Excel: {importBatchFilter.code}</span>
                  <button
                    type="button"
                    onClick={() => setImportBatchFilter(null)}
                    className="hover:text-rose-600"
                    aria-label="Bỏ lọc lượt nhập"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-[#00736E] hover:underline"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Academic Ledger Table */}
      {!hasSelectedFilter ? (
        <EmptyState
          variant="filter-required"
          description="Vui lòng chọn Năm học, Cơ sở, Tổ chuyên môn hoặc nhập từ khóa tìm kiếm để xem danh sách thành tích giáo viên."
        />
      ) : (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        {listError && (
          <div className="p-4 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center justify-between">
            <span>{listError}</span>
            <button type="button" onClick={fetchList} className="font-semibold underline">
              Tải lại
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("teacherName")}
                    className="inline-flex items-center gap-1 hover:text-teal-200"
                  >
                    <span>Giáo viên</span>
                    <ArrowUpDown className="w-3 h-3 opacity-70" />
                  </button>
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("title")}
                    className="inline-flex items-center gap-1 hover:text-teal-200"
                  >
                    <span>Thành tích</span>
                    <ArrowUpDown className="w-3 h-3 opacity-70" />
                  </button>
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Cấp / Đơn vị công nhận
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Năng lực chính
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("recordedDate")}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    <span>Ngày</span>
                    <ArrowUpDown className="w-3 h-3 opacity-70" />
                  </button>
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("status")}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    <span>Trạng thái</span>
                    <ArrowUpDown className="w-3 h-3 opacity-70" />
                  </button>
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {loadingList ? (
                <tr>
                  <td colSpan={7} className="py-12 px-3 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#00736E]" />
                      <span>Đang tải danh sách thành tích...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-3 text-center text-slate-500">
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-700">
                        {hasActiveFilters
                          ? "Không tìm thấy bản ghi thành tích phù hợp với bộ lọc."
                          : "Chưa có dữ liệu thành tích giáo viên trong năm học đang chọn."}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {hasActiveFilters
                          ? "Hãy điều chỉnh lại từ khóa, nhóm hoặc trạng thái lọc."
                          : "Nhấn Thêm thành tích hoặc Nhập Excel để bắt đầu ghi nhận."}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const st = STATUS_META[item.status]
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors align-middle hover:bg-[#F8FAFC]"
                    >
                      <td className="py-3 px-3 min-w-[180px]">
                        <Link
                          href={`${profileBasePath}/${encodeURIComponent(item.teacherId)}?tab=achievements&yearId=${encodeURIComponent(item.academicYearId)}`}
                          className="font-semibold text-[#003B3A] hover:text-[#00736E] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{item.teacherName}</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </Link>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.teacherCode} · {item.campusCode}
                          {item.departmentName ? ` · ${item.departmentName}` : ""}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[320px]">
                        <button
                          type="button"
                          onClick={() => setDetailId(item.id)}
                          className="text-left font-semibold text-slate-900 hover:text-[#00736E] leading-snug"
                        >
                          {item.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-slate-700 text-[10.5px] font-medium">
                            {item.groupType === "SO_NGANH"
                              ? "Sở, ngành"
                              : item.groupType === "SKY_LINE"
                                ? "Sky-Line"
                                : "Bồi dưỡng HS"}
                          </span>
                          <span className="text-[11px] text-slate-500">{item.achievementTypeLabel}</span>
                          {item.groupType === "BOI_DUONG" && item.coachingRoleLabel && (
                            <span className="text-[10.5px] font-semibold text-[#00736E]">
                              · {item.coachingRoleLabel}
                            </span>
                          )}
                          {item.groupType === "BOI_DUONG" && item.coCoachCount > 1 && (
                            <button
                              type="button"
                              onClick={() => setDetailId(item.id)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] text-[10.5px] font-semibold hover:bg-[#CCFBF1]/60"
                            >
                              <Users className="w-3 h-3" />
                              <span>{item.coCoachCount} GV</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 min-w-[170px]">
                        <div className="font-medium text-slate-800">{item.recognitionLevel || "—"}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.recognizingUnit || "—"}
                          {item.decisionNumber ? ` · QĐ: ${item.decisionNumber}` : ""}
                        </div>
                      </td>

                      <td className="py-3 px-3 min-w-[160px]">
                        {item.primaryCompetencyName ? (
                          <span className="text-slate-800 font-medium">{item.primaryCompetencyName}</span>
                        ) : (
                          <span className="text-amber-700 text-[11px]">Chưa gán năng lực</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {formatIsoDateVi(item.recordedDate)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.badgeClass}`}>
                          {st.label}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => setDetailId(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#003B3A] hover:border-[#00736E] hover:text-[#00736E] font-semibold text-[11px] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="text-slate-600">
            Hiển thị <strong>{items.length}</strong> / <strong>{total}</strong> bản ghi
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              aria-label="Trang trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-slate-700 font-semibold">
              Trang {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              aria-label="Trang sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Form Modal */}
      <AchievementFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditingItem(null)
        }}
        onSaved={() => {
          fetchList()
        }}
        metadata={metadata}
        defaultAcademicYearId={academicYearId !== "ALL" ? academicYearId : metadata.academicYears[0]?.id || ""}
        defaultGroupType={activeTab !== "ALL" ? activeTab : "SO_NGANH"}
        editingItem={editingItem}
      />

      {/* Detail Slide-over Drawer */}
      <AchievementDetailDrawer
        achievementId={detailId}
        profileBasePath={profileBasePath}
        onClose={() => setDetailId(null)}
        onEdit={(item) => {
          setDetailId(null)
          setEditingItem(item)
          setFormOpen(true)
        }}
        onMutated={() => {
          fetchList()
        }}
      />

      {/* Import Excel Modal */}
      <AchievementImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImportCommitted={(batchId, batchCode) => {
          setImportBatchFilter({ id: batchId, code: batchCode })
          setActiveTab("ALL")
          setStatusFilter("DRAFT")
          setPage(1)
        }}
      />

      {/* TTCM Email Notification Modal */}
      <TtcmEmailNotifyModal
        open={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        academicYearId={academicYearId}
        academicYearName={
          metadata.academicYears.find((y) => y.id === academicYearId)?.name || "Tất cả năm học"
        }
        campusId={campusId}
        defaultDepartmentId={departmentId}
      />
    </div>
  )
}
