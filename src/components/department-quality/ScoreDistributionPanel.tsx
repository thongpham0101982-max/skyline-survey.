"use client"

import React from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type {
  QualityMetricsSummary,
  ScoreBucketId,
  ScoreBucketStat,
} from "@/lib/department-quality/types"

interface ScoreDistributionPanelProps {
  subjectLabel: string
  periodLabel: string
  departmentMetrics: QualityMetricsSummary
  comparisonLabel?: string | null
  comparisonMetrics?: QualityMetricsSummary | null
  onBucketClick: (bucketId: ScoreBucketId, bucketLabel: string) => void
  onClearComparison?: () => void
}

interface ChartDatum {
  bucketId: ScoreBucketId
  shortLabel: string
  fullLabel: string
  deptPercent: number
  deptCount: number
  deptDenom: number
  deptPercentDisplay: string
  selPercent?: number
  selCount?: number
  selDenom?: number
  selPercentDisplay?: string
}

export function ScoreDistributionPanel({
  subjectLabel,
  periodLabel,
  departmentMetrics,
  comparisonLabel,
  comparisonMetrics,
  onBucketClick,
  onClearComparison,
}: ScoreDistributionPanelProps) {
  const hasComparison = Boolean(comparisonLabel && comparisonMetrics)

  const selBucketMap = new Map<ScoreBucketId, ScoreBucketStat>()
  if (comparisonMetrics) {
    for (const b of comparisonMetrics.buckets) {
      selBucketMap.set(b.id, b)
    }
  }

  const chartData: ChartDatum[] = departmentMetrics.buckets.map((b) => {
    const sel = selBucketMap.get(b.id)
    return {
      bucketId: b.id,
      shortLabel: b.shortLabel,
      fullLabel: b.label,
      deptPercent: b.percent ?? 0,
      deptCount: b.count,
      deptDenom: b.denominator,
      deptPercentDisplay: b.percentDisplay,
      ...(hasComparison && sel
        ? {
            selPercent: sel.percent ?? 0,
            selCount: sel.count,
            selDenom: sel.denominator,
            selPercentDisplay: sel.percentDisplay,
          }
        : {}),
    }
  })

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
        <div>
          <h3 className="text-sm font-semibold text-[#003B3A]">
            Phổ điểm kiểm tra định kỳ · {subjectLabel}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Kỳ {periodLabel} · Chiều cao cột thể hiện tỷ lệ (%) trên tổng số HS có điểm hợp lệ. Bấm vào từng cột để xem danh sách học sinh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#003B3A] inline-block" />
            <span className="text-slate-700 font-medium">
              Toàn tổ ({departmentMetrics.validCount} HS)
            </span>
          </div>
          {hasComparison && comparisonMetrics && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#00A19A] inline-block" />
              <span className="text-[#00736E] font-medium">
                {comparisonLabel} ({comparisonMetrics.validCount} HS)
              </span>
              {onClearComparison && (
                <button
                  type="button"
                  onClick={onClearComparison}
                  className="text-slate-400 hover:text-slate-700 underline ml-1"
                >
                  Bỏ đối chiếu
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mode & Distribution Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
          <div className="text-slate-500">Điểm phổ biến nhất (Toàn tổ)</div>
          <div className="text-sm font-semibold text-[#003B3A] mt-0.5">
            {departmentMetrics.mode ? departmentMetrics.mode.display : "—"}
          </div>
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
          <div className="text-slate-500">Trung vị (Toàn tổ)</div>
          <div className="text-sm font-semibold text-[#003B3A] mt-0.5">
            {departmentMetrics.medianDisplay}
          </div>
        </div>
        {hasComparison && comparisonMetrics ? (
          <>
            <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-3.5 py-2.5">
              <div className="text-[#00736E]">Điểm phổ biến nhất ({comparisonLabel})</div>
              <div className="text-sm font-semibold text-[#003B3A] mt-0.5">
                {comparisonMetrics.mode ? comparisonMetrics.mode.display : "—"}
              </div>
            </div>
            <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-3.5 py-2.5">
              <div className="text-[#00736E]">Trung vị ({comparisonLabel})</div>
              <div className="text-sm font-semibold text-[#003B3A] mt-0.5">
                {comparisonMetrics.medianDisplay}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <div className="text-slate-500">Số HS đạt điểm 10</div>
              <div className="text-sm font-semibold text-[#059669] mt-0.5">
                {departmentMetrics.scoreTenCount} / {departmentMetrics.validCount} HS
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <div className="text-slate-500">Độ bao phủ cặp điểm KSĐN</div>
              <div className="text-sm font-semibold text-slate-800 mt-0.5">
                {departmentMetrics.pairedCount} đủ cặp · {departmentMetrics.missingPairCount} thiếu KSĐN
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bar Chart */}
      <div className="w-full h-[290px] pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
            barGap={4}
            onClick={(state: unknown) => {
              const s = state as { activePayload?: Array<{ payload?: ChartDatum }> } | null
              const payload = s?.activePayload?.[0]?.payload
              if (payload) {
                onBucketClick(payload.bucketId, payload.fullLabel)
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="shortLabel"
              tick={{ fill: "#334155", fontSize: 12, fontWeight: 500 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              unit="%"
              domain={[0, (dataMax: number) => Math.min(100, Math.max(20, Math.ceil(dataMax / 10) * 10 + 10))]}
              tick={{ fill: "#64748B", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ fill: "#F1F5F9" }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null
                const d = payload[0].payload as ChartDatum
                return (
                  <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-md p-3 text-xs space-y-1.5 tabular-nums min-w-[220px]">
                    <div className="font-semibold text-[#003B3A] border-b border-[#F1F5F9] pb-1">
                      Khoảng điểm: {d.fullLabel}
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5 text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#003B3A]" />
                        Toàn tổ
                      </span>
                      <span className="font-semibold text-slate-900">
                        {d.deptPercentDisplay} ({d.deptCount}/{d.deptDenom} HS)
                      </span>
                    </div>
                    {hasComparison && d.selDenom !== undefined && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-[#00736E]">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#00A19A]" />
                          {comparisonLabel}
                        </span>
                        <span className="font-semibold text-[#00736E]">
                          {d.selPercentDisplay} ({d.selCount}/{d.selDenom} HS)
                        </span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 pt-1">
                      Bấm vào cột để xem danh sách học sinh
                    </div>
                  </div>
                )
              }}
            />
            <Bar
              dataKey="deptPercent"
              name="Toàn tổ"
              fill="#003B3A"
              radius={[6, 6, 0, 0]}
              maxBarSize={42}
              className="cursor-pointer"
            />
            {hasComparison && (
              <Bar
                dataKey="selPercent"
                name={comparisonLabel || "Nhóm đã chọn"}
                fill="#00A19A"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
                className="cursor-pointer"
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Clickable 8-Bucket Quick Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-1 tabular-nums">
        {departmentMetrics.buckets.map((b) => {
          const sel = selBucketMap.get(b.id)
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onBucketClick(b.id, b.label)}
              className="text-left rounded-xl border border-[#E2E8F0] hover:border-[#00A19A] hover:bg-[#F0FDFA]/60 transition-colors px-2.5 py-2"
            >
              <div className="text-[11px] font-medium text-slate-600 truncate" title={b.label}>
                {b.label}
              </div>
              <div className="text-xs font-semibold text-[#003B3A] mt-0.5">
                {b.percentDisplay}
              </div>
              <div className="text-[11px] text-slate-500">
                {b.count}/{b.denominator} HS
              </div>
              {hasComparison && sel && (
                <div className="text-[11px] text-[#00736E] font-medium mt-0.5 border-t border-[#F1F5F9] pt-0.5">
                  Chọn: {sel.percentDisplay} ({sel.count}/{sel.denominator})
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
