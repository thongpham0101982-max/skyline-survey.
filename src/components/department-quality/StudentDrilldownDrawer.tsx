"use client"

import React, { useMemo, useState } from "react"
import { ChevronDown, ChevronRight, X } from "lucide-react"
import { SCORE_BUCKETS, formatScoreVi } from "@/lib/department-quality/calculations"
import type {
  BaselineMatchStatus,
  CampusDrilldownNode,
  ScoreBucketId,
  StudentScoreRecord,
} from "@/lib/department-quality/types"

export type DrilldownFilterMode = "ALL" | "BELOW_5" | ScoreBucketId

interface StudentDrilldownDrawerProps {
  open: boolean
  title: string
  subtitle: string
  periodLabel: string
  campuses: CampusDrilldownNode[]
  initialFilter: DrilldownFilterMode
  onClose: () => void
}

function getBaselineStatusBadge(status: BaselineMatchStatus) {
  switch (status) {
    case "PAIRED_IMPROVED":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-[#059669] border border-emerald-200">
          Tiến bộ
        </span>
      )
    case "PAIRED_EQUAL":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
          Giữ nguyên
        </span>
      )
    case "PAIRED_DECREASED":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-[#E11D48] border border-rose-200">
          Giảm điểm
        </span>
      )
    case "MISSING_BASELINE":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-[#D97706] border border-amber-200">
          Thiếu KSĐN
        </span>
      )
  }
}

