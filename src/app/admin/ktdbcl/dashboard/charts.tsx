"use client"

import { useState } from "react"
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { Building2, Trophy, Layers } from "lucide-react"
import type {
  AwardTierStatRow,
  CampusStatRow,
  ScopeKey,
  ScopeStatRow,
} from "@/lib/ktdbcl/exam-dashboard-engine"

export const TIER_COLORS: Record<string, string> = {
  NHAT: "#F59E0B", // Gold / Amber
  NHI: "#00A19A", // Sky-Line Teal
  BA: "#10B981", // Emerald
  KHUYEN_KHICH: "#0EA5E9", // Sky Blue
  KHAC: "#003B3A", // Sky-Line Deep Pine
  CHUA_PHAN_LOAI: "#F43F5E", // Rose
}

const OTHER_PALETTE = [
  "#00A19A",
  "#0EA5E9",
  "#F59E0B",
  "#10B981",
  "#F97316",
  "#00736E",
  "#14B8A6",
  "#64748B",
]

function getOtherLabelColor(label: string, idx: number): string {
  const norm = label.toLowerCase()
  if (norm.includes("vàng") || norm.includes("vang")) return "#F59E0B"
  if (norm.includes("bạc") || norm.includes("bac")) return "#64748B"
  if (norm.includes("đồng") || norm.includes("dong")) return "#D97706"
  if (norm.includes("kim cương") || norm.includes("kim cuong")) return "#0EA5E9"
  return OTHER_PALETTE[idx % OTHER_PALETTE.length]
}

interface CampusComparisonChartProps {
  campusStats: CampusStatRow[]
  selectedCampusId: string
  canSwitchCampus: boolean
  onSelectCampus: (campusId: string) => void
  onResetCampus: () => void
}

