"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ExternalLink,
  Lock,
  Save,
  History,
  ChevronDown,
  ChevronUp,
  Users,
  X,
  CheckCircle2,
  AlertCircle,
  Pencil,
} from "lucide-react"
import { formatDecimalVi, formatPercentVi } from "@/lib/department-quality/calculations"
import { formatNpsSigned } from "@/lib/teacher-portfolio/calculations"
import type {
  PortfolioAdvisoryClassRow,
  PortfolioQualityClassSubjectRow,
  TeacherPortfolioTab,
  TeacherPortfolioDetailResponse,
} from "@/lib/teacher-portfolio/types"
import { ObservationAnalyticsPanel } from "./ObservationAnalyticsPanel"
import { PortfolioAchievementsPanel } from "./PortfolioAchievementsPanel"

interface PortfolioTabsSecondaryProps {
  activeTab: TeacherPortfolioTab
  data: TeacherPortfolioDetailResponse
  taskFilter: string
  onTaskFilterChange: (f: string) => void
  onQualityPeriodChange: (p: string) => void
  onSummarySaved: () => void
  onOpenProfileEdit?: () => void
}

export function PortfolioTabsSecondary({
  activeTab,
  data,
  taskFilter,
  onTaskFilterChange,
  onQualityPeriodChange,
  onSummarySaved,
  onOpenProfileEdit,
}: PortfolioTabsSecondaryProps) {
  const {
    profile,
    assignments,
    tasks,
    kpis,
    competency,
    quality,
    advisoryProgress,
    nps,
    achievements,
    summary,
    permissions,
  } = data

  const [taskGroupFilter, setTaskGroupFilter] = useState("ALL")
  const [expandedObsId, setExpandedObsId] = useState<string | null>(null)
  const [drilldownRow, setDrilldownRow] = useState<PortfolioQualityClassSubjectRow | null>(null)
  const [advisoryDrilldownRow, setAdvisoryDrilldownRow] = useState<PortfolioAdvisoryClassRow | null>(null)
  const [advisoryStudentFilter, setAdvisoryStudentFilter] = useState<
    "ALL" | "CONSULTED" | "PROGRESSED" | "NO_PROGRESS" | "INSUFFICIENT_DATA"
  >("ALL")

  // Summary editor state
  const [strengths, setStrengths] = useState(summary.strengths || "")
  const [improvements, setImprovements] = useState(summary.improvements || "")
  const [nextGoals, setNextGoals] = useState(summary.nextGoals || "")
  const [revisionReason, setRevisionReason] = useState("")
  const [showRevisionForm, setShowRevisionForm] = useState(false)
  const [savingSummary, setSavingSummary] = useState(false)
  const [summaryMsg, setSummaryMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null)

  const handleSaveSummary = async (action: "SAVE_DRAFT" | "LOCK" | "REVISE_LOCKED") => {
    setSavingSummary(true)
    setSummaryMsg(null)
    try {
      const res = await fetch(`/api/teacher-portfolio/${encodeURIComponent(profile.teacherId)}/summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId: data.academicYear.id,
          semester: data.semester,
          strengths,
          improvements,
          nextGoals,
          action,
          revisionReason: action === "REVISE_LOCKED" ? revisionReason : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể lưu nhận xét tổng kết.")
      setSummaryMsg({
        type: "ok",
        text:
          action === "LOCK"
            ? "Đã chốt bản tổng kết và lưu snapshot số liệu."
            : action === "REVISE_LOCKED"
              ? "Đã lưu phiên bản điều chỉnh mới."
              : "Đã lưu bản nháp nhận xét tổng kết.",
      })
      setShowRevisionForm(false)
      setRevisionReason("")
      onSummarySaved()
    } catch (err: any) {
      setSummaryMsg({ type: "err", text: err?.message || "Lỗi lưu nhận xét." })
    } finally {
      setSavingSummary(false)
    }
  }

  // -------------------------------------------------------------------------
  // TAB 2: THÔNG TIN & PHÂN CÔNG
  // -------------------------------------------------------------------------
  if (activeTab === "info") {
    return (
      <div className="space-y-4">
        {/* Profile Card */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#003B3A]">Thông tin nhân sự, học vị & giới thiệu chuyên môn</h2>
            {permissions.canEditProfile && onOpenProfileEdit && (
              <button
                type="button"
                onClick={onOpenProfileEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FDFA] hover:bg-[#003B3A] text-[#00736E] hover:text-white border border-[#CCFBF1] text-xs font-semibold transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Cập nhật ảnh & thông tin</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-slate-500">Mã giáo viên</div>
              <div className="font-semibold text-slate-900 mt-0.5">{profile.teacherCode}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-slate-500">Email & Điện thoại</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">{profile.email || "Chưa cập nhật"}</div>
              {profile.phone && <div className="text-[11px] text-slate-600 mt-0.5">{profile.phone}</div>}
            </div>
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-slate-500">Trình độ & Chuyên ngành</div>
              <div className="font-semibold text-slate-900 mt-0.5">{profile.qualification || profile.mainSubjectName || "Chưa cập nhật"}</div>
              {profile.specialization && <div className="text-[11px] text-slate-600 mt-0.5">{profile.specialization}</div>}
            </div>
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-slate-500">Ngày vào hệ thống / Thâm niên</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {profile.joinDate || (profile.joinYear ? `Năm ${profile.joinYear}` : "Chưa cập nhật")} • {profile.seniorityLabel}
              </div>
            </div>
          </div>

          {(profile.bio || profile.certificates || profile.teachingPhilosophy) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-[#003B3A] mb-1">Giới thiệu chuyên môn</div>
                <div className="text-slate-700 whitespace-pre-wrap">{profile.bio || "Chưa cập nhật"}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-[#003B3A] mb-1">Chứng chỉ chuyên môn / Ngoại ngữ / AI</div>
                <div className="text-slate-700 whitespace-pre-wrap">{profile.certificates || "Chưa cập nhật"}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-[#003B3A] mb-1">Triết lý giáo dục</div>
                <div className="text-slate-700 whitespace-pre-wrap">{profile.teachingPhilosophy || "Chưa cập nhật"}</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[11px] text-slate-500 mb-1">Tổ chuyên môn tham gia</div>
              {profile.departments.length === 0 ? (
                <span className="text-slate-400">Chưa gán tổ chuyên môn</span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {profile.departments.map((d) => (
                    <span
                      key={d.id}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                        d.isPrimary
                          ? "bg-[#003B3A] text-white"
                          : "bg-white border border-[#E2E8F0] text-slate-700"
                      }`}
                    >
                      {d.name} ({d.position}){d.isPrimary ? " • Tổ chính" : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-[11.5px] text-amber-900">
              <div className="font-semibold mb-0.5">Ghi chú lịch sử chuyển tổ / cơ sở</div>
              <div>{profile.historyNote}</div>
            </div>
          </div>
        </div>

        {/* GVCN Table */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#003B3A]">Phân công Giáo viên chủ nhiệm (GVCN)</h3>
            <span className="text-[11px] text-slate-500 tabular-nums">{assignments.homeroom.length} lớp</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Lớp chủ nhiệm</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Cơ sở & Bậc</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Vai trò</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Cố vấn học tập</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Thời gian hiệu lực</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">Bản ghi gốc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {assignments.homeroom.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-3 text-center text-slate-500">
                      Không có phân công chủ nhiệm trong năm học {data.academicYear.name}.
                    </td>
                  </tr>
                ) : (
                  assignments.homeroom.map((hr) => (
                    <tr key={hr.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{hr.className}</td>
                      <td className="py-2.5 px-3 text-slate-700">{hr.campusName} • {hr.level}</td>
                      <td className="py-2.5 px-3 text-[#00736E] font-medium">{hr.roleLabel}</td>
                      <td className="py-2.5 px-3">
                        {hr.isAdvisoryAssigned ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]">
                            Được phân công CVHT
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Không thuộc diện CVHT</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{hr.effectiveFrom} – {hr.effectiveTo}</td>
                      <td className="py-2.5 px-3 text-right">
                        <Link href={hr.sourceRoute} className="inline-flex items-center gap-1 text-[#00736E] font-semibold hover:underline">
                          <span>Mở lớp</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* GVBM Table */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-xs font-bold text-[#003B3A]">Phân công Giáo viên bộ môn (GVBM)</h3>
            <span className="text-[11px] text-slate-600 font-medium tabular-nums">
              {assignments.subjectTeaching.length} phân công
              {assignments.totalWeeklyPeriods !== null ? ` • Tổng ${assignments.totalWeeklyPeriods} tiết/tuần (TKB)` : ""}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Môn học</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Lớp & Khối</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Cơ sở & Kỳ</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Vai trò</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">Tiết/tuần (TKB)</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hiệu lực</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {assignments.subjectTeaching.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-3 text-center text-slate-500">
                      Chưa có phân công giảng dạy bộ môn trong phạm vi đang chọn.
                    </td>
                  </tr>
                ) : (
                  assignments.subjectTeaching.map((ta) => (
                    <tr key={ta.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{ta.subjectName}</td>
                      <td className="py-2.5 px-3 text-slate-800">{ta.className} {ta.grade ? `(Khối ${ta.grade})` : ""}</td>
                      <td className="py-2.5 px-3 text-slate-600">{ta.campusCode || ta.campusName} • {ta.semesterLabel}</td>
                      <td className="py-2.5 px-3 text-slate-700">{ta.roleLabel}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#003B3A]">
                        {ta.weeklyPeriods !== null ? ta.weeklyPeriods : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{ta.effectiveFrom} – {ta.effectiveTo}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 3: CÔNG VIỆC
  // -------------------------------------------------------------------------
  if (activeTab === "tasks") {
    const uniqueGroups = Array.from(new Set(tasks.items.map((i) => i.taskGroupName || i.category).filter(Boolean)))
    const filteredTasks = tasks.items.filter((t) => {
      if (taskFilter === "OVERDUE" && !t.isOverdue) return false
      if (taskFilter === "DUE_SOON" && !t.isDueSoon) return false
      if (taskFilter === "PENDING_REVIEW" && t.statusGroup !== "PENDING_REVIEW") return false
      if (taskFilter === "COMPLETED" && t.statusGroup !== "COMPLETED") return false
      if (taskGroupFilter !== "ALL" && (t.taskGroupName || t.category) !== taskGroupFilter) return false
      return true
    })

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "ALL", label: `Tất cả (${tasks.totalValid})` },
              { id: "OVERDUE", label: `Quá hạn (${tasks.overdueCount})` },
              { id: "DUE_SOON", label: `Sắp đến hạn ≤${tasks.dueSoonHours}h (${tasks.dueSoonCount})` },
              { id: "PENDING_REVIEW", label: `Chờ duyệt (${tasks.pendingReviewCount})` },
              { id: "COMPLETED", label: `Hoàn thành (${tasks.completedCount})` },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onTaskFilterChange(btn.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors tabular-nums ${
                  taskFilter === btn.id
                    ? "bg-[#003B3A] text-white"
                    : "bg-[#F8FAFC] text-slate-700 hover:bg-slate-200/70"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={taskGroupFilter}
              onChange={(e) => setTaskGroupFilter(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-700"
            >
              <option value="ALL">Tất cả nhóm công việc</option>
              {uniqueGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            {tasks.onTimeRate !== null && (
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg tabular-nums">
                Đúng hạn: {tasks.onTimeRate}% ({tasks.onTimeCount}/{tasks.onTimeDenominator})
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Tên công việc & Nhóm</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Vai trò & Người giao</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hạn hoàn thành</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái & Cảnh báo</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Trách nhiệm hiện tại</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-3 text-center text-slate-500">
                      Không có công việc phù hợp với bộ lọc đang chọn.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F8FAFC] align-middle">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {t.taskGroupName || t.category}
                          {t.evidenceCount > 0 ? ` • ${t.evidenceCount} minh chứng` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">
                          {t.teacherRole === "BOTH"
                            ? "Đầu mối & Phối hợp"
                            : t.teacherRole === "ASSIGNEE"
                              ? "Đầu mối"
                              : "Phối hợp"}
                        </div>
                        <div className="text-[11px] text-slate-500">Giao bởi: {t.assignedByName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">
                          {t.endDate ? new Date(t.endDate).toLocaleDateString("vi-VN") : "—"}
                        </div>
                        {t.completedAt && (
                          <div className="text-[11px] text-slate-500">
                            Xong: {new Date(t.completedAt).toLocaleDateString("vi-VN")}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                              t.statusGroup === "COMPLETED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : t.statusGroup === "PENDING_REVIEW"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {t.statusLabel}
                          </span>
                          {t.isOverdue && (
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              Quá hạn
                            </span>
                          )}
                          {t.isCompletedLate && (
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              Hoàn thành trễ
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {t.waitingFor === "REVIEWER"
                          ? "Chờ người duyệt"
                          : t.waitingFor === "TEACHER"
                            ? "GV cần xử lý"
                            : "Đã hoàn tất"}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Link
                          href={t.sourceRoute}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] hover:bg-[#003B3A] hover:text-white text-[11px] font-semibold transition-colors"
                        >
                          <span>Mở công việc</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {tasks.excludedCancelledCount > 0 && (
            <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-slate-500">
              Đã loại trừ {tasks.excludedCancelledCount} nhiệm vụ đã hủy/thu hồi khỏi mẫu số tính tỷ lệ hoàn thành.
            </div>
          )}
        </div>
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 4: CHỈ TIÊU & KPI
  // -------------------------------------------------------------------------
  if (activeTab === "kpis") {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 tabular-nums">
          <div>
            <div className="text-xs font-bold text-[#003B3A]">
              Tổng hợp chỉ tiêu KPI — {kpis.periodLabel}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Đã đạt {kpis.passedCount}/{kpis.evaluatedCount} chỉ tiêu có kết quả • {kpis.unmeasuredCount} tiêu chí chưa có dữ liệu (không mặc định bằng 0)
            </div>
          </div>
          {kpis.hasConfiguredCompositeFormula && kpis.compositeScoreDisplay && (
            <div className="px-3 py-1.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-xs font-bold text-[#003B3A]">
              Điểm KPI tổng hợp (có tỷ trọng): {kpis.compositeScoreDisplay}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Tên chỉ tiêu & Công thức</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Chiều đánh giá</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Tỷ trọng</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Mục tiêu</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">Kết quả</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Kỳ & Chốt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {kpis.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-slate-500">
                      {kpis.sourceStatusMessage || "Chưa có chỉ tiêu KPI cá nhân được giao trong kỳ này."}
                    </td>
                  </tr>
                ) : (
                  kpis.items.map((kpi) => (
                    <tr key={kpi.id} className="hover:bg-[#F8FAFC] align-middle">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{kpi.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{kpi.formulaDescription}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">{kpi.directionLabel}</td>
                      <td className="py-3 px-3 text-right text-slate-700">
                        {kpi.weight !== null ? `${kpi.weight}%` : "—"}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-slate-800">{kpi.targetDisplay}</td>
                      <td className="py-3 px-3 text-right font-bold text-[#003B3A]">
                        {kpi.actualDisplay}
                        {kpi.numerator !== null && kpi.denominator !== null && (
                          <div className="text-[10.5px] font-normal text-slate-500">
                            ({kpi.numerator}/{kpi.denominator})
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            kpi.evaluationStatus === "PASS"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : kpi.evaluationStatus === "FAIL"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : kpi.evaluationStatus === "NO_DATA"
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {kpi.evaluationStatusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-700 font-medium">{kpi.lockStatusLabel}</div>
                        <div className="text-[11px] text-slate-500">{kpi.evaluatorName || kpi.periodLabel}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 5: NĂNG LỰC & DỰ GIỜ
  // -------------------------------------------------------------------------
  if (activeTab === "competency") {
    return (
      <div className="space-y-4">
        {/* Monthly Observation Quota Table & Competency Growth Charts */}
        <ObservationAnalyticsPanel
          observations={competency.observations}
          academicYearName={data.academicYear.name}
        />

        {/* Competency Rubric Box */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#003B3A]">Đánh giá năng lực chuyên môn</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
              {competency.hasCompetencyRubric ? "Đã đánh giá" : "Chưa có đánh giá/khung đánh giá"}
            </span>
          </div>
          <p className="text-xs text-slate-600">{competency.competencyStatusMessage}</p>
        </div>

        {/* Observation Table (11 Criteria Expandable) */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <h3 className="text-xs font-bold text-[#003B3A]">
              Hồ sơ dự giờ tiết dạy (Bộ 11 tiêu chí)
            </h3>
            <div className="text-[11px] text-slate-600 flex items-center gap-3">
              <span>Đã duyệt: <strong>{competency.observations.taughtApprovedCount}</strong> tiết</span>
              <span>Đi dự: <strong>{competency.observations.observedApprovedCount}</strong> tiết</span>
              {competency.observations.latestDateVi && (
                <span>Gần nhất: {competency.observations.latestDateVi}</span>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Ngày & Tiết</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Lớp & Môn</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Bài dạy</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Người dự</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">Tổng điểm / Xếp loại</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">11 tiêu chí</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {competency.observations.records.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 px-3 text-center text-slate-500">
                      Chưa có tiết dự giờ nào trong năm học {data.academicYear.name}.
                    </td>
                  </tr>
                ) : (
                  competency.observations.records.map((rec, idx) => {
                    const rowKey = rec.registrationId || `${rec.slotId}_${idx}`
                    const isExpanded = expandedObsId === rowKey
                    return (
                      <>
                        <tr key={rowKey} className="hover:bg-[#F8FAFC] align-middle">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{rec.dateVi}</div>
                            <div className="text-[11px] text-slate-500">{rec.timeRange}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-800">{rec.className}</div>
                            <div className="text-[11px] text-slate-500">{rec.subjectName}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 max-w-[220px] truncate" title={rec.topic}>
                            {rec.topic}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{rec.observerName || "—"}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                rec.isApproved
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-amber-50 text-amber-800 border border-amber-200"
                              }`}
                            >
                              {rec.statusLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="font-bold text-[#003B3A]">
                              {rec.totalScore !== null ? rec.totalScore : "—"}
                            </span>
                            {rec.overallRating && (
                              <div className="text-[11px] text-[#00736E] font-medium">{rec.overallRating}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => setExpandedObsId(isExpanded ? null : rowKey)}
                              className="inline-flex items-center gap-1 text-[#00736E] font-semibold hover:underline"
                            >
                              <span>{isExpanded ? "Thu gọn" : "Chi tiết"}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${rowKey}_detail`} className="bg-[#F8FAFC]">
                            <td colSpan={7} className="p-4 space-y-3">
                              {rec.criteriaScores.length > 0 && (
                                <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-11 gap-1.5">
                                  {rec.criteriaScores.map((c) => (
                                    <div key={c.index} className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-center">
                                      <div className="text-[10px] text-slate-500">TC {c.index}</div>
                                      <div className="font-bold text-xs text-[#003B3A] mt-0.5">
                                        {c.score !== null ? c.score : "—"}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                                <div className="p-2.5 rounded-xl bg-white border border-[#E2E8F0]">
                                  <div className="text-[11px] font-semibold text-emerald-700 mb-1">Điểm mạnh</div>
                                  <div className="text-slate-700">{rec.strengths || "Không có ghi chú"}</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white border border-[#E2E8F0]">
                                  <div className="text-[11px] font-semibold text-amber-700 mb-1">Cần cải thiện</div>
                                  <div className="text-slate-700">{rec.improvements || "Không có ghi chú"}</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white border border-[#E2E8F0]">
                                  <div className="text-[11px] font-semibold text-slate-700 mb-1">Nhận xét & Theo dõi</div>
                                  <div className="text-slate-700">{rec.generalComment || rec.followUpNote || "—"}</div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Development Plans */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0]">
            <h3 className="text-xs font-bold text-[#003B3A]">
              Kế hoạch bồi dưỡng & Phát triển chuyên môn ({competency.developmentPlans.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Mục tiêu cải thiện</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hoạt động bồi dưỡng</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Người hỗ trợ</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hạn hoàn thành</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái & Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {competency.developmentPlans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 px-3 text-center text-slate-500">
                      Chưa có kế hoạch bồi dưỡng chuyên môn nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  competency.developmentPlans.map((dp) => (
                    <tr key={dp.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {dp.improvementNeeds}
                        {dp.linkedObservationDate && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Từ dự giờ {dp.linkedObservationDate}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{dp.developmentActivity}</td>
                      <td className="py-2.5 px-3 text-slate-700">{dp.mentorName || "—"}</td>
                      <td className="py-2.5 px-3 text-slate-600">{dp.dueDate || "—"}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            dp.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : dp.status === "IN_PROGRESS"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {dp.statusLabel}
                        </span>
                        {dp.applicationNotes && (
                          <div className="text-[11px] text-slate-600 mt-1">{dp.applicationNotes}</div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 6: CHẤT LƯỢNG & TIẾN BỘ (Strictly NO average score / mean delta!)
  // -------------------------------------------------------------------------
  if (activeTab === "quality") {
    return (
      <div className="space-y-4">
        {/* Period selector + Summary strip */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            {quality.availablePeriods.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => onQualityPeriodChange(p.code)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  quality.selectedPeriod === p.code
                    ? "bg-[#003B3A] text-white"
                    : "bg-[#F8FAFC] text-slate-700 hover:bg-slate-200/70"
                }`}
              >
                {p.code} {!p.hasData ? "(Trống)" : ""}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>
              Tiến bộ: <strong className="text-emerald-700">{quality.overallImprovedDisplay}</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Tăng/Bằng/Giảm: <strong>{quality.totalImproved}</strong> / {quality.totalUnchanged} / {quality.totalDeclined} (Thiếu cặp: {quality.totalMissingPair})
            </span>
            <span className="text-slate-300">|</span>
            <span>
              STDEV.P (KSĐN → {quality.selectedPeriod}):{" "}
              <strong>
                {formatDecimalVi(quality.overallBaselineStdDev)} → {formatDecimalVi(quality.overallCurrentStdDev)}
              </strong>{" "}
              (n={quality.totalPaired} {quality.unitLabel})
            </span>
          </div>
        </div>

        {quality.note && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            {quality.note}
          </div>
        )}

        {/* Class-Subject Ledger Table (NO Average Score!) */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Lớp — Môn</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Có KQ / Sĩ số</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Đạt chuẩn (≥5)</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">Tỷ lệ HS tiến bộ</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Tăng / Bằng / Giảm / Thiếu</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">STDEV.P KSĐN</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">STDEV.P {quality.selectedPeriod}</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">Chi tiết HS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {quality.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 px-3 text-center text-slate-500">
                      Chưa có dữ liệu điểm kiểm tra định kỳ theo phân công giảng dạy trong năm học này.
                    </td>
                  </tr>
                ) : (
                  quality.rows.map((row) => (
                    <tr key={row.key} className="hover:bg-[#F8FAFC] align-middle">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.className} — {row.subjectName}
                        </div>
                        <div className="text-[11px] text-slate-500">{row.campusCode} • {row.assignmentContext}</div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {row.validResultCount}/{row.totalStudentsInScope}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-800">
                        {formatPercentVi(row.standardMetRate)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700">
                        {row.improvedDisplay}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-600">
                        <span className="text-emerald-700 font-semibold">{row.improvedCount}</span> / {row.unchangedCount} /{" "}
                        <span className="text-rose-600 font-semibold">{row.declinedCount}</span> / {row.missingPairCount}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700">{formatDecimalVi(row.baselineStdDev)}</td>
                      <td className="py-3 px-3 text-right text-slate-700">{formatDecimalVi(row.currentStdDev)}</td>
                      <td className="py-3 px-3 text-right">
                        {quality.canViewStudentDetails ? (
                          <button
                            type="button"
                            onClick={() => setDrilldownRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] hover:bg-[#003B3A] hover:text-white text-[11px] font-semibold transition-colors"
                          >
                            <Users className="w-3 h-3" />
                            <span>Xem HS</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Hạn chế quyền</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* GVCN Academic Advisory Progress Section (Only for GVCN assigned CVHT) */}
        {advisoryProgress?.isAssigned && (
          <div className="space-y-4 pt-2">
            {/* Section Masthead + Unified Ledger Strip */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 sm:p-5 shadow-xs space-y-4 tabular-nums">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#003B3A]">
                    Cố vấn học tập (GVCN) — Tỷ lệ HS tiến bộ sau khi cố vấn
                  </h3>
                  <p className="text-[11.5px] text-slate-500 mt-0.5">
                    Tổng hợp bằng chứng tiến bộ thực tế từ Mục tiêu SMART, Nhật ký theo dõi và Rubric đánh giá kỳ ({advisoryProgress.appliedTermLabel}).
                  </p>
                </div>
                <Link
                  href={advisoryProgress.sourceRoute}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FDFA] hover:bg-[#003B3A] text-[#00736E] hover:text-white border border-[#CCFBF1] text-xs font-semibold transition-colors"
                >
                  <span>Mở Cố vấn học tập</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1]">
                  <div className="text-[11px] font-medium text-[#00736E]">
                    Tỷ lệ HS tiến bộ sau cố vấn 1:1
                  </div>
                  <div className="text-xl font-bold text-[#003B3A] mt-1">
                    {advisoryProgress.progressRateAfterConsultation !== null
                      ? formatPercentVi(advisoryProgress.progressRateAfterConsultation)
                      : "—"}
                  </div>
                  <div className="text-[11px] text-[#00736E] mt-0.5">
                    {advisoryProgress.consultedEvaluatedCount > 0
                      ? `${advisoryProgress.consultedProgressedCount}/${advisoryProgress.consultedEvaluatedCount} HS đã cố vấn & có ĐG`
                      : "Chưa có HS đã cố vấn được chốt ĐG"}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Học sinh đã cố vấn 1:1</div>
                  <div className="text-xl font-bold text-[#003B3A] mt-1">
                    {advisoryProgress.consultedStudentsCount}/{advisoryProgress.totalStudents}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {advisoryProgress.consultedRate !== null ? formatPercentVi(advisoryProgress.consultedRate) : "—"} •{" "}
                    {advisoryProgress.totalConsultationSessions} phiên 1:1
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Tiến bộ toàn lớp CVHT (đã ĐG)</div>
                  <div className="text-xl font-bold text-emerald-700 mt-1">
                    {advisoryProgress.overallProgressRate !== null
                      ? formatPercentVi(advisoryProgress.overallProgressRate)
                      : "—"}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {advisoryProgress.evaluatedCount > 0
                      ? `${advisoryProgress.progressedCount}/${advisoryProgress.evaluatedCount} HS đã đánh giá`
                      : "Chưa có phiếu đánh giá tiến bộ"}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Thiết lập mục tiêu SMART</div>
                  <div className="text-xl font-bold text-[#003B3A] mt-1">
                    {advisoryProgress.withGoalsCount}/{advisoryProgress.totalStudents}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {advisoryProgress.withGoalsRate !== null ? formatPercentVi(advisoryProgress.withGoalsRate) : "—"} sĩ số lớp CVHT
                  </div>
                </div>
              </div>

              {advisoryProgress.note && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                  {advisoryProgress.note}
                </div>
              )}
            </div>

            {/* Per-Class Academic Ledger Table */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                      <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Lớp chủ nhiệm (CVHT)</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Sĩ số</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Có mục tiêu SMART</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Đã cố vấn 1:1 (Phiên)</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">Tỷ lệ tiến bộ sau cố vấn</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Đạt / Tiến bộ / Chưa TB / Chưa ĐG</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">Tiến bộ toàn lớp ĐG</th>
                      <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">Chi tiết HS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {advisoryProgress.rows.map((row) => (
                      <tr key={row.classId} className="hover:bg-[#F8FAFC] align-middle">
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{row.className}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.campusCode || row.campusName} • {row.level || `Khối ${row.grade}`}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-slate-800">{row.totalStudents}</td>
                        <td className="py-3 px-3 text-right text-slate-700">
                          {row.withGoalsCount}/{row.totalStudents}{" "}
                          <span className="text-[11px] text-slate-500">
                            ({row.withGoalsRate !== null ? formatPercentVi(row.withGoalsRate) : "—"})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-800 font-medium">
                          {row.consultedStudentsCount}/{row.totalStudents}{" "}
                          <span className="text-[11px] text-slate-500">({row.totalConsultationSessions} phiên)</span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">
                          {row.progressDisplayAfterConsultation}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600">
                          <span className="text-emerald-700 font-semibold">{row.consultedAchievedCount}</span> /{" "}
                          <span className="text-[#00736E] font-semibold">{row.consultedMakingProgressCount}</span> /{" "}
                          <span className="text-rose-600 font-semibold">{row.consultedNoProgressCount}</span> /{" "}
                          <span className="text-amber-700">{row.consultedInsufficientDataCount}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-800">
                          {row.overallProgressDisplay}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {advisoryProgress.canViewStudentDetails ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAdvisoryStudentFilter("ALL")
                                setAdvisoryDrilldownRow(row)
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] hover:bg-[#003B3A] hover:text-white text-[11px] font-semibold transition-colors"
                            >
                              <Users className="w-3 h-3" />
                              <span>Xem HS</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Hạn chế quyền</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Advisory Student Drilldown Modal */}
        {advisoryDrilldownRow && (() => {
          const filteredStudents = advisoryDrilldownRow.students.filter((st) => {
            if (advisoryStudentFilter === "CONSULTED") return st.isConsulted
            if (advisoryStudentFilter === "PROGRESSED") {
              return st.progressOutcome === "ACHIEVED" || st.progressOutcome === "MAKING_PROGRESS"
            }
            if (advisoryStudentFilter === "NO_PROGRESS") return st.progressOutcome === "NO_PROGRESS"
            if (advisoryStudentFilter === "INSUFFICIENT_DATA") {
              return st.progressOutcome === "INSUFFICIENT_DATA"
            }
            return true
          })

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
                <div className="px-5 py-3.5 bg-[#003B3A] text-white flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-sm">
                      Theo dõi tiến bộ sau cố vấn — Lớp {advisoryDrilldownRow.className}
                    </h4>
                    <p className="text-[11px] text-teal-100 mt-0.5 tabular-nums">
                      Tiến bộ sau cố vấn 1:1: {advisoryDrilldownRow.progressDisplayAfterConsultation} • Đã cố vấn:{" "}
                      {advisoryDrilldownRow.consultedStudentsCount}/{advisoryDrilldownRow.totalStudents} HS (
                      {advisoryDrilldownRow.totalConsultationSessions} phiên)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdvisoryDrilldownRow(null)}
                    className="p-1.5 rounded-lg hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Filter pills */}
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center gap-1.5 tabular-nums">
                  {[
                    { id: "ALL" as const, label: `Tất cả (${advisoryDrilldownRow.students.length})` },
                    { id: "CONSULTED" as const, label: `Đã cố vấn 1:1 (${advisoryDrilldownRow.consultedStudentsCount})` },
                    { id: "PROGRESSED" as const, label: `Đạt / Tiến bộ (${advisoryDrilldownRow.progressedCount})` },
                    { id: "NO_PROGRESS" as const, label: `Chưa tiến bộ (${advisoryDrilldownRow.noProgressCount})` },
                    { id: "INSUFFICIENT_DATA" as const, label: `Chưa đánh giá (${advisoryDrilldownRow.insufficientDataCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAdvisoryStudentFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        advisoryStudentFilter === f.id
                          ? "bg-[#003B3A] text-white"
                          : "bg-white text-slate-600 border border-[#E2E8F0] hover:text-[#003B3A]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="overflow-y-auto p-4">
                  <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-slate-600">
                        <th className="py-2 px-2 font-semibold">Mã HS</th>
                        <th className="py-2 px-2 font-semibold">Họ và tên</th>
                        <th className="py-2 px-2 font-semibold text-right">Mục tiêu</th>
                        <th className="py-2 px-2 font-semibold text-right">Phiên 1:1 (Gần nhất)</th>
                        <th className="py-2 px-2 font-semibold">Minh chứng đánh giá</th>
                        <th className="py-2 px-2 font-semibold text-right">Kết quả tiến bộ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            Không có học sinh nào khớp bộ lọc đang chọn.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((st) => (
                          <tr key={st.studentId} className="hover:bg-[#F8FAFC]">
                            <td className="py-2 px-2 text-slate-500">{st.studentCode}</td>
                            <td className="py-2 px-2 font-medium text-slate-900">{st.studentName}</td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {st.hasGoals ? `${st.goalCount} MT` : "Chưa có"}
                            </td>
                            <td className="py-2 px-2 text-right">
                              {st.isConsulted ? (
                                <span className="font-semibold text-[#00736E]">
                                  {st.consultationCount} phiên
                                  {st.latestConsultationDateVi ? ` (${st.latestConsultationDateVi})` : ""}
                                </span>
                              ) : (
                                <span className="text-slate-400">Chưa 1:1</span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-slate-600">{st.evidenceSummary}</td>
                            <td className="py-2 px-2 text-right">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                  st.progressOutcome === "ACHIEVED"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : st.progressOutcome === "MAKING_PROGRESS"
                                      ? "bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]"
                                      : st.progressOutcome === "NO_PROGRESS"
                                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                                        : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {st.progressOutcomeLabel}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )
        })()}

        {/* Student Drilldown Modal */}
        {drilldownRow && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[#003B3A] text-white flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm">
                    Danh sách đối chiếu tiến bộ — {drilldownRow.className} ({drilldownRow.subjectName})
                  </h4>
                  <p className="text-[11px] text-teal-100 mt-0.5 tabular-nums">
                    Tiến bộ: {drilldownRow.improvedDisplay} • STDEV.P KSĐN: {formatDecimalVi(drilldownRow.baselineStdDev)} → {quality.selectedPeriod}: {formatDecimalVi(drilldownRow.currentStdDev)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrilldownRow(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto p-4">
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-slate-600">
                      <th className="py-2 px-2 font-semibold">Mã HS</th>
                      <th className="py-2 px-2 font-semibold">Họ và tên</th>
                      <th className="py-2 px-2 font-semibold text-right">Điểm KSĐN</th>
                      <th className="py-2 px-2 font-semibold text-right">Điểm {quality.selectedPeriod}</th>
                      <th className="py-2 px-2 font-semibold text-right">Chênh lệch</th>
                      <th className="py-2 px-2 font-semibold text-right">Xu hướng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {drilldownRow.students.map((st) => (
                      <tr key={st.studentId}>
                        <td className="py-2 px-2 text-slate-500">{st.studentCode}</td>
                        <td className="py-2 px-2 font-medium text-slate-900">{st.studentName}</td>
                        <td className="py-2 px-2 text-right">{st.baselineScore !== null ? st.baselineScore : "—"}</td>
                        <td className="py-2 px-2 text-right font-semibold">{st.currentScore !== null ? st.currentScore : "—"}</td>
                        <td className="py-2 px-2 text-right font-semibold">
                          {st.delta !== null ? (st.delta > 0 ? `+${st.delta}` : st.delta) : "—"}
                        </td>
                        <td className="py-2 px-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                              st.trend === "IMPROVED"
                                ? "bg-emerald-50 text-emerald-700"
                                : st.trend === "DECLINED"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {st.trend === "IMPROVED"
                              ? "Tiến bộ"
                              : st.trend === "DECLINED"
                                ? "Giảm"
                                : st.trend === "UNCHANGED"
                                  ? "Giữ nguyên"
                                  : "Thiếu cặp"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 7: NPS & PHẢN HỒI
  // -------------------------------------------------------------------------
  if (activeTab === "nps") {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#003B3A]">Khảo sát NPS giáo viên (Đợt đã công bố)</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                NPS = % chấm 9–10 (Ủng hộ) − % chấm 0–6 (Không hài lòng), nhóm 7–8 thuộc mẫu số.
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-[#003B3A]">{formatNpsSigned(nps.overallNps)}</div>
              <div className="text-[11px] text-slate-500">{nps.overallResponses} phản hồi hợp lệ</div>
            </div>
          </div>

          {nps.batches.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0]">
              Chưa có đợt khảo sát NPS nào được công bố cho giáo viên trong năm học {data.academicYear.name}.
            </div>
          ) : (
            <div className="space-y-3">
              {nps.batches.map((b, i) => (
                <div key={`${b.periodId}_${i}`} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-xs text-slate-900">{b.periodTitle}</div>
                      <div className="text-[11px] text-slate-500">{b.scopeLabel} • {b.responseCount} phản hồi</div>
                    </div>
                    {b.isEligibleToShowBreakdown ? (
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-[#003B3A]">NPS: {formatNpsSigned(b.npsScore)}</span>
                        <span className="text-[11px] text-emerald-700 font-semibold">9–10: {b.promoterCount} ({b.promoterRate}%)</span>
                        <span className="text-[11px] text-amber-700 font-semibold">7–8: {b.passiveCount} ({b.passiveRate}%)</span>
                        <span className="text-[11px] text-rose-700 font-semibold">0–6: {b.detractorCount} ({b.detractorRate}%)</span>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                        Ẩn chi tiết (cần tối thiểu {b.minSampleSize} phản hồi)
                      </span>
                    )}
                  </div>
                  {b.comments.length > 0 && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-600">Ý kiến phụ huynh ({b.comments.length}):</div>
                      {b.comments.slice(0, 5).map((c) => (
                        <div key={c.id} className="text-xs text-slate-700 bg-white px-3 py-2 rounded-lg border border-[#E2E8F0]">
                          “{c.comment}”
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Homeroom Satisfaction (Separate source & formula) */}
        {nps.homeroomSatisfaction.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0]">
              <h3 className="text-xs font-bold text-[#003B3A]">
                Khảo sát sự hài lòng PHHS theo lớp chủ nhiệm (nguồn Khảo sát định kỳ)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="bg-[#003B3A] text-white">
                    <th className="py-2.5 px-3 text-[11px] font-semibold">Đợt khảo sát</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Lớp CN</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 text-right">Phản hồi / Sĩ số</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] text-right">Điểm hài lòng TB</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] text-right">NPS lớp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {nps.homeroomSatisfaction.map((h, i) => (
                    <tr key={`${h.periodId}_${i}`}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{h.periodName}</td>
                      <td className="py-2.5 px-3">{h.className}</td>
                      <td className="py-2.5 px-3 text-right">{h.surveyedStudents}/{h.totalStudents} ({h.completionRate}%)</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{h.averageSatisfactionScore ?? "—"}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#003B3A]">{formatNpsSigned(h.npsValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // TAB 8: THÀNH TÍCH
  // -------------------------------------------------------------------------
  if (activeTab === "achievements") {
    return (
      <PortfolioAchievementsPanel
        teacherId={profile.teacherId}
        academicYearId={data.academicYear.id}
        academicYearName={data.academicYear.name}
        legacyAchievements={achievements}
      />
    )
  }

  // -------------------------------------------------------------------------
  // TAB 9: TỔNG KẾT NĂM / HỌC KỲ (Lock + Snapshot + Revision History)
  // -------------------------------------------------------------------------
  const isLocked = summary.status === "LOCKED"
  const canEditFields = permissions.canEditSummary && (!isLocked || showRevisionForm)

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#003B3A]">
              Tổng kết & Đánh giá phát triển — Năm học {data.academicYear.name} (
              {data.semester === "ALL" ? "Cả năm" : data.semester})
            </h2>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {isLocked
                ? `Đã chốt phiên bản v${summary.versionNumber} bởi ${summary.lockedByName || "Quản lý"} lúc ${
                    summary.lockedAt ? new Date(summary.lockedAt).toLocaleString("vi-VN") : "—"
                  }`
                : summary.updatedAt
                  ? `Bản nháp cập nhật bởi ${summary.updatedByName || "Quản lý"} lúc ${new Date(
                      summary.updatedAt
                    ).toLocaleString("vi-VN")}`
                  : "Chưa có nhận xét tổng kết cho kỳ này."}
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
              isLocked
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {isLocked && <Lock className="w-3 h-3" />}
            <span>{isLocked ? `Đã chốt (v${summary.versionNumber})` : "Bản nháp"}</span>
          </span>
        </div>

        {summaryMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
              summaryMsg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
          >
            {summaryMsg.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{summaryMsg.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#003B3A] mb-1.5">Điểm mạnh nổi bật</label>
            <textarea
              rows={5}
              disabled={!canEditFields}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="Ghi nhận điểm mạnh về chuyên môn, giảng dạy, phối hợp..."
              className="w-full p-3 rounded-xl border border-[#E2E8F0] text-xs text-slate-800 bg-white disabled:bg-[#F8FAFC] disabled:text-slate-600 focus:outline-none focus:border-[#00A19A]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#003B3A] mb-1.5">Nội dung cần cải thiện</label>
            <textarea
              rows={5}
              disabled={!canEditFields}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              placeholder="Các nội dung cần điều chỉnh hoặc hỗ trợ thêm..."
              className="w-full p-3 rounded-xl border border-[#E2E8F0] text-xs text-slate-800 bg-white disabled:bg-[#F8FAFC] disabled:text-slate-600 focus:outline-none focus:border-[#00A19A]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#003B3A] mb-1.5">Mục tiêu phát triển kỳ tiếp theo</label>
            <textarea
              rows={5}
              disabled={!canEditFields}
              value={nextGoals}
              onChange={(e) => setNextGoals(e.target.value)}
              placeholder="Định hướng bồi dưỡng, mục tiêu chuyên môn năm/kỳ tới..."
              className="w-full p-3 rounded-xl border border-[#E2E8F0] text-xs text-slate-800 bg-white disabled:bg-[#F8FAFC] disabled:text-slate-600 focus:outline-none focus:border-[#00A19A]"
            />
          </div>
        </div>

        {showRevisionForm && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
            <label className="block text-xs font-semibold text-amber-900">
              Lý do điều chỉnh bản tổng kết đã chốt (bắt buộc)
            </label>
            <input
              type="text"
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="VD: Bổ sung kết quả dự giờ đợt cuối kỳ..."
              className="w-full h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs text-slate-800"
            />
          </div>
        )}

        {permissions.canEditSummary && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            {!isLocked ? (
              <>
                <button
                  type="button"
                  disabled={savingSummary}
                  onClick={() => handleSaveSummary("SAVE_DRAFT")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu bản nháp</span>
                </button>
                {permissions.canLockSummary && (
                  <button
                    type="button"
                    disabled={savingSummary}
                    onClick={() => handleSaveSummary("LOCK")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Chốt tổng kết & Lưu snapshot</span>
                  </button>
                )}
              </>
            ) : !showRevisionForm ? (
              permissions.canLockSummary && (
                <button
                  type="button"
                  onClick={() => setShowRevisionForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Điều chỉnh có ghi nhận phiên bản</span>
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowRevisionForm(false)
                    setRevisionReason("")
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingSummary || !revisionReason.trim()}
                  onClick={() => handleSaveSummary("REVISE_LOCKED")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu phiên bản v{summary.versionNumber + 1}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Version History */}
      {summary.versions.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
            <History className="w-4 h-4 text-[#00A19A]" />
            <span>Lịch sử các phiên bản trước ({summary.versions.length})</span>
          </div>
          <div className="divide-y divide-[#F1F5F9] text-xs">
            {summary.versions.map((v) => (
              <div key={v.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span className="font-semibold text-slate-800">Phiên bản v{v.versionNumber}</span>
                  <span>
                    Điều chỉnh bởi {v.createdByName} • {v.createdAt ? new Date(v.createdAt).toLocaleString("vi-VN") : "—"}
                  </span>
                </div>
                <div className="text-[11.5px] text-amber-800">Lý do: {v.revisionReason}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
