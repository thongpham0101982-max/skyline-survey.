"use client"

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from "recharts"
import { TrendingUp, TrendingDown, Minus, Calendar, Award, ClipboardCheck, CheckCircle2 } from "lucide-react"
import { formatDecimalVi } from "@/lib/department-quality/calculations"
import type { PortfolioCompetencySection } from "@/lib/teacher-portfolio/types"

interface ObservationAnalyticsPanelProps {
  observations: PortfolioCompetencySection["observations"]
  academicYearName: string
}

function StatusBadge({
  status,
  label,
}: {
  status: "PASS" | "SHORTFALL" | "NO_QUOTA" | "UPCOMING"
  label: string
}) {
  if (status === "PASS") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        <span>{label}</span>
      </span>
    )
  }
  if (status === "SHORTFALL") {
    return (
      <span className="inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        {label}
      </span>
    )
  }
  return (
    <span className="inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 text-slate-500 whitespace-nowrap">
      {label}
    </span>
  )
}

export function ObservationAnalyticsPanel({
  observations,
  academicYearName,
}: ObservationAnalyticsPanelProps) {
  const {
    plannedTaught,
    plannedTaughtUnit,
    plannedObserved,
    plannedObservedUnit,
    taughtApprovedCount,
    observedApprovedCount,
    monthsPassedTaught,
    monthsPassedObserved,
    elapsedMonthsCount,
    averageApprovedScore,
    growthDeltaScore,
    excellentCount,
    goodCount,
    monthlyStats,
    growthSeries,
    criteriaProfile,
  } = observations

  const hasGrowthData = growthSeries.length > 0
  const hasCriteriaData = criteriaProfile.some((c) => c.achievementPercent !== null)
  const hasEarlyRecentSplit = criteriaProfile.some(
    (c) => c.earlyAvgPercent !== null && c.recentAvgPercent !== null
  )

  const radarData = criteriaProfile.map((c) => ({
    code: c.code,
    shortName: c.shortName,
    overall: c.achievementPercent ?? 0,
    early: c.earlyAvgPercent ?? 0,
    recent: c.recentAvgPercent ?? 0,
    avgScore: c.avgScore,
    maxScore: c.maxScore,
  }))

  const totalPendingAllMonths = monthlyStats.reduce(
    (acc, m) => acc + m.taughtPending + m.observedPending,
    0
  )

  return (
    <div className="space-y-4 tabular-nums">
      {/* 1. Compact Executive Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Tiết dạy được dự (duyệt)</span>
            <ClipboardCheck className="w-4 h-4 text-[#00A19A]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">{taughtApprovedCount}</span>
            <span className="text-xs text-slate-500">tiết cả năm</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {plannedTaught && plannedTaughtUnit === "tháng"
              ? `Định mức ${plannedTaught}t/tháng • Đạt ${monthsPassedTaught}/${elapsedMonthsCount} tháng`
              : plannedTaught
                ? `Định mức ${plannedTaught} tiết/${plannedTaughtUnit || "năm"}`
                : "Chưa giao định mức dạy"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Tiết đi dự giờ (duyệt)</span>
            <Calendar className="w-4 h-4 text-[#00736E]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">{observedApprovedCount}</span>
            <span className="text-xs text-slate-500">tiết cả năm</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {plannedObserved && plannedObservedUnit === "tháng"
              ? `Định mức ${plannedObserved}t/tháng • Đạt ${monthsPassedObserved}/${elapsedMonthsCount} tháng`
              : plannedObserved
                ? `Định mức ${plannedObserved} tiết/${plannedObservedUnit || "năm"}`
                : "Chưa giao định mức đi dự"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Điểm TB phiếu dự giờ</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#003B3A]">
              {averageApprovedScore !== null ? formatDecimalVi(averageApprovedScore) : "—"}
            </span>
            <span className="text-xs text-slate-500">/ 20 điểm</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {growthSeries.length > 0
              ? `${excellentCount} Giỏi/Tốt • ${goodCount} Khá (${growthSeries.length} phiếu)`
              : "Chưa có phiếu chấm điểm"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Xu hướng phát triển</span>
            {growthDeltaScore !== null && growthDeltaScore > 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : growthDeltaScore !== null && growthDeltaScore < 0 ? (
              <TrendingDown className="w-4 h-4 text-rose-600" />
            ) : (
              <Minus className="w-4 h-4 text-slate-400" />
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold ${
                growthDeltaScore !== null && growthDeltaScore > 0
                  ? "text-emerald-700"
                  : growthDeltaScore !== null && growthDeltaScore < 0
                    ? "text-rose-600"
                    : "text-[#003B3A]"
              }`}
            >
              {growthDeltaScore !== null
                ? `${growthDeltaScore > 0 ? "+" : ""}${formatDecimalVi(growthDeltaScore)}`
                : "—"}
            </span>
            <span className="text-xs text-slate-500">điểm</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {growthSeries.length >= 2
              ? `Từ ${formatDecimalVi(growthSeries[0].totalScore)}đ → ${formatDecimalVi(
                  growthSeries[growthSeries.length - 1].totalScore
                )}đ`
              : "Cần từ 2 phiếu duyệt để so sánh"}
          </div>
        </div>
      </div>

      {/* 2. Biểu đồ Phát triển Năng lực Dự giờ theo thời gian */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">
              Biểu đồ phát triển năng lực dự giờ theo thời gian
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Diễn biến tổng điểm các phiếu dự giờ đã duyệt trong năm học {academicYearName} (thang 20 điểm; mốc chuẩn Khá ≥ 13đ, Giỏi ≥ 17đ).
            </p>
          </div>
          {hasGrowthData && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                Mốc Giỏi: 17đ
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                Mốc Khá: 13đ
              </span>
            </div>
          )}
        </div>

        {!hasGrowthData ? (
          <div className="h-52 rounded-xl bg-[#F8FAFC] border border-dashed border-[#E2E8F0] flex items-center justify-center text-xs text-slate-500">
            Chưa có phiếu dự giờ đã duyệt có điểm số để vẽ biểu đồ tiến trình phát triển.
          </div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growthSeries} margin={{ top: 12, right: 16, left: -16, bottom: 4 }}>
                <defs>
                  <linearGradient id="obsGrowthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00A19A" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#00A19A" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 20]}
                  ticks={[0, 5, 10, 13, 17, 20]}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={17} stroke="#059669" strokeDasharray="4 4" strokeWidth={1.2} />
                <ReferenceLine y={13} stroke="#D97706" strokeDasharray="4 4" strokeWidth={1.2} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null
                    const pt = payload[0].payload
                    return (
                      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-lg p-3 text-xs max-w-[270px] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#003B3A]">{pt.dateVi}</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                            {pt.totalScore}/20đ {pt.overallRating ? `• ${pt.overallRating}` : ""}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-800">{pt.topic}</div>
                        <div className="text-[11px] text-slate-500">
                          {pt.className} • {pt.subjectName} • Dự: {pt.observerName}
                        </div>
                        {(pt.std1PhuongTien !== null || pt.std3PhuongPhap !== null) && (
                          <div className="pt-1.5 border-t border-[#F1F5F9] grid grid-cols-2 gap-1 text-[10.5px] text-slate-600">
                            <span>Phương tiện: <strong>{pt.std1PhuongTien ?? "—"}/3</strong></span>
                            <span>Nội dung: <strong>{pt.std2NoiDung ?? "—"}/5</strong></span>
                            <span>Phương pháp: <strong>{pt.std3PhuongPhap ?? "—"}/9</strong></span>
                            <span>Kết quả: <strong>{pt.std4KetQua ?? "—"}/3</strong></span>
                          </div>
                        )}
                      </div>
                    )
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="totalScore"
                  name="Tổng điểm phiếu dự giờ"
                  stroke="#003B3A"
                  strokeWidth={2.5}
                  fill="url(#obsGrowthFill)"
                  dot={{ r: 4.5, fill: "#00A19A", stroke: "#003B3A", strokeWidth: 1.5 }}
                  activeDot={{ r: 6.5, fill: "#003B3A", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 3. Biểu đồ Radar 11 Tiêu chí (% Đạt chuẩn) + Phân tích chi tiết từng tiêu chí */}
      {hasCriteriaData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#003B3A]">
                Biểu đồ năng lực 11 tiêu chí (% đạt chuẩn)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Chuẩn hóa theo điểm tối đa từng tiêu chí (0–100%){hasEarlyRecentSplit ? " • So sánh nửa đầu vs nửa sau" : ""}.
              </p>
            </div>
            <div className="h-72 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                  <PolarGrid stroke="#E2E8F0" />
                  <PolarAngleAxis
                    dataKey="code"
                    tick={{ fontSize: 10.5, fill: "#334155", fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={{ fontSize: 9, fill: "#94A3B8" }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  {hasEarlyRecentSplit ? (
                    <>
                      <Radar
                        name="Giai đoạn đầu"
                        dataKey="early"
                        stroke="#94A3B8"
                        fill="#94A3B8"
                        fillOpacity={0.18}
                        strokeDasharray="4 3"
                        strokeWidth={1.8}
                      />
                      <Radar
                        name="Giai đoạn gần nhất"
                        dataKey="recent"
                        stroke="#003B3A"
                        fill="#00A19A"
                        fillOpacity={0.34}
                        strokeWidth={2.2}
                      />
                    </>
                  ) : (
                    <Radar
                      name="Mức đạt chuẩn (%)"
                      dataKey="overall"
                      stroke="#003B3A"
                      fill="#00A19A"
                      fillOpacity={0.34}
                      strokeWidth={2.2}
                    />
                  )}
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val}%`, name]}
                    labelFormatter={(label: any) => {
                      const found = radarData.find((r) => r.code === label)
                      return found ? `${found.code}: ${found.shortName} (TB ${found.avgScore ?? "—"}/${found.maxScore}đ)` : label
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
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#003B3A]">
                Chi tiết 11 tiêu chí đánh giá dự giờ (4 Tiêu chuẩn)
              </h3>
              <span className="text-[11px] text-slate-500">Điểm TB / Tối đa</span>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {criteriaProfile.map((c) => {
                const pct = c.achievementPercent ?? 0
                const barColor =
                  pct >= 90 ? "bg-emerald-600" : pct >= 75 ? "bg-[#00A19A]" : pct >= 60 ? "bg-amber-500" : "bg-rose-500"
                return (
                  <div key={c.index} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <div className="min-w-0 truncate text-slate-800">
                        <span className="font-bold text-[#003B3A] mr-1.5">{c.code}</span>
                        <span>{c.shortName}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.deltaPercent !== null && Math.abs(c.deltaPercent) >= 0.5 && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                              c.deltaPercent > 0
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {c.deltaPercent > 0 ? `+${c.deltaPercent}%` : `${c.deltaPercent}%`}
                          </span>
                        )}
                        <span className="font-bold text-slate-900">
                          {c.avgScore !== null ? `${formatDecimalVi(c.avgScore)}/${c.maxScore}` : "—"}
                        </span>
                        <span className="w-11 text-right text-[11px] font-semibold text-[#00736E]">
                          {c.achievementPercent !== null ? `${c.achievementPercent}%` : "—"}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${barColor}`} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* 4. Bảng thống kê Dự giờ & Chỉ tiêu theo từng tháng */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
              Bảng thống kê dự giờ & chỉ tiêu theo từng tháng — Năm học {academicYearName}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Theo dõi chi tiết tiết dạy được dự, tiết đi dự giờ đồng nghiệp, tiến độ chỉ tiêu và điểm trung bình từng tháng.
            </p>
          </div>
          {totalPendingAllMonths > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
              {totalPendingAllMonths} phiếu chờ duyệt
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Tháng</th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                  Tiết dạy được dự (Duyệt/Chỉ tiêu)
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                  Đạt chỉ tiêu dạy
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                  Tiết đi dự giờ (Duyệt/Chỉ tiêu)
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                  Đạt chỉ tiêu đi dự
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                  Chờ duyệt
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap text-right">
                  Điểm TB phiếu
                </th>
                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Xếp loại trong tháng
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
              {monthlyStats.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 px-3 text-center text-slate-500">
                    Chưa có dữ liệu tháng cho năm học này.
                  </td>
                </tr>
              ) : (
                <>
                  {monthlyStats.map((m) => {
                    const pendingCount = m.taughtPending + m.observedPending
                    return (
                      <tr key={m.monthKey} className="hover:bg-[#F8FAFC] align-middle">
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {m.monthLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[#003B3A]">
                          {m.taughtApproved}
                          {m.taughtQuota !== null ? ` / ${m.taughtQuota}` : ""}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={m.taughtStatus} label={m.taughtStatusLabel} />
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[#003B3A]">
                          {m.observedApproved}
                          {m.observedQuota !== null ? ` / ${m.observedQuota}` : ""}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={m.observedStatus} label={m.observedStatusLabel} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {pendingCount > 0 ? (
                            <span className="font-semibold text-amber-700">{pendingCount}</span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#003B3A]">
                          {m.averageScore !== null ? `${formatDecimalVi(m.averageScore)}đ` : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{m.ratingsSummary}</td>
                      </tr>
                    )
                  })}
                  {/* Summary Footer Row */}
                  <tr className="bg-[#F0FDFA] font-bold text-[#003B3A] border-t-2 border-[#003B3A]/20">
                    <td className="py-3 px-3">Tổng cả năm ({monthlyStats.length} tháng)</td>
                    <td className="py-3 px-3 text-right">{taughtApprovedCount} tiết</td>
                    <td className="py-3 px-3 text-[11px]">
                      {plannedTaught && plannedTaughtUnit === "tháng"
                        ? `Đạt ${monthsPassedTaught}/${elapsedMonthsCount} tháng`
                        : "—"}
                    </td>
                    <td className="py-3 px-3 text-right">{observedApprovedCount} tiết</td>
                    <td className="py-3 px-3 text-[11px]">
                      {plannedObserved && plannedObservedUnit === "tháng"
                        ? `Đạt ${monthsPassedObserved}/${elapsedMonthsCount} tháng`
                        : "—"}
                    </td>
                    <td className="py-3 px-3 text-right">{totalPendingAllMonths}</td>
                    <td className="py-3 px-3 text-right">
                      {averageApprovedScore !== null ? `${formatDecimalVi(averageApprovedScore)}đ` : "—"}
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      {growthSeries.length > 0 ? `${growthSeries.length} phiếu duyệt` : "—"}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
