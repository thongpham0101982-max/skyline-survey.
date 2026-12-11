"use client"

import React, { useMemo, useState } from "react"
import { getSystemTeacherConflictsAction } from "@/app/admin/thoi-khoa-bieu/actions"

type ConflictResult = Extract<
  Awaited<ReturnType<typeof getSystemTeacherConflictsAction>>,
  { success: true }
>

type FilterKey = "ALL" | "CROSS_CAMPUS" | "TRAVEL" | "MERGED"

function travelReasonLabel(r: { travelReason?: string; gapMinutes?: number; requiredMinutes?: number }): string {
  if (r.travelReason === "DAY") return "Cặp cơ sở bố trí theo ngày: không dạy hai cơ sở trong một ngày"
  if (r.travelReason === "SESSION") return "Bố trí theo buổi: không đổi cơ sở trong cùng buổi"
  return `Nghỉ ${r.gapMinutes} phút, cần ${r.requiredMinutes} phút`
}

const DAY_LABEL: Record<string, string> = {
  MONDAY: "Thứ 2",
  TUESDAY: "Thứ 3",
  WEDNESDAY: "Thứ 4",
  THURSDAY: "Thứ 5",
  FRIDAY: "Thứ 6",
  SATURDAY: "Thứ 7",
  SUNDAY: "CN",
}

const sessionLabel = (s: string) => (s === "AFTERNOON" ? "Chiều" : "Sáng")

