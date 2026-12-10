"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Target,
  ClipboardCheck,
  Briefcase,
  User,
  Award,
  TrendingUp,
  MessageSquare,
  FileText,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Clock,
  Lock,
  Camera,
  Pencil,
  GraduationCap,
} from "lucide-react"
import { formatDecimalVi, formatPercentVi } from "@/lib/department-quality/calculations"
import { extractTeacherAiTierBadge, formatNpsSigned } from "@/lib/teacher-portfolio/calculations"
import type {
  PortfolioSemesterFilter,
  TeacherPortfolioTab,
  TeacherPortfolioDetailResponse,
} from "@/lib/teacher-portfolio/types"
import { PortfolioTabsSecondary } from "./PortfolioTabsSecondary"
import { PortfolioChartsSection } from "./PortfolioChartsSection"
import { ProfileEditModal } from "./ProfileEditModal"
import { TeacherAiTierAvatar } from "./TeacherAiTierAvatar"

interface TeacherPortfolioViewProps {
  teacherId: string
  backHref?: string
  printBasePath?: string
  hideBackButton?: boolean
}

const TABS: Array<{ id: TeacherPortfolioTab; label: string }> = [
  { id: "overview", label: "Tổng quan" },
  { id: "info", label: "Thông tin & Phân công" },
  { id: "tasks", label: "Công việc" },
  { id: "kpis", label: "Chỉ tiêu" },
  { id: "competency", label: "Năng lực & Dự giờ" },
  { id: "quality", label: "Chất lượng & Tiến bộ" },
  { id: "nps", label: "NPS & Phản hồi" },
  { id: "achievements", label: "Thành tích" },
  { id: "summary", label: "Tổng kết" },
]

