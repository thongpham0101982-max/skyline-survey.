"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Users,
  UserCheck,
  GraduationCap,
  HeartHandshake,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  Clock,
  Target,
  Compass,
  MessageSquare,
  Calendar,
  BookOpen,
  Phone,
  ArrowLeft,
  Layers,
  TrendingUp,
  AlertCircle,
  ClipboardCheck,
  ExternalLink,
  Search
} from "lucide-react"
import AdvisoryJourneyTab from "@/components/advisory/AdvisoryJourneyTab"
import StudentHollandCareerHub from "@/components/advisory/StudentHollandCareerHub"
import TeacherHollandResultViewer from "@/components/advisory/TeacherHollandResultViewer"
import { AcademicComparisonWidget } from "@/components/advisory/AcademicComparisonWidget"

export type AdminRoleViewMode = "ADMIN" | "GVCN" | "PHHS" | "HOC_SINH"

interface AdminAdvisoryRolePreviewProps {
  roleView: Exclude<AdminRoleViewMode, "ADMIN">
  academicYearId: string
  campusId: string
  onExitRoleView: () => void
  onSwitchRoleView: (role: AdminRoleViewMode) => void
}

interface CatalogClassItem {
  id: string
  className: string
  grade: string
  campusId: string
  campusName: string
  homeroomTeacherId: string | null
  homeroomTeacherName: string
  homeroomTeacherCode: string
  studentCount: number
}

interface CatalogStudentItem {
  id: string
  studentCode: string
  studentName: string
  gender: string
  goalCount: number
  consultationCount: number
  hollandCode: string
  parents: Array<{
    id: string
    parentName: string
    phone: string
    relationship: string
  }>
}

const GOAL_CATEGORY_LABELS: Record<string, string> = {
  HOC_TAP: "Học tập",
  DINH_HUONG: "Định hướng nghề nghiệp",
  HUONG_NGHIEP: "Hướng nghiệp",
  PHAT_TRIEN: "Phát triển bản thân",
  KY_NANG_SO_THICH: "Kỹ năng & Sở thích",
  PHAM_CHAT: "Phẩm chất & Thái độ",
  THOI_QUEN_SUC_KHOE: "Thói quen & Sức khỏe"
}

function formatDateVi(iso?: string | null) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  })
}