export function StudentDrilldownDrawer({
  open,
  title,
  subtitle,
  periodLabel,
  campuses,
  initialFilter,
  onClose,
}: StudentDrilldownDrawerProps) {
  const [filterMode, setFilterMode] = useState<DrilldownFilterMode>(initialFilter)
  const [expandedCampuses, setExpandedCampuses] = useState<Record<string, boolean>>({})
  const [expandedClasses, setExpandedClasses] = useState<Record<string, boolean>>({})

  React.useEffect(() => {
    setFilterMode(initialFilter)
    // Auto-expand all campuses and classes by default so hierarchy is immediately readable
    const cMap: Record<string, boolean> = {}
    const clsMap: Record<string, boolean> = {}
    campuses.forEach((c) => {
      cMap[c.campusId] = true
      c.classes.forEach((cl) => {
        clsMap[cl.classId] = true
      })
    })
    setExpandedCampuses(cMap)
    setExpandedClasses(clsMap)
  }, [initialFilter, campuses, open])

  const filteredCampuses = useMemo(() => {
    const matchesFilter = (st: StudentScoreRecord): boolean => {
      if (filterMode === "ALL") return true
      if (filterMode === "BELOW_5") return st.currentScore < 5
      return st.bucketId === filterMode
    }

    return campuses
      .map((campus) => {
        const classes = campus.classes
          .map((cls) => ({
            ...cls,
            students: cls.students.filter(matchesFilter),
          }))
          .filter((cls) => cls.students.length > 0)
        return {
          ...campus,
          classes,
          matchedCount: classes.reduce((acc, c) => acc + c.students.length, 0),
        }
      })
      .filter((c) => c.classes.length > 0)
  }, [campuses, filterMode])

  const totalMatched = filteredCampuses.reduce((acc, c) => acc + c.matchedCount, 0)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="relative w-full max-w-4xl bg-[#F8FAFC] h-full shadow-2xl flex flex-col border-l border-[#E2E8F0]">
        {/* Header */}
        <div className="bg-[#003B3A] text-white px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">{title}</h3>
            <p className="text-xs text-teal-100 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Đóng chi tiết"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Chips */}
        <div className="bg-white border-b border-[#E2E8F0] px-6 py-3 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode("ALL")}
            className={`px-2.5 py-1 rounded-lg border transition-colors ${
              filterMode === "ALL"
                ? "bg-[#003B3A] text-white border-[#003B3A]"
                : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50"
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("BELOW_5")}
            className={`px-2.5 py-1 rounded-lg border transition-colors ${
              filterMode === "BELOW_5"
                ? "bg-[#E11D48] text-white border-[#E11D48]"
                : "bg-white text-[#E11D48] border-rose-200 hover:bg-rose-50"
            }`}
          >
            Dưới 5
          </button>
          {SCORE_BUCKETS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setFilterMode(b.id)}
              className={`px-2.5 py-1 rounded-lg border transition-colors ${
                filterMode === b.id
                  ? "bg-[#00A19A] text-white border-[#00A19A]"
                  : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50"
              }`}
            >
              {b.shortLabel}
            </button>
          ))}
          <span className="ml-auto text-slate-500 font-medium tabular-nums">
            Hiển thị {totalMatched} HS
          </span>
        </div>

        {/* Body: Campus -> Class -> Student Hierarchy */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filteredCampuses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-sm text-slate-500">
              Không có học sinh nào khớp điều kiện đang chọn trong phạm vi phân quyền.
            </div>
          ) : (
            filteredCampuses.map((campus) => {
              const isCampusOpen = expandedCampuses[campus.campusId] ?? true
              return (
                <div
                  key={campus.campusId}
                  className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCampuses((prev) => ({
                        ...prev,
                        [campus.campusId]: !isCampusOpen,
                      }))
                    }
                    className="w-full px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-left hover:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {isCampusOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#003B3A]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#003B3A]" />
                      )}
                      <span className="text-sm font-semibold text-[#003B3A]">
                        Cơ sở {campus.campusName}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        ({campus.classes.length} lớp · {campus.matchedCount} HS)
                      </span>
                    </div>
                  </button>

                  {isCampusOpen && (
                    <div className="divide-y divide-[#E2E8F0]">
                      {campus.classes.map((cls) => {
                        const isClassOpen = expandedClasses[cls.classId] ?? true
                        return (
                          <div key={cls.classId}>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedClasses((prev) => ({
                                  ...prev,
                                  [cls.classId]: !isClassOpen,
                                }))
                              }
                              className="w-full px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white hover:bg-[#F8FAFC] transition-colors text-left"
                            >
                              <div className="flex items-center gap-2">
                                {isClassOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-[#00A19A]" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-[#00A19A]" />
                                )}
                                <span className="text-xs font-semibold text-slate-800">
                                  Lớp {cls.className}
                                </span>
                                <span className="text-xs text-slate-500">
                                  · GV: {cls.teacherName}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-slate-600 tabular-nums">
                                <span>{cls.students.length} HS khớp</span>
                                <span>Dưới 5: {cls.metrics.belowFiveDisplay}</span>
                                <span>Tiến bộ: {cls.metrics.improvedDisplay}</span>
                              </div>
                            </button>

                            {isClassOpen && (
                              <div className="overflow-x-auto border-t border-[#F1F5F9]">
                                <table className="w-full border-collapse">
                                  <thead>
                                    <tr className="bg-[#003B3A] border-b border-[#003B3A] text-[11px] font-semibold">
                                      <th className="py-2.5 px-3 text-left text-white whitespace-nowrap">
                                        Mã HS
                                      </th>
                                      <th className="py-2.5 px-3 text-left text-white whitespace-nowrap">
                                        Họ tên
                                      </th>
                                      <th className="py-2.5 px-3 text-left text-teal-100 whitespace-nowrap">
                                        Lớp
                                      </th>
                                      <th className="py-2.5 px-3 text-right text-teal-100 whitespace-nowrap">
                                        Điểm KSĐN
                                      </th>
                                      <th className="py-2.5 px-3 text-right text-teal-100 whitespace-nowrap">
                                        Điểm {periodLabel}
                                      </th>
                                      <th className="py-2.5 px-3 text-right text-[#5EEAD4] whitespace-nowrap">
                                        Chênh lệch từng HS
                                      </th>
                                      <th className="py-2.5 px-3 text-center text-[#5EEAD4] whitespace-nowrap">
                                        Trạng thái ghép điểm
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                                    {cls.students.map((st) => (
                                      <tr
                                        key={`${st.studentId}_${st.subjectId}`}
                                        className="transition-colors align-middle hover:bg-[#F8FAFC]"
                                      >
                                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                                          {st.studentCode}
                                        </td>
                                        <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                                          {st.studentName}
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                          {st.className}
                                        </td>
                                        <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                          {formatScoreVi(st.baselineScore)}
                                        </td>
                                        <td
                                          className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${
                                            st.currentScore < 5
                                              ? "text-[#E11D48]"
                                              : st.currentScore >= 7
                                                ? "text-[#059669]"
                                                : "text-slate-900"
                                          }`}
                                        >
                                          {formatScoreVi(st.currentScore)}
                                        </td>
                                        <td
                                          className={`py-2.5 px-3 text-right font-medium whitespace-nowrap ${
                                            st.scoreDelta === null
                                              ? "text-slate-400"
                                              : st.scoreDelta > 0
                                                ? "text-[#059669]"
                                                : st.scoreDelta < 0
                                                  ? "text-[#E11D48]"
                                                  : "text-slate-600"
                                          }`}
                                        >
                                          {st.scoreDelta === null
                                            ? "—"
                                            : `${st.scoreDelta > 0 ? "+" : ""}${formatScoreVi(st.scoreDelta)}`}
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                          {getBaselineStatusBadge(st.baselineStatus)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
