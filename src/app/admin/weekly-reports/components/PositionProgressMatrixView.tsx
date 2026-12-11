"use client"

import React, { useMemo, useState } from "react"
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  ListChecks,
  Search,
  Users,
} from "lucide-react"
import { SegmentedControl } from "@/components/admin/AdminPageHeader"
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
    textClass: string
    dotClass: string
    badgeClass: string
    barClass: string
  }
> = {
  COMPLETED: {
    label: "Hoàn thành",
    shortLabel: "Hoàn thành",
    tileClass: "bg-emerald-50/40 border-[#E2E8F0] border-l-emerald-500 hover:bg-emerald-50",
    textClass: "text-[#059669]",
    dotClass: "bg-emerald-500 border-emerald-600",
    badgeClass: "bg-emerald-50 text-[#059669] border-emerald-200",
    barClass: "bg-emerald-500",
  },
  NOT_STARTED: {
    label: "Chưa thực hiện",
    shortLabel: "Chưa TH",
    tileClass: "bg-white border-[#E2E8F0] border-l-slate-300 hover:bg-[#F8FAFC]",
    textClass: "text-slate-500",
    dotClass: "bg-white border-slate-400",
    badgeClass: "bg-white text-slate-600 border-slate-300",
    barClass: "bg-slate-200",
  },
  STARTED: {
    label: "Đã bắt đầu",
    shortLabel: "Đã bắt đầu",
    tileClass: "bg-white border-[#E2E8F0] border-l-amber-300 hover:bg-amber-50/50",
    textClass: "text-amber-700",
    dotClass: "bg-amber-200 border-amber-400",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    barClass: "bg-amber-200",
  },
  IN_PROGRESS: {
    label: "Đang thực hiện",
    shortLabel: "Đang TH",
    tileClass: "bg-white border-[#E2E8F0] border-l-amber-500 hover:bg-amber-50/50",
    textClass: "text-[#D97706]",
    dotClass: "bg-amber-400 border-amber-600",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-400",
    barClass: "bg-amber-400",
  },
  OVERDUE: {
    label: "Trễ tiến độ",
    shortLabel: "Trễ",
    tileClass: "bg-rose-50/60 border-rose-200 border-l-[#E11D48] hover:bg-rose-50",
    textClass: "text-[#E11D48]",
    dotClass: "bg-rose-500 border-rose-700",
    badgeClass: "bg-rose-50 text-[#E11D48] border-rose-200",
    barClass: "bg-rose-500",
  },
}