function csvEscape(v: unknown): string {
  const s = String(v ?? "")
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Bảng rà soát xung đột giáo viên toàn hệ thống (mọi cơ sở, mọi nhóm cấp) trên các
 * phiên bản đang hiệu lực. Tải theo yêu cầu để không làm chậm trang Tổng quan.
 */
export function SystemConflictsPanel({
  academicYearId,
  semester,
}: {
  academicYearId: string
  semester: number
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ConflictResult | null>(null)
  const [filter, setFilter] = useState<FilterKey>("ALL")

  const load = async () => {
    setLoading(true)
    setError(null)
    const res = await getSystemTeacherConflictsAction({ academicYearId, semester })
    setLoading(false)
    if (!res.success) {
      setError(res.error)
      return
    }
    setResult(res)
  }

  const rows = useMemo(() => {
    if (!result) return []
    switch (filter) {
      case "CROSS_CAMPUS":
        return result.rows.filter((r) => r.crossCampus)
      case "TRAVEL":
        return result.rows.filter((r) => r.kind === "TRAVEL")
      case "MERGED":
        return result.rows.filter((r) => r.possibleMergedLesson)
      default:
        return result.rows
    }
  }, [result, filter])

  const exportCsv = () => {
    if (!result) return
    const header = [
      "Loại",
      "Giáo viên",
      "Thứ",
      "Lớp A",
      "Cơ sở A",
      "Môn A",
      "Tiết A",
      "Giờ A",
      "Phiên bản A",
      "Khóa A",
      "Lớp B",
      "Cơ sở B",
      "Môn B",
      "Tiết B",
      "Giờ B",
      "Phiên bản B",
      "Khóa B",
      "Ghi chú",
    ]
    const lines = result.rows.map((r) =>
      [
        r.kind === "OVERLAP" ? "Trùng giờ" : "Thiếu thời gian di chuyển",
        r.teacherName,
        DAY_LABEL[r.dayOfWeek] || r.dayOfWeek,
        r.a.className,
        r.a.campusName,
        r.a.subjectName,
        `${sessionLabel(r.a.session)} T${r.a.periodNumber}`,
        `${r.a.startTime}-${r.a.endTime}`,
        r.a.versionCode,
        r.a.isLocked ? "Có" : "",
        r.b.className,
        r.b.campusName,
        r.b.subjectName,
        `${sessionLabel(r.b.session)} T${r.b.periodNumber}`,
        `${r.b.startTime}-${r.b.endTime}`,
        r.b.versionCode,
        r.b.isLocked ? "Có" : "",
        r.kind === "TRAVEL"
          ? travelReasonLabel(r)
          : r.possibleMergedLesson
          ? "Có thể là dạy ghép nhóm — cần xác nhận"
          : r.crossCampus
          ? "Liên cơ sở"
          : "",
      ]
        .map(csvEscape)
        .join(",")
    )
    const blob = new Blob(["﻿" + [header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `xung-dot-giao-vien-toan-he-thong-HK${semester}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filterButtons: Array<{ key: FilterKey; label: string; count: number }> = result
    ? [
        { key: "ALL", label: "Tất cả", count: result.rows.length },
        { key: "CROSS_CAMPUS", label: "Liên cơ sở", count: result.rows.filter((r) => r.crossCampus).length },
        { key: "TRAVEL", label: "Vi phạm di chuyển liên cơ sở", count: result.rows.filter((r) => r.kind === "TRAVEL").length },
        { key: "MERGED", label: "Có thể là dạy ghép", count: result.rows.filter((r) => r.possibleMergedLesson).length },
      ]
    : []

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden tabular-nums">
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold text-[#003B3A]">Xung đột giáo viên toàn hệ thống</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Đối chiếu mọi cơ sở và nhóm cấp trên các phiên bản đã duyệt / đã ban hành, theo giờ thực tế của từng cơ sở.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {result && result.rows.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#003B3A] text-[11px] font-semibold hover:bg-[#F8FAFC] cursor-pointer"
            >
              Tải CSV
            </button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading || !academicYearId}
            className="px-3 py-1.5 rounded-lg bg-[#003B3A] text-white text-[11px] font-semibold hover:bg-[#005250] disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Đang rà soát..." : result ? "Rà soát lại" : "Rà soát toàn hệ thống"}
          </button>
        </div>
      </div>

      {error && <div className="px-4 py-3 text-xs text-[#E11D48]">{error}</div>}

      {result && (
        <>
          <div className="px-4 py-3 grid grid-cols-2 md:grid-cols-4 gap-2 border-b border-[#E2E8F0] text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Trùng giờ</div>
              <div className={`text-lg font-bold ${result.overlapCount > 0 ? "text-[#E11D48]" : "text-[#059669]"}`}>
                {result.overlapCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Thiếu thời gian di chuyển</div>
              <div className={`text-lg font-bold ${result.travelCount > 0 ? "text-[#D97706]" : "text-[#059669]"}`}>
                {result.travelCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Giáo viên liên quan</div>
              <div className="text-lg font-bold text-[#003B3A]">{result.teacherCount}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Có tiết khóa liên quan</div>
              <div className="text-lg font-bold text-[#003B3A]">{result.lockedInvolvedCount}</div>
            </div>
          </div>

          {(result.travelRuleCount === 0 || result.configuredCampusCount < result.campusCount) && (
            <div className="px-4 py-2.5 bg-amber-50/60 border-b border-amber-200 text-[11px] text-slate-700">
              <strong className="text-[#D97706]">Dữ liệu khung giờ chưa đủ:</strong>{" "}
              {result.configuredCampusCount}/{result.campusCount} cơ sở đã khai báo giờ tiết học
              {result.travelRuleCount === 0
                ? "; chưa khai báo thời gian di chuyển giữa các cơ sở (đang tạm tính 40 phút)."
                : "."}{" "}
              Cơ sở chưa khai báo đang dùng khung giờ chung, nên kết quả liên cơ sở có thể chưa sát thực tế.
            </div>
          )}

          <div className="px-4 py-2.5 flex flex-wrap gap-1.5 border-b border-[#E2E8F0]">
            {filterButtons.map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={() => setFilter(b.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  filter === b.key
                    ? "bg-[#F0FDFA] border-[#00A19A] text-[#00736E]"
                    : "bg-white border-[#E2E8F0] text-slate-600 hover:bg-[#F8FAFC]"
                }`}
              >
                {b.label} ({b.count})
              </button>
            ))}
          </div>

          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0">
                <tr className="bg-[#003B3A]">
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Loại</th>
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Giáo viên</th>
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Thứ</th>
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Tiết thứ nhất</th>
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Tiết thứ hai</th>
                  <th className="py-2 px-3 text-[11px] font-semibold text-white">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-[#059669] font-medium">
                      Không có xung đột trong nhóm đang lọc.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, idx) => (
                    <tr key={`${r.a.slotId}-${r.b.slotId}-${idx}`} className="align-top hover:bg-[#F8FAFC]">
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            r.possibleMergedLesson
                              ? "bg-slate-50 text-slate-600 border-slate-200"
                              : r.kind === "OVERLAP"
                              ? "bg-rose-50 text-[#E11D48] border-rose-200"
                              : "bg-amber-50 text-[#D97706] border-amber-200"
                          }`}
                        >
                          {r.kind === "OVERLAP" ? "Trùng giờ" : "Di chuyển"}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-800 font-medium">{r.teacherName}</td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                        {DAY_LABEL[r.dayOfWeek] || r.dayOfWeek}
                      </td>
                      {[r.a, r.b].map((s, k) => (
                        <td key={k} className="py-2 px-3 text-slate-700">
                          <div className="font-medium text-slate-800">
                            {s.className} · {s.subjectName || "—"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.campusName} · {sessionLabel(s.session)} T{s.periodNumber} ({s.startTime}–{s.endTime})
                            {s.isLocked ? " · tiết khóa" : ""}
                          </div>
                        </td>
                      ))}
                      <td className="py-2 px-3 text-[11px] text-slate-600">
                        {r.kind === "TRAVEL"
                          ? travelReasonLabel(r)
                          : r.possibleMergedLesson
                          ? "Cùng môn, cùng tiết: có thể là dạy ghép nhóm — cần xác nhận"
                          : r.crossCampus
                          ? "Liên cơ sở"
                          : ""}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