export function CampusComparisonChart({
  campusStats,
  selectedCampusId,
  canSwitchCampus,
  onSelectCampus,
  onResetCampus,
}: CampusComparisonChartProps) {
  const [chartMode, setChartMode] = useState<"OVERVIEW" | "TIERS">("OVERVIEW")

  const chartData = campusStats.map((cp) => ({
    campusId: cp.campusId,
    shortName: cp.campusName.replace(/^Cơ sở\s+/i, "CS ").replace(/^Sky-Line\s+/i, ""),
    fullName: cp.campusName,
    awardCount: cp.awardCount,
    studentCount: cp.studentCount,
    examsWithAwardsCount: cp.examsWithAwardsCount,
    NHAT: cp.tierCounts.NHAT,
    NHI: cp.tierCounts.NHI,
    BA: cp.tierCounts.BA,
    KHUYEN_KHICH: cp.tierCounts.KHUYEN_KHICH,
    KHAC: cp.tierCounts.KHAC,
    CHUA_PHAN_LOAI: cp.tierCounts.CHUA_PHAN_LOAI,
  }))

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-[#008B85]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">
              Biểu đồ thành tích theo Cơ sở
            </h3>
            <p className="text-[11px] text-slate-500">
              {canSwitchCampus
                ? "Bấm vào cột hoặc thẻ cơ sở để lọc nhanh toàn bộ dashboard"
                : "Thống kê thành tích trong phạm vi cơ sở được cấp quyền"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 bg-[#F8FAFC] p-0.5 rounded-xl border border-[#E2E8F0] text-[11px]">
            <button
              type="button"
              onClick={() => setChartMode("OVERVIEW")}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                chartMode === "OVERVIEW"
                  ? "bg-[#003B3A] text-white"
                  : "text-slate-600 hover:text-[#003B3A]"
              }`}
            >
              Giải &amp; Học sinh
            </button>
            <button
              type="button"
              onClick={() => setChartMode("TIERS")}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                chartMode === "TIERS"
                  ? "bg-[#003B3A] text-white"
                  : "text-slate-600 hover:text-[#003B3A]"
              }`}
            >
              Cơ cấu hạng giải
            </button>
          </div>

          {canSwitchCampus && selectedCampusId !== "ALL" && (
            <button
              type="button"
              onClick={onResetCampus}
              className="text-xs font-semibold text-[#008B85] hover:underline cursor-pointer"
            >
              Xem toàn hệ thống
            </button>
          )}
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          Chưa có dữ liệu cơ sở trong phạm vi lọc.
        </div>
      ) : (
        <>
          <div className="w-full h-[290px] tabular-nums">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 22, right: 16, left: 0, bottom: 8 }}
                barCategoryGap="22%"
                onClick={(state: any) => {
                  if (!canSwitchCampus) return
                  const clickedId = state?.activePayload?.[0]?.payload?.campusId
                  if (clickedId) onSelectCampus(clickedId)
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fill: "#334155", fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#64748B", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F0FDFA", opacity: 0.7 }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    borderRadius: "12px",
                    fontSize: "12px",
                    boxShadow: "0 8px 24px rgba(0, 59, 58, 0.08)",
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName || ""
                  }
                />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                  iconType="circle"
                />

                {chartMode === "OVERVIEW" ? (
                  <>
                    <Bar
                      dataKey="awardCount"
                      name="Số giải"
                      fill="#059669"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={38}
                      className={canSwitchCampus ? "cursor-pointer" : ""}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.campusId}
                          fill={
                            selectedCampusId === "ALL" || selectedCampusId === entry.campusId
                              ? "#059669"
                              : "#A7F3D0"
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="awardCount"
                        position="top"
                        style={{ fill: "#065F46", fontSize: 11, fontWeight: 700 }}
                      />
                    </Bar>
                    <Bar
                      dataKey="studentCount"
                      name="Học sinh đạt giải"
                      fill="#00A19A"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={38}
                      className={canSwitchCampus ? "cursor-pointer" : ""}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.campusId}
                          fill={
                            selectedCampusId === "ALL" || selectedCampusId === entry.campusId
                              ? "#00A19A"
                              : "#99F6E4"
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="studentCount"
                        position="top"
                        style={{ fill: "#00736E", fontSize: 11, fontWeight: 700 }}
                      />
                    </Bar>
                    <Bar
                      dataKey="examsWithAwardsCount"
                      name="Kỳ thi có giải"
                      fill="#F59E0B"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={38}
                      className={canSwitchCampus ? "cursor-pointer" : ""}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.campusId}
                          fill={
                            selectedCampusId === "ALL" || selectedCampusId === entry.campusId
                              ? "#F59E0B"
                              : "#FDE68A"
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="examsWithAwardsCount"
                        position="top"
                        style={{ fill: "#B45309", fontSize: 11, fontWeight: 700 }}
                      />
                    </Bar>
                  </>
                ) : (
                  <>
                    <Bar
                      dataKey="NHAT"
                      name="Giải Nhất"
                      stackId="tiers"
                      fill={TIER_COLORS.NHAT}
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="NHI"
                      name="Giải Nhì"
                      stackId="tiers"
                      fill={TIER_COLORS.NHI}
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="BA"
                      name="Giải Ba"
                      stackId="tiers"
                      fill={TIER_COLORS.BA}
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="KHUYEN_KHICH"
                      name="Khuyến khích"
                      stackId="tiers"
                      fill={TIER_COLORS.KHUYEN_KHICH}
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="KHAC"
                      name="Khác"
                      stackId="tiers"
                      fill={TIER_COLORS.KHAC}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Clickable campus quick-filter pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F1F5F9] tabular-nums">
            {campusStats.map((cp) => {
              const isSelected = selectedCampusId === cp.campusId
              return (
                <button
                  key={cp.campusId}
                  type="button"
                  disabled={!canSwitchCampus}
                  onClick={() => onSelectCampus(cp.campusId)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-medium transition-all ${
                    canSwitchCampus ? "cursor-pointer" : "cursor-default"
                  } ${
                    isSelected
                      ? "bg-[#003B3A] border-[#003B3A] text-white shadow-2xs"
                      : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-700 hover:border-[#00A19A] hover:bg-[#F0FDFA]"
                  }`}
                >
                  <span className="font-semibold">{cp.campusName}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold ${
                      isSelected
                        ? "bg-white/15 text-[#5EEAD4]"
                        : "bg-emerald-50 text-[#059669]"
                    }`}
                  >
                    {cp.awardCount} giải
                  </span>
                  <span
                    className={`text-[10px] ${
                      isSelected ? "text-teal-100" : "text-slate-500"
                    }`}
                  >
                    {cp.studentCount} HS
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

interface ScopeHorizontalBarChartProps {
  scopeBars: ScopeStatRow[]
  selectedScope: string
  onToggleScope: (scopeKey: ScopeKey) => void
  onResetScope: () => void
  explanation?: string
}

export function ScopeHorizontalBarChart({
  scopeBars,
  selectedScope,
  onToggleScope,
  onResetScope,
  explanation,
}: ScopeHorizontalBarChartProps) {
  const chartData = scopeBars.map((row) => ({
    key: row.key,
    label: row.label,
    examCount: row.examCount,
    studentCount: row.studentCount,
    awardCount: row.awardCount,
  }))

  const chartHeight = Math.max(250, chartData.length * 64)

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5 text-[#D97706]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">Thống kê theo cấp thi</h3>
            <p className="text-[11px] text-slate-500">
              Bấm vào thanh biểu đồ hoặc nút cấp thi để lọc nhanh
            </p>
          </div>
        </div>
        {selectedScope !== "ALL" && (
          <button
            type="button"
            onClick={onResetScope}
            className="text-xs font-semibold text-[#008B85] hover:underline cursor-pointer"
          >
            Xem tất cả cấp
          </button>
        )}
      </div>

      <div className="w-full tabular-nums" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 36, left: 10, bottom: 4 }}
            barCategoryGap="20%"
            onClick={(state: any) => {
              const clickedKey = state?.activePayload?.[0]?.payload?.key
              if (clickedKey) onToggleScope(clickedKey)
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: "#64748B", fontSize: 11 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={92}
              tick={{ fill: "#1E293B", fontSize: 12, fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#F0FDFA", opacity: 0.7 }}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#E2E8F0",
                borderRadius: "12px",
                fontSize: "12px",
                boxShadow: "0 8px 24px rgba(0, 59, 58, 0.08)",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }} iconType="circle" />
            <Bar
              dataKey="examCount"
              name="Số kỳ thi"
              fill="#F59E0B"
              radius={[0, 5, 5, 0]}
              barSize={12}
              className="cursor-pointer"
            >
              <LabelList
                dataKey="examCount"
                position="right"
                style={{ fill: "#B45309", fontSize: 10, fontWeight: 700 }}
              />
            </Bar>
            <Bar
              dataKey="studentCount"
              name="HS đạt giải"
              fill="#00A19A"
              radius={[0, 5, 5, 0]}
              barSize={12}
              className="cursor-pointer"
            >
              <LabelList
                dataKey="studentCount"
                position="right"
                style={{ fill: "#00736E", fontSize: 10, fontWeight: 700 }}
              />
            </Bar>
            <Bar
              dataKey="awardCount"
              name="Số giải"
              fill="#059669"
              radius={[0, 5, 5, 0]}
              barSize={12}
              className="cursor-pointer"
            >
              <LabelList
                dataKey="awardCount"
                position="right"
                style={{ fill: "#065F46", fontSize: 10, fontWeight: 700 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Clickable scope pills */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F1F5F9] tabular-nums">
        {scopeBars.map((row) => {
          const isSelected = selectedScope === row.key
          return (
            <button
              key={row.key}
              type="button"
              onClick={() => onToggleScope(row.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                isSelected
                  ? "bg-[#003B3A] border-[#003B3A] text-white"
                  : "bg-[#F8FAFC] border-[#E2E8F0] text-slate-700 hover:border-[#00A19A] hover:bg-[#F0FDFA]"
              }`}
            >
              <span>{row.label}</span>
              <span className={isSelected ? "text-[#5EEAD4]" : "text-[#059669]"}>
                {row.awardCount} giải
              </span>
            </button>
          )
        })}
      </div>

      {explanation && (
        <p className="text-[11px] text-slate-400 leading-relaxed">{explanation}</p>
      )}
    </div>
  )
}

interface AwardStructurePieChartProps {
  awardTiers: AwardTierStatRow[]
  totalAwards: number
  totalExams: number
}

export function AwardStructurePieChart({
  awardTiers,
  totalAwards,
  totalExams,
}: AwardStructurePieChartProps) {
  const safeTotal = Math.max(1, totalAwards)
  const pieData = awardTiers
    .filter((t) => t.count > 0)
    .map((t) => ({
      key: t.key,
      name: t.label,
      value: t.count,
      pct: Math.round((t.count / safeTotal) * 100),
      color: TIER_COLORS[t.key] || "#64748B",
    }))

  const otherTier = awardTiers.find((t) => t.key === "KHAC")
  const maxOther = otherTier?.originalBreakdown?.[0]?.count || 1

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9]">
        <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
          <Trophy className="w-3.5 h-3.5 text-[#059669]" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#003B3A]">Cơ cấu giải thưởng</h3>
          <p className="text-[11px] text-slate-500">
            Biểu đồ Donut tỷ trọng hạng giải (giữ nguyên tên giải gốc với nhóm Khác)
          </p>
        </div>
      </div>

      {totalAwards === 0 ? (
        <div className="py-12 text-center text-slate-400 text-xs">
          <Trophy className="w-8 h-8 mx-auto mb-2 text-slate-300" />
          <p className="font-semibold text-slate-600">Chưa có giải thưởng chính thức</p>
          <p className="mt-0.5">
            {totalExams > 0
              ? `Hiện có ${totalExams} kỳ thi trong phạm vi lọc nhưng chưa ghi nhận giải.`
              : "Không có kỳ thi nào trong phạm vi bộ lọc hiện tại."}
          </p>
        </div>
      ) : (
        <div className="space-y-4 tabular-nums flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
            {/* Recharts Donut */}
            <div className="sm:col-span-5 relative h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={82}
                    paddingAngle={2}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any, name: any) => [
                      `${Number(value).toLocaleString("vi-VN")} giải (${Math.round(
                        (Number(value) / safeTotal) * 100
                      )}%)`,
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "12px",
                      fontSize: "12px",
                      boxShadow: "0 8px 24px rgba(0, 59, 58, 0.08)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold text-[#003B3A] leading-none">
                  {totalAwards.toLocaleString("vi-VN")}
                </span>
                <span className="text-[11px] font-medium text-slate-500 mt-1">
                  tổng giải
                </span>
              </div>
            </div>

            {/* Colorful legend with progress bars */}
            <div className="sm:col-span-7 space-y-2">
              {awardTiers.map((tier) => {
                const pct = Math.round((tier.count / safeTotal) * 100)
                const color = TIER_COLORS[tier.key] || "#64748B"
                return (
                  <div key={tier.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span>{tier.label}</span>
                      </span>
                      <span className="text-slate-600">
                        <strong className="text-[#003B3A]">{tier.count}</strong> giải{" "}
                        <span className="text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${tier.count > 0 ? Math.max(3, pct) : 0}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Colorful breakdown of original labels in "Khác" */}
          {otherTier && otherTier.originalBreakdown.length > 0 && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#003B3A]">
                  Chi tiết tên giải gốc trong nhóm Khác
                </span>
                <span className="text-slate-500 font-semibold">{otherTier.count} giải</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                {otherTier.originalBreakdown.map((item, idx) => {
                  const w = Math.max(6, Math.round((item.count / maxOther) * 100))
                  const barColor = getOtherLabelColor(item.label, idx)
                  return (
                    <div key={`${item.code}-${item.label}`} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 truncate pr-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: barColor }}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <strong className="text-[#003B3A] shrink-0">{item.count}</strong>
                      </div>
                      <div className="h-2 w-full bg-slate-200/70 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${w}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="pt-2 border-t border-[#F1F5F9] text-[11px] text-slate-400">
        Các hạng như Vàng, Bạc, Đồng, Top 10... được giữ nguyên tên gốc trong nhóm Khác và chỉ quy đổi khi có bảng ánh xạ nghiệp vụ được xác nhận.
      </p>
    </div>
  )
}
