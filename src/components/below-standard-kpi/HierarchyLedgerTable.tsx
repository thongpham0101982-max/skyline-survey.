"use client"

import React, { useMemo, useState } from "react"
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Eye,
  GraduationCap,
  Layers,
  Search,
  Users,
} from "lucide-react"
import {
  CoreSubjectKey,
  HierarchyNodeRow,
  KPI_PERIOD_MAP,
  KPI_WAVE_MAP,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
} from "@/lib/below-standard-kpi/types"

type TableViewMode = "TREE" | "CAMPUS" | "GRADE" | "CLASS"

interface HierarchyLedgerTableProps {
  systemNode: HierarchyNodeRow
  campusRows: HierarchyNodeRow[]
  gradeRows: HierarchyNodeRow[]
  classRows: HierarchyNodeRow[]
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
  level: LevelFilterCode
  kpiTarget: number
  onOpenRowDrilldown: (params: {
    node: HierarchyNodeRow
    subjectKey: CoreSubjectKey | "ALL"
    mode: "BELOW_PERIOD" | "WAVE_COHORT"
  }) => void
}

function getProgressTextColor(rate: number | null, target: number): string {
  if (rate === null) return "text-slate-400"
  if (rate >= target) return "text-[#059669]"
  if (rate >= Math.max(40, target - 20)) return "text-[#D97706]"
  return "text-[#E11D48]"
}

