"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Award,
  ExternalLink,
  Eye,
  Loader2,
  Plus,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react"
import {
  STATUS_META,
  type TeacherAchievementItem,
} from "@/lib/teacher-achievements/types"
import { formatIsoDateVi } from "@/lib/teacher-achievements/utils"
import { AchievementDetailDrawer } from "@/components/teacher-achievements/AchievementDetailDrawer"
import {
  AchievementFormModal,
  type AchievementFormMetadata,
} from "@/components/teacher-achievements/AchievementFormModal"
import type { PortfolioAchievementsSection } from "@/lib/teacher-portfolio/types"

interface PortfolioAchievementsPanelProps {
  teacherId: string
  academicYearId: string
  academicYearName: string
  legacyAchievements: PortfolioAchievementsSection
}

export function PortfolioAchievementsPanel({
  teacherId,
  academicYearId,
  academicYearName,
  legacyAchievements,
}: PortfolioAchievementsPanelProps) {
  const [statusView, setStatusView] = useState<"CONFIRMED" | "ALL">("CONFIRMED")
  const [items, setItems] = useState<TeacherAchievementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)

  const [metadata, setMetadata] = useState<AchievementFormMetadata | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<TeacherAchievementItem | null>(null)

  const fetchUnified = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({
        teacherId,
        academicYearId,
        pageSize: "100",
      })
      if (statusView === "CONFIRMED") qs.set("status", "CONFIRMED")
      const res = await fetch(`/api/teacher-achievements?${qs.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể tải thành tích giáo viên.")
      setItems(json.items || [])
    } catch (err: any) {
      setError(err?.message || "Lỗi tải dữ liệu thành tích.")
    } finally {
      setLoading(false)
    }
  }, [teacherId, academicYearId, statusView])

  useEffect(() => {
    fetchUnified()
  }, [fetchUnified])

  const openAddForm = async () => {
    if (!metadata) {
      try {
        const res = await fetch("/api/teacher-achievements/metadata", { cache: "no-store" })
        const json = await res.json()
        if (res.ok) {
          setMetadata({
            scope: json.scope,
            academicYears: json.academicYears || [],
            campuses: json.campuses || [],
            departments: json.departments || [],
            teachers: json.teachers || [],
            competencies: json.competencies || [],
          })
        }
      } catch {
        // ignore
      }
    }
    setEditingItem(null)
    setFormOpen(true)
  }

  const soNganhItems = items.filter((i) => i.groupType === "SO_NGANH")
  const skyLineItems = items.filter((i) => i.groupType === "SKY_LINE")
  const boiDuongItems = items.filter((i) => i.groupType === "BOI_DUONG")

  // Student achievements from ktdbcl/results that have not yet been linked into teacher_achievements
  const linkedSourceIds = new Set(
    boiDuongItems.map((i) => i.sourceStudentAchievementId).filter(Boolean)
  )
  const unlinkedStudentCoaching = (legacyAchievements?.studentCoachingAwards || []).filter(
    (s) => s.source === "EXAM_ACHIEVEMENT" && !linkedSourceIds.has(s.id)
  )

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#003B3A]">
            Kết quả & Thành tích giáo viên — Năm học {academicYearName}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Hồ sơ giáo viên hiển thị thành tích <strong>Đã xác nhận</strong> theo mặc định. Dữ liệu đồng bộ với phân hệ Quản lý kết quả, thành tích giáo viên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-xs">
            <button
              type="button"
              onClick={() => setStatusView("CONFIRMED")}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                statusView === "CONFIRMED"
                  ? "bg-[#003B3A] text-white"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Đã xác nhận
            </button>
            <button
              type="button"
              onClick={() => setStatusView("ALL")}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                statusView === "ALL"
                  ? "bg-[#003B3A] text-white"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Tất cả (gồm Nháp / Chờ)
            </button>
          </div>

          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm thành tích</span>
          </button>

          <Link
            href={`/admin/thanh-tich-giao-vien?yearId=${encodeURIComponent(academicYearId)}`}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#00736E] hover:border-[#00736E] text-xs font-semibold"
          >
            <span>Mở trang quản lý</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
        <div className="p-3.5 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500">Thành tích Sở, ngành</div>
            <div className="text-xl font-bold text-[#003B3A] mt-0.5">{soNganhItems.length}</div>
          </div>
          <Award className="w-5 h-5 text-[#003B3A]" />
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500">Thành tích hệ thống Sky-Line</div>
            <div className="text-xl font-bold text-[#003B3A] mt-0.5">{skyLineItems.length}</div>
          </div>
          <Sparkles className="w-5 h-5 text-[#00736E]" />
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500">Kết quả bồi dưỡng học sinh</div>
            <div className="text-xl font-bold text-[#003B3A] mt-0.5">{boiDuongItems.length}</div>
          </div>
          <Trophy className="w-5 h-5 text-[#00A19A]" />
        </div>
      </div>

      {/* Unified Achievements Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <h4 className="text-xs font-bold text-[#003B3A]">
            Danh sách thành tích ({items.length})
          </h4>
        </div>
        {error ? (
          <div className="p-4 text-xs text-rose-700 bg-rose-50">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Thành tích</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Nhóm / Vai trò</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Cấp / Đơn vị công nhận</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Năng lực chính</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Ngày</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 px-3 text-center text-slate-500">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#00736E]" />
                        <span>Đang tải thành tích...</span>
                      </span>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 px-3 text-center text-slate-500">
                      {statusView === "CONFIRMED"
                        ? "Chưa có thành tích đã xác nhận trong năm học này."
                        : "Chưa có bản ghi thành tích nào trong năm học này."}
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const st = STATUS_META[item.status]
                    return (
                      <tr key={item.id} className="hover:bg-[#F8FAFC] align-middle transition-colors">
                        <td className="py-3 px-3 max-w-[280px]">
                          <button
                            type="button"
                            onClick={() => setDetailId(item.id)}
                            className="text-left font-semibold text-slate-900 hover:text-[#00736E]"
                          >
                            {item.title}
                          </button>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {item.campusCode}
                            {item.departmentName ? ` · ${item.departmentName}` : ""}
                            {item.decisionNumber ? ` · QĐ: ${item.decisionNumber}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800">
                            {item.groupType === "SO_NGANH"
                              ? "Sở, ngành"
                              : item.groupType === "SKY_LINE"
                                ? "Sky-Line"
                                : "Bồi dưỡng HS"}
                          </div>
                          {item.groupType === "BOI_DUONG" && (
                            <div className="text-[11px] text-[#00736E] flex items-center gap-1 mt-0.5">
                              <span>{item.coachingRoleLabel}</span>
                              {item.coCoachCount > 1 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#F0FDFA] border border-[#CCFBF1]">
                                  <Users className="w-2.5 h-2.5" />
                                  {item.coCoachCount}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800">{item.recognitionLevel || "—"}</div>
                          <div className="text-[11px] text-slate-500">{item.recognizingUnit || "—"}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-800">
                          {item.primaryCompetencyName || "—"}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {formatIsoDateVi(item.recordedDate)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDetailId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#003B3A] hover:border-[#00736E] font-semibold text-[11px]"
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
        )}
      </div>

      {/* Synced Student Coaching results from Kỳ thi & Thành tích HS not yet formally linked */}
      {unlinkedStudentCoaching.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
            <div>
              <h4 className="text-xs font-bold text-[#003B3A]">
                Kết quả bồi dưỡng ghi nhận từ phân hệ Kỳ thi & Thành tích học sinh ({unlinkedStudentCoaching.length})
              </h4>
              <p className="text-[11px] text-slate-500">
                Các kết quả dưới đây có tên giáo viên ở phân hệ Thành tích Học sinh, chưa gắn năng lực chính và xác nhận tại phân hệ Thành tích GV.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="bg-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Học sinh / Đội thi</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Kỳ thi</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4]">Giải thưởng</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Vai trò (nguồn HS)</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Ngày ghi nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {unlinkedStudentCoaching.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{s.studentOrTeam}</td>
                    <td className="py-2.5 px-3 text-slate-700">{s.examName}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#00736E]">{s.awardLevelLabel}</td>
                    <td className="py-2.5 px-3 text-slate-700">{s.teacherRole}</td>
                    <td className="py-2.5 px-3 text-slate-600">{s.recordedDate || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      <AchievementDetailDrawer
        achievementId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={async (item) => {
          setDetailId(null)
          if (!metadata) {
            const res = await fetch("/api/teacher-achievements/metadata", { cache: "no-store" })
            const json = await res.json().catch(() => null)
            if (res.ok && json) {
              setMetadata({
                scope: json.scope,
                academicYears: json.academicYears || [],
                campuses: json.campuses || [],
                departments: json.departments || [],
                teachers: json.teachers || [],
                competencies: json.competencies || [],
              })
            }
          }
          setEditingItem(item)
          setFormOpen(true)
        }}
        onMutated={fetchUnified}
      />

      {/* Form Modal */}
      {metadata && (
        <AchievementFormModal
          open={formOpen}
          onClose={() => {
            setFormOpen(false)
            setEditingItem(null)
          }}
          onSaved={() => {
            fetchUnified()
          }}
          metadata={metadata}
          defaultAcademicYearId={academicYearId}
          defaultTeacherId={teacherId}
          editingItem={editingItem}
        />
      )}
    </div>
  )
}