export function TeacherPortfolioView({
  teacherId,
  backHref = "/admin/ho-so-giao-vien",
  printBasePath = "/admin/ho-so-giao-vien",
  hideBackButton = false,
}: TeacherPortfolioViewProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const returnTo = searchParams?.get("returnTo") || ""
  const [yearId, setYearId] = useState<string>(
    () =>
      searchParams?.get("yearId") ||
      (typeof window !== "undefined" ? localStorage.getItem("selectedAcademicYear") || "" : "")
  )
  const [semester, setSemester] = useState<PortfolioSemesterFilter>(() => {
    const s = searchParams?.get("semester")
    return s === "HK1" || s === "HK2" ? s : "ALL"
  })
  const [activeTab, setActiveTab] = useState<TeacherPortfolioTab>(() => {
    const t = searchParams?.get("tab") as TeacherPortfolioTab | null
    return t && TABS.some((x) => x.id === t) ? t : "overview"
  })
  const [taskFilter, setTaskFilter] = useState<string>("ALL")
  const [qualityPeriod, setQualityPeriod] = useState<string>("")

  const [data, setData] = useState<TeacherPortfolioDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false)

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (yearId) qs.set("yearId", yearId)
      if (semester !== "ALL") qs.set("semester", semester)
      if (qualityPeriod) qs.set("qualityPeriod", qualityPeriod)

      const res = await fetch(
        `/api/teacher-portfolio/${encodeURIComponent(teacherId)}${qs.toString() ? `?${qs.toString()}` : ""}`,
        { cache: "no-store" }
      )
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể tải hồ sơ giáo viên.")
      }
      setData(json)
      if (json?.academicYear?.id && json.academicYear.id !== yearId) {
        setYearId(json.academicYear.id)
      }
    } catch (err: any) {
      setError(err?.message || "Lỗi tải hồ sơ giáo viên.")
    } finally {
      setLoading(false)
    }
  }, [teacherId, yearId, semester, qualityPeriod])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  // Sync URL state (yearId, semester, tab)
  useEffect(() => {
    const qs = new URLSearchParams()
    if (yearId) qs.set("yearId", yearId)
    if (semester !== "ALL") qs.set("semester", semester)
    if (activeTab !== "overview") qs.set("tab", activeTab)
    if (returnTo) qs.set("returnTo", returnTo)
    const nextUrl = qs.toString() ? `${pathname}?${qs.toString()}` : pathname
    router.replace(nextUrl, { scroll: false })
  }, [yearId, semester, activeTab, returnTo, pathname, router])

  const jumpToTasks = (filterKey: string) => {
    setTaskFilter(filterKey)
    setActiveTab("tasks")
  }

  const resolvedBackUrl = returnTo ? `${backHref}?${returnTo}` : backHref
  const printUrl = `${printBasePath}/${encodeURIComponent(
    data?.profile.teacherId || teacherId
  )}/print?yearId=${encodeURIComponent(yearId)}&semester=${semester}`

  if (loading && !data) {
    return (
      <div className="max-w-[1440px] mx-auto space-y-4 animate-pulse">
        <div className="h-32 bg-white rounded-2xl border border-[#E2E8F0]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white rounded-2xl border border-[#E2E8F0]" />
          ))}
        </div>
        <div className="h-64 bg-white rounded-2xl border border-[#E2E8F0]" />
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="max-w-xl mx-auto mt-12 bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3 shadow-xs">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Không thể mở Hồ sơ giáo viên</h2>
        <p className="text-xs text-slate-600">{error}</p>
        <div className="flex items-center justify-center gap-2 pt-2">
          {!hideBackButton && (
            <Link
              href={resolvedBackUrl}
              className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Quay lại danh sách
            </Link>
          )}
          <button
            type="button"
            onClick={fetchDetail}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      </div>
    )
  }

  if (!data) return null

  const { profile, tasks, kpis, competency, quality, advisoryProgress, nps, achievements, summary, permissions } = data
  const aiTierBadge = extractTeacherAiTierBadge(achievements.teacherAwards)

  return (
    <div className="max-w-[1440px] mx-auto space-y-5">
      {/* Modern Career Portfolio Hero Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        {/* Top Sky-Line Brand Banner Strip */}
        <div className="h-16 sm:h-20 bg-gradient-to-r from-[#003B3A] via-[#005754] to-[#008B85] px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2 text-white/90 text-[11px] font-medium pl-24 sm:pl-28">
            <span className="px-2 py-0.5 rounded-md bg-white/15 backdrop-blur-xs font-semibold text-white">
              Sky-Line Career Portfolio
            </span>
            <span className="hidden sm:inline text-teal-100">
              Năm học {data.academicYear.name} • {semester === "ALL" ? "Cả năm" : semester}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {!hideBackButton && (
              <Link
                href={resolvedBackUrl}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Danh sách</span>
              </Link>
            )}
            {permissions.canEditProfile && (
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white text-[#003B3A] hover:bg-teal-50 text-xs font-semibold transition-colors shadow-2xs"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Chỉnh sửa hồ sơ</span>
              </button>
            )}
            {permissions.canExportPdf && (
              <Link
                href={printUrl}
                target="_blank"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-semibold transition-colors shadow-2xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Xuất PDF</span>
              </Link>
            )}
          </div>
        </div>

        {/* Identity & Controls */}
        <div className="px-4 sm:px-6 pb-5 pt-0 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0 -mt-8 sm:-mt-10">
            {/* Portrait Photo with Stylized T2 Crest & Camera Overlay */}
            <TeacherAiTierAvatar
              avatarUrl={profile.avatarUrl}
              teacherName={profile.teacherName}
              initials={profile.initials}
              badge={aiTierBadge}
              size="hero"
              canEditProfile={permissions.canEditProfile}
              onEditAvatar={() => setIsEditProfileOpen(true)}
              onBadgeClick={() => setActiveTab("achievements")}
            />

            <div className="min-w-0 pt-9 sm:pt-11">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-[#003B3A] tracking-tight">
                  {profile.teacherName}
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold tabular-nums">
                  {profile.teacherCode}
                </span>
                {profile.qualification && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold">
                    <GraduationCap className="w-3 h-3" />
                    <span>{profile.qualification}</span>
                  </span>
                )}
                {profile.status !== "ACTIVE" && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                    Nghỉ / Chuyển công tác
                  </span>
                )}
                {summary.status === "LOCKED" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                    <Lock className="w-3 h-3" />
                    <span>Đã chốt tổng kết (v{summary.versionNumber})</span>
                  </span>
                )}
              </div>

              {profile.headline && (
                <p className="text-xs font-medium text-[#00736E] mt-1">{profile.headline}</p>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">{profile.position}</span>
                <span className="text-slate-300">•</span>
                <span>{profile.campusName}</span>
                <span className="text-slate-300">•</span>
                <span>{profile.primaryDepartmentName}</span>
                {profile.mainSubjectName && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>Chuyên môn: {profile.mainSubjectName}</span>
                  </>
                )}
                <span className="text-slate-300">•</span>
                <span className="tabular-nums">Thâm niên: {profile.seniorityLabel}</span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.rolesInPeriod.map((r) => (
                  <span
                    key={r}
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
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
                {data.assignments.homeroom.map((h) => (
                  <span
                    key={h.id}
                    className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    Chủ nhiệm {h.className}
                  </span>
                ))}
                {advisoryProgress?.isAssigned && (
                  <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#003B3A] text-teal-100 border border-[#003B3A]">
                    Cố vấn học tập
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Year & Semester Selectors */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Chọn năm học"
              value={yearId}
              onChange={(e) => {
                setYearId(e.target.value)
                setQualityPeriod("")
              }}
              className="h-9 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#003B3A] focus:outline-none focus:border-[#00A19A]"
            >
              {data.availableYears.map((y) => (
                <option key={y.id} value={y.id}>
                  Năm học {y.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Chọn học kỳ"
              value={semester}
              onChange={(e) => setSemester(e.target.value as PortfolioSemesterFilter)}
              className="h-9 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="ALL">Cả năm học</option>
              <option value="HK1">Học kỳ I</option>
              <option value="HK2">Học kỳ II</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4 Overview KPI Cards (Clickable -> Jumps to corresponding filtered tab) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <button
          type="button"
          onClick={() => jumpToTasks("COMPLETED")}
          className="text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#00A19A] p-4 shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Công việc đã hoàn thành</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A] group-hover:text-[#00736E]">
              {tasks.completedCount}/{tasks.totalValid}
            </span>
            <span className="text-xs font-semibold text-emerald-700">
              {tasks.completionRate !== null ? `${tasks.completionRate}%` : "—"}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {tasks.appliedPeriodLabel}
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpToTasks("OVERDUE")}
          className="text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-rose-400 p-4 shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Việc quá hạn</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                tasks.overdueCount > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            >
              {tasks.overdueCount}
            </span>
            <span className="text-xs text-slate-500">
              {tasks.dueSoonCount > 0 ? `+ ${tasks.dueSoonCount} sắp đến hạn` : "không có việc trễ"}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            Chờ duyệt: {tasks.pendingReviewCount} việc
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("kpis")}
          className="text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#00A19A] p-4 shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Chỉ tiêu đã đạt</span>
            <Target className="w-4 h-4 text-[#00A19A]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A] group-hover:text-[#00736E]">
              {kpis.passedCount}/{kpis.evaluatedCount}
            </span>
            <span className="text-xs text-slate-500">chỉ tiêu có KQ</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {kpis.unmeasuredCount > 0
              ? `${kpis.unmeasuredCount} tiêu chí chưa có KQ • ${kpis.periodLabel}`
              : kpis.periodLabel}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("competency")}
          className="text-left bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#00A19A] p-4 shadow-xs transition-all group"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Dự giờ đã duyệt</span>
            <ClipboardCheck className="w-4 h-4 text-[#00736E]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A] group-hover:text-[#00736E]">
              {competency.observations.taughtApprovedCount}
              {competency.observations.plannedTaught !== null &&
              competency.observations.plannedTaughtUnit !== "tháng"
                ? `/${competency.observations.plannedTaught}`
                : ""}
            </span>
            <span className="text-xs text-slate-500">
              tiết dạy • Đi dự: {competency.observations.observedApprovedCount} tiết
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {competency.observations.plannedTaught &&
            competency.observations.plannedTaughtUnit === "tháng"
              ? `Định mức ${competency.observations.plannedTaught}t/tháng • Đạt ${competency.observations.monthsPassedTaught}/${competency.observations.elapsedMonthsCount} tháng`
              : competency.observations.averageApprovedScore !== null
                ? `Điểm TB phiếu: ${formatDecimalVi(competency.observations.averageApprovedScore)}/20đ`
                : "Bấm để xem thống kê từng tháng"}
          </div>
        </button>
      </div>

      {/* 9-Tab Navigation Bar (Horizontally scrollable on mobile, keyboard accessible) */}
      <div
        role="tablist"
        aria-label="Các mục Hồ sơ giáo viên"
        className="bg-white rounded-2xl border border-[#E2E8F0] p-1.5 shadow-xs flex items-center gap-1 overflow-x-auto no-scrollbar"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                isActive
                  ? "bg-[#003B3A] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A]"
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* TAB 1: TỔNG QUAN (Answers the 4 key questions + Visual Charts) */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* Visual Analytics Charts Grid (Recharts) */}
          <PortfolioChartsSection
            data={data}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />

          {/* Upper priority zone: Việc cần xử lý & Chỉ tiêu cần theo dõi */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Việc cần xử lý */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#003B3A]" />
                  <h2 className="text-sm font-bold text-[#003B3A]">Việc cần xử lý</h2>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToTasks("ALL")}
                  className="text-xs font-semibold text-[#00736E] hover:underline"
                >
                  Xem tất cả ({tasks.totalValid})
                </button>
              </div>

              {tasks.priorityItems.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0]">
                  Không có công việc tồn đọng trong phạm vi {tasks.appliedPeriodLabel}.
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {tasks.priorityItems.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900 truncate">{item.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span>Hạn: {item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN") : "—"}</span>
                          <span>•</span>
                          <span>{item.waitingFor === "REVIEWER" ? "Chờ người duyệt" : "GV cần xử lý"}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.isOverdue && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-semibold">
                            Quá hạn
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-medium">
                          {item.statusLabel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Chỉ tiêu cần theo dõi */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#003B3A]" />
                  <h2 className="text-sm font-bold text-[#003B3A]">Chỉ tiêu cần theo dõi</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("kpis")}
                  className="text-xs font-semibold text-[#00736E] hover:underline"
                >
                  Chi tiết ({kpis.totalAssignedCount})
                </button>
              </div>

              {!kpis.sourceConnected ? (
                <div className="py-6 text-center text-xs text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0]">
                  {kpis.sourceStatusMessage}
                </div>
              ) : kpis.items.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0]">
                  Chưa có chỉ tiêu KPI nào được giao trong năm học này.
                </div>
              ) : (
                <div className="divide-y divide-[#F1F5F9] tabular-nums">
                  {(kpis.watchItems.length > 0 ? kpis.watchItems : kpis.items.slice(0, 5)).map((kpi) => (
                    <div key={kpi.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900 truncate">{kpi.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Mục tiêu: {kpi.targetDisplay} • Thực đạt: <strong className="text-slate-800">{kpi.actualDisplay}</strong>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${
                          kpi.evaluationStatus === "PASS"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : kpi.evaluationStatus === "FAIL"
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {kpi.evaluationStatusLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Lower zone: Năng lực chuyên môn & phát triển + Kết quả giảng dạy & NPS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Năng lực chuyên môn & phát triển */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#003B3A]" />
                  <h2 className="text-sm font-bold text-[#003B3A]">Năng lực chuyên môn & phát triển</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("competency")}
                  className="text-xs font-semibold text-[#00736E] hover:underline"
                >
                  Xem minh chứng
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Tiết dạy được dự</div>
                  <div className="text-base font-bold text-[#003B3A] mt-1">
                    {competency.observations.taughtApprovedCount}
                    <span className="text-xs font-normal text-slate-500">/{competency.observations.taughtTotalCount}</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Đi dự giờ duyệt</div>
                  <div className="text-base font-bold text-[#003B3A] mt-1">
                    {competency.observations.observedApprovedCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Kế hoạch bồi dưỡng</div>
                  <div className="text-base font-bold text-[#003B3A] mt-1">
                    {competency.developmentPlans.length}
                  </div>
                </div>
              </div>

              <div className="text-[11.5px] text-slate-600 bg-[#F8FAFC] rounded-xl p-3 border border-[#E2E8F0]">
                {competency.competencyStatusMessage}
              </div>
            </div>

            {/* Kết quả giảng dạy & NPS */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#003B3A]" />
                  <h2 className="text-sm font-bold text-[#003B3A]">Kết quả giảng dạy & Tín nhiệm</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("quality")}
                  className="text-xs font-semibold text-[#00736E] hover:underline"
                >
                  Xem chi tiết
                </button>
              </div>

              <div
                className={`grid grid-cols-2 ${
                  advisoryProgress?.isAssigned ? "sm:grid-cols-4" : "sm:grid-cols-3"
                } gap-2.5 tabular-nums`}
              >
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">HS tiến bộ ({quality.selectedPeriod})</div>
                  <div className="text-base font-bold text-emerald-700 mt-1">
                    {quality.overallImprovedRate !== null ? formatPercentVi(quality.overallImprovedRate) : "—"}
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    {quality.totalImproved}/{quality.totalPaired} {quality.unitLabel}
                  </div>
                </div>

                {advisoryProgress?.isAssigned && (
                  <div className="p-3 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1]">
                    <div className="text-[11px] text-[#00736E] font-medium">Tiến bộ sau cố vấn</div>
                    <div className="text-base font-bold text-[#003B3A] mt-1">
                      {advisoryProgress.progressRateAfterConsultation !== null
                        ? formatPercentVi(advisoryProgress.progressRateAfterConsultation)
                        : advisoryProgress.overallProgressRate !== null
                          ? formatPercentVi(advisoryProgress.overallProgressRate)
                          : "—"}
                    </div>
                    <div className="text-[10.5px] text-[#00736E]">
                      {advisoryProgress.consultedEvaluatedCount > 0
                        ? `${advisoryProgress.consultedProgressedCount}/${advisoryProgress.consultedEvaluatedCount} HS đã cố vấn`
                        : advisoryProgress.evaluatedCount > 0
                          ? `${advisoryProgress.progressedCount}/${advisoryProgress.evaluatedCount} HS đã ĐG`
                          : `${advisoryProgress.consultedStudentsCount}/${advisoryProgress.totalStudents} HS đã 1:1`}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Độ lệch chuẩn (STDEV.P)</div>
                  <div className="text-sm font-bold text-[#003B3A] mt-1">
                    {formatDecimalVi(quality.overallBaselineStdDev)} → {formatDecimalVi(quality.overallCurrentStdDev)}
                  </div>
                  <div className="text-[10.5px] text-slate-500">KSĐN → {quality.selectedPeriod}</div>
                </div>

                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-slate-500">NPS PHHS công bố</div>
                  <div className="text-base font-bold text-[#003B3A] mt-1">
                    {formatNpsSigned(nps.overallNps)}
                  </div>
                  <div className="text-[10.5px] text-slate-500">{nps.overallResponses} phản hồi</div>
                </div>
              </div>

              <div className="text-[11.5px] text-slate-600 flex items-center justify-between pt-1">
                <span>Phụ trách {data.assignments.subjectTeaching.length} phân công lớp–môn</span>
                <button
                  type="button"
                  onClick={() => setActiveTab("info")}
                  className="font-semibold text-[#00736E] hover:underline"
                >
                  Xem phân công
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABS 2..9 */}
      {activeTab !== "overview" && (
        <PortfolioTabsSecondary
          activeTab={activeTab}
          data={data}
          taskFilter={taskFilter}
          onTaskFilterChange={setTaskFilter}
          onQualityPeriodChange={(p) => setQualityPeriod(p)}
          onSummarySaved={fetchDetail}
          onOpenProfileEdit={() => setIsEditProfileOpen(true)}
        />
      )}

      {/* Profile & Avatar Edit Modal */}
      {isEditProfileOpen && (
        <ProfileEditModal
          profile={profile}
          onClose={() => setIsEditProfileOpen(false)}
          onSaved={fetchDetail}
        />
      )}
    </div>
  )
}