export function HierarchyLedgerTable({
  systemNode,
  campusRows,
  gradeRows,
  classRows,
  selectedPeriod,
  selectedWave,
  level,
  kpiTarget,
  onOpenRowDrilldown,
}: HierarchyLedgerTableProps) {
  const [viewMode, setViewMode] = useState<TableViewMode>("TREE")
  const [searchKeyword, setSearchKeyword] = useState("")
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = { SYSTEM: true }
    for (const c of campusRows) {
      init[c.nodeKey] = campusRows.length === 1
    }
    return init
  })

  const periodMeta = KPI_PERIOD_MAP[selectedPeriod]
  const waveMeta = KPI_WAVE_MAP[selectedWave]
  const litHeader =
    level === "TIEU_HOC" ? "Tiếng Việt" : level === "THCS" || level === "THPT" ? "Ngữ văn" : "TV / Ngữ văn"

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const expandAll = () => {
    const next: Record<string, boolean> = { SYSTEM: true }
    for (const c of campusRows) {
      next[c.nodeKey] = true
      for (const g of c.children || []) {
        next[g.nodeKey] = true
      }
    }
    setExpandedKeys(next)
  }

  const collapseAll = () => {
    setExpandedKeys({ SYSTEM: true })
  }

  const visibleRows = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()

    if (viewMode === "CAMPUS") {
      const list = [systemNode, ...campusRows]
      if (!q) return list.map((row) => ({ row, depth: row.nodeType === "SYSTEM" ? 0 : 1 }))
      return list
        .filter((r) => r.label.toLowerCase().includes(q) || (r.campusCode || "").toLowerCase().includes(q))
        .map((row) => ({ row, depth: row.nodeType === "SYSTEM" ? 0 : 1 }))
    }

    if (viewMode === "GRADE") {
      const list = [systemNode, ...gradeRows]
      if (!q) return list.map((row) => ({ row, depth: row.nodeType === "SYSTEM" ? 0 : 1 }))
      return list
        .filter((r) => r.label.toLowerCase().includes(q))
        .map((row) => ({ row, depth: row.nodeType === "SYSTEM" ? 0 : 1 }))
    }

    if (viewMode === "CLASS") {
      const filtered = q
        ? classRows.filter(
            (r) =>
              r.label.toLowerCase().includes(q) ||
              (r.campusName || "").toLowerCase().includes(q) ||
              (r.campusCode || "").toLowerCase().includes(q) ||
              (r.grade || "").toLowerCase().includes(q)
          )
        : classRows
      return filtered.map((row) => ({ row, depth: 0 }))
    }

    // TREE mode: System -> Campus -> Grade -> Class
    const flattened: Array<{ row: HierarchyNodeRow; depth: number }> = []
    const walk = (node: HierarchyNodeRow, depth: number) => {
      flattened.push({ row: node, depth })
      if (node.children && node.children.length > 0 && expandedKeys[node.nodeKey]) {
        for (const child of node.children) {
          walk(child, depth + 1)
        }
      }
    }
    walk(systemNode, 0)

    if (!q) return flattened
    return flattened.filter(
      ({ row }) =>
        row.nodeType === "SYSTEM" ||
        row.label.toLowerCase().includes(q) ||
        (row.campusCode || "").toLowerCase().includes(q)
    )
  }, [viewMode, systemNode, campusRows, gradeRows, classRows, expandedKeys, searchKeyword])

  const renderSubjectCell = (row: HierarchyNodeRow, subjectKey: CoreSubjectKey) => {
    const pm = row.periodMetrics[subjectKey]
    const wp = row.waveProgress[subjectKey]

    return (
      <td key={subjectKey} className="py-3 px-3 align-middle">
        <div className="flex flex-col gap-1">
          {/* Dưới chuẩn kỳ đang chọn */}
          <button
            type="button"
            disabled={pm.belowCount === 0}
            onClick={() =>
              onOpenRowDrilldown({
                node: row,
                subjectKey,
                mode: "BELOW_PERIOD",
              })
            }
            className={`text-left flex items-center justify-between gap-2 text-xs ${
              pm.belowCount > 0
                ? "hover:underline cursor-pointer"
                : "cursor-default"
            }`}
            title="Bấm để xem danh sách HS dưới chuẩn"
          >
            <span className="text-slate-500 text-[11px]">Dưới chuẩn:</span>
            <span>
              <strong className={pm.belowCount > 0 ? "text-[#E11D48]" : "text-slate-700"}>
                {pm.belowCount}
              </strong>
              <span className="text-slate-400">/{pm.testedCount}</span>{" "}
              <span className="text-[11px] text-slate-600">
                ({pm.belowRate !== null ? `${pm.belowRate.toFixed(1)}%` : "—"})
              </span>
            </span>
          </button>

          {/* KPI Tiến bộ Đợt đang chọn */}
          <button
            type="button"
            disabled={wp.baselineBelowTotal === 0}
            onClick={() =>
              onOpenRowDrilldown({
                node: row,
                subjectKey,
                mode: "WAVE_COHORT",
              })
            }
            className={`text-left flex items-center justify-between gap-2 text-xs ${
              wp.baselineBelowTotal > 0
                ? "hover:underline cursor-pointer"
                : "cursor-default"
            }`}
            title={`Bấm để xem danh sách HS dưới chuẩn kỳ gốc ${waveMeta.baselinePeriod}`}
          >
            <span className="text-slate-500 text-[11px]">Tiến bộ:</span>
            <span>
              <strong className={getProgressTextColor(wp.progressRate, kpiTarget)}>
                {wp.progressRate !== null ? `${wp.progressRate.toFixed(1)}%` : "—"}
              </strong>{" "}
              <span className="text-[11px] text-slate-500">
                ({wp.improvedCount}/{wp.cohortCount})
              </span>
            </span>
          </button>
        </div>
      </td>
    )
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-[#E2E8F0] shadow-xs text-xs">
          {(
            [
              { key: "TREE", label: "Phân cấp đầy đủ", icon: Layers },
              { key: "CAMPUS", label: "Theo cơ sở", icon: Building2 },
              { key: "GRADE", label: "Theo khối", icon: GraduationCap },
              { key: "CLASS", label: "Chi tiết từng lớp", icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon
            const active = viewMode === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewMode(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === "TREE" && (
            <div className="inline-flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={expandAll}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-slate-600 hover:border-[#00A19A] hover:text-[#003B3A] transition-colors cursor-pointer"
              >
                Mở tất cả
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-slate-600 hover:border-[#00A19A] hover:text-[#003B3A] transition-colors cursor-pointer"
              >
                Thu gọn
              </button>
            </div>
          )}

          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Lọc nhanh cơ sở, khối, lớp..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#00A19A]"
            />
          </div>
        </div>
      </div>

      {/* Sky-Line Academic Ledger Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#003B3A] border-b border-[#003B3A]">
              <tr className="text-[11px] font-semibold whitespace-nowrap">
                <th className="py-3 px-3 text-white min-w-[220px]">
                  Đơn vị (Hệ thống · Cơ sở · Khối · Lớp)
                </th>
                <th className="py-3 px-3 text-center text-teal-100">Sĩ số</th>
                <th className="py-3 px-3 text-teal-100 min-w-[175px]">
                  Toán ({periodMeta.shortLabel} · {waveMeta.shortLabel})
                </th>
                <th className="py-3 px-3 text-teal-100 min-w-[175px]">
                  {litHeader} ({periodMeta.shortLabel} · {waveMeta.shortLabel})
                </th>
                <th className="py-3 px-3 text-teal-100 min-w-[175px]">
                  Tiếng Anh ({periodMeta.shortLabel} · {waveMeta.shortLabel})
                </th>
                <th className="py-3 px-3 text-right text-[#5EEAD4] min-w-[130px]">
                  HS dưới chuẩn ≥ 1 môn
                </th>
                <th className="py-3 px-3 text-right text-[#5EEAD4] min-w-[115px]">
                  KPI tiến bộ chung
                </th>
                <th className="py-3 px-3 text-center text-white">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Chưa có dữ liệu thống kê trong phạm vi bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                visibleRows.map(({ row, depth }) => {
                  const hasChildren =
                    viewMode === "TREE" && Boolean(row.children && row.children.length > 0)
                  const isExpanded = Boolean(expandedKeys[row.nodeKey])
                  const isSystem = row.nodeType === "SYSTEM"
                  const isCampus = row.nodeType === "CAMPUS"
                  const isGrade = row.nodeType === "GRADE"

                  const rowBg = isSystem
                    ? "bg-[#F0FDFA]/80 hover:bg-[#F0FDFA]"
                    : isCampus
                      ? "bg-slate-50/70 hover:bg-[#F8FAFC]"
                      : "hover:bg-[#F8FAFC]"

                  return (
                    <tr key={row.nodeKey} className={`transition-colors align-middle ${rowBg}`}>
                      <td className="py-3 px-3">
                        <div
                          className="flex items-center gap-1.5"
                          style={{ paddingLeft: viewMode === "TREE" ? `${depth * 18}px` : "0px" }}
                        >
                          {hasChildren ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(row.nodeKey)}
                              className="p-0.5 rounded hover:bg-slate-200/70 text-slate-600 cursor-pointer"
                              aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 inline-block" />
                          )}

                          <div>
                            <div
                              className={
                                isSystem
                                  ? "font-bold text-[#003B3A]"
                                  : isCampus
                                    ? "font-semibold text-slate-800"
                                    : isGrade
                                      ? "font-medium text-slate-700"
                                      : "font-semibold text-[#003B3A]"
                              }
                            >
                              {row.label}
                              {row.nodeType === "CLASS" && viewMode === "CLASS" && row.campusCode && (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                  ({row.campusCode})
                                </span>
                              )}
                            </div>
                            {row.nodeType === "CLASS" && row.homeroomTeacherName && (
                              <div className="text-[11px] text-slate-500">
                                GVCN: {row.homeroomTeacherName}
                              </div>
                            )}
                            {row.nodeType === "GRADE" && row.level && (
                              <div className="text-[11px] text-slate-500">
                                Chuẩn ≥ {row.level === "TIEU_HOC" ? "7,0" : "5,0"}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center font-medium text-slate-700">
                        {row.activeStudentCount.toLocaleString("vi-VN")}
                      </td>

                      {renderSubjectCell(row, "MATH")}
                      {renderSubjectCell(row, "LIT")}
                      {renderSubjectCell(row, "ENG")}

                      <td className="py-3 px-3 text-right">
                        <div className="font-semibold text-slate-800">
                          {row.distinctBelow.belowAnyCount.toLocaleString("vi-VN")} HS
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.distinctBelow.belowAnyRate !== null
                            ? `${row.distinctBelow.belowAnyRate.toFixed(1)}%`
                            : "—"}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div
                          className={`font-bold ${getProgressTextColor(
                            row.overallProgress.progressRate,
                            kpiTarget
                          )}`}
                        >
                          {row.overallProgress.progressRate !== null
                            ? `${row.overallProgress.progressRate.toFixed(1)}%`
                            : "—"}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.overallProgress.improvedEntriesCount}/
                          {row.overallProgress.cohortEntriesCount} lượt
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRowDrilldown({
                              node: row,
                              subjectKey: "ALL",
                              mode: "WAVE_COHORT",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#003B3A] hover:border-[#00A19A] hover:bg-[#F0FDFA] font-medium text-[11px] transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          DS HS
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
