"use client"

import React, { useMemo, useState } from "react"
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  Grid3X3,
  ListChecks,
  Search,
  Users,
} from "lucide-react"
import type {
  MatrixCellStatus,
  PositionMatrixCell,
  PositionMatrixGroup,
  PositionProgressMatrixSummary,
} from "@/lib/qa-workspace/positionProgressMatrix"

interface PositionProgressMatrixViewProps {
  scopeMode: "WEEKLY" | "MONTHLY"
  onChangeScopeMode: (mode: "WEEKLY" | "MONTHLY") => void
  weekNumber: number
  month: number
  year: number
  matrix: PositionProgressMatrixSummary
  onOpenComposeForMember: (userId: string) => void
  onOpenReviewForMember: (userId: string) => void
}

const STATUS_META: Record<
  MatrixCellStatus,
  {
    label: string
    shortLabel: string
    tileClass: string
    dotClass: string
    badgeClass: string
    barClass: string
  }
> = {
  COMPLETED: {
    label: "Đã hoàn thành",
    shortLabel: "Hoàn thành",
    tileClass:
      "bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600 shadow-2xs",
    dotClass: "bg-emerald-500 border-emerald-600",
    badgeClass: "bg-emerald-50 text-[#059669] border-emerald-200",
    barClass: "bg-emerald-500",
  },
  NOT_STARTED: {
    label: "Chưa thực hiện",
    shortLabel: "Chưa TH",
    tileClass:
      "bg-white text-slate-700 border-slate-300 hover:border-[#00A19A] hover:bg-[#F8FAFC]",
    dotClass: "bg-white border-slate-400",
    badgeClass: "bg-white text-slate-600 border-slate-300",
    barClass: "bg-slate-200",
  },
  STARTED: {
    label: "Đã bắt đầu",
    shortLabel: "Đã bắt đầu",
    tileClass:
      "bg-amber-100 text-amber-950 border-amber-300 hover:bg-amber-200/80",
    dotClass: "bg-amber-200 border-amber-400",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    barClass: "bg-amber-200",
  },
  IN_PROGRESS: {
    label: "Đang thực hiện",
    shortLabel: "Đang TH",
    tileClass:
      "bg-amber-400 text-amber-950 border-amber-500 hover:bg-amber-500/90 shadow-2xs",
    dotClass: "bg-amber-400 border-amber-600",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-400",
    barClass: "bg-amber-400",
  },
  OVERDUE: {
    label: "Trễ tiến độ",
    shortLabel: "Trễ tiến độ",
    tileClass:
      "bg-rose-500 text-white border-rose-600 hover:bg-rose-600 shadow-2xs",
    dotClass: "bg-rose-500 border-rose-700",
    badgeClass: "bg-rose-50 text-[#E11D48] border-rose-200",
    barClass: "bg-rose-500",
  },
}

const STATUS_ORDER: MatrixCellStatus[] = [
  "COMPLETED",
  "NOT_STARTED",
  "STARTED",
  "IN_PROGRESS",
  "OVERDUE",
]

function formatConfirmStatus(status: string): { label: string; cls: string } {
  if (status === "DIRECTOR_CONFIRMED") {
    return {
      label: "GĐB đã xác nhận",
      cls: "bg-emerald-50 text-[#059669] border-emerald-200",
    }
  }
  if (status === "MANAGER_CONFIRMED") {
    return {
      label: "QL đã xác nhận",
      cls: "bg-[#F0FDFA] text-[#00736E] border-teal-200",
    }
  }
  if (status === "OVERDUE_EXPLANATION_REQUIRED") {
    return {
      label: "Yêu cầu giải trình",
      cls: "bg-rose-50 text-[#E11D48] border-rose-200",
    }
  }
  if (status === "EXPLANATION_SUBMITTED") {
    return {
      label: "Đã nộp giải trình",
      cls: "bg-amber-50 text-[#D97706] border-amber-200",
    }
  }
  return {
    label: "Chờ xác nhận",
    cls: "bg-slate-50 text-slate-600 border-slate-200",
  }
}

