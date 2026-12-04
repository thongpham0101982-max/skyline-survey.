"use client"

import React, { useMemo, useState } from "react"
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  Building2,
  Landmark,
  Loader2,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react"
import type {
  TeacherOverviewRow,
  TeacherQualityWorkspaceResponse,
} from "@/lib/teacher-quality/types"

interface TeacherOverviewTabProps {
  data: TeacherQualityWorkspaceResponse | null
  loading: boolean
  onOpenProfile: (teacher: TeacherOverviewRow) => void
  onJumpToUnobserved?: () => void
  onJumpToShortfall?: () => void
  onJumpToOverdueCoaching: () => void
}

function hasTeacherAchievementOrCoachingInfo(row: TeacherOverviewRow): boolean {
  const hasAchievementOrNps =
    row.deptAwardCount > 0 ||
    row.systemAwardCount > 0 ||
    row.studentCompetitionCount > 0 ||
    row.aiTechCount > 0 ||
    row.totalRecognitionCount > 0 ||
    row.npsGvcnScore !== null ||
    row.npsGvbmScore !== null ||
    row.npsGvcnResponses > 0 ||
    row.npsGvbmResponses > 0

  const hasCoaching = row.coachingTotalCount > 0 || row.coachingActiveCount > 0

  return hasAchievementOrNps || hasCoaching
}

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return "GV"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function TeacherOverviewTab({
  data,
  loading,
  onOpenProfile,
  onJumpToOverdueCoaching,
}: TeacherOverviewTabProps) {
  const summary = data?.overviewSummary
  const rows = data?.overviewRows || []
  const [showAllTeachers, setShowAllTeachers] = useState(false)

  const rowsWithInfo = useMemo(() => rows.filter(hasTeacherAchievementOrCoachingInfo), [rows])
  const visibleRows = showAllTeachers ? rows : rowsWithInfo

  const agg = useMemo(() => {
    let deptAwards = 0
    let systemAwards = 0
    let studentCompLinks = 0
    let aiTech = 0
    let teachersWithAchievements = 0

    for (const r of rows) {
      deptAwards += r.deptAwardCount
      systemAwards += r.systemAwardCount
      studentCompLinks += r.studentCompetitionCount
      aiTech += r.aiTechCount
      if (
        r.deptAwardCount > 0 ||
        r.systemAwardCount > 0 ||
        r.studentCompetitionCount > 0 ||
        r.aiTechCount > 0 ||
        r.totalRecognitionCount > 0
      ) {
        teachersWithAchievements++
      }
    }

    return {
      deptAwards,
      systemAwards,
      totalAwards: deptAwards + systemAwards,
      studentCompLinks,
      aiTech,
      teachersWithAchievements,
    }
  }, [rows])

  return (
    <div className="space-y-4">
      {/* 4 Achievement-Focused KPI Cards (Sky-Line Academic Ledger Palette) */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
          {/* Card 1: Deep Pine — GV có thành tích / theo dõi */}
          <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#003B3A] bg-white p-4 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-slate-600">
                Giáo viên có thành tích
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#003B3A]/10 text-[#003B3A] flex items-center justify-center shrink-0">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#003B3A]">{rowsWithInfo.length}</span>
              <span className="text-xs text-slate-500">/ {summary.totalTeachers} GV</span>
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              Năm học {data?.academicYear.name} ·{" "}
              <span className="font-semibold text-[#00736E]">
                {summary.totalRecognitions} tổng ghi nhận
              </span>
            </div>
          </div>

          {/* Card 2: Amber — Khen thưởng Sở, ngành & Hệ thống */}
          <div className="rounded-2xl border border-amber-200/80 border-t-4 border-t-amber-500 bg-gradient-to-b from-amber-50/45 to-white p-4 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-amber-900">
                Khen thưởng Sở, ngành & Hệ thống
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Award className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-amber-900">{agg.totalAwards}</span>
              <span className="text-[11px] text-slate-500">khen thưởng</span>
            </div>
            <div className="mt-1.5 text-[11px] text-amber-800/90 font-medium">
              {agg.deptAwards} Sở, ngành · {agg.systemAwards} Hệ thống
            </div>
          </div>

          {/* Card 3: Brand Teal — Bồi dưỡng HS đạt giải & AI/CN */}
          <div className="rounded-2xl border border-[#CCFBF1] border-t-4 border-t-[#00A19A] bg-gradient-to-b from-[#F0FDFA]/65 to-white p-4 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#00736E]">
                Bồi dưỡng HS & Ứng dụng AI/CN
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#00A19A]/15 text-[#00736E] flex items-center justify-center shrink-0">
                <Trophy className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#003B3A]">
                {summary.dedupStudentCompetitions}
              </span>
              <span className="text-[11px] text-slate-500">kết quả HS (đã lọc trùng)</span>
            </div>
            <div className="mt-1.5 text-[11px] text-[#00736E] font-medium">
              {agg.studentCompLinks} lượt GV bồi dưỡng · {agg.aiTech} ứng dụng AI/CN
            </div>
          </div>

          {/* Card 4: Emerald — Bồi dưỡng chuyên môn */}
          <div className="rounded-2xl border border-emerald-200/80 border-t-4 border-t-emerald-600 bg-gradient-to-b from-emerald-50/40 to-white p-4 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-emerald-900">
                Bồi dưỡng chuyên môn
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <BookOpenCheck className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-700">
                {summary.coachingActiveCount}
              </span>
              <span className="text-[11px] text-slate-500">đang mở</span>
              {summary.coachingOverdueCount > 0 && (
                <button
                  type="button"
                  onClick={onJumpToOverdueCoaching}
                  className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <AlertTriangle className="h-3 w-3" />
                  {summary.coachingOverdueCount} quá hạn
                </button>
              )}
            </div>
            <div className="mt-1.5 text-[11px] text-emerald-700 font-medium">
              {summary.coachingCompletedCount} đã hoàn thành
            </div>
          </div>
        </div>
      )}

      {/* Sky-Line Academic Ledger Table — Focused on Teacher Achievements & Development */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] bg-gradient-to-r from-[#F0FDFA]/70 via-white to-white flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="text-slate-700 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#00A19A]" />
            {showAllTeachers ? (
              <span>
                Đang hiển thị toàn bộ <strong className="text-[#003B3A]">{rows.length}</strong> giáo viên theo dõi
              </span>
            ) : (
              <span>
                Chỉ hiển thị <strong className="text-[#003B3A]">{rowsWithInfo.length}</strong> / {rows.length} giáo viên có kết quả thành tích, NPS hoặc bồi dưỡng
              </span>
            )}
          </div>
          <div className="inline-flex p-0.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setShowAllTeachers(false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                !showAllTeachers
                  ? "bg-[#003B3A] text-white shadow-2xs"
                  : "text-slate-600 hover:text-[#003B3A]"
              }`}
            >
              Có thành tích ({rowsWithInfo.length})
            </button>
            <button
              type="button"
              onClick={() => setShowAllTeachers(true)}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                showAllTeachers
                  ? "bg-[#003B3A] text-white shadow-2xs"
                  : "text-slate-600 hover:text-[#003B3A]"
              }`}
            >
              Tất cả GV ({rows.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="bg-[#003B3A] border-b border-[#003B3A]">
              <tr>
                <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                  Họ tên GV · Thâm niên Sky-Line
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                  Cơ sở · Tổ chuyên môn
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                  Khen thưởng (Sở, ngành & Hệ thống)
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4]">
                  Bồi dưỡng HS · AI/CN & NPS
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4]">
                  Bồi dưỡng chuyên môn
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-[#00A19A] mx-auto mb-2" />
                    Đang tải hồ sơ thành tích giáo viên...
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    <div className="space-y-1.5">
                      <div className="font-medium text-slate-700">
                        {rows.length === 0
                          ? "Không tìm thấy giáo viên phù hợp với bộ lọc hiện tại."
                          : "Chưa có giáo viên nào phát sinh kết quả thành tích, NPS hoặc bồi dưỡng trong phạm vi đang chọn."}
                      </div>
                      {rows.length > 0 && !showAllTeachers && (
                        <button
                          type="button"
                          onClick={() => setShowAllTeachers(true)}
                          className="text-xs font-semibold text-[#00736E] hover:underline"
                        >
                          Xem toàn bộ {rows.length} giáo viên
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.teacherId}
                    className="transition-colors align-middle hover:bg-[#F0FDFA]/50"
                  >
                    {/* Họ tên GV + Avatar chữ cái đầu + Thâm niên */}
                    <td className="py-3 px-3 align-middle min-w-[250px]">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#003B3A] to-[#00736E] text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-2xs">
                          {getInitials(row.teacherName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(row)}
                              className="font-bold text-[#003B3A] hover:text-[#008B85] hover:underline text-left"
                            >
                              {row.teacherName}
                            </button>
                            <span className="rounded-md bg-[#F0FDFA] border border-[#CCFBF1] px-1.5 py-0.5 text-[10px] font-semibold text-[#00736E]">
                              {row.seniorityLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.teacherCode} ·{" "}
                            <span className="font-medium text-slate-600">
                              {row.positions.join(", ")}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Cơ sở · Tổ CM */}
                    <td className="py-3 px-3 align-middle min-w-[170px]">
                      <div className="inline-flex items-center gap-1 rounded-md bg-[#003B3A]/8 border border-[#003B3A]/15 px-2 py-0.5 text-[11px] font-bold text-[#003B3A]">
                        <Building2 className="w-3 h-3 text-[#00736E]" />
                        <span>{row.campusName}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 font-medium mt-1">
                        {row.departmentName}
                      </div>
                    </td>

                    {/* Khen thưởng Sở, ngành & Hệ thống */}
                    <td className="py-3 px-3 align-middle min-w-[220px]">
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                            row.deptAwardCount > 0
                              ? "bg-amber-50 border-amber-200 text-amber-900"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-400"
                          }`}
                        >
                          <Landmark
                            className={`w-3 h-3 ${
                              row.deptAwardCount > 0 ? "text-amber-600" : "text-slate-300"
                            }`}
                          />
                          <span>Sở, ngành:</span>
                          <strong className={row.deptAwardCount > 0 ? "text-amber-900" : "text-slate-500"}>
                            {row.deptAwardCount}
                          </strong>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                            row.systemAwardCount > 0
                              ? "bg-[#F0FDFA] border-[#99F6E4] text-[#003B3A]"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-400"
                          }`}
                        >
                          <Award
                            className={`w-3 h-3 ${
                              row.systemAwardCount > 0 ? "text-[#008B85]" : "text-slate-300"
                            }`}
                          />
                          <span>Hệ thống:</span>
                          <strong
                            className={row.systemAwardCount > 0 ? "text-[#00736E]" : "text-slate-500"}
                          >
                            {row.systemAwardCount}
                          </strong>
                        </span>
                      </div>
                    </td>

                    {/* Bồi dưỡng HS · AI/CN & NPS */}
                    <td className="py-3 px-3 align-middle min-w-[240px]">
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                            row.studentCompetitionCount > 0
                              ? "bg-[#F0FDFA] border-[#99F6E4] text-[#003B3A]"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-400"
                          }`}
                        >
                          <Trophy
                            className={`w-3 h-3 ${
                              row.studentCompetitionCount > 0 ? "text-[#008B85]" : "text-slate-300"
                            }`}
                          />
                          <span>BD HS thi:</span>
                          <strong
                            className={
                              row.studentCompetitionCount > 0 ? "text-[#00736E]" : "text-slate-500"
                            }
                          >
                            {row.studentCompetitionCount}
                          </strong>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                            row.aiTechCount > 0
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-400"
                          }`}
                        >
                          <Sparkles
                            className={`w-3 h-3 ${
                              row.aiTechCount > 0 ? "text-emerald-600" : "text-slate-300"
                            }`}
                          />
                          <span>AI/CN:</span>
                          <strong className={row.aiTechCount > 0 ? "text-emerald-800" : "text-slate-500"}>
                            {row.aiTechCount}
                          </strong>
                        </span>
                      </div>
                      {(row.npsGvcnScore !== null || row.npsGvbmScore !== null) && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                          {row.npsGvcnScore !== null && (
                            <span className="rounded-md bg-[#F0FDFA] border border-[#CCFBF1] px-2 py-0.5 text-[#00736E] font-medium">
                              NPS GVCN:{" "}
                              <strong>
                                {row.npsGvcnScore > 0 ? `+${row.npsGvcnScore}` : row.npsGvcnScore}
                              </strong>{" "}
                              ({row.npsGvcnResponses})
                            </span>
                          )}
                          {row.npsGvbmScore !== null && (
                            <span className="rounded-md bg-[#F0FDFA] border border-[#CCFBF1] px-2 py-0.5 text-[#00736E] font-medium">
                              NPS GVBM:{" "}
                              <strong>
                                {row.npsGvbmScore > 0 ? `+${row.npsGvbmScore}` : row.npsGvbmScore}
                              </strong>{" "}
                              ({row.npsGvbmResponses})
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Bồi dưỡng chuyên môn */}
                    <td className="py-3 px-3 align-middle min-w-[170px]">
                      {row.coachingTotalCount === 0 ? (
                        <span className="inline-flex items-center rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-[11px] text-slate-400">
                          Chưa có nhiệm vụ
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-[#F0FDFA] border border-[#CCFBF1] px-2 py-0.5 font-semibold text-[#003B3A]">
                              {row.coachingActiveCount} đang mở
                            </span>
                            <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-700 font-semibold">
                              {row.coachingCompletedCount} xong
                            </span>
                          </div>
                          {row.coachingOverdueCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              {row.coachingOverdueCount} quá hạn
                            </span>
                          )}
                          {row.coachingOverdueCount === 0 && row.coachingDueSoonCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              {row.coachingDueSoonCount} sắp đến hạn
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Bấm vào tên giáo viên để mở Hồ sơ giáo viên theo năm học.</span>
          <span className="tabular-nums font-semibold text-[#003B3A]">{visibleRows.length} giáo viên</span>
        </div>
      </div>
    </div>
  )
}