function getAchievementBadge(level?: string) {
  if (level === "DAT") {
    return { text: "Đạt mục tiêu", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
  }
  if (level === "CHUA_DAT") {
    return { text: "Chưa đạt", cls: "bg-rose-50 text-rose-700 border-rose-200" }
  }
  return { text: "Đang tiến triển", cls: "bg-amber-50 text-amber-800 border-amber-200" }
}

export default function AdminAdvisoryRolePreview({
  roleView,
  academicYearId,
  campusId,
  onExitRoleView,
  onSwitchRoleView
}: AdminAdvisoryRolePreviewProps) {
  const [classes, setClasses] = useState<CatalogClassItem[]>([])
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [selectedClassId, setSelectedClassId] = useState("")

  const [students, setStudents] = useState<CatalogStudentItem[]>([])
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [selectedStudentId, setSelectedStudentId] = useState("")

  const [detail, setDetail] = useState<any | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // GVCN sub-tab & quick class search
  const [gvcnTab, setGvcnTab] = useState<"journey" | "holland" | "academic" | "goals_consultations">("journey")
  const [classSearch, setClassSearch] = useState("")
  const [showClassPicker, setShowClassPicker] = useState(true)

  // Load classes catalog
  const loadCatalog = useCallback(async () => {
    setLoadingClasses(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ mode: "catalog" })
      if (academicYearId) qs.set("academicYearId", academicYearId)
      if (campusId) qs.set("campusId", campusId)
      const res = await fetch(`/api/admin/advisory/role-preview?${qs.toString()}`, {
        cache: "no-store"
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải danh sách lớp & GVCN")
      }
      const list: CatalogClassItem[] = json.classes || []
      setClasses(list)
      setSelectedClassId(prev =>
        prev && list.some(c => c.id === prev) ? prev : list[0]?.id || ""
      )
    } catch (err: any) {
      setError(err?.message || "Lỗi tải danh sách lớp")
    } finally {
      setLoadingClasses(false)
    }
  }, [academicYearId, campusId])

  useEffect(() => {
    loadCatalog()
  }, [loadCatalog])

  // Load students when class changes
  useEffect(() => {
    if (!selectedClassId) {
      setStudents([])
      setSelectedStudentId("")
      return
    }
    let cancelled = false
    const run = async () => {
      setLoadingStudents(true)
      try {
        const res = await fetch(
          `/api/admin/advisory/role-preview?mode=students&classId=${encodeURIComponent(selectedClassId)}`,
          { cache: "no-store" }
        )
        const json = await res.json()
        if (!cancelled && res.ok && json.success) {
          const list: CatalogStudentItem[] = json.students || []
          setStudents(list)
          setSelectedStudentId(prev =>
            prev && list.some(s => s.id === prev) ? prev : list[0]?.id || ""
          )
        }
      } catch {
      } finally {
        if (!cancelled) setLoadingStudents(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [selectedClassId])

  // Load student detail when selectedStudentId changes
  const loadStudentDetail = useCallback(async () => {
    if (!selectedStudentId) {
      setDetail(null)
      return
    }
    setLoadingDetail(true)
    setError(null)
    try {
      const qs = new URLSearchParams({
        mode: "student_detail",
        studentId: selectedStudentId
      })
      if (academicYearId) qs.set("academicYearId", academicYearId)
      const res = await fetch(`/api/admin/advisory/role-preview?${qs.toString()}`, {
        cache: "no-store"
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải hồ sơ học sinh")
      }
      setDetail(json)
    } catch (err: any) {
      setError(err?.message || "Lỗi tải hồ sơ học sinh")
    } finally {
      setLoadingDetail(false)
    }
  }, [selectedStudentId, academicYearId])

  useEffect(() => {
    loadStudentDetail()
  }, [loadStudentDetail])

  const selectedClass = useMemo(
    () => classes.find(c => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  )
  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase()
    if (!q) return classes
    return classes.filter(
      c =>
        c.className.toLowerCase().includes(q) ||
        c.homeroomTeacherName.toLowerCase().includes(q) ||
        c.campusName.toLowerCase().includes(q)
    )
  }, [classes, classSearch])
  const selectedStudentIdx = useMemo(
    () => students.findIndex(s => s.id === selectedStudentId),
    [students, selectedStudentId]
  )
  const selectedStudentItem = selectedStudentIdx >= 0 ? students[selectedStudentIdx] : null

  const stepStudent = (delta: -1 | 1) => {
    if (students.length === 0 || selectedStudentIdx < 0) return
    const nextIdx = (selectedStudentIdx + delta + students.length) % students.length
    setSelectedStudentId(students[nextIdx].id)
  }

  const roleMeta = {
    GVCN: {
      title: "Chế độ xem theo Giáo viên chủ nhiệm (GVCN / CVHT)",
      subtitle:
        "Kiểm tra đúng góc nhìn điều hành lớp, lộ trình 8 bước, đối sánh điểm, Holland & mục tiêu SMART của GVCN phụ trách.",
      badge: "Góc nhìn GVCN",
      icon: UserCheck
    },
    PHHS: {
      title: "Chế độ xem theo Phụ huynh Học sinh (PHHS)",
      subtitle:
        "Mô phỏng thông tin đồng hành hiển thị trên Cổng Phụ huynh: mục tiêu & cam kết 3 bên, bảng điểm, báo cáo Holland công bố và trao đổi với GVCN.",
      badge: "Góc nhìn Phụ huynh",
      icon: HeartHandshake
    },
    HOC_SINH: {
      title: "Chế độ xem theo Học sinh (HS)",
      subtitle:
        "Mô phỏng không gian học sinh tự theo dõi: phiếu mục tiêu SMART, danh sách hành động, kết quả Holland RIASEC và nhiệm vụ sau buổi tư vấn.",
      badge: "Góc nhìn Học sinh",
      icon: GraduationCap
    }
  }[roleView]

  const RoleIcon = roleMeta.icon

  return (
    <div className="space-y-4">
      {/* Role Preview Context Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#003B3A] text-[#5EEAD4]">
                <RoleIcon className="w-3.5 h-3.5" />
                <span>{roleMeta.badge}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Chế độ mô phỏng giám sát của Quản trị viên
              </span>
            </div>
            <h2 className="text-base font-bold text-[#003B3A]">{roleMeta.title}</h2>
            <p className="text-xs text-slate-600">{roleMeta.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {roleView === "GVCN" && selectedClassId && (
              <a
                href={`/teacher/co-van-hoc-tap?classId=${encodeURIComponent(selectedClassId)}&adminPreview=1`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-semibold transition-colors shadow-2xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở giao diện Giáo viên đầy đủ ({selectedClass?.className || "Lớp"})</span>
              </a>
            )}
            {roleView === "GVCN" && (
              <button
                type="button"
                onClick={() => setShowClassPicker(v => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#008B85]/40 bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-xs font-semibold text-[#003B3A] cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#008B85]" />
                <span>{showClassPicker ? "Ẩn danh sách lớp" : `Chọn từ danh sách ${classes.length} lớp`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadStudentDetail}
              disabled={loadingDetail || loadingClasses}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDetail ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={onExitRoleView}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Về chế độ Quản trị</span>
            </button>
          </div>
        </div>

        {/* Selectors: Class/GVCN + Student + Prev/Next */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-[#E2E8F0]">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Chọn Lớp học & Giáo viên chủ nhiệm
            </label>
            <select
              value={selectedClassId}
              onChange={e => setSelectedClassId(e.target.value)}
              disabled={loadingClasses}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008B85]"
            >
              {classes.length === 0 ? (
                <option value="">
                  {loadingClasses ? "Đang tải danh sách lớp..." : "Không có lớp học trong phạm vi lọc"}
                </option>
              ) : (
                classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.className} ({c.studentCount} HS) — GVCN: {c.homeroomTeacherName}
                    {c.campusName ? ` • ${c.campusName}` : ""}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Chọn Học sinh để xem chi tiết ({students.length} học sinh)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepStudent(-1)}
                disabled={students.length <= 1}
                className="p-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-slate-700 cursor-pointer disabled:opacity-40"
                title="Học sinh trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={selectedStudentId}
                onChange={e => setSelectedStudentId(e.target.value)}
                disabled={loadingStudents || students.length === 0}
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008B85]"
              >
                {students.length === 0 ? (
                  <option value="">
                    {loadingStudents ? "Đang tải danh sách học sinh..." : "Chưa có học sinh"}
                  </option>
                ) : (
                  students.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      {idx + 1}. {s.studentName} ({s.studentCode})
                      {s.hollandCode ? ` • Holland ${s.hollandCode}` : ""}
                      {s.goalCount > 0 ? ` • ${s.goalCount} mục tiêu` : ""}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => stepStudent(1)}
                disabled={students.length <= 1}
                className="p-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-slate-700 cursor-pointer disabled:opacity-40"
                title="Học sinh tiếp theo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col justify-end">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-[11px] text-slate-600 tabular-nums">
              <div className="font-semibold text-[#003B3A] truncate">
                {selectedClass?.homeroomTeacherName || "—"}
              </div>
              <div className="truncate">
                {selectedStudentItem?.parents?.[0]
                  ? `PH: ${selectedStudentItem.parents[0].parentName}`
                  : "Chưa liên kết PH"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Class Picker Grid for GVCN Mode */}
      {roleView === "GVCN" && (showClassPicker || !selectedClassId) && classes.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#003B3A]">
                Chọn 1 lớp để xem giao diện Giáo viên chủ nhiệm
              </h3>
              <p className="text-xs text-slate-500">
                Chọn lớp để xem nhanh ngay bên dưới hoặc bấm &quot;Mở giao diện GV&quot; để vào toàn màn hình Cố vấn học tập của lớp đó.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={classSearch}
                onChange={e => setClassSearch(e.target.value)}
                placeholder="Tìm tên lớp, GVCN, cơ sở..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
              />
            </div>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto tabular-nums">
            {filteredClasses.map(c => {
              const isCurrent = c.id === selectedClassId
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedClassId(c.id)
                    setShowClassPicker(false)
                  }}
                  className={`rounded-xl border p-3 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isCurrent
                      ? "bg-[#F0FDFA] border-[#008B85]"
                      : "bg-white border-[#E2E8F0] hover:border-[#008B85]/60 hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#003B3A]">{c.className}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-semibold text-slate-600">
                        {c.studentCount} HS
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate mt-0.5">
                      GVCN: {c.homeroomTeacherName}
                    </div>
                  </div>
                  <a
                    href={`/teacher/co-van-hoc-tap?classId=${encodeURIComponent(c.id)}&adminPreview=1`}
                    onClick={e => e.stopPropagation()}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#005250] text-white text-[11px] font-semibold transition-colors"
                  >
                    <span>Mở giao diện GV</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ==================== VIEW 1: GVCN / CVHT ==================== */}
      {roleView === "GVCN" && selectedClass && (
        <div className="space-y-4">
          {/* GVCN Sub-Tab Navigation */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-2 flex flex-wrap items-center gap-1.5 shadow-xs">
            {[
              { id: "journey", label: "1. Tổng quan 8 bước cả lớp", icon: Layers },
              { id: "holland", label: "2. Test Holland & Tư vấn hướng nghiệp", icon: Compass },
              { id: "academic", label: "3. Đối sánh Điểm & Mục tiêu", icon: TrendingUp },
              { id: "goals_consultations", label: "4. Mục tiêu SMART & Nhật ký 1:1", icon: Target }
            ].map(tab => {
              const Icon = tab.icon
              const active = gvcnTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGvcnTab(tab.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {gvcnTab === "journey" && (
            <AdvisoryJourneyTab
              role="TEACHER"
              academicYearId={academicYearId}
              classesList={[
                {
                  id: selectedClass.id,
                  className: selectedClass.className,
                  gradeLevel: selectedClass.grade
                }
              ]}
              selectedStudentId={selectedStudentId}
              onNavigateToStudentAction={(stId: string, tab: string) => {
                setSelectedStudentId(stId)
                if (tab === "skl_psych") setGvcnTab("holland")
                else setGvcnTab("goals_consultations")
              }}
            />
          )}

          {gvcnTab === "holland" && selectedStudentId && (
            <StudentHollandCareerHub
              studentId={selectedStudentId}
              studentCode={selectedStudentItem?.studentCode}
              studentName={selectedStudentItem?.studentName}
              className={selectedClass.className}
              academicYearId={academicYearId}
              defaultClassId={selectedClass.id}
              classesList={[
                {
                  id: selectedClass.id,
                  className: selectedClass.className,
                  gradeLevel: selectedClass.grade
                }
              ]}
              onNavigateTab={() => setGvcnTab("goals_consultations")}
              onGoalUpdated={loadStudentDetail}
            />
          )}

          {gvcnTab === "academic" && selectedStudentId && (
            <AcademicComparisonWidget
              studentId={selectedStudentId}
              studentCode={selectedStudentItem?.studentCode}
              studentName={selectedStudentItem?.studentName}
              academicYearId={academicYearId}
            />
          )}

          {gvcnTab === "goals_consultations" && (
            <StudentGoalsAndLogsLedger
              loading={loadingDetail}
              detail={detail}
              perspective="GVCN"
            />
          )}
        </div>
      )}

      {/* ==================== VIEW 2: PHỤ HUYNH (PHHS) ==================== */}
      {roleView === "PHHS" && (
        <div className="space-y-4">
          {loadingDetail || !detail ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
              Đang tải không gian đồng hành của Phụ huynh...
            </div>
          ) : (
            <>
              {/* Parent Identity & Summary Strip */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
                  <div className="p-4">
                    <div className="text-xs font-semibold text-slate-500">Tài khoản Phụ huynh liên kết</div>
                    {detail.parents?.length > 0 ? (
                      <div className="mt-1.5 space-y-1">
                        {detail.parents.map((p: any) => (
                          <div key={p.id} className="text-xs">
                            <span className="font-bold text-[#003B3A]">{p.parentName}</span>
                            <span className="text-slate-500"> ({p.relationship})</span>
                            {p.phone && (
                              <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 ml-1">
                                <Phone className="w-3 h-3" />
                                {p.phone}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-1.5 text-xs text-amber-700 font-medium">
                        Chưa liên kết tài khoản Phụ huynh
                      </div>
                    )}
                  </div>

                  <div className="p-4">
                    <div className="text-xs font-semibold text-slate-500">Mục tiêu & Cam kết 3 bên</div>
                    <div className="mt-1.5 text-lg font-bold text-[#003B3A]">
                      {detail.goals?.filter((g: any) => g.signedByParent).length || 0} /{" "}
                      {detail.goals?.length || 0} mục tiêu
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Phụ huynh đã ký xác nhận đồng hành
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs font-semibold text-slate-500">Báo cáo Holland công bố</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-lg font-bold text-[#003B3A]">
                        {detail.holland?.isPublishedToParent
                          ? detail.holland?.hollandCode || "Đã công bố"
                          : "Chưa công bố"}
                      </span>
                      {detail.holland?.parentAcknowledged && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          PH đã xem
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      GVCN: {detail.student?.homeroomTeacherName}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs font-semibold text-slate-500">Tư vấn & Trao đổi</div>
                    <div className="mt-1.5 text-lg font-bold text-[#003B3A]">
                      {detail.consultations?.length || 0} buổi 1:1 •{" "}
                      {detail.parentExchanges?.length || 0} trao đổi
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Học sinh: {detail.student?.studentName} ({detail.student?.className})
                    </div>
                  </div>
                </div>
              </div>

              {/* Parent View: Goals & Tri-Party Signatures */}
              <StudentGoalsAndLogsLedger loading={false} detail={detail} perspective="PHHS" />

              {/* Parent View: Holland Published Report */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#008B85]" />
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      Báo cáo Định hướng Nghề nghiệp Holland hiển thị cho Phụ huynh
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      detail.holland?.isPublishedToParent
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {detail.holland?.isPublishedToParent
                      ? "Đang công bố cho Phụ huynh"
                      : "Chưa công bố cho Phụ huynh"}
                  </span>
                </div>
                <div className="p-4 space-y-3">
                  {detail.holland && detail.holland.isPublishedToParent ? (
                    <>
                      {detail.holland.advisorReviewNote && (
                        <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] p-3 text-xs text-[#003B3A]">
                          <div className="font-bold mb-1">
                            Nhận định định hướng từ GVCN / Cố vấn ({detail.holland.advisorName || detail.student?.homeroomTeacherName}):
                          </div>
                          <p className="leading-relaxed">{detail.holland.advisorReviewNote}</p>
                        </div>
                      )}
                      {detail.holland.parentFeedback && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                          <div className="font-bold mb-1">Phản hồi của Phụ huynh:</div>
                          <p>{detail.holland.parentFeedback}</p>
                        </div>
                      )}
                      <TeacherHollandResultViewer
                        compactHeader
                        data={{
                          studentName: detail.student?.studentName || "",
                          studentCode: detail.student?.studentCode || "",
                          className: detail.student?.className || "",
                          submittedAt: detail.holland.submittedAt,
                          status: detail.holland.status,
                          hollandCode: detail.holland.hollandCode,
                          scores: detail.holland.scores,
                          maxScorePerGroup: 18,
                          combinedInterpretation: detail.holland.combinedInterpretation || null,
                          studentReflection: detail.holland.studentReflection || null
                        }}
                      />
                    </>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Báo cáo Holland của học sinh chưa hoàn thành hoặc chưa được GVCN công bố sang Cổng Phụ huynh.
                    </div>
                  )}
                </div>
              </div>

              {/* Parent View: Academic Comparison */}
              <AcademicComparisonWidget
                studentId={detail.student.id}
                studentCode={detail.student.studentCode}
                studentName={detail.student.studentName}
                academicYearId={academicYearId}
              />

              {/* Parent-Advisor Exchanges */}
              {detail.parentExchanges?.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#008B85]" />
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      Lịch sử Trao đổi Gia đình – Cố vấn ({detail.parentExchanges.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {detail.parentExchanges.map((ex: any) => (
                      <div key={ex.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#003B3A]">
                            {ex.parentName} • {ex.topic}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateVi(ex.createdAt)}
                          </span>
                        </div>
                        <p className="text-slate-700">{ex.message}</p>
                        {ex.advisorResponse && (
                          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-slate-700">
                            <span className="font-semibold text-[#003B3A]">Phản hồi GVCN: </span>
                            {ex.advisorResponse}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ==================== VIEW 3: HỌC SINH (HS) ==================== */}
      {roleView === "HOC_SINH" && (
        <div className="space-y-4">
          {loadingDetail || !detail ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
              Đang tải không gian học sinh...
            </div>
          ) : (
            <>
              {/* Student Completion Checklist Strip */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">1. Phiếu Mục tiêu SMART</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          (detail.goals?.length || 0) > 0
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {(detail.goals?.length || 0) > 0 ? "Đã lập mục tiêu" : "Chưa nộp phiếu"}
                      </span>
                    </div>
                    <div className="mt-1.5 text-lg font-bold text-[#003B3A]">
                      {detail.goals?.length || 0} mục tiêu
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Đã hoàn thành{" "}
                      {detail.goals?.reduce(
                        (acc: number, g: any) =>
                          acc + (g.actions?.filter((a: any) => a.status === "COMPLETED").length || 0),
                        0
                      ) || 0}{" "}
                      /{" "}
                      {detail.goals?.reduce((acc: number, g: any) => acc + (g.actions?.length || 0), 0) ||
                        0}{" "}
                      hành động
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">2. Khảo sát Holland 108 câu</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          detail.holland
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {detail.holland ? "Đã hoàn thành" : "Chưa làm bài"}
                      </span>
                    </div>
                    <div className="mt-1.5 text-lg font-bold text-[#003B3A]">
                      {detail.holland?.hollandCode || "—"}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {detail.holland?.submittedAt
                        ? `Hoàn thành ngày ${formatDateVi(detail.holland.submittedAt)}`
                        : "Học sinh có thể làm bài trên Cổng Học sinh"}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">3. Tư vấn 1:1 & Hướng nghiệp</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4]">
                        {detail.consultations?.length || 0} buổi 1:1
                      </span>
                    </div>
                    <div className="mt-1.5 text-lg font-bold text-[#003B3A]">
                      {detail.careerIntensiveGuidance?.sessionCount || 0} buổi hướng nghiệp
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Cố vấn / GVCN: {detail.student?.homeroomTeacherName}
                    </div>
                  </div>
                </div>
              </div>

              {/* Student View: Holland Result + Student Reflection */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#003B3A]" />
                  <h3 className="text-sm font-bold text-[#003B3A]">
                    Kết quả Khảo sát Holland (RIASEC) của Học sinh
                  </h3>
                </div>
                <div className="p-4 space-y-3">
                  {detail.holland ? (
                    <>
                      <TeacherHollandResultViewer
                        compactHeader
                        data={{
                          studentName: detail.student?.studentName || "",
                          studentCode: detail.student?.studentCode || "",
                          className: detail.student?.className || "",
                          submittedAt: detail.holland.submittedAt,
                          status: detail.holland.status,
                          hollandCode: detail.holland.hollandCode,
                          scores: detail.holland.scores,
                          maxScorePerGroup: 18,
                          combinedInterpretation: detail.holland.combinedInterpretation || null,
                          studentReflection: detail.holland.studentReflection || null
                        }}
                      />
                    </>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Học sinh chưa hoàn thành bài khảo sát Holland (RIASEC).
                    </div>
                  )}
                </div>
              </div>

              {/* Student View: Goals, Actions & 1:1 Consultations */}
              <StudentGoalsAndLogsLedger loading={false} detail={detail} perspective="HOC_SINH" />

              {/* Student View: Career Intensive Counseling Progress & Assigned Counselors */}
              {detail.careerIntensiveGuidance && (
                <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden tabular-nums">
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-[#008B85]" />
                      <h3 className="text-sm font-bold text-[#003B3A]">
                        Tiến trình tư vấn Hướng nghiệp chuyên sâu ({detail.careerIntensiveGuidance.sessionCount || 0} buổi)
                      </h3>
                    </div>
                    {detail.careerIntensiveGuidance.latestLevel && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200">
                        {detail.careerIntensiveGuidance.latestLevel}
                      </span>
                    )}
                  </div>

                  {Array.isArray(detail.careerIntensiveGuidance.assignedCounselors) &&
                    detail.careerIntensiveGuidance.assignedCounselors.length > 0 && (
                      <div className="px-4 py-2.5 bg-[#F0FDFA] border-b border-teal-200/70 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#003B3A]">GV phụ trách hướng nghiệp:</span>
                        {detail.careerIntensiveGuidance.assignedCounselors.map((c: any) => (
                          <span
                            key={c.teacherId}
                            className="px-2 py-0.5 rounded-full bg-white text-[#00736E] border border-teal-200 font-semibold text-[11px]"
                          >
                            {c.teacherName}
                            {c.teacherCode ? ` (${c.teacherCode})` : ""}
                          </span>
                        ))}
                      </div>
                    )}

                  {detail.careerIntensiveGuidance.sessions?.length > 0 ? (
                    <div className="divide-y divide-[#E2E8F0]">
                      {detail.careerIntensiveGuidance.sessions.map((s: any, idx: number, arr: any[]) => (
                        <div key={s.id || idx} className="p-4 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-white text-[11px] font-bold">
                                Buổi {arr.length - idx}
                              </span>
                              <span className="font-bold text-[#003B3A]">{s.periodName}</span>
                              <span className="text-[11px] text-slate-500">
                                • {s.counselorName} • {formatDateVi(s.createdAt)}
                              </span>
                            </div>
                            {s.trackingLevel && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                {s.trackingLevel}
                              </span>
                            )}
                          </div>
                          {s.discussion && (
                            <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                              {s.discussion}
                            </p>
                          )}
                          {s.homework && (
                            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-amber-950">
                              <span className="font-bold text-amber-900">Nhiệm vụ sau buổi tư vấn: </span>
                              {s.homework}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-xs text-slate-500">
                      Đã phân công GV phụ trách hướng nghiệp; chưa có buổi tư vấn chuyên sâu nào được ghi nhận.
                    </div>
                  )}
                </div>
              )}

              {/* Student View: Academic Progress */}
              <AcademicComparisonWidget
                studentId={detail.student.id}
                studentCode={detail.student.studentCode}
                studentName={detail.student.studentName}
                academicYearId={academicYearId}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}

function StudentGoalsAndLogsLedger({
  loading,
  detail,
  perspective
}: {
  loading: boolean
  detail: any
  perspective: "GVCN" | "PHHS" | "HOC_SINH"
}) {
  if (loading || !detail) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
        Đang tải dữ liệu mục tiêu và nhật ký tư vấn...
      </div>
    )
  }

  const goals: any[] = detail.goals || []
  const consultations: any[] = detail.consultations || []

  return (
    <div className="space-y-4">
      {/* SMART Goals Table (Sky-Line Academic Ledger Table) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#008B85]" />
            <h3 className="text-sm font-bold text-[#003B3A]">
              {perspective === "PHHS"
                ? "Phiếu Mục tiêu SMART & Cam kết 3 bên của con"
                : perspective === "HOC_SINH"
                ? "Phiếu Mục tiêu SMART & Kế hoạch hành động của em"
                : "Danh sách Mục tiêu SMART & Trạng thái duyệt của Học sinh"}
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-slate-700 tabular-nums">
            {goals.length} mục tiêu
          </span>
        </div>

        {goals.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Học sinh chưa có mục tiêu SMART nào trong năm học này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                    Lĩnh vực & Mục tiêu SMART
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                    Kế hoạch hành động
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                    Cam kết & Nhận xét
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4]">
                    Xác nhận 3 bên
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                    Tiến độ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {goals.map(g => {
                  const ach = getAchievementBadge(g.achievementLevel)
                  return (
                    <tr key={g.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3 align-middle max-w-sm">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] mb-1">
                          {GOAL_CATEGORY_LABELS[g.category] || g.category}
                        </span>
                        <div className="font-semibold text-slate-900 leading-snug">{g.targetText}</div>
                        {(g.smartSpecific || g.smartMeasurable) && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {[g.smartSpecific, g.smartMeasurable].filter(Boolean).join(" • ")}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-middle max-w-xs">
                        {g.actions?.length > 0 ? (
                          <ul className="space-y-1">
                            {g.actions.slice(0, 4).map((a: any) => (
                              <li key={a.id} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                                {a.status === "COMPLETED" ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                )}
                                <span className={a.status === "COMPLETED" ? "line-through text-slate-400" : ""}>
                                  {a.actionText}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[11px] text-slate-400">Chưa có hành động cụ thể</span>
                        )}
                      </td>

                      <td className="py-3 px-3 align-middle max-w-xs space-y-1 text-[11px]">
                        {g.studentCommitment && (
                          <div className="text-slate-700">
                            <span className="font-semibold text-slate-900">Cam kết HS: </span>
                            {g.studentCommitment}
                          </div>
                        )}
                        {g.parentMessage && (
                          <div className="text-amber-900">
                            <span className="font-semibold">Lời nhắn PH: </span>
                            {g.parentMessage}
                          </div>
                        )}
                        {g.teacherComment && (
                          <div className="text-[#00736E]">
                            <span className="font-semibold">GVCN nhận xét: </span>
                            {g.teacherComment}
                          </div>
                        )}
                        {!g.studentCommitment && !g.parentMessage && !g.teacherComment && (
                          <span className="text-slate-400">Chưa có ghi chú</span>
                        )}
                      </td>

                      <td className="py-3 px-3 align-middle whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              g.signedByStudent
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-400 border-slate-200"
                            }`}
                          >
                            HS {g.signedByStudent ? "✓" : "–"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              g.signedByParent
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-400 border-slate-200"
                            }`}
                          >
                            PH {g.signedByParent ? "✓" : "–"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              g.signedByTeacher
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-400 border-slate-200"
                            }`}
                          >
                            GVCN {g.signedByTeacher ? "✓" : "–"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${ach.cls}`}
                        >
                          {ach.text}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 1:1 Consultation Logs */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#008B85]" />
            <h3 className="text-sm font-bold text-[#003B3A]">
              Nhật ký Tư vấn 1:1 giữa GVCN và Học sinh
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-slate-700 tabular-nums">
            {consultations.length} buổi
          </span>
        </div>

        {consultations.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Chưa ghi nhận buổi tư vấn 1:1 nào cho học sinh này.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {consultations.map(c => (
              <div key={c.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#003B3A]">
                    Buổi tư vấn ngày {formatDateVi(c.meetingDate)} • {c.teacherName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      c.status === "COMPLETED"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {c.status === "COMPLETED" ? "Hoàn thành" : c.status}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{c.content}</p>
                {c.difficulties && (
                  <div className="text-[11px] text-amber-900">
                    <span className="font-semibold">Khó khăn ghi nhận: </span>
                    {c.difficulties}
                  </div>
                )}
                {c.nextActions && (
                  <div className="text-[11px] text-[#00736E]">
                    <span className="font-semibold">Hành động tiếp theo: </span>
                    {c.nextActions}
                  </div>
                )}
                {c.studentReflection && (
                  <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-slate-700">
                    <span className="font-semibold text-[#003B3A]">Phản hồi của học sinh: </span>
                    {c.studentReflection}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