export function PositionProgressMatrixView({
  scopeMode,
  onChangeScopeMode,
  weekNumber,
  month,
  year,
  matrix,
  onOpenComposeForMember,
  onOpenReviewForMember,
}: PositionProgressMatrixViewProps) {
  const [selectedPositionCode, setSelectedPositionCode] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<"ALL" | MatrixCellStatus>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCellKey, setSelectedCellKey] = useState<string | null>(null)

  const visiblePositions = useMemo(() => {
    if (selectedPositionCode === "ALL") return matrix.positions
    return matrix.positions.filter((p) => p.positionCode === selectedPositionCode)
  }, [matrix.positions, selectedPositionCode])

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return visiblePositions.map((pos) => {
      const cells = pos.cells.filter((cell) => {
        if (statusFilter !== "ALL" && cell.status !== statusFilter) return false
        if (!q) return true
        return (
          cell.itemCode.toLowerCase().includes(q) ||
          cell.title.toLowerCase().includes(q) ||
          cell.deliverables.toLowerCase().includes(q) ||
          pos.positionCode.toLowerCase().includes(q) ||
          pos.positionName.toLowerCase().includes(q) ||
          pos.assignedStaff.some((s) => s.fullName.toLowerCase().includes(q))
        )
      })
      return { ...pos, cells }
    })
  }, [visiblePositions, statusFilter, searchQuery])

  // Compute active rollup counts for the currently selected position scope (ALL vs single position)
  const activeCounts = useMemo(() => {
    const allCells = visiblePositions.flatMap((p) => p.cells)
    const total = allCells.length
    const completed = allCells.filter((c) => c.status === "COMPLETED").length
    const notStarted = allCells.filter((c) => c.status === "NOT_STARTED").length
    const started = allCells.filter((c) => c.status === "STARTED").length
    const inProgress = allCells.filter((c) => c.status === "IN_PROGRESS").length
    const overdue = allCells.filter((c) => c.status === "OVERDUE").length
    const totalReportsCount = allCells.reduce((acc, c) => acc + c.linkedReports.length, 0)
    return {
      total,
      completed,
      notStarted,
      started,
      inProgress,
      overdue,
      totalReportsCount,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
    }
  }, [visiblePositions])

  // Resolve currently inspected cell (user-clicked, or auto-pick first priority cell)
  const inspectedEntry = useMemo<{
    position: PositionMatrixGroup
    cell: PositionMatrixCell
  } | null>(() => {
    if (selectedCellKey) {
      for (const pos of visiblePositions) {
        for (const cell of pos.cells) {
          if (`${pos.positionCode}__${cell.itemCode}` === selectedCellKey) {
            return { position: pos, cell }
          }
        }
      }
    }
    // Auto-pick first OVERDUE, then IN_PROGRESS, then COMPLETED, then STARTED, then first cell
    const priorityOrder: MatrixCellStatus[] = [
      "OVERDUE",
      "IN_PROGRESS",
      "COMPLETED",
      "STARTED",
      "NOT_STARTED",
    ]
    for (const st of priorityOrder) {
      for (const pos of filteredPositions) {
        const found = pos.cells.find((c) => c.status === st)
        if (found) return { position: pos, cell: found }
      }
    }
    return null
  }, [selectedCellKey, visiblePositions, filteredPositions])

  const periodLabel =
    scopeMode === "WEEKLY"
      ? `Tuần ${weekNumber} • Tháng ${month}/${year}`
      : `Tổng hợp Tháng ${month}/${year}`

  return (
    <div className="space-y-4 tabular-nums">
      {/* 1. Thanh điều khiển Ma trận + Chú giải 5 màu trạng thái chuẩn */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="border-l-4 border-[#003B3A] pl-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[#003B3A] flex items-center gap-1.5">
                <Grid3X3 className="w-4 h-4 text-[#008B85]" />
                Ma trận tổng quan đầu việc theo vị trí
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200">
                {matrix.isFullDepartmentView
                  ? `Toàn Ban (${matrix.positions.length} vị trí)`
                  : `Phạm vi tài khoản (${matrix.positions.length} vị trí)`}
              </span>
              <span className="text-xs text-slate-500 font-medium">• {periodLabel}</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tiến độ từng đầu việc MTCV tự động tổng hợp từ báo cáo công việc tuần và công việc QA Workspace của vị trí phụ trách. Nhấn vào từng ô để xem báo cáo chi tiết đi kèm.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-[#F8FAFC] p-1 border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onChangeScopeMode("WEEKLY")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  scopeMode === "WEEKLY"
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                Tuần {weekNumber} • T{month}
              </button>
              <button
                type="button"
                onClick={() => onChangeScopeMode("MONTHLY")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  scopeMode === "MONTHLY"
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                Tổng hợp Tháng {month}/{year}
              </button>
            </div>
          </div>
        </div>

        {/* Bộ lọc vị trí & Tìm kiếm */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center gap-1.5">
            {matrix.positions.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedPositionCode("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedPositionCode === "ALL"
                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                    : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                }`}
              >
                Tất cả vị trí ({matrix.overallCounts.total})
              </button>
            )}
            {matrix.positions.map((pos) => {
              const active = selectedPositionCode === pos.positionCode
              return (
                <button
                  key={pos.positionCode}
                  type="button"
                  onClick={() =>
                    setSelectedPositionCode(
                      active && matrix.positions.length > 1 ? "ALL" : pos.positionCode
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#003B3A] text-white border-[#003B3A]"
                      : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                  }`}
                >
                  <span>{pos.positionCode}</span>
                  <span
                    className={`text-[10px] font-medium ${
                      active ? "text-[#5EEAD4]" : "text-slate-500"
                    }`}
                  >
                    {pos.counts.completionRate}%
                  </span>
                  {pos.counts.overdue > 0 && (
                    <span className="px-1 rounded bg-rose-500 text-white text-[10px] font-bold">
                      {pos.counts.overdue}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã mục (3.1.1), tên đầu việc, nhân sự..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-slate-800 focus:border-[#00A19A] focus:bg-white outline-none"
            />
          </div>
        </div>

        {/* Dải Chú giải 5 Màu Tương Tác (Lọc trực tiếp theo trạng thái) + Thanh Tỷ lệ Tổng */}
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                statusFilter === "ALL"
                  ? "bg-[#003B3A] text-white border-[#003B3A] shadow-xs"
                  : "bg-[#F8FAFC] text-[#003B3A] border-[#E2E8F0] hover:border-[#00A19A]"
              }`}
            >
              <div className={`text-[11px] font-semibold ${statusFilter === "ALL" ? "text-teal-100" : "text-slate-500"}`}>
                Tổng đầu việc
              </div>
              <div className="text-lg font-bold mt-0.5 flex items-baseline justify-between">
                <span>{activeCounts.total}</span>
                <span className={`text-[11px] font-semibold ${statusFilter === "ALL" ? "text-[#5EEAD4]" : "text-[#00736E]"}`}>
                  {activeCounts.totalReportsCount} BC
                </span>
              </div>
            </button>

            {STATUS_ORDER.map((st) => {
              const meta = STATUS_META[st]
              const count =
                st === "COMPLETED"
                  ? activeCounts.completed
                  : st === "NOT_STARTED"
                  ? activeCounts.notStarted
                  : st === "STARTED"
                  ? activeCounts.started
                  : st === "IN_PROGRESS"
                  ? activeCounts.inProgress
                  : activeCounts.overdue
              const isSelected = statusFilter === st

              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(isSelected ? "ALL" : st)}
                  className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-[#003B3A] border-[#003B3A] bg-[#F0FDFA]"
                      : "bg-white border-[#E2E8F0] hover:border-[#00A19A]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-3 h-3 rounded-xs border shrink-0 ${meta.dotClass}`}
                    />
                    <span className="text-[11px] font-semibold text-slate-700 truncate">
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-lg font-bold text-[#003B3A] mt-0.5 flex items-baseline justify-between">
                    <span>{count}</span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {activeCounts.total > 0
                        ? `${Math.round((count / activeCounts.total) * 100)}%`
                        : "0%"}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Thanh phân bổ 5 màu tỷ lệ */}
          {activeCounts.total > 0 && (
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 border border-[#E2E8F0] flex">
              {STATUS_ORDER.map((st) => {
                const count =
                  st === "COMPLETED"
                    ? activeCounts.completed
                    : st === "NOT_STARTED"
                    ? activeCounts.notStarted
                    : st === "STARTED"
                    ? activeCounts.started
                    : st === "IN_PROGRESS"
                    ? activeCounts.inProgress
                    : activeCounts.overdue
                if (count === 0) return null
                const pct = (count / activeCounts.total) * 100
                return (
                  <div
                    key={st}
                    style={{ width: `${pct}%` }}
                    title={`${STATUS_META[st].label}: ${count}/${activeCounts.total} (${Math.round(pct)}%)`}
                    className={`${STATUS_META[st].barClass} h-full transition-all`}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* 2. Khu vực chính: Ma trận đầu việc (Trái) + Bảng Báo cáo công việc đi kèm (Phải) */}
      {matrix.positions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-[#E2E8F0] p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#003B3A]">
            Tài khoản hiện chưa được gán vào vị trí RACI nào trong Ban KT&amp;ĐBCL.
          </p>
          <p className="text-xs text-slate-500">
            Vui lòng liên hệ Trưởng phòng / Quản trị Ban để gán vị trí tại mục Điều hành &amp; giao việc → Nhiệm vụ theo vị trí.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* CỘT TRÁI: MA TRẬN Ô MÀU THEO TỪNG VỊ TRÍ */}
          <div className="xl:col-span-7 space-y-4">
            {filteredPositions.map((pos) => (
              <div
                key={pos.positionCode}
                className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden"
              >
                {/* Header vị trí */}
                <div className="px-4 py-3 bg-[#003B3A] text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-white/15 text-[#5EEAD4] text-xs font-bold">
                      {pos.positionCode}
                    </span>
                    <span className="text-xs sm:text-sm font-bold">
                      {pos.positionName}
                    </span>
                    {pos.assignedStaff.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-teal-100 text-[11px] font-medium">
                        <Users className="w-3 h-3" />
                        {pos.assignedStaff.map((s) => s.fullName).join(", ")}
                      </span>
                    ) : (
                      <span className="text-[11px] text-teal-200/80 italic">
                        Chưa gán nhân sự
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-100 font-semibold">
                      HT: {pos.counts.completed}/{pos.counts.total} ({pos.counts.completionRate}%)
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-teal-100 font-semibold">
                      {pos.counts.totalReportsCount} báo cáo
                    </span>
                  </div>
                </div>

                {/* Lưới ô màu 5 trạng thái */}
                <div className="p-3.5">
                  {pos.cells.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      Không có đầu việc nào khớp bộ lọc trạng thái / từ khóa đang chọn.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {pos.cells.map((cell) => {
                        const key = `${pos.positionCode}__${cell.itemCode}`
                        const isSelected =
                          inspectedEntry?.position.positionCode === pos.positionCode &&
                          inspectedEntry?.cell.itemCode === cell.itemCode
                        const meta = STATUS_META[cell.status]
                        const shortTitle = cell.title
                          .replace(new RegExp(`^\\[?${cell.itemCode.replace(/\./g, "\\.")}\\]?\\.?\\s*`, "i"), "")
                          .trim()

                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedCellKey(key)}
                            className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 min-h-[78px] ${
                              meta.tileClass
                            } ${
                              isSelected
                                ? "ring-2 ring-offset-1 ring-[#003B3A] scale-[1.01]"
                                : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold tracking-tight">
                                {cell.itemCode}
                              </span>
                              {cell.linkedReports.length > 0 && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                    cell.status === "COMPLETED" || cell.status === "OVERDUE"
                                      ? "bg-black/20 text-white"
                                      : "bg-[#003B3A] text-white"
                                  }`}
                                >
                                  BC: {cell.linkedReports.length}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-medium leading-snug line-clamp-2 opacity-95">
                              {shortTitle || cell.title}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* CỘT PHẢI: CHI TIẾT TIẾN ĐỘ & BÁO CÁO CÔNG VIỆC ĐI KÈM (STICKY) */}
          <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-4">
            {inspectedEntry ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-4 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-white text-xs font-bold">
                        {inspectedEntry.cell.itemCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold">
                        {inspectedEntry.position.positionCode} · {inspectedEntry.position.shortCode}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                        STATUS_META[inspectedEntry.cell.status].badgeClass
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-xs border ${
                          STATUS_META[inspectedEntry.cell.status].dotClass
                        }`}
                      />
                      {STATUS_META[inspectedEntry.cell.status].label}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[#003B3A] leading-snug">
                    {inspectedEntry.cell.title}
                  </h3>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div>
                      <span className="font-semibold text-slate-700">Phụ trách vị trí:</span>{" "}
                      {inspectedEntry.position.assignedStaff.length > 0
                        ? inspectedEntry.position.assignedStaff.map((s) => s.fullName).join(", ")
                        : "Chưa gán nhân sự"}
                    </div>
                    {inspectedEntry.cell.deliverables && (
                      <div>
                        <span className="font-semibold text-slate-700">Đầu ra kỳ vọng:</span>{" "}
                        {inspectedEntry.cell.deliverables}
                      </div>
                    )}
                    {inspectedEntry.cell.kpiTarget && (
                      <div>
                        <span className="font-semibold text-slate-700">KPI chuẩn:</span>{" "}
                        {inspectedEntry.cell.kpiTarget}
                      </div>
                    )}
                  </div>
                </div>

                {/* Báo cáo công việc đi kèm của vị trí phụ trách */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#008B85]" />
                      Báo cáo công việc đi kèm ({inspectedEntry.cell.linkedReports.length})
                    </h4>
                    {inspectedEntry.position.assignedStaff[0] && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenComposeForMember(
                            inspectedEntry.position.assignedStaff[0].userId
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200 hover:bg-teal-100 transition-colors cursor-pointer"
                      >
                        <ClipboardEdit className="w-3 h-3" />
                        Lập / Cập nhật BC
                      </button>
                    )}
                  </div>

                  {inspectedEntry.cell.linkedReports.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-slate-500">
                      Chưa có báo cáo tuần nào gắn với đầu việc{" "}
                      <strong className="text-[#003B3A]">{inspectedEntry.cell.itemCode}</strong> trong{" "}
                      {periodLabel}.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {inspectedEntry.cell.linkedReports.map((rep) => {
                        const conf = formatConfirmStatus(rep.confirmStatus)
                        return (
                          <div
                            key={rep.id}
                            className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                              rep.isOverdue
                                ? "border-rose-200 bg-rose-50/40"
                                : "border-[#E2E8F0] bg-white"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-semibold text-[#003B3A]">
                                Tuần {rep.weekNumber} • {rep.userFullName}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${conf.cls}`}
                              >
                                {conf.label}
                              </span>
                            </div>

                            <div className="font-semibold text-slate-800">
                              {rep.taskTitle || rep.mainTask}
                            </div>
                            {rep.handlingDetail && (
                              <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
                                {rep.handlingDetail}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#F1F5F9] text-[11px]">
                              <span
                                className={`font-semibold ${
                                  rep.isOverdue || rep.progress === "OVERDUE"
                                    ? "text-[#E11D48]"
                                    : rep.progress === "COMPLETED"
                                    ? "text-[#059669]"
                                    : rep.progress === "DOING"
                                    ? "text-amber-700"
                                    : rep.progress === "STARTED"
                                    ? "text-amber-600"
                                    : "text-slate-500"
                                }`}
                              >
                                {rep.isOverdue || rep.progress === "OVERDUE"
                                  ? "Trễ tiến độ"
                                  : rep.progress === "COMPLETED"
                                  ? "Đã hoàn thành"
                                  : rep.progress === "DOING"
                                  ? "Đang thực hiện"
                                  : rep.progress === "STARTED"
                                  ? "Đã bắt đầu"
                                  : "Chưa thực hiện"}
                              </span>
                              <span className="text-slate-500">
                                Hạn: {rep.expectedCompletion || "—"}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Công việc QA Workspace liên kết */}
                  {inspectedEntry.cell.linkedTasks.length > 0 && (
                    <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
                      <h4 className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                        <ListChecks className="w-3.5 h-3.5 text-[#008B85]" />
                        Công việc QA Workspace liên kết ({inspectedEntry.cell.linkedTasks.length})
                      </h4>
                      <div className="space-y-1.5">
                        {inspectedEntry.cell.linkedTasks.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#003B3A] truncate">
                                {t.title}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {t.assigneeName} • Hạn: {t.endDateLabel || "—"}
                              </div>
                            </div>
                            {t.isOverdue ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-[#E11D48] border border-rose-200 shrink-0">
                                <AlertTriangle className="w-3 h-3" /> Trễ
                              </span>
                            ) : t.progress === "COMPLETED" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-[#059669] border border-emerald-200 shrink-0">
                                <CheckCircle2 className="w-3 h-3" /> HT
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-[#D97706] border border-amber-200 shrink-0">
                                {t.progress === "IN_PROGRESS" ? "Đang TH" : "Đã giao"}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center text-xs text-slate-500">
                Chọn một ô đầu việc trên ma trận để xem chi tiết tiến độ và báo cáo công việc đi kèm.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Bảng tổng hợp Tiến độ & Báo cáo công việc theo từng nhóm vị trí phụ trách */}
      {matrix.positions.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-4 border-[#003B3A] pl-3">
              <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                Tổng hợp tiến độ &amp; báo cáo công việc theo từng vị trí phụ trách
              </h3>
            </div>
            <span className="text-xs text-slate-500">{periodLabel}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                    Vị trí công việc
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                    Nhân sự phụ trách
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                    Hoàn thành
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                    Đang TH
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                    Đã bắt đầu
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                    Chưa TH
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                    Trễ tiến độ
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                    Báo cáo tuần
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white text-right">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {matrix.positions.map((pos) => (
                  <tr
                    key={pos.positionCode}
                    className="transition-colors align-middle hover:bg-[#F8FAFC]"
                  >
                    <td className="py-3 px-3 align-middle">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#003B3A] text-white text-[10px] font-bold">
                          {pos.positionCode}
                        </span>
                        <span className="font-semibold text-[#003B3A]">
                          {pos.positionName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle text-slate-600">
                      {pos.assignedStaff.length > 0
                        ? pos.assignedStaff.map((s) => s.fullName).join(", ")
                        : "Chưa gán"}
                    </td>
                    <td className="py-3 px-3 align-middle text-center">
                      <span className="inline-flex px-2 py-0.5 rounded-md font-semibold bg-emerald-50 text-[#059669] border border-emerald-200">
                        {pos.counts.completed}/{pos.counts.total}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle text-center font-semibold text-amber-700">
                      {pos.counts.inProgress}
                    </td>
                    <td className="py-3 px-3 align-middle text-center font-medium text-amber-600">
                      {pos.counts.started}
                    </td>
                    <td className="py-3 px-3 align-middle text-center text-slate-500">
                      {pos.counts.notStarted}
                    </td>
                    <td className="py-3 px-3 align-middle text-center">
                      {pos.counts.overdue > 0 ? (
                        <span className="inline-flex px-2 py-0.5 rounded-md font-bold bg-rose-50 text-[#E11D48] border border-rose-200">
                          {pos.counts.overdue}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-3 px-3 align-middle text-center font-semibold text-[#00736E]">
                      {pos.counts.totalReportsCount} mục
                    </td>
                    <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPositionCode(pos.positionCode)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] text-[#003B3A] border border-[#E2E8F0] hover:border-[#00A19A] cursor-pointer"
                        >
                          Lọc ma trận
                        </button>
                        {pos.assignedStaff[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenReviewForMember(pos.assignedStaff[0].userId)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200 hover:bg-teal-100 cursor-pointer"
                          >
                            <Briefcase className="w-3 h-3" />
                            Xem báo cáo
                          </button>
                        )}
                      </div>
                    </td>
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
