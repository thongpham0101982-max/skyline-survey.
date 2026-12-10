"use client"

import React, { useMemo, useState } from "react"
import { CheckCircle2, Clock, Search, X, XCircle } from "lucide-react"
import {
  KPI_WAVE_MAP,
  KpiPeriodCode,
  KpiWaveCode,
  StudentDrilldownItem,
} from "@/lib/below-standard-kpi/types"

interface StudentDrilldownDrawerProps {
  open: boolean
  title: string
  subtitle?: string
  loading: boolean
  items: StudentDrilldownItem[]
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
  onClose: () => void
}

function fmtScore(val: number | null): string {
  if (val === null || val === undefined) return "—"
  return Number(val).toFixed(1).replace(/\.0$/, "")
}

export function StudentDrilldownDrawer({
  open,
  title,
  subtitle,
  loading,
  items,
  selectedPeriod,
  selectedWave,
  onClose,
}: StudentDrilldownDrawerProps) {
  const [keyword, setKeyword] = useState("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "IMPROVED" | "STILL_BELOW" | "MISSING_TARGET">("ALL")

  const waveMeta = KPI_WAVE_MAP[selectedWave]

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== "ALL" && item.waveStatus !== statusFilter) return false
      if (!q) return true
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentCode.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q) ||
        item.subjectTeacherName.toLowerCase().includes(q)
      )
    })
  }, [items, keyword, statusFilter])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-4xl bg-white h-full shadow-2xl flex flex-col border-l border-[#E2E8F0]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#003B3A] text-white flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold leading-snug">{title}</h2>
            {subtitle && <p className="text-xs text-teal-100 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-6 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm tên HS, mã HS, lớp hoặc GVBM..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { key: "ALL", label: "Tất cả" },
                { key: "IMPROVED", label: "Đã vượt chuẩn" },
                { key: "STILL_BELOW", label: "Chưa vượt chuẩn" },
                { key: "MISSING_TARGET", label: `Thiếu điểm ${waveMeta.targetPeriod}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                    : "bg-white text-slate-600 border-[#E2E8F0] hover:border-[#00A19A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table body */}
        <div className="flex-1 overflow-auto p-4 bg-[#F8FAFC]">
          {loading ? (
            <div className="h-48 flex items-center justify-center text-sm text-slate-500">
              Đang tải danh sách học sinh...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-sm text-slate-500 bg-white rounded-2xl border border-[#E2E8F0]">
              <p>Không có học sinh phù hợp với bộ lọc hiện tại.</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-3 px-3 text-white">Học sinh</th>
                      <th className="py-3 px-3 text-teal-100">Lớp · Cơ sở</th>
                      <th className="py-3 px-3 text-teal-100">Môn · GVBM</th>
                      <th className="py-3 px-2 text-center text-teal-100">KSĐN</th>
                      <th className="py-3 px-2 text-center text-teal-100">GK1</th>
                      <th className="py-3 px-2 text-center text-teal-100">CK1</th>
                      <th className="py-3 px-2 text-center text-teal-100">GK2</th>
                      <th className="py-3 px-2 text-center text-teal-100">CK2</th>
                      <th className="py-3 px-3 text-right text-[#5EEAD4]">
                        Kết quả ({waveMeta.shortLabel})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {filteredItems.map((st, idx) => (
                      <tr
                        key={`${st.studentId}-${st.subjectKey}-${idx}`}
                        className="transition-colors align-middle hover:bg-[#F8FAFC]"
                      >
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800">{st.studentName}</div>
                          <div className="text-[11px] text-slate-500">{st.studentCode}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-700">{st.className}</div>
                          <div className="text-[11px] text-slate-500">
                            {st.campusCode} · Chuẩn ≥ {st.threshold}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-[#003B3A]">{st.subjectLabel}</div>
                          <div className="text-[11px] text-slate-500">{st.subjectTeacherName}</div>
                        </td>
                        {(["KSĐN", "GK1", "CK1", "GK2", "CK2"] as KpiPeriodCode[]).map((p) => {
                          const val = st.scores[p]
                          const isBelow = val !== null && val < st.threshold
                          const isCurrent = p === selectedPeriod
                          return (
                            <td
                              key={p}
                              className={`py-3 px-2 text-center font-medium ${
                                isCurrent ? "bg-[#F0FDFA]" : ""
                              } ${
                                val === null
                                  ? "text-slate-300"
                                  : isBelow
                                    ? "text-[#E11D48] font-bold"
                                    : "text-slate-700"
                              }`}
                            >
                              {fmtScore(val)}
                            </td>
                          )
                        })}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {st.waveStatus === "IMPROVED" && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669] border border-emerald-200 font-medium text-[11px]">
                              <CheckCircle2 className="w-3 h-3" />
                              Vượt chuẩn {st.delta !== null ? `(+${st.delta.toFixed(1)})` : ""}
                            </span>
                          )}
                          {st.waveStatus === "STILL_BELOW" && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-[#E11D48] border border-rose-200 font-medium text-[11px]">
                              <XCircle className="w-3 h-3" />
                              Chưa vượt {st.delta !== null ? `(${st.delta >= 0 ? "+" : ""}${st.delta.toFixed(1)})` : ""}
                            </span>
                          )}
                          {st.waveStatus === "MISSING_TARGET" && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-[#D97706] border border-amber-200 font-medium text-[11px]">
                              <Clock className="w-3 h-3" />
                              Thiếu điểm {waveMeta.targetPeriod}
                            </span>
                          )}
                          {st.waveStatus === "NOT_IN_COHORT" && (
                            <span className="text-[11px] text-slate-400">
                              Không dưới chuẩn {waveMeta.baselinePeriod}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-white border-t border-[#E2E8F0] flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>
            Hiển thị <strong className="text-slate-800">{filteredItems.length}</strong> /{" "}
            {items.length} lượt học sinh
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#003B3A] text-white font-medium hover:bg-[#002928] transition-colors cursor-pointer"
          >
            Đóng danh sách
          </button>
        </div>
      </div>
    </div>
  )
}
