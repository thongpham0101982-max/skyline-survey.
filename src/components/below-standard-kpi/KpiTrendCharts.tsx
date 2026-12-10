"use client"

import React, { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  ComparisonChartItem,
  KPI_WAVE_MAP,
  KpiWaveCode,
  LevelFilterCode,
  PeriodTrendItem,
} from "@/lib/below-standard-kpi/types"

interface KpiTrendChartsProps {
  periodTrend: PeriodTrendItem[]
  campusComparison: ComparisonChartItem[]
  gradeComparison: ComparisonChartItem[]
  selectedWave: KpiWaveCode
  level: LevelFilterCode
  kpiTarget: number
}

export function KpiTrendCharts({
  periodTrend,
  campusComparison,
  gradeComparison,
  selectedWave,
  level,
  kpiTarget,
}: KpiTrendChartsProps) {
  const [compareDimension, setCompareDimension] = useState<"CAMPUS" | "GRADE">("CAMPUS")
  const [barMetricMode, setBarMetricMode] = useState<"PROGRESS" | "BELOW">("PROGRESS")

  const litLabel =
    level === "TIEU_HOC" ? "Tiếng Việt" : level === "THCS" || level === "THPT" ? "Ngữ văn" : "TV / Ngữ văn"
  const waveMeta = KPI_WAVE_MAP[selectedWave]

  const comparisonData = compareDimension === "CAMPUS" ? campusComparison : gradeComparison

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 tabular-nums">
      {/* Chart 1: Xu hướng tỷ lệ HS dưới chuẩn qua 5 kỳ */}
      <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-[#003B3A]">
            Diễn biến tỷ lệ HS dưới chuẩn qua 5 kỳ
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi tỷ lệ (%) HS dưới chuẩn từ KSĐN đến Cuối kỳ 2, tách riêng 3 môn cốt lõi
          </p>
        </div>

        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={periodTrend} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#CBD5E1" }}
              />
              <YAxis
                unit="%"
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#CBD5E1" }}
                domain={[0, "auto"]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E2E8F0",
                  borderRadius: "12px",
                  fontSize: "12px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
                formatter={(value: any, name: any) => [
                  value !== null && value !== undefined ? `${Number(value).toFixed(1)}%` : "Chưa có dữ liệu",
                  name,
                ]}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Line
                type="monotone"
                dataKey="MATH_belowRate"
                name="Toán"
                stroke="#003B3A"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#003B3A" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="LIT_belowRate"
                name={litLabel}
                stroke="#00A19A"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#00A19A" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="ENG_belowRate"
                name="Tiếng Anh"
                stroke="#D97706"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#D97706" }}
                activeDot={{ r: 6 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: So sánh KPI Tiến bộ hoặc Tỷ lệ Dưới chuẩn theo Cơ sở / Khối */}
      <div className="xl:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">
              {barMetricMode === "PROGRESS"
                ? `So sánh KPI tỷ lệ HS tiến bộ (${waveMeta.shortLabel})`
                : "So sánh tỷ lệ HS dưới chuẩn theo đơn vị"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {barMetricMode === "PROGRESS"
                ? `Đường nét đứt thể hiện mục tiêu KPI tiến bộ (${kpiTarget}%)`
                : "Tỷ lệ (%) HS dưới chuẩn trên tổng số HS có điểm kỳ đang chọn"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Metric switcher */}
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setBarMetricMode("PROGRESS")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  barMetricMode === "PROGRESS"
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                KPI Tiến bộ
              </button>
              <button
                type="button"
                onClick={() => setBarMetricMode("BELOW")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  barMetricMode === "BELOW"
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                Dưới chuẩn
              </button>
            </div>

            {/* Dimension switcher */}
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCompareDimension("CAMPUS")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  compareDimension === "CAMPUS"
                    ? "bg-[#00A19A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                Theo cơ sở
              </button>
              <button
                type="button"
                onClick={() => setCompareDimension("GRADE")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  compareDimension === "GRADE"
                    ? "bg-[#00A19A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                Theo khối
              </button>
            </div>
          </div>
        </div>

        {comparisonData.length === 0 ? (
          <div className="h-[290px] flex items-center justify-center text-xs text-slate-500">
            Chưa có dữ liệu đối sánh trong phạm vi đang lọc.
          </div>
        ) : (
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 10, right: 16, left: -12, bottom: 5 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                />
                <YAxis
                  unit="%"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  domain={barMetricMode === "PROGRESS" ? [0, 100] : [0, "auto"]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    borderRadius: "12px",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  }}
                  formatter={(value: any, name: any) => [
                    value !== null && value !== undefined ? `${Number(value).toFixed(1)}%` : "—",
                    name,
                  ]}
                  labelFormatter={(label, payload) =>
                    payload?.[0]?.payload?.subLabel || label
                  }
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                {barMetricMode === "PROGRESS" && (
                  <ReferenceLine
                    y={kpiTarget}
                    stroke="#059669"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Mục tiêu ${kpiTarget}%`,
                      position: "insideTopRight",
                      fill: "#059669",
                      fontSize: 11,
                    }}
                  />
                )}
                <Bar
                  dataKey={barMetricMode === "PROGRESS" ? "MATH_progressRate" : "MATH_belowRate"}
                  name="Toán"
                  fill="#003B3A"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey={barMetricMode === "PROGRESS" ? "LIT_progressRate" : "LIT_belowRate"}
                  name={litLabel}
                  fill="#00A19A"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey={barMetricMode === "PROGRESS" ? "ENG_progressRate" : "ENG_belowRate"}
                  name="Tiếng Anh"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
