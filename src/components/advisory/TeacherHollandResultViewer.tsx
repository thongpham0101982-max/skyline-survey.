"use client"

import React, { useMemo, useState } from "react"
import {
  X,
  ExternalLink,
  BookOpen,
  GraduationCap,
  CheckCircle2,
  Sparkles,
  Info,
  Award,
  Briefcase,
  Search
} from "lucide-react"
import type { RiasecCode } from "@/lib/advisory/holland-skl-psych"
import {
  ALL_ILO_199_OCCUPATIONS,
  HOLLAND_COUNSELING_NOTE,
  RIASEC_HANDBOOK_GROUPS,
  computeRiasecRankingAndTies,
  type CareerOccupationItem
} from "@/lib/advisory/career-handbook-catalog"

export interface TeacherHollandResultData {
  studentName: string
  studentCode?: string
  className?: string
  surveyBatch?: string
  submittedAt?: string | null
  status?: "COMPLETED" | "DRAFT" | "NOT_STARTED" | string
  hollandCode?: string | null
  scores?: Partial<Record<RiasecCode, number>> | null
  maxScorePerGroup?: number
  combinedInterpretation?: string | null
  studentReflection?: string | null
}

interface TeacherHollandResultViewerProps {
  data: TeacherHollandResultData
  onClose?: () => void
  compactHeader?: boolean
}

// Clockwise wheel order matching the EPI RIASEC Career Wheel: E (top-left), C (top-right), R (right), I (bottom-right), A (bottom-left), S (left)
const WHEEL_SLICES: Array<{ code: RiasecCode; startAngle: number; endAngle: number }> = [
  { code: "E", startAngle: -150, endAngle: -90 },
  { code: "C", startAngle: -90, endAngle: -30 },
  { code: "R", startAngle: -30, endAngle: 30 },
  { code: "I", startAngle: 30, endAngle: 90 },
  { code: "A", startAngle: 90, endAngle: 150 },
  { code: "S", startAngle: 150, endAngle: 210 }
]

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  }
}

function describeRingSlice(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
) {
  const p1 = polarToCartesian(cx, cy, rOuter, startAngle)
  const p2 = polarToCartesian(cx, cy, rOuter, endAngle)
  const p3 = polarToCartesian(cx, cy, rInner, endAngle)
  const p4 = polarToCartesian(cx, cy, rInner, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z"
  ].join(" ")
}