// Mức khẩn cho quản trị: việc trễ và đang làm lên trước
const URGENCY_ORDER: MatrixCellStatus[] = ["OVERDUE", "IN_PROGRESS", "STARTED", "NOT_STARTED", "COMPLETED"]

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
  const [sortMode, setSortMode] = useState<"PRIORITY" | "CODE">("PRIORITY")

  const sortCells = (cells: PositionMatrixCell[]) =>
    sortMode === "CODE"
      ? cells
      : [...cells].sort((a, b) => URGENCY_ORDER.indexOf(a.status) - URGENCY_ORDER.indexOf(b.status))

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
  const inspectedEntry: {
    position: PositionMatrixGroup
    cell: PositionMatrixCell
  } | null = (() => {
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
  })()

  const countOf = (st: MatrixCellStatus) =>
    st === "COMPLETED"
      ? activeCounts.completed
      : st === "NOT_STARTED"
      ? activeCounts.notStarted
      : st === "STARTED"
      ? activeCounts.started
      : st === "IN_PROGRESS"
      ? activeCounts.inProgress
      : activeCounts.overdue

  const periodLabel =
    scopeMode === "WEEKLY"
      ? `Tuần ${weekNumber} • Tháng ${month}/${year}`
      : `Tổng hợp Tháng ${month}/${year}`

  return (
    <div className="space-y-3 tabular-nums">
      {/* 1. Thanh điều khiển: phạm vi kỳ · tìm kiếm · sức khỏe công việc · lọc trạng thái · lọc vị trí */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#003B3A]">Ma trận đầu việc theo vị trí</h2>
            <p
              className="text-xs text-slate-500 truncate"
              title="Tiến độ từng đầu việc MTCV tự tổng hợp từ báo cáo tuần và công việc QA Workspace của vị trí phụ trách. Nhấn vào ô để xem báo cáo đi kèm."
            >
              {matrix.isFullDepartmentView ? "Toàn Ban" : "Phạm vi tài khoản"} · {matrix.positions.length} vị trí · {periodLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              ariaLabel="Phạm vi kỳ"
              value={scopeMode}
              onChange={onChangeScopeMode}
              options={[
                { value: "WEEKLY", label: `Tuần ${weekNumber}` },
                { value: "MONTHLY", label: `Tháng ${month}/${year}` },
              ]}
            />
            <SegmentedControl
              ariaLabel="Sắp xếp đầu việc"
              value={sortMode}
              onChange={setSortMode}
              options={[
                { value: "PRIORITY", label: "Ưu tiên", title: "Trễ → Đang TH → Đã bắt đầu → Chưa TH → Hoàn thành" },
                { value: "CODE", label: "Theo mã", title: "Theo thứ tự mã MTCV" },
              ]}
            />
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã mục, đầu việc, nhân sự…"
                aria-label="Tìm đầu việc"
                className="h-8 w-full pl-8 pr-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30"
              />
            </div>
          </div>
        </div>

        {/* Sức khỏe công việc: tỷ lệ hoàn thành + thanh phân bổ + chip lọc theo mức khẩn */}
        <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-center rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
          <div>
            <div className="text-[11px] text-slate-500">Hoàn thành</div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#003B3A]">{activeCounts.completionRate}%</span>
              <span className="text-xs text-slate-500">
                {activeCounts.completed}/{activeCounts.total} đầu việc · {activeCounts.totalReportsCount} BC
              </span>
            </div>
          </div>
          <div className="space-y-2">
            {activeCounts.total > 0 && (
              <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label="Phân bổ trạng thái đầu việc">
                {STATUS_ORDER.map((st) => {
                  const count = countOf(st)
                  if (count === 0) return null
                  const pct = (count / activeCounts.total) * 100
                  return (
                    <div
                      key={st}
                      style={{ width: `${pct}%` }}
                      title={`${STATUS_META[st].label}: ${count}/${activeCounts.total} (${Math.round(pct)}%)`}
                      className={`${STATUS_META[st].barClass} h-full`}
                    />
                  )
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo trạng thái">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                aria-pressed={statusFilter === "ALL"}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors ${
                  statusFilter === "ALL"
                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                    : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                }`}
              >
                Tất cả <span className="tabular-nums opacity-80">{activeCounts.total}</span>
              </button>
              {URGENCY_ORDER.map((st) => {
                const meta = STATUS_META[st]
                const count = countOf(st)
                const selected = statusFilter === st
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(selected ? "ALL" : st)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors ${
                      selected
                        ? "bg-[#F0FDFA] text-[#003B3A] border-[#003B3A] ring-1 ring-[#003B3A]"
                        : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                    } ${count === 0 && !selected ? "opacity-60" : ""}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-sm border ${meta.dotClass}`} aria-hidden="true" />
                    {meta.label}
                    <span className={`tabular-nums ${st === "OVERDUE" && count > 0 ? "text-[#E11D48]" : "text-slate-500"}`}>{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Lọc theo vị trí */}
        {matrix.positions.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo vị trí">
            <button
              type="button"
              onClick={() => setSelectedPositionCode("ALL")}
              aria-pressed={selectedPositionCode === "ALL"}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors ${
                selectedPositionCode === "ALL"
                  ? "bg-[#003B3A] text-white border-[#003B3A]"
                  : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
              }`}
            >
              Tất cả vị trí
            </button>
            {matrix.positions.map((pos) => {
              const active = selectedPositionCode === pos.positionCode
              return (
                <button
                  key={pos.positionCode}
                  type="button"
                  onClick={() => setSelectedPositionCode(active ? "ALL" : pos.positionCode)}
                  aria-pressed={active}
                  title={pos.positionName}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors ${
                    active
                      ? "bg-[#003B3A] text-white border-[#003B3A]"
                      : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                  }`}
                >
                  {pos.positionCode}
                  <span className={`tabular-nums font-medium ${active ? "text-[#5EEAD4]" : "text-slate-500"}`}>
                    {pos.counts.completionRate}%
                  </span>
                  {pos.counts.overdue > 0 && (
                    <span className="px-1 rounded bg-[#E11D48] text-white text-[10px] font-bold tabular-nums">
                      {pos.counts.overdue}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          {/* CỘT TRÁI: THẺ VỊ TRÍ — tiến độ + lưới đầu việc */}
          <div className="xl:col-span-7 space-y-3">
            {filteredPositions.map((pos) => (
              <section
                key={pos.positionCode}
                className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden"
              >
                {/* Header vị trí: mã · tên · nhân sự | tiến độ · trễ · báo cáo */}
                <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-[#003B3A] text-white text-[11px] font-bold shrink-0">
                        {pos.positionCode}
                      </span>
                      <span className="text-xs font-bold text-[#003B3A] truncate">{pos.positionName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      {pos.counts.overdue > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#E11D48]">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          {pos.counts.overdue} trễ
                        </span>
                      )}
                      <span className="text-slate-500 tabular-nums">{pos.counts.totalReportsCount} BC</span>
                      {pos.assignedStaff[0] && (
                        <button
                          type="button"
                          onClick={() => onOpenReviewForMember(pos.assignedStaff[0].userId)}
                          className="inline-flex items-center gap-1 font-semibold text-[#00736E] hover:underline"
                        >
                          <Briefcase className="w-3 h-3" aria-hidden="true" />
                          Xem báo cáo
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 min-w-0 truncate">
                      <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {pos.assignedStaff.length > 0
                        ? pos.assignedStaff.map((s) => s.fullName).join(", ")
                        : <span className="italic">Chưa gán nhân sự</span>}
                    </span>
                    <div className="ml-auto flex items-center gap-2 w-44 shrink-0" title={`Hoàn thành ${pos.counts.completed}/${pos.counts.total}`}>
                      <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pos.counts.completionRate}%` }} />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        {pos.counts.completed}/{pos.counts.total}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Lưới đầu việc: nền trắng + vạch màu trạng thái */}
                <div className="p-3">
                  {pos.cells.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Không có đầu việc nào khớp bộ lọc đang chọn.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {sortCells(pos.cells).map((cell) => {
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
                            aria-pressed={isSelected}
                            title={`${cell.itemCode} · ${meta.label}`}
                            className={`relative rounded-lg border border-l-4 p-2 pl-2.5 text-left transition-colors flex flex-col gap-1 min-h-[68px] ${meta.tileClass} ${
                              isSelected ? "ring-2 ring-[#003B3A] ring-offset-1" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-[#003B3A] tabular-nums">{cell.itemCode}</span>
                              <span className={`text-[10px] font-semibold ${meta.textClass}`}>
                                {meta.shortLabel}
                                {cell.linkedReports.length > 0 && (
                                  <span className="ml-1 text-slate-400 tabular-nums">· {cell.linkedReports.length} BC</span>
                                )}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-700 leading-snug line-clamp-2">
                              {shortTitle || cell.title}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* CỘT PHẢI: CHI TIẾT TIẾN ĐỘ & BÁO CÁO CÔNG VIỆC ĐI KÈM (STICKY) */}
          <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-4">
            {inspectedEntry ? (
              <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2">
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

    </div>
  )
}
