"use client"

import React from "react"
import type { MonthlyReportBucket } from "@/lib/support/psychologyPdfMetrics"

interface MonthlyTrackingComboChartProps {
  months: MonthlyReportBucket[]
  title?: string
  compact?: boolean
}

export function MonthlyTrackingComboChart({
  months,
  title = "Biểu đồ Diễn biến Số Học sinh Theo dõi, Đánh giá & Chấm dứt (Tháng 8 → Tháng 5)",
  compact = false
}: MonthlyTrackingComboChartProps) {
  const width = 680
  const height = compact ? 210 : 245
  const padTop = 26
  const padRight = 20
  const padBottom = 34
  const padLeft = 34

  const chartW = width - padLeft - padRight
  const chartH = height - padTop - padBottom

  const maxVal = Math.max(
    4,
    ...months.map(m =>
      Math.max(m.trackedCount, m.evaluatedCount, m.terminatedInMonthCount, m.cumulativeTerminatedCount)
    )
  )
  // Round Y-axis max up to a clean step
  const step = maxVal <= 10 ? 2 : maxVal <= 25 ? 5 : maxVal <= 60 ? 10 : Math.ceil(maxVal / 5 / 5) * 5
  const yMax = Math.ceil(maxVal / step) * step || 4
  const yTicks: number[] = []
  for (let v = 0; v <= yMax; v += step) {
    yTicks.push(v)
  }

  const groupW = chartW / Math.max(1, months.length)
  const barW = Math.min(13, Math.max(8, Math.floor((groupW - 14) / 3)))
  const barGap = 2

  const getY = (val: number) => padTop + chartH - (val / yMax) * chartH

  // Cumulative termination polyline points
  const linePoints = months
    .map((m, idx) => {
      const cx = padLeft + idx * groupW + groupW / 2
      const cy = getY(m.cumulativeTerminatedCount)
      return `${cx.toFixed(1)},${cy.toFixed(1)}`
    })
    .join(" ")

  return (
    <div
      className="bg-white rounded-xl border border-slate-200 p-3 page-break-inside-avoid"
      style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="text-[11px] font-bold text-slate-900" style={{ color: "#0f172a" }}>
          {title}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[9.5px] font-semibold" style={{ color: "#334155" }}>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2.5 h-2.5 rounded-xs"
              style={{ backgroundColor: "#003B3A" }}
            />
            HS theo dõi
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2.5 h-2.5 rounded-xs"
              style={{ backgroundColor: "#00A19A" }}
            />
            HS đã ĐG
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2.5 h-2.5 rounded-xs"
              style={{ backgroundColor: "#059669" }}
            />
            Chấm dứt tháng
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-3.5 h-0.5"
              style={{ backgroundColor: "#D97706" }}
            />
            Lũy kế chấm dứt
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={title}
      >
        {/* Horizontal Gridlines & Y-Axis Ticks */}
        {yTicks.map((tick, i) => {
          const y = getY(tick)
          return (
            <g key={i}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={tick === 0 ? "#94a3b8" : "#e2e8f0"}
                strokeWidth={tick === 0 ? 1.2 : 0.8}
                strokeDasharray={tick === 0 ? undefined : "3,3"}
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fontWeight="600"
                fill="#64748b"
              >
                {tick}
              </text>
            </g>
          )
        })}

        {/* Grouped Bars per Month */}
        {months.map((m, idx) => {
          const centerX = padLeft + idx * groupW + groupW / 2
          const totalBarsW = barW * 3 + barGap * 2
          const startX = centerX - totalBarsW / 2

          const trackedH = (m.trackedCount / yMax) * chartH
          const evalH = (m.evaluatedCount / yMax) * chartH
          const termH = (m.terminatedInMonthCount / yMax) * chartH

          const yTracked = padTop + chartH - trackedH
          const yEval = padTop + chartH - evalH
          const yTerm = padTop + chartH - termH

          return (
            <g key={m.monthLabel}>
              {/* Subtle alternating column band */}
              {idx % 2 === 1 && (
                <rect
                  x={padLeft + idx * groupW}
                  y={padTop}
                  width={groupW}
                  height={chartH}
                  fill="#f8fafc"
                  opacity="0.7"
                />
              )}

              {/* Bar 1: Tracked */}
              {m.trackedCount > 0 && (
                <>
                  <rect
                    x={startX}
                    y={yTracked}
                    width={barW}
                    height={Math.max(1.5, trackedH)}
                    rx="2"
                    fill="#003B3A"
                  />
                  <text
                    x={startX + barW / 2}
                    y={Math.max(padTop - 4, yTracked - 3)}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#003B3A"
                  >
                    {m.trackedCount}
                  </text>
                </>
              )}

              {/* Bar 2: Evaluated */}
              {m.evaluatedCount > 0 && (
                <>
                  <rect
                    x={startX + barW + barGap}
                    y={yEval}
                    width={barW}
                    height={Math.max(1.5, evalH)}
                    rx="2"
                    fill="#00A19A"
                  />
                  <text
                    x={startX + barW + barGap + barW / 2}
                    y={Math.max(padTop - 4, yEval - 3)}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#00736E"
                  >
                    {m.evaluatedCount}
                  </text>
                </>
              )}

              {/* Bar 3: Terminated in month */}
              {m.terminatedInMonthCount > 0 && (
                <>
                  <rect
                    x={startX + (barW + barGap) * 2}
                    y={yTerm}
                    width={barW}
                    height={Math.max(1.5, termH)}
                    rx="2"
                    fill="#059669"
                  />
                  <text
                    x={startX + (barW + barGap) * 2 + barW / 2}
                    y={Math.max(padTop - 4, yTerm - 3)}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#047857"
                  >
                    {m.terminatedInMonthCount}
                  </text>
                </>
              )}

              {/* X-Axis Month Label */}
              <text
                x={centerX}
                y={height - padBottom + 15}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight={m.hasActivity ? "800" : "600"}
                fill={m.hasActivity ? "#0f172a" : "#94a3b8"}
              >
                {m.shortLabel}
              </text>

              {/* Sub-label: Eval % */}
              <text
                x={centerX}
                y={height - padBottom + 27}
                textAnchor="middle"
                fontSize="8"
                fontWeight="600"
                fill={m.evaluatedCount > 0 ? "#00736E" : "#cbd5e1"}
              >
                {m.trackedCount > 0 ? `${m.evalRate}%` : "—"}
              </text>
            </g>
          )
        })}

        {/* Cumulative Termination Line */}
        {months.some(m => m.cumulativeTerminatedCount > 0) && (
          <g>
            <polyline
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
            />
            {months.map((m, idx) => {
              const cx = padLeft + idx * groupW + groupW / 2
              const cy = getY(m.cumulativeTerminatedCount)
              return (
                <g key={`pt-${idx}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r="3.2"
                    fill="#ffffff"
                    stroke="#D97706"
                    strokeWidth="2"
                  />
                  {m.cumulativeTerminatedCount > 0 && (
                    <text
                      x={cx}
                      y={cy - 6}
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="800"
                      fill="#b45309"
                    >
                      {m.cumulativeTerminatedCount}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        )}
      </svg>
    </div>
  )
}

interface OutcomeDistributionDonutChartProps {
  distribution: {
    terminated: number
    positive: number
    maintain: number
    concern: number
    unevaluated: number
  }
  totalStudents: number
  termRate: number
  horizontal?: boolean
}

export function OutcomeDistributionDonutChart({
  distribution,
  totalStudents,
  termRate,
  horizontal = false
}: OutcomeDistributionDonutChartProps) {
  const segments = [
    { label: "Đã chấm dứt (Hoàn thành)", value: distribution.terminated, color: "#059669" },
    { label: "Ổn định / Có tiến bộ", value: distribution.positive, color: "#00A19A" },
    { label: "Duy trì theo dõi", value: distribution.maintain, color: "#D97706" },
    { label: "Cần can thiệp chuyên sâu", value: distribution.concern, color: "#E11D48" },
    { label: "Chưa có đánh giá", value: distribution.unevaluated, color: "#94A3B8" }
  ]

  const radius = 52
  const strokeWidth = 18
  const circumference = 2 * Math.PI * radius
  const safeTotal = Math.max(1, totalStudents)

  let cumulativeOffset = 0

  return (
    <div
      className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col justify-between page-break-inside-avoid"
      style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
    >
      <div className="text-[11px] font-bold text-slate-900 mb-2" style={{ color: "#0f172a" }}>
        Cơ cấu Trạng thái &amp; Kết quả Đánh giá
      </div>

      <div className={horizontal ? "flex items-center gap-5" : "flex items-center gap-3"}>
        <div className="shrink-0">
          <svg
            width={horizontal ? "118" : "136"}
            height={horizontal ? "118" : "136"}
            viewBox="0 0 136 136"
            role="img"
            aria-label="Biểu đồ cơ cấu kết quả đánh giá"
          >
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={strokeWidth}
            />
            {totalStudents > 0 &&
              segments.map((seg, i) => {
                if (seg.value <= 0) return null
                const segLength = (seg.value / safeTotal) * circumference
                const dashArray = `${segLength.toFixed(2)} ${(circumference - segLength).toFixed(2)}`
                const dashOffset = -cumulativeOffset
                cumulativeOffset += segLength
                return (
                  <circle
                    key={i}
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90 68 68)"
                  />
                )
              })}
            <text x="68" y="64" textAnchor="middle" fontSize="18" fontWeight="900" fill="#003B3A">
              {totalStudents}
            </text>
            <text x="68" y="79" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#64748b">
              Tổng hồ sơ
            </text>
            <text x="68" y="91" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#059669">
              {termRate}% xong
            </text>
          </svg>
        </div>

        <div className="flex-1 space-y-1.5 text-[9.5px] tabular-nums">
          {segments.map((seg, i) => {
            const pct = totalStudents > 0 ? Math.round((seg.value / totalStudents) * 100) : 0
            return (
              <div key={i} className="space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "#334155" }}>
                    <span
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-extrabold shrink-0" style={{ color: "#0f172a" }}>
                    {seg.value} <span style={{ color: "#64748b", fontWeight: 600 }}>({pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "#f1f5f9" }}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: seg.color }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
