"use client"

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts"
import { formatPercentVi } from "@/lib/department-quality/calculations"
import { formatNpsSigned } from "@/lib/teacher-portfolio/calculations"
import type { TeacherPortfolioDetailResponse } from "@/lib/teacher-portfolio/types"

const BUCKET_COLORS: Record<string, string> = {
  EXACT_0: "#E11D48",
  GT0_LT2: "#E11D48",
  GE2_LT4: "#F43F5E",
  GE4_LT5: "#D97706",
  GE5_LT7: "#64748B",
  GE7_LT8: "#00A19A",
  GE8_LT10: "#00736E",
  EXACT_10: "#059669",
}

export function PortfolioChartsSection({
  data,
  onNavigateTab,
}: {
  data: TeacherPortfolioDetailResponse
  onNavigateTab?: (tab: "tasks" | "quality" | "competency" | "nps") => void
}) {
  const { tasks, quality, competency, nps } = data

  // 1. Task Donut Data
  const taskChartData = [
    { name: "Hoàn thành", value: tasks.completedCount, color: "#059669" },
    { name: "Đang thực hiện", value: tasks.inProgressCount, color: "#00A19A" },
    { name: "Chờ duyệt", value: tasks.pendingReviewCount, color: "#D97706" },
    { name: "Chưa bắt đầu", value: tasks.notStartedCount, color: "#94A3B8" },
  ].filter((d) => d.value > 0)

  // 2. Score Distribution Bar Data (aggregated across teacher's class-subject rows)
  const bucketTotals = new Map<string, { bucketId: string; shortLabel: string; count: number }>()
  for (const row of quality.rows) {
    for (const b of row.scoreDistribution) {
      const prev = bucketTotals.get(b.bucketId)
      if (prev) prev.count += b.count
      else bucketTotals.set(b.bucketId, { bucketId: b.bucketId, shortLabel: b.shortLabel, count: b.count })
    }
  }
  const scoreBarData = Array.from(bucketTotals.values())
  const hasScoreData = scoreBarData.some((b) => b.count > 0)

  // 3. 11-Criteria Observation Radar Data (normalized 0..100% by official max score)
  const criteriaProfile = competency.observations.criteriaProfile || []
  const radarData = criteriaProfile.map((c) => ({
    criterion: c.code,
    shortName: c.shortName,
    percent: c.achievementPercent ?? 0,
    avgScore: c.avgScore,
    maxScore: c.maxScore,
    hasVal: c.achievementPercent !== null,
  }))
  const hasRadarData = radarData.some((d) => d.hasVal)
  const approvedEvalCount = competency.observations.growthSeries?.length || 0

  // 4. NPS Distribution percentages
  const npsTotal = nps.overallResponses
  const pPct = npsTotal > 0 ? Math.round((nps.overallPromoters / npsTotal) * 100) : 0
  const mPct = npsTotal > 0 ? Math.round((nps.overallPassives / npsTotal) * 100) : 0
  const dPct = npsTotal > 0 ? Math.max(0, 100 - pPct - mPct) : 0

  // Progress breakdown bar
  const pairedTotal = quality.totalPaired
  const incPct = pairedTotal > 0 ? (quality.totalImproved / pairedTotal) * 100 : 0
  const eqPct = pairedTotal > 0 ? (quality.totalUnchanged / pairedTotal) * 100 : 0
  const decPct = pairedTotal > 0 ? (quality.totalDeclined / pairedTotal) * 100 : 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 tabular-nums">
      {/* CHART 1: Cơ cấu tiến độ công việc */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">Biểu đồ tiến độ công việc</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Phân bổ {tasks.totalValid} nhiệm vụ hợp lệ • {tasks.appliedPeriodLabel}
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab("tasks")}
              className="text-[11px] font-semibold text-[#00736E] hover:underline"
            >
              Chi tiết →
            </button>
          )}
        </div>

        {tasks.totalValid === 0 ? (
          <div className="h-44 rounded-xl bg-[#F8FAFC] border border-dashed border-[#E2E8F0] flex items-center justify-center text-xs text-slate-500">
            Chưa có nhiệm vụ được giao trong kỳ đang xem.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
            <div className="h-44 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={taskChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={70}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {taskChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val} việc`, name]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "11px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-lg font-bold text-[#003B3A]">
                  {tasks.completionRate !== null ? `${tasks.completionRate}%` : "0%"}
                </span>
                <span className="text-[10px] text-slate-500">Hoàn thành</span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { label: "Hoàn thành", count: tasks.completedCount, dot: "bg-emerald-600" },
                { label: "Đang thực hiện", count: tasks.inProgressCount, dot: "bg-[#00A19A]" },
                { label: "Chờ duyệt", count: tasks.pendingReviewCount, dot: "bg-amber-600" },
                { label: "Chưa bắt đầu", count: tasks.notStartedCount, dot: "bg-slate-400" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-700">
                    <span className={`w-2.5 h-2.5 rounded-full ${row.dot}`} />
                    <span>{row.label}</span>
                  </div>
                  <span className="font-bold text-slate-900">{row.count}</span>
                </div>
              ))}
              {tasks.overdueCount > 0 && (
                <div className="pt-1.5 mt-1 border-t border-[#F1F5F9] flex items-center justify-between text-rose-700 font-semibold">
                  <span>Đang quá hạn</span>
                  <span>{tasks.overdueCount} việc</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* CHART 2: Phổ điểm kiểm tra & Tiến bộ học sinh */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
              Phổ điểm học sinh ({quality.selectedPeriod}) & Tỷ lệ tiến bộ
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {quality.totalValidRecords} lượt có điểm • Tiến bộ:{" "}
              <strong className="text-emerald-700">{quality.overallImprovedDisplay}</strong>
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab("quality")}
              className="text-[11px] font-semibold text-[#00736E] hover:underline"
            >
              Chi tiết →
            </button>
          )}
        </div>

        {!hasScoreData ? (
          <div className="h-44 rounded-xl bg-[#F8FAFC] border border-dashed border-[#E2E8F0] flex items-center justify-center text-xs text-slate-500">
            Chưa có dữ liệu điểm kiểm tra định kỳ trong kỳ đang chọn.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-36">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreBarData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="shortLabel" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: any) => [`${val} ${quality.unitLabel}`, "Số lượng"]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "11px",
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={28}>
                    {scoreBarData.map((entry) => (
                      <Cell key={entry.bucketId} fill={BUCKET_COLORS[entry.bucketId] || "#00A19A"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {pairedTotal > 0 && (
              <div className="space-y-1">
                <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-100">
                  <div style={{ width: `${incPct}%` }} className="bg-emerald-600" title={`Tăng: ${quality.totalImproved}`} />
                  <div style={{ width: `${eqPct}%` }} className="bg-slate-400" title={`Bằng: ${quality.totalUnchanged}`} />
                  <div style={{ width: `${decPct}%` }} className="bg-rose-500" title={`Giảm: ${quality.totalDeclined}`} />
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                  <span className="text-emerald-700 font-semibold">
                    Tăng: {quality.totalImproved} ({formatPercentVi(incPct)})
                  </span>
                  <span>Bằng: {quality.totalUnchanged}</span>
                  <span className="text-rose-600 font-semibold">Giảm: {quality.totalDeclined}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CHART 3: Biểu đồ Radar 11 Tiêu chí Dự giờ */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
              Hồ sơ điểm 11 tiêu chí dự giờ đã duyệt
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Chuẩn hóa % đạt chuẩn từ {approvedEvalCount} phiếu dự giờ đã duyệt
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab("competency")}
              className="text-[11px] font-semibold text-[#00736E] hover:underline"
            >
              Xem phiếu →
            </button>
          )}
        </div>

        {!hasRadarData ? (
          <div className="h-44 rounded-xl bg-[#F8FAFC] border border-dashed border-[#E2E8F0] flex flex-col items-center justify-center text-center px-4 gap-1">
            <span className="text-xs font-medium text-slate-600">
              Chưa có phiếu dự giờ 11 tiêu chí đã duyệt trong năm học này
            </span>
            <span className="text-[11px] text-slate-400">
              Biểu đồ Radar sẽ tự động hiển thị ngay khi có phiếu dự giờ được phê duyệt.
            </span>
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                <PolarGrid stroke="#E2E8F0" />
                <PolarAngleAxis dataKey="criterion" tick={{ fontSize: 10, fill: "#475569", fontWeight: 600 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#94A3B8" }} tickFormatter={(v) => `${v}%`} />
                <Radar
                  name="Mức đạt chuẩn (%)"
                  dataKey="percent"
                  stroke="#003B3A"
                  fill="#00A19A"
                  fillOpacity={0.35}
                  strokeWidth={2}
                />
                <Tooltip
                  formatter={(val: any) => [`${val}%`, "Mức đạt"]}
                  labelFormatter={(label: any) => {
                    const f = radarData.find((r) => r.criterion === label)
                    return f ? `${f.criterion}: ${f.shortName} (${f.avgScore ?? "—"}/${f.maxScore}đ)` : label
                  }}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "11px",
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* CHART 4: Tín nhiệm PHHS (NPS) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
              Chỉ số tín nhiệm PHHS (NPS)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tổng hợp các đợt khảo sát đã công bố • {nps.overallResponses} phản hồi
            </p>
          </div>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab("nps")}
              className="text-[11px] font-semibold text-[#00736E] hover:underline"
            >
              Xem đợt KS →
            </button>
          )}
        </div>

        {npsTotal === 0 ? (
          <div className="h-44 rounded-xl bg-[#F8FAFC] border border-dashed border-[#E2E8F0] flex flex-col items-center justify-center text-center px-4 gap-1">
            <span className="text-xs font-medium text-slate-600">
              Chưa có phản hồi NPS được công bố trong năm học này
            </span>
            <span className="text-[11px] text-slate-400">
              NPS = % Ủng hộ (9–10) − % Không hài lòng (0–6) trên tổng phản hồi hợp lệ.
            </span>
          </div>
        ) : (
          <div className="space-y-4 my-auto">
            <div className="flex items-center justify-between bg-[#F8FAFC] rounded-xl p-3.5 border border-[#E2E8F0]">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Điểm NPS tổng hợp</div>
                <div
                  className={`text-3xl font-bold mt-0.5 ${
                    (nps.overallNps ?? 0) >= 50
                      ? "text-emerald-700"
                      : (nps.overallNps ?? 0) >= 0
                        ? "text-[#00736E]"
                        : "text-rose-600"
                  }`}
                >
                  {formatNpsSigned(nps.overallNps)}
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600 space-y-0.5">
                <div>Ủng hộ (9–10): <strong className="text-emerald-700">{nps.overallPromoters} ({pPct}%)</strong></div>
                <div>Trung lập (7–8): <strong className="text-amber-700">{nps.overallPassives} ({mPct}%)</strong></div>
                <div>Không hài lòng (0–6): <strong className="text-rose-600">{nps.overallDetractors} ({dPct}%)</strong></div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-3.5 rounded-full overflow-hidden flex bg-slate-100">
                <div style={{ width: `${pPct}%` }} className="bg-emerald-600 transition-all" />
                <div style={{ width: `${mPct}%` }} className="bg-amber-500 transition-all" />
                <div style={{ width: `${dPct}%` }} className="bg-rose-500 transition-all" />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                <span>9–10 Ủng hộ ({pPct}%)</span>
                <span>7–8 Trung lập ({mPct}%)</span>
                <span>0–6 Không hài lòng ({dPct}%)</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