export default function TeacherHollandResultViewer({
  data,
  onClose,
  compactHeader = false
}: TeacherHollandResultViewerProps) {
  const maxScore = data.maxScorePerGroup || 18
  const analysis = useMemo(
    () => computeRiasecRankingAndTies(data.scores, data.hollandCode, maxScore),
    [data.scores, data.hollandCode, maxScore]
  )

  const defaultSelectedCode: RiasecCode = analysis.ranked[0]?.code || "R"
  const [selectedGroupCode, setSelectedGroupCode] = useState<RiasecCode>(defaultSelectedCode)
  const [selectedOccupation, setSelectedOccupation] = useState<CareerOccupationItem | null>(null)
  const [careerSearch, setCareerSearch] = useState("")
  const [searchAll199, setSearchAll199] = useState(false)

  const rankByCode = useMemo(() => {
    const map = new Map<RiasecCode, (typeof analysis.ranked)[number]>()
    for (const item of analysis.ranked) map.set(item.code, item)
    return map
  }, [analysis.ranked])

  const selectedRank = rankByCode.get(selectedGroupCode)
  const selectedHandbook = RIASEC_HANDBOOK_GROUPS[selectedGroupCode]

  const totalOccupationsInGroup = useMemo(
    () => selectedHandbook.industryGroups.reduce((acc, g) => acc + g.occupations.length, 0),
    [selectedHandbook]
  )

  const filteredIndustryGroups = useMemo(() => {
    const q = careerSearch.trim().toLowerCase()
    if (!q) return selectedHandbook.industryGroups
    if (searchAll199) {
      const matched = ALL_ILO_199_OCCUPATIONS.filter(
        o =>
          o.name.toLowerCase().includes(q) ||
          (o.englishName || "").toLowerCase().includes(q) ||
          (o.iscoCode || "").toLowerCase().includes(q) ||
          String(o.indexNumber || "").includes(q)
      )
      return matched.length > 0
        ? [{ code: "all-199", name: `Kết quả tìm trong toàn bộ 199 nghề ILO`, occupations: matched }]
        : []
    }
    return selectedHandbook.industryGroups
      .map(g => ({
        ...g,
        occupations: g.occupations.filter(
          o =>
            o.name.toLowerCase().includes(q) ||
            (o.englishName || "").toLowerCase().includes(q) ||
            (o.iscoCode || "").toLowerCase().includes(q) ||
            String(o.indexNumber || "").includes(q)
        )
      }))
      .filter(g => g.occupations.length > 0)
  }, [careerSearch, searchAll199, selectedHandbook])

  const isNotCompleted = data.status && data.status !== "COMPLETED"
  const isNoResult = !isNotCompleted && analysis.statusLabel === "NO_RESULT"

  const formattedTime = data.submittedAt
    ? new Date(data.submittedAt).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—"

  const centerCodeFormatted = analysis.displayCode
    ? analysis.displayCode.replace(/[^RIASEC]/gi, "").split("").slice(0, 3).join(" • ")
    : "—"

  return (
    <div className="space-y-4 tabular-nums">
      {/* Header thông tin học sinh & lượt khảo sát */}
      {!compactHeader && (
        <div className="bg-[#003B3A] text-white rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold">
                Kết quả Khảo sát Holland — {data.studentName}
              </h3>
              {data.studentCode && (
                <span className="text-xs text-teal-100 font-medium">({data.studentCode})</span>
              )}
              {data.className && (
                <span className="px-2 py-0.5 rounded-md bg-white/15 text-teal-100 text-xs font-semibold">
                  Lớp {data.className}
                </span>
              )}
            </div>
            <div className="text-xs text-teal-100/90 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Đợt khảo sát: <strong className="text-white">{data.surveyBatch || "Khảo sát Holland (SKL_PSYCH v2.6.1)"}</strong></span>
              <span>·</span>
              <span>Thời điểm nộp bài: <strong className="text-white">{formattedTime}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {analysis.displayCode && !isNotCompleted && (
              <span className="px-3 py-1.5 rounded-xl bg-white text-[#003B3A] font-mono font-bold text-sm">
                Mã Holland: {analysis.displayCode}
              </span>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Trạng thái Chưa hoàn thành / Chưa có kết quả */}
      {isNotCompleted ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-1.5">
          <p className="text-sm font-bold text-[#003B3A]">Chưa hoàn thành</p>
          <p className="text-xs text-slate-500">
            Học sinh chưa nộp hoàn tất bài khảo sát Holland ở lượt khảo sát này.
          </p>
        </div>
      ) : isNoResult ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-1.5">
          <p className="text-sm font-bold text-amber-800">Chưa có kết quả</p>
          <p className="text-xs text-slate-500">
            Lượt khảo sát đã được ghi nhận nộp nhưng chưa có dữ liệu điểm số hoặc mã Holland.
          </p>
        </div>
      ) : (
        <>
          {/* Câu diễn giải chuẩn cho giáo viên dùng khi tư vấn + Thông tin đồng điểm */}
          <div className="bg-[#F0FDFA] border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#003B3A]">
              <Info className="w-4 h-4 text-[#008B85] shrink-0" />
              <span className="font-medium">{HOLLAND_COUNSELING_NOTE}</span>
            </div>
            {analysis.tieSummaryText && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]">
                Trạng thái đồng điểm: {analysis.tieSummaryText}
              </span>
            )}
            {analysis.statusLabel === "NO_CODE_FALLBACK" && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]">
                Lượt cũ chưa lưu mã Holland — hiển thị thứ hạng theo điểm từng nhóm
              </span>
            )}
          </div>

          {/* Điểm chi tiết 6 nhóm RIASEC: Điểm đạt / Tối đa (Tỷ lệ %) + Thứ hạng & Đồng điểm */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {(["R", "I", "A", "S", "E", "C"] as RiasecCode[]).map(code => {
              const item = rankByCode.get(code)
              if (!item) return null
              const isSelected = selectedGroupCode === code
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedGroupCode(code)}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#003B3A] text-white border-[#003B3A] shadow-xs"
                      : item.isHighlighted
                      ? "bg-[#F0FDFA] text-slate-900 border-teal-300 hover:border-[#008B85]"
                      : "bg-white text-slate-800 border-[#E2E8F0] hover:border-teal-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs font-bold ${isSelected ? "text-[#5EEAD4]" : "text-[#003B3A]"}`}>
                      {code} – {item.nameVi}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : item.isHighlighted
                          ? "bg-[#003B3A] text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      #{item.rank}{item.isTied ? " đồng" : ""}
                    </span>
                  </div>
                  <div className={`text-base font-bold mt-1.5 ${isSelected ? "text-white" : "text-slate-900"}`}>
                    {item.score}/{item.maxScore}{" "}
                    <span className={`text-xs font-semibold ${isSelected ? "text-teal-100" : "text-[#008B85]"}`}>
                      ({item.percentage}%)
                    </span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden mt-2 ${isSelected ? "bg-white/20" : "bg-slate-100"}`}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, item.percentage)}%`,
                        backgroundColor: isSelected ? "#5EEAD4" : item.isHighlighted ? "#008B85" : "#94A3B8"
                      }}
                    />
                  </div>
                </button>
              )
            })}
          </div>

          {/* VÒNG TRÒN NGHỀ NGHIỆP RIASEC (TRÁI) & CHI TIẾT NHÓM NGÀNH / NGHỀ (PHẢI) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Cột trái: Vòng tròn RIASEC tương tác */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#003B3A]">
                  Chạm vào từng múi trên vòng tròn để khám phá khối ngành:
                </span>
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                  6 Nhóm × 6 Khối ngành
                </span>
              </div>

              <div className="flex justify-center">
                <svg
                  viewBox="0 0 320 320"
                  className="w-full max-w-[300px] h-auto select-none"
                  role="img"
                  aria-label="Vòng tròn nghề nghiệp RIASEC"
                >
                  {/* Vòng ngoài nền vàng nhạt tham chiếu EPI */}
                  <circle cx="160" cy="160" r="154" fill="#FEF9C3" stroke="#EAB308" strokeWidth="1.5" />

                  {WHEEL_SLICES.map(slice => {
                    const grp = RIASEC_HANDBOOK_GROUPS[slice.code]
                    const rk = rankByCode.get(slice.code)
                    const isSelected = selectedGroupCode === slice.code
                    const isTop = Boolean(rk?.isHighlighted)
                    const midAngle = (slice.startAngle + slice.endAngle) / 2

                    const outerPath = describeRingSlice(160, 160, 92, 134, slice.startAngle, slice.endAngle)
                    const innerPath = describeRingSlice(160, 160, 40, 92, slice.startAngle, slice.endAngle)
                    const innerLabelPos = polarToCartesian(160, 160, 66, midAngle)
                    const badgePos = polarToCartesian(160, 160, 113, midAngle)
                    const outerTextPos = polarToCartesian(160, 160, 144, midAngle)

                    return (
                      <g
                        key={slice.code}
                        onClick={() => setSelectedGroupCode(slice.code)}
                        className="cursor-pointer transition-opacity"
                      >
                        <path
                          d={outerPath}
                          fill={grp.wheelOuterColor}
                          fillOpacity={isSelected ? 1 : isTop ? 0.88 : 0.65}
                          stroke={isSelected ? "#003B3A" : "#FFFFFF"}
                          strokeWidth={isSelected ? 3 : 1.5}
                        />
                        <path
                          d={innerPath}
                          fill={grp.wheelColor}
                          fillOpacity={isSelected ? 1 : 0.9}
                          stroke={isSelected ? "#003B3A" : "#FFFFFF"}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />

                        {/* Tên nhóm & điểm ở vòng trong */}
                        <text
                          x={innerLabelPos.x}
                          y={innerLabelPos.y - 4}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {grp.nameVi}
                        </text>
                        <text
                          x={innerLabelPos.x}
                          y={innerLabelPos.y + 10}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill="#003B3A"
                        >
                          {rk ? `${rk.score}/${rk.maxScore}` : "0/18"}
                        </text>

                        {/* Nhãn mã nhóm ở vành ngoài */}
                        <text
                          x={outerTextPos.x}
                          y={outerTextPos.y + 3}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#1E293B"
                        >
                          {grp.shortCodeVi}
                        </text>

                        {/* Huy hiệu thứ hạng nổi bật (#1, #2, #3) */}
                        {isTop && rk && (
                          <g>
                            <circle
                              cx={badgePos.x}
                              cy={badgePos.y}
                              r="11"
                              fill="#FFFFFF"
                              stroke="#003B3A"
                              strokeWidth="1.5"
                            />
                            <text
                              x={badgePos.x}
                              y={badgePos.y + 3.5}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="800"
                              fill="#003B3A"
                            >
                              #{rk.rank}
                            </text>
                          </g>
                        )}
                      </g>
                    )
                  })}

                  {/* Tâm vòng tròn hiển thị mã Holland của học sinh */}
                  <circle cx="160" cy="160" r="39" fill="#FFFFFF" stroke="#003B3A" strokeWidth="2" />
                  <text x="160" y="154" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#64748B">
                    HOLLAND
                  </text>
                  <text x="160" y="170" textAnchor="middle" fontSize="11" fontWeight="800" fill="#003B3A">
                    {centerCodeFormatted}
                  </text>
                </svg>
              </div>

              {/* 6 nút chọn nhanh nhóm bên dưới vòng tròn */}
              <div className="grid grid-cols-3 gap-1.5">
                {(["E", "C", "R", "I", "A", "S"] as RiasecCode[]).map(code => {
                  const grp = RIASEC_HANDBOOK_GROUPS[code]
                  const rk = rankByCode.get(code)
                  const isSelected = selectedGroupCode === code
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSelectedGroupCode(code)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#003B3A] text-white border-[#003B3A]"
                          : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:border-teal-300"
                      }`}
                    >
                      <span className="truncate flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: grp.wheelOuterColor }}
                        />
                        {code} ({grp.nameVi})
                      </span>
                      {rk?.isHighlighted && (
                        <span className={isSelected ? "text-amber-300" : "text-amber-500"}>★</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Cột phải: Chi tiết nhóm ngành đang chọn & danh mục nghề */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3.5">
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-lg shrink-0"
                    style={{ backgroundColor: selectedHandbook.wheelOuterColor }}
                  >
                    {selectedHandbook.code}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">
                        Nhóm {selectedHandbook.nameVi} ({selectedHandbook.shortCodeVi})
                      </span>
                      {selectedRank?.isHighlighted && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                          ★ Top #{selectedRank.rank}{selectedRank.isTied ? " (Đồng điểm)" : ""} của học sinh
                        </span>
                      )}
                    </div>
                    <h4 className="text-base font-bold text-[#003B3A] mt-0.5">
                      Khối ngành: {selectedHandbook.sectorName}
                    </h4>
                  </div>
                </div>

                {selectedRank && (
                  <div className="px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-right">
                    <div className="text-[11px] text-slate-500 font-medium">Điểm của học sinh</div>
                    <div className="text-base font-bold text-[#003B3A]">
                      {selectedRank.score}/{selectedRank.maxScore} ({selectedRank.percentage}%)
                    </div>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {selectedHandbook.description}
              </p>

              {/* Tổ hợp môn gợi ý */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-[#003B3A]">Tổ hợp môn phù hợp:</span>
                {selectedHandbook.subjectCombinations.map(combo => (
                  <span
                    key={combo}
                    className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 font-medium"
                  >
                    {combo}
                  </span>
                ))}
              </div>

              {/* Các nhóm ngành & nghề thuộc nhóm đang chọn */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#003B3A]">
                    Các nhóm ngành &amp; nghề thuộc khối {selectedHandbook.sectorName} ({totalOccupationsInGroup} nghề / 199 nghề ILO)
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={searchAll199}
                      onChange={e => setSearchAll199(e.target.checked)}
                      className="rounded border-slate-300 text-[#008B85] focus:ring-[#008B85]"
                    />
                    <span>Tìm trên cả 199 nghề ILO</span>
                  </label>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={careerSearch}
                    onChange={e => setCareerSearch(e.target.value)}
                    placeholder={
                      searchAll199
                        ? "Tìm trong 199 nghề chuẩn ILO theo tên, tiếng Anh hoặc mã ISCO..."
                        : `Lọc nhanh nghề trong khối ${selectedHandbook.sectorName} (VD: Luật sư, 2611)...`
                    }
                    className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#008B85] focus:outline-none text-xs text-slate-800"
                  />
                  {careerSearch && (
                    <button
                      type="button"
                      onClick={() => setCareerSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Xóa từ khóa tìm nghề"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {filteredIndustryGroups.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-slate-500">
                      Không tìm thấy nghề phù hợp với từ khóa “{careerSearch}”.
                    </div>
                  ) : (
                    filteredIndustryGroups.map(ind => (
                      <div
                        key={ind.code}
                        className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-[#003B3A]">{ind.name}</div>
                            {ind.englishName && (
                              <div className="text-[11px] text-slate-500">{ind.englishName}</div>
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {ind.occupations.length} nghề
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {ind.occupations.map(occ => (
                            <button
                              key={occ.id}
                              type="button"
                              onClick={() => setSelectedOccupation(occ)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#F0FDFA] border border-[#E2E8F0] hover:border-[#008B85] text-xs font-semibold text-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <span>{occ.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#003B3A] font-mono text-[10px] font-bold">
                                {occ.hollandCode.replace(/\s*•\s*/g, "")}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Giải thích tổ hợp & Tự suy ngẫm của HS (nếu có) */}
              {(data.combinedInterpretation || data.studentReflection) && (
                <div className="pt-2 border-t border-[#F1F5F9] space-y-2 text-xs">
                  {data.combinedInterpretation && (
                    <p className="text-slate-700 leading-relaxed">
                      <strong className="text-[#003B3A]">Nhận định tổ hợp:</strong> {data.combinedInterpretation}
                    </p>
                  )}
                  {data.studentReflection && (
                    <p className="text-slate-600 italic">
                      <strong className="text-[#003B3A] not-italic">Tự suy ngẫm của học sinh:</strong> “{data.studentReflection}”
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* MODAL CHI TIẾT NGHỀ (Khi đóng giữ nguyên nhóm RIASEC đang xem) */}
      {selectedOccupation && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedOccupation(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[88vh]"
            onClick={e => e.stopPropagation()}
          >
            {/* Header Chi tiết nghề */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3 bg-[#F8FAFC]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  {selectedOccupation.indexNumber && (
                    <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-white">
                      Nghề số #{selectedOccupation.indexNumber} / 199
                    </span>
                  )}
                  {selectedOccupation.iscoCode && (
                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-slate-700">
                      ISCO: {selectedOccupation.iscoCode}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                    {selectedOccupation.groupName}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] border border-teal-200 text-[#003B3A] font-mono">
                    Holland: {selectedOccupation.hollandCode}
                  </span>
                </div>
                <h4 className="text-lg font-bold text-[#003B3A]">{selectedOccupation.name}</h4>
                {selectedOccupation.englishName && (
                  <p className="text-xs text-slate-500">{selectedOccupation.englishName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedOccupation(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
                aria-label="Đóng chi tiết nghề"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Nội dung chi tiết nghề */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {/* 3 ô Năng lực & Học vấn */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {selectedOccupation.essentialCompetencies && selectedOccupation.essentialCompetencies.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F0FDFA] border border-teal-200 space-y-1">
                    <div className="font-bold text-[#003B3A]">Năng lực thiết yếu</div>
                    <p className="text-slate-700">{selectedOccupation.essentialCompetencies.join(" · ")}</p>
                  </div>
                )}
                {selectedOccupation.additionalCompetencies && selectedOccupation.additionalCompetencies.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                    <div className="font-bold text-[#003B3A]">Năng lực bổ sung</div>
                    <p className="text-slate-700">{selectedOccupation.additionalCompetencies.join(" · ")}</p>
                  </div>
                )}
                {selectedOccupation.minEducation && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                    <div className="font-bold text-amber-900">Học vấn tối thiểu</div>
                    <p className="text-slate-800">{selectedOccupation.minEducation}</p>
                  </div>
                )}
              </div>

              {/* Mô tả nghề */}
              <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0] space-y-1">
                <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#008B85]" />
                  <span>Mô tả nghề</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{selectedOccupation.description}</p>
              </div>

              {/* Nhiệm vụ chủ yếu */}
              {selectedOccupation.mainTasks && selectedOccupation.mainTasks.length > 0 && (
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0] space-y-1.5">
                  <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#008B85]" />
                    <span>Nhiệm vụ chủ yếu</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-700 leading-relaxed">
                    {selectedOccupation.mainTasks.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Lộ trình đào tạo */}
              {selectedOccupation.trainingPath && selectedOccupation.trainingPath.length > 0 && (
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0] space-y-1.5">
                  <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[#008B85]" />
                    <span>Lộ trình đào tạo</span>
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-700 leading-relaxed">
                    {selectedOccupation.trainingPath.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Lĩnh vực chuyên sâu & Nơi làm việc */}
              {((selectedOccupation.specializations && selectedOccupation.specializations.length > 0) ||
                (selectedOccupation.workplaces && selectedOccupation.workplaces.length > 0)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedOccupation.specializations && selectedOccupation.specializations.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                      <div className="font-bold text-[#003B3A]">Lĩnh vực chuyên sâu</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                        {selectedOccupation.specializations.map((sp, i) => (
                          <li key={i}>{sp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {selectedOccupation.workplaces && selectedOccupation.workplaces.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                      <div className="font-bold text-[#003B3A]">Ví dụ về nơi làm việc</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                        {selectedOccupation.workplaces.map((wp, i) => (
                          <li key={i}>{wp}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Ví dụ các trường có đào tạo tại Việt Nam */}
              {selectedOccupation.vietnamUniversities && selectedOccupation.vietnamUniversities.length > 0 && (
                <div className="p-4 rounded-xl bg-[#003B3A] text-white space-y-2">
                  <div className="font-bold text-[#5EEAD4] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Ví dụ các trường có đào tạo tại Việt Nam</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-teal-50">
                    {selectedOccupation.vietnamUniversities.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer Modal Chi tiết nghề */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                {selectedOccupation.pdfSourcePage
                  ? `Nguồn: Sách tra cứu nghề ILO & Bộ GD&ĐT (Trang ${selectedOccupation.pdfSourcePage})`
                  : "Nguồn: Danh mục Hướng nghiệp Sky-Line (SSQM)"}
              </span>
              <div className="flex items-center gap-2">
                {selectedOccupation.pdfUrl && selectedOccupation.pdfSourcePage && (
                  <a
                    href={`${selectedOccupation.pdfUrl}#page=${selectedOccupation.pdfSourcePage}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-[#E2E8F0] text-[#003B3A] font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Mở trang {selectedOccupation.pdfSourcePage} trên PDF gốc</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedOccupation(null)}
                  className="px-4 py-2 rounded-lg bg-[#003B3A] hover:bg-[#00524F] text-white font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
