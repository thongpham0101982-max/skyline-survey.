"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ChevronRight,
  Eye,
  Filter,
  Loader2,
  Mail,
  RotateCcw,
  ShieldAlert,
} from "lucide-react"
import type { DepartmentQualityReportResponse } from "@/lib/department-quality/service"
import type {
  DepartmentQualityFilterInput,
  ScoreBucketId,
  TeacherQualityRow,
} from "@/lib/department-quality/types"
import { ScoreDistributionPanel } from "./ScoreDistributionPanel"
import { SendTtcmEmailModal } from "./SendTtcmEmailModal"
import {
  DrilldownFilterMode,
  StudentDrilldownDrawer,
} from "./StudentDrilldownDrawer"
import { EmptyState } from "@/components/ui/EmptyState"
import { useFilterCatalogs } from "@/hooks/useFilterCatalogs"

interface DepartmentQualityClientProps {
  initialFilters?: DepartmentQualityFilterInput
}

export function DepartmentQualityClient({ initialFilters }: DepartmentQualityClientProps) {
  const { academicYears: catalogYears, campuses: catalogCampuses, departments: catalogDepartments } = useFilterCatalogs({ loadDepartments: true })
  const [filters, setFilters] = useState<DepartmentQualityFilterInput>({
    academicYearId: initialFilters?.academicYearId || "",
    departmentId: initialFilters?.departmentId || "",
    campusId: initialFilters?.campusId || "",
    level: initialFilters?.level || "",
    subjectId: initialFilters?.subjectId || "",
    grade: initialFilters?.grade || "",
    evaluationPeriod: initialFilters?.evaluationPeriod || "",
    teacherId: initialFilters?.teacherId || "",
    classId: initialFilters?.classId || "",
  })

  const [report, setReport] = useState<DepartmentQualityReportResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [errorState, setErrorState] = useState<{ forbidden?: boolean; message: string } | null>(
    null
  )

  const hasSelectedFilter = Boolean(
    filters.academicYearId ||
      filters.departmentId ||
      filters.campusId ||
      filters.level ||
      filters.subjectId ||
      filters.grade ||
      filters.evaluationPeriod ||
      filters.teacherId ||
      filters.classId
  )

  const [activeGroupKey, setActiveGroupKey] = useState<string>("")
  const [selectedTeacherIdForCompare, setSelectedTeacherIdForCompare] = useState<string | null>(
    null
  )

  // Drilldown drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTitle, setDrawerTitle] = useState("")
  const [drawerSubtitle, setDrawerSubtitle] = useState("")
  const [drawerFilter, setDrawerFilter] = useState<DrilldownFilterMode>("ALL")
  const [drawerCampuses, setDrawerCampuses] = useState<TeacherQualityRow["campuses"]>([])

  // Email modal state
  const [emailModalOpen, setEmailModalOpen] = useState(false)

  const fetchReport = useCallback(async (f: DepartmentQualityFilterInput) => {
    setLoading(true)
    setErrorState(null)
    try {
      const qs = new URLSearchParams()
      if (f.academicYearId) qs.set("academicYearId", f.academicYearId)
      if (f.departmentId) qs.set("departmentId", f.departmentId)
      if (f.campusId) qs.set("campusId", f.campusId)
      if (f.level) qs.set("level", f.level)
      if (f.subjectId) qs.set("subjectId", f.subjectId)
      if (f.grade) qs.set("grade", f.grade)
      if (f.evaluationPeriod) qs.set("evaluationPeriod", f.evaluationPeriod)
      if (f.teacherId) qs.set("teacherId", f.teacherId)
      if (f.classId) qs.set("classId", f.classId)

      const res = await fetch(`/api/admin/department-quality?${qs.toString()}`, {
        cache: "no-store",
      })
      const json = await res.json()

      if (res.status === 403 || json.forbidden) {
        setErrorState({
          forbidden: true,
          message:
            json.error || "Bạn không có quyền xem phạm vi báo cáo này trên hệ thống SSM.",
        })
        setReport(null)
        return
      }

      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải dữ liệu báo cáo.")
      }

      const data = json.data as DepartmentQualityReportResponse
      setReport(data)

      // Keep active group if still present, else default to first group
      setActiveGroupKey((prevKey) => {
        if (data.groups.some((g) => g.groupKey === prevKey)) return prevKey
        return data.groups[0]?.groupKey || ""
      })
    } catch (err: unknown) {
      setErrorState({
        message:
          err instanceof Error
            ? err.message
            : "Lỗi kết nối khi tải báo cáo chất lượng tổ bộ môn.",
      })
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!hasSelectedFilter) {
      setReport(null)
      setLoading(false)
      return
    }
    fetchReport(filters)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hasSelectedFilter,
    filters.academicYearId,
    filters.departmentId,
    filters.campusId,
    filters.level,
    filters.subjectId,
    filters.grade,
    filters.evaluationPeriod,
    filters.teacherId,
    filters.classId,
  ])

  // Cascading filter change handlers (reset invalidated child selections immediately)
  const updateGeneralFilter = (key: keyof DepartmentQualityFilterInput, value: string) => {
    setSelectedTeacherIdForCompare(null)
    setFilters((prev) => {
      const next: DepartmentQualityFilterInput = { ...prev, [key]: value }
      if (key === "academicYearId") {
        next.evaluationPeriod = "AUTO"
        next.level = "ALL"
        next.subjectId = "ALL"
        next.grade = "ALL"
        next.teacherId = "ALL"
        next.classId = "ALL"
      } else if (key === "departmentId" || key === "campusId") {
        next.level = "ALL"
        next.subjectId = "ALL"
        next.grade = "ALL"
        next.teacherId = "ALL"
        next.classId = "ALL"
      } else if (key === "level") {
        next.subjectId = "ALL"
        next.grade = "ALL"
        next.teacherId = "ALL"
        next.classId = "ALL"
      } else if (key === "subjectId") {
        next.grade = "ALL"
        next.teacherId = "ALL"
        next.classId = "ALL"
      } else if (key === "grade" || key === "evaluationPeriod") {
        next.teacherId = "ALL"
        next.classId = "ALL"
      }
      return next
    })
  }

  const updateDetailFilter = (key: "teacherId" | "classId", value: string) => {
    setSelectedTeacherIdForCompare(null)
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === "teacherId" ? { classId: "ALL" } : {}),
    }))
  }

  const activeGroup = useMemo(() => {
    if (!report || report.groups.length === 0) return null
    return report.groups.find((g) => g.groupKey === activeGroupKey) || report.groups[0]
  }, [report, activeGroupKey])

  // Comparison source on the Score Distribution chart:
  // Either a teacher clicked in the table OR the detail filter (teacherId / classId)
  const chartComparison = useMemo(() => {
    if (!activeGroup) return null
    if (selectedTeacherIdForCompare) {
      const row = activeGroup.teacherRows.find(
        (r) => r.teacherId === selectedTeacherIdForCompare
      )
      if (row) {
        return {
          label: row.teacherName,
          metrics: row.metrics,
          campuses: row.campuses,
          canDrilldown: row.canDrilldown,
        }
      }
    }
    if (activeGroup.selectedComparison) {
      // Collect campuses from visible teacherRows under detail filter
      const mergedCampuses =
        activeGroup.teacherRows.length === 1
          ? activeGroup.teacherRows[0].campuses
          : activeGroup.departmentTotal.campuses
      return {
        label: activeGroup.selectedComparison.label,
        metrics: activeGroup.selectedComparison.metrics,
        campuses: mergedCampuses,
        canDrilldown: true,
      }
    }
    return null
  }, [activeGroup, selectedTeacherIdForCompare])

  const openDrilldownForRow = (row: TeacherQualityRow, filterMode: DrilldownFilterMode = "ALL") => {
    if (!activeGroup || !row.canDrilldown) return
    setDrawerTitle(
      row.rowType === "DEPARTMENT_TOTAL"
        ? `Toàn tổ · ${activeGroup.subjectName} – ${activeGroup.gradeLabel}`
        : `${row.teacherName} · ${activeGroup.subjectName} – ${activeGroup.gradeLabel}`
    )
    setDrawerSubtitle(
      `${report?.appliedFilters.departmentName || ""} · Kỳ ${report?.appliedFilters.evaluationPeriodLabel || ""} · Cơ sở → Lớp → Học sinh`
    )
    setDrawerCampuses(row.campuses)
    setDrawerFilter(filterMode)
    setDrawerOpen(true)
  }

  const handleBucketClick = (bucketId: ScoreBucketId, bucketLabel: string) => {
    if (!activeGroup) return
    const targetCampuses = chartComparison
      ? chartComparison.campuses
      : activeGroup.departmentTotal.campuses
    const targetName = chartComparison ? chartComparison.label : "Toàn tổ"

    setDrawerTitle(`Khoảng điểm ${bucketLabel} · ${targetName}`)
    setDrawerSubtitle(
      `${activeGroup.subjectName} – ${activeGroup.gradeLabel} · Kỳ ${report?.appliedFilters.evaluationPeriodLabel || ""}`
    )
    setDrawerCampuses(targetCampuses)
    setDrawerFilter(bucketId)
    setDrawerOpen(true)
  }

  const applied = report?.appliedFilters
  const opts = report?.filterOptions

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Masthead (Sky-Line Academic Ledger) */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 border-l-4 border-l-[#003B3A]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Phân tích tổng hợp</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[#00736E] font-medium">
                  Chất lượng tổ bộ môn phụ trách
                </span>
              </div>
              <h1 className="text-xl font-bold text-[#003B3A] mt-1 tracking-tight">
                Thống kê chất lượng điểm kiểm tra theo giáo viên
              </h1>
              {applied && (
                <p className="text-xs text-slate-600 mt-1">
                  Năm học <strong>{applied.academicYearName}</strong> · Kỳ{" "}
                  <strong>{applied.evaluationPeriodLabel}</strong> · Phạm vi:{" "}
                  <strong>{applied.departmentName}</strong> ({applied.campusName})
                  {report?.scope.roleDisplayLabel ? ` · Quyền: ${report.scope.roleDisplayLabel}` : ""}
                </p>
              )}
            </div>

            {report?.scope.canSendEmail && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] transition-colors shadow-xs"
                >
                  <Mail className="w-4 h-4 text-[#5EEAD4]" />
                  Gửi báo cáo cho TTCM
                </button>
              </div>
            )}
          </div>
        </div>

        {/* General & Detail Filters */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-4">
          {/* General Filter Row */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#003B3A]">
                <Filter className="w-3.5 h-3.5 text-[#00A19A]" />
                Bộ lọc chung (xác định mốc Toàn tổ)
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTeacherIdForCompare(null)
                  setFilters({
                    academicYearId: "",
                    departmentId: "",
                    campusId: "",
                    level: "",
                    subjectId: "",
                    grade: "",
                    evaluationPeriod: "",
                    teacherId: "",
                    classId: "",
                  })
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#003B3A]"
              >
                <RotateCcw className="w-3 h-3" />
                Đặt lại phạm vi
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {/* Năm học */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Năm học
                </label>
                <select
                  value={filters.academicYearId || ""}
                  onChange={(e) => updateGeneralFilter("academicYearId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn năm học --</option>
                  {(opts?.academicYears?.length ? opts.academicYears : catalogYears).map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tổ chuyên môn */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tổ chuyên môn
                </label>
                <select
                  value={filters.departmentId || ""}
                  onChange={(e) => updateGeneralFilter("departmentId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn tổ chuyên môn --</option>
                  <option value="ALL">Tất cả tổ chuyên môn</option>
                  {(opts?.departments?.length ? opts.departments : catalogDepartments).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Cơ sở */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Cơ sở
                </label>
                <select
                  value={filters.campusId || ""}
                  onChange={(e) => updateGeneralFilter("campusId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn cơ sở --</option>
                  <option value="ALL">Tất cả cơ sở</option>
                  {(opts?.campuses?.length ? opts.campuses : catalogCampuses).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.campusName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bậc học */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Bậc học
                </label>
                <select
                  value={filters.level || ""}
                  onChange={(e) => updateGeneralFilter("level", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn bậc học --</option>
                  <option value="ALL">Tất cả bậc học</option>
                  {(opts?.levels || []).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Môn */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Môn học
                </label>
                <select
                  value={filters.subjectId || ""}
                  onChange={(e) => updateGeneralFilter("subjectId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn môn --</option>
                  <option value="ALL">Tất cả môn</option>
                  {(opts?.subjects || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subjectName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Khối */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Khối
                </label>
                <select
                  value={filters.grade || ""}
                  onChange={(e) => updateGeneralFilter("grade", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn khối --</option>
                  <option value="ALL">Tất cả khối</option>
                  {(opts?.grades || []).map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Kỳ kiểm tra định kỳ */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kỳ kiểm tra định kỳ
                </label>
                <select
                  value={filters.evaluationPeriod || ""}
                  onChange={(e) => updateGeneralFilter("evaluationPeriod", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn kỳ kiểm tra --</option>
                  {(opts?.evaluationPeriods || [
                    { code: "GK1", label: "Giữa kỳ 1", hasData: true },
                    { code: "CK1", label: "Cuối kỳ 1", hasData: true },
                    { code: "GK2", label: "Giữa kỳ 2", hasData: true },
                    { code: "CK2", label: "Cuối kỳ 2", hasData: true },
                  ]).map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.label}
                      {p.hasData ? "" : " (chưa có điểm)"}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Detail Filter Row */}
          <div className="pt-3 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="text-xs font-medium text-slate-500 sm:pb-2 shrink-0">
              Bộ lọc chi tiết (đối chiếu với Toàn tổ):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-xl">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Giáo viên
                </label>
                <select
                  value={filters.teacherId || ""}
                  onChange={(e) => updateDetailFilter("teacherId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn giáo viên --</option>
                  <option value="ALL">Tất cả giáo viên trong tổ</option>
                  {(opts?.teachers || []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.teacherName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lớp
                </label>
                <select
                  value={filters.classId || ""}
                  onChange={(e) => updateDetailFilter("classId", e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="">-- Chọn lớp --</option>
                  <option value="ALL">Tất cả lớp</option>
                  {(opts?.classes || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.className} ({c.campusCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Status States: Blank / Forbidden / Error / Loading / Empty */}
        {!hasSelectedFilter ? (
          <EmptyState
            variant="filter-required"
            description="Vui lòng chọn Năm học, Tổ chuyên môn, Cơ sở hoặc Kỳ kiểm tra trên bộ lọc phía trên để xem thống kê chất lượng tổ bộ môn."
          />
        ) : errorState?.forbidden ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-[#E11D48] mx-auto" />
            <h2 className="text-base font-semibold text-slate-900">
              Không có quyền truy cập phạm vi này
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">{errorState.message}</p>
          </div>
        ) : errorState ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2">
            <AlertTriangle className="w-7 h-7 text-[#E11D48] mx-auto" />
            <div className="text-sm font-semibold text-slate-900">Lỗi tải dữ liệu báo cáo</div>
            <p className="text-xs text-slate-600">{errorState.message}</p>
          </div>
        ) : loading && !report ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-2.5 text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#00A19A]" />
            Đang tổng hợp chất lượng kiểm tra theo tổ bộ môn...
          </div>
        ) : report && report.groups.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center space-y-1.5">
            <div className="text-sm font-semibold text-[#003B3A]">
              Chưa có dữ liệu điểm kiểm tra chính thức
            </div>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Không tìm thấy kết quả kiểm tra hợp lệ trong phạm vi {applied?.departmentName} ·{" "}
              {applied?.campusName} · Kỳ {applied?.evaluationPeriodLabel}. Vui lòng chọn kỳ kiểm tra hoặc tổ chuyên môn khác.
            </p>
          </div>
        ) : report && activeGroup ? (
          <>
            {/* Unified Academic Ledger Overview Strip */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] tabular-nums">
                <div className="p-4">
                  <div className="text-xs text-slate-500">GV & lớp có kết quả</div>
                  <div className="text-xl font-bold text-[#003B3A] mt-1">
                    {report.overview.teacherCount} GV · {report.overview.classCount} lớp
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {report.groups.length} nhóm Môn – Khối
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-500">HS có điểm hợp lệ</div>
                  <div className="text-xl font-bold text-[#003B3A] mt-1">
                    {report.overview.validStudentCount} HS
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Kỳ {applied?.evaluationPeriod}
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-500">Tỷ lệ dưới 5</div>
                  <div className="text-xl font-bold text-[#E11D48] mt-1">
                    {report.overview.belowFiveDisplay}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {report.overview.belowFiveCount}/{report.overview.validStudentCount} HS
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-500">Tỷ lệ từ 7 trở lên</div>
                  <div className="text-xl font-bold text-[#059669] mt-1">
                    {report.overview.sevenOrAboveDisplay}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {report.overview.sevenOrAboveCount}/{report.overview.validStudentCount} HS
                  </div>
                </div>

                <div className="p-4 bg-[#F0FDFA]/50">
                  <div className="text-xs text-[#00736E] font-medium">
                    % HS tiến bộ so với KSĐN
                  </div>
                  <div className="text-lg font-bold text-[#003B3A] mt-1">
                    {report.overview.improvedDisplay}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {report.overview.pairedCount > 0
                      ? `Thiếu cặp KSĐN: ${report.overview.missingPairCount} HS`
                      : "Chưa có mốc điểm KSĐN hợp lệ"}
                  </div>
                </div>
              </div>
            </div>

            {/* Independent Môn – Khối Selector when scope has multiple groups */}
            {report.groups.length > 1 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#003B3A]">
                  Nhóm Môn – Khối trong phạm vi ({report.groups.length} nhóm độc lập)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                  {report.groups.map((g) => {
                    const isSelected = g.groupKey === activeGroup.groupKey
                    const m = g.departmentTotal.metrics
                    return (
                      <button
                        key={g.groupKey}
                        type="button"
                        onClick={() => {
                          setActiveGroupKey(g.groupKey)
                          setSelectedTeacherIdForCompare(null)
                        }}
                        className={`text-left rounded-2xl border p-3.5 transition-all ${
                          isSelected
                            ? "bg-[#F0FDFA] border-[#00A19A] ring-1 ring-[#00A19A]"
                            : "bg-white border-[#E2E8F0] hover:border-[#00A19A]/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#003B3A]">
                            {g.subjectName} – {g.gradeLabel}
                          </span>
                          <span className="text-[11px] text-slate-500">{m.validCount} HS</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                          <span>Dưới 5: <strong className="text-[#E11D48]">{m.belowFiveDisplay}</strong></span>
                          <span>≥ 7: <strong className="text-[#059669]">{m.sevenOrAboveDisplay}</strong></span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#00736E] font-medium">
                          Tiến bộ: {m.improvedDisplay}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Missing KSĐN Baseline Warning (still shows periodic distribution!) */}
            {!activeGroup.hasBaselineMilestone && activeGroup.baselineNotice && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-[#D97706] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{activeGroup.baselineNotice}</span>
              </div>
            )}

            {/* Score Distribution Chart */}
            <ScoreDistributionPanel
              subjectLabel={`${activeGroup.subjectName} – ${activeGroup.gradeLabel}`}
              periodLabel={applied?.evaluationPeriodLabel || ""}
              departmentMetrics={activeGroup.departmentTotal.metrics}
              comparisonLabel={chartComparison?.label || null}
              comparisonMetrics={chartComparison?.metrics || null}
              onBucketClick={handleBucketClick}
              onClearComparison={
                selectedTeacherIdForCompare
                  ? () => setSelectedTeacherIdForCompare(null)
                  : undefined
              }
            />

            {/* Teacher Quality Ledger Table (Sky-Line Academic Ledger Table) */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#003B3A]">
                    Bảng chất lượng theo giáo viên · {activeGroup.subjectName} – {activeGroup.gradeLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Bấm vào dòng giáo viên để đối chiếu phổ điểm với Toàn tổ và mở chi tiết Cơ sở → Lớp → Học sinh. Bấm vào chỉ số % dưới 5 để xem danh sách HS dưới 5.
                  </p>
                </div>
                {loading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#00736E]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang cập nhật...
                  </span>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-[#003B3A] border-b border-[#003B3A] text-[11px] font-semibold">
                        <th className="py-3 px-3 text-left text-white whitespace-nowrap">
                          Giáo viên
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          Số lớp
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          HS có điểm
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          Trung vị
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          % dưới 5
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          % từ 7 trở lên
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          Số HS đạt 10
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          HS đủ cặp điểm
                        </th>
                        <th className="py-3 px-3 text-right text-[#5EEAD4] whitespace-nowrap">
                          % HS tiến bộ so với KSĐN
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          Độ lệch chuẩn KSĐN
                        </th>
                        <th className="py-3 px-3 text-right text-teal-100 whitespace-nowrap">
                          Độ lệch chuẩn kiểm tra định kỳ
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {/* Pinned Toàn tổ Row */}
                      {(() => {
                        const row = activeGroup.departmentTotal
                        const m = row.metrics
                        return (
                          <tr className="bg-[#F0FDFA]/70 hover:bg-[#F0FDFA] font-semibold transition-colors align-middle">
                            <td className="py-3 px-3 whitespace-nowrap text-[#003B3A]">
                              <div className="flex items-center gap-2">
                                <span>Toàn tổ</span>
                                {row.canDrilldown && (
                                  <button
                                    type="button"
                                    onClick={() => openDrilldownForRow(row, "ALL")}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00736E] hover:underline"
                                    title="Xem chi tiết toàn tổ"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Chi tiết
                                  </button>
                                )}
                              </div>
                              <div className="text-[11px] font-normal text-slate-500">
                                Mốc chuẩn bộ lọc chung ({m.teacherCount} GV)
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-800">
                              {row.classCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-900">
                              {m.validCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-800">
                              {m.medianDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {row.canDrilldown && m.belowFiveCount > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openDrilldownForRow(row, "BELOW_5")}
                                  className="text-[#E11D48] hover:underline font-semibold"
                                >
                                  {m.belowFiveDisplay} ({m.belowFiveCount})
                                </button>
                              ) : (
                                <span className="text-[#E11D48]">{m.belowFiveDisplay}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-[#059669]">
                              {m.sevenOrAboveDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-800">
                              {m.scoreTenCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              <div>{m.pairedCount}</div>
                              {m.missingPairCount > 0 && (
                                <div className="text-[11px] font-normal text-slate-400">
                                  thiếu {m.missingPairCount}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-[#00736E]">
                              {m.improvedDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-800">
                              {m.stdDevBaselineDisplay}
                              {m.pairedCount > 0 && (
                                <div className="text-[11px] font-normal text-slate-400">
                                  N = {m.pairedCount}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-800">
                              {m.stdDevCurrentDisplay}
                              {m.pairedCount > 0 && (
                                <div className="text-[11px] font-normal text-slate-400">
                                  N = {m.pairedCount}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })()}

                      {/* Teacher Rows */}
                      {activeGroup.teacherRows.map((row) => {
                        const m = row.metrics
                        const isSelected = selectedTeacherIdForCompare === row.teacherId
                        return (
                          <tr
                            key={row.teacherId}
                            onClick={() => {
                              setSelectedTeacherIdForCompare((prev) =>
                                prev === row.teacherId ? null : row.teacherId
                              )
                            }}
                            className={`transition-colors align-middle cursor-pointer ${
                              isSelected
                                ? "bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]"
                                : "hover:bg-[#F8FAFC]"
                            }`}
                          >
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-medium ${
                                    row.isUnassigned ? "text-[#D97706] italic" : "text-slate-900"
                                  }`}
                                >
                                  {row.teacherName}
                                </span>
                                {row.canDrilldown && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSelectedTeacherIdForCompare(row.teacherId)
                                      openDrilldownForRow(row, "ALL")
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E2E8F0] bg-white hover:border-[#00A19A] text-[11px] text-[#00736E] font-medium"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Mở lớp/HS
                                  </button>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {row.campusNames.join(", ")} · {row.classNames.slice(0, 4).join(", ")}
                                {row.classNames.length > 4
                                  ? ` (+${row.classNames.length - 4})`
                                  : ""}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              {row.classCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap font-medium text-slate-900">
                              {m.validCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              {m.medianDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {row.canDrilldown && m.belowFiveCount > 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    openDrilldownForRow(row, "BELOW_5")
                                  }}
                                  className="text-[#E11D48] hover:underline font-medium"
                                >
                                  {m.belowFiveDisplay} ({m.belowFiveCount})
                                </button>
                              ) : (
                                <span
                                  className={
                                    m.belowFiveCount > 0 ? "text-[#E11D48]" : "text-slate-600"
                                  }
                                >
                                  {m.belowFiveDisplay}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-[#059669] font-medium">
                              {m.sevenOrAboveDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              {m.scoreTenCount}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              <div>{m.pairedCount}</div>
                              {m.missingPairCount > 0 && (
                                <div className="text-[11px] text-slate-400">
                                  thiếu {m.missingPairCount}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap font-medium text-[#00736E]">
                              {m.improvedDisplay}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              {m.stdDevBaselineDisplay}
                              {m.pairedCount > 0 && (
                                <div className="text-[11px] text-slate-400">
                                  N = {m.pairedCount}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                              {m.stdDevCurrentDisplay}
                              {m.pairedCount > 0 && (
                                <div className="text-[11px] text-slate-400">
                                  N = {m.pairedCount}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* Drilldown Drawer (Campus -> Class -> Student) */}
      <StudentDrilldownDrawer
        open={drawerOpen}
        title={drawerTitle}
        subtitle={drawerSubtitle}
        periodLabel={applied?.evaluationPeriod || ""}
        campuses={drawerCampuses}
        initialFilter={drawerFilter}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Send Email to TTCM Modal */}
      {report?.scope.canSendEmail && applied && opts && (
        <SendTtcmEmailModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          departments={opts.departments}
          defaultDepartmentId={applied.departmentId}
          generalFilters={{
            academicYearId: applied.academicYearId,
            campusId: applied.campusId,
            level: applied.level,
            subjectId: applied.subjectId,
            grade: applied.grade,
            evaluationPeriod: applied.evaluationPeriod,
          }}
        />
      )}
    </div>
  )
}
