"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Award,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BookOpen,
  MessageSquare,
  ShieldCheck,
  Zap,
  Target,
  RefreshCw,
  Flame
} from "lucide-react"

interface PeriodScoresMap {
  KSĐN: number | null
  GK1: number | null
  CK1: number | null
  GK2: number | null
  CK2: number | null
}

interface ComparisonItem {
  subjectId: string
  subjectName: string
  subjectCode: string
  targetScore: number | null
  targetSource: string
  actualScore: number | null
  periodScores?: PeriodScoresMap
  periodDelta?: number | null
  periodDeltaLabel?: string | null
  isExplicitGoalSubject?: boolean
  componentScores: unknown[]
  benchmarkScore: number
  delta: number | null
  status: "SURPASSED" | "ACHIEVED" | "NEED_EFFORT" | "ALERT" | "NO_DATA"
  statusLabel: string
  statusBadge: string
  teacherRemark: string | null
}

interface HistoryItem {
  periodCode: string
  periodLabel: string
  checkpoint: string
  hasData: boolean
  subjectsCount: number
  averageScore: number | null
  targetGpa: number | null
}

interface AcademicComparisonData {
  student: {
    id: string
    studentCode: string
    studentName: string
    className: string
    grade: string
  }
  period: {
    currentPeriod: string
    periodLabel: string
    checkpoint: string
    checkpointLabel: string
  }
  summary: {
    averageActual: number | null
    averageTarget: number | null
    overallDelta: number | null
    totalSubjects: number
    evaluatedSubjects: number
    achievedCount: number
    surpassedCount: number
    needEffortCount: number
    alertCount: number
    achievedRate: number
    suggestedAdvisoryStatus: "DAT" | "TIEN_TRIEN" | "CHUA_DAT"
    advisoryNotes: string
  }
  comparisons: ComparisonItem[]
  historyTimeline: HistoryItem[]
  studentAcademicGoal: {
    goalsCount: number
    primaryGoalText: string
    generalTargetGpa?: number
    generalTargetSource?: string
    extractedRulesSummary?: string[]
    studentCommitment: string
    teacherSupportRequest: string
    parentSupportRequest: string
  }
}

interface Props {
  studentId: string
  studentCode?: string
  academicYearId?: string
  defaultPeriod?: string
  isTeacherView?: boolean
  onSelectForConsultation?: (subjectName: string, delta: number | null, actualScore: number | null, targetScore: number | null) => void
  onApplySuggestedStatus?: (status: "DAT" | "TIEN_TRIEN" | "CHUA_DAT", notes: string) => void
}

const PERIOD_TABS = [
  { code: "KSĐN", label: "Khảo sát đầu năm", short: "KSĐN", checkpoint: "DAU_NAM" },
  { code: "GK1", label: "Giữa học kỳ 1", short: "GK1", checkpoint: "GIUA_KY_1" },
  { code: "CK1", label: "Cuối học kỳ 1", short: "CK1", checkpoint: "CUOI_KY_1" },
  { code: "GK2", label: "Giữa học kỳ 2", short: "GK2", checkpoint: "GIUA_KY_2" },
  { code: "CK2", label: "Cuối năm học", short: "CK2", checkpoint: "CUOI_NAM" }
]

export function AcademicComparisonWidget({
  studentId,
  studentCode,
  academicYearId,
  defaultPeriod = "GK1",
  isTeacherView = false,
  onSelectForConsultation,
  onApplySuggestedStatus
}: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState<string>(defaultPeriod)
  const [loading, setLoading] = useState<boolean>(true)
  const [data, setData] = useState<AcademicComparisonData | null>(null)
  const [error, setError] = useState<string>("")
  const [filterMode, setFilterMode] = useState<"ALL" | "GOAL_ONLY" | "NOT_ACHIEVED" | "ACHIEVED">("ALL")

  useEffect(() => {
    if (defaultPeriod) {
      // Chuẩn hóa tên period
      let norm = defaultPeriod.toUpperCase()
      if (norm === "GIUA_KY_1" || norm === "GK1") norm = "GK1"
      else if (norm === "CUOI_KY_1" || norm === "CK1") norm = "CK1"
      else if (norm === "GIUA_KY_2" || norm === "GK2") norm = "GK2"
      else if (norm === "CUOI_NAM" || norm === "CUOI_KY_2" || norm === "CK2") norm = "CK2"
      else if (norm === "DAU_NAM" || norm === "KSDN" || norm === "KSĐN") norm = "KSĐN"
      setSelectedPeriod(norm)
    }
  }, [defaultPeriod])

  const fetchComparison = useCallback(async (period: string) => {
    if (!studentId && !studentCode) return
    try {
      setLoading(true)
      setError("")
      const params = new URLSearchParams()
      if (studentId) params.set("studentId", studentId)
      if (studentCode) params.set("studentCode", studentCode)
      if (academicYearId) params.set("academicYearId", academicYearId)
      params.set("evaluationPeriod", period)
      params.set("_t", Date.now().toString())

      const res = await fetch(`/api/advisory/academic-comparison?${params.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (res.ok && !json.error) {
        setData(json)
      } else {
        setError(json.error || "Không thể tải dữ liệu đối sánh")
      }
    } catch (e: unknown) {
      console.error(e)
      setError("Lỗi kết nối khi tải dữ liệu đối sánh")
    } finally {
      setLoading(false)
    }
  }, [studentId, studentCode, academicYearId])

  useEffect(() => {
    fetchComparison(selectedPeriod)
  }, [fetchComparison, selectedPeriod])

  const explicitGoalSubjectsCount = (data?.comparisons || []).filter(item => item.isExplicitGoalSubject).length

  const filteredComparisons = (data?.comparisons || []).filter(item => {
    if (filterMode === "GOAL_ONLY") {
      return Boolean(item.isExplicitGoalSubject)
    }
    if (filterMode === "NOT_ACHIEVED") {
      return item.status === "ALERT" || item.status === "NEED_EFFORT"
    }
    if (filterMode === "ACHIEVED") {
      return item.status === "ACHIEVED" || item.status === "SURPASSED"
    }
    return true
  })

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden space-y-4">
      {/* Slim Header Bar */}
      <div className="bg-slate-50/90 border-b border-slate-200/80 p-4 text-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-teal-50 flex items-center justify-center border border-teal-200">
                <Target className="w-4 h-4 text-teal-700" />
              </div>
              <h3 className="font-black text-sm tracking-tight uppercase text-slate-800">
                Đối Sánh Điểm Kiểm Tra Định Kỳ & Mục Tiêu Học Tập
              </h3>
            </div>
            <p className="text-xs text-slate-500 font-medium pl-9">
              So khớp trực tiếp kết quả thi từ Sổ điểm GVBM với Kế hoạch phát triển cá nhân của học sinh
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PERIOD_TABS.map(tab => {
              const isSelected = selectedPeriod === tab.code
              const histItem = data?.historyTimeline?.find(h => h.periodCode === tab.code)
              const hasData = histItem?.hasData

              return (
                <button
                  key={tab.code}
                  type="button"
                  onClick={() => setSelectedPeriod(tab.code)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "bg-white hover:bg-slate-100 text-slate-600 border border-slate-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  {hasData ? (
                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-amber-300" : "bg-emerald-500"}`} title="Đã có điểm" />
                  ) : (
                    <span className="text-[10px] opacity-60 font-normal">(chờ)</span>
                  )}
                </button>
              )
            })}

            <button
              type="button"
              onClick={() => fetchComparison(selectedPeriod)}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200 flex items-center gap-1 transition-all cursor-pointer"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Cập nhật</span>
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400 space-y-3">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-teal-600" />
          <p className="text-xs font-bold">Đang đối sánh dữ liệu từ Sổ điểm bộ môn và Phiếu mục tiêu...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center text-rose-500 bg-rose-50/50 rounded-2xl m-5 border border-rose-200 space-y-2">
          <AlertCircle className="w-8 h-8 mx-auto text-rose-500" />
          <p className="text-xs font-black uppercase tracking-wider">{error}</p>
        </div>
      ) : (
        <div className="p-5 sm:p-6 space-y-6 pt-0">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Card 1: Tỷ lệ đạt */}
            <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/80 space-y-2">
              <span className="text-[11px] font-black uppercase text-teal-800 tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Tỷ lệ đạt mục tiêu</span>
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-teal-950">
                  {data?.summary.achievedRate}%
                </span>
                <span className="text-xs font-bold text-teal-700">
                  ({data?.summary.achievedCount}/{data?.summary.evaluatedSubjects} môn)
                </span>
              </div>
              <div className="w-full h-2 bg-teal-200/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, data?.summary.achievedRate || 0)}%` }}
                />
              </div>
            </div>

            {/* Card 2: ĐTB Thực tế vs Mục tiêu */}
            <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-2">
              <span className="text-[11px] font-black uppercase text-sky-800 tracking-wider flex items-center gap-1.5">
                <Award className="w-4 h-4 text-sky-600" />
                <span>ĐTB Thực tế vs Mục tiêu</span>
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-sky-950">
                  {data?.summary.averageActual != null ? data.summary.averageActual : "--"}
                </span>
                <span className="text-xs font-bold text-sky-700">
                  / Mục tiêu: {data?.summary.averageTarget || 8.0}
                </span>
              </div>
              <div className="text-xs font-bold flex items-center gap-1">
                {data?.summary.overallDelta != null ? (
                  data.summary.overallDelta >= 0 ? (
                    <span className="text-emerald-700 flex items-center gap-0.5 bg-emerald-100/70 px-2 py-0.5 rounded-md">
                      <TrendingUp className="w-3.5 h-3.5" /> +{data.summary.overallDelta} so với kỳ vọng
                    </span>
                  ) : (
                    <span className="text-rose-700 flex items-center gap-0.5 bg-rose-100/70 px-2 py-0.5 rounded-md">
                      <TrendingDown className="w-3.5 h-3.5" /> {data.summary.overallDelta} so với kỳ vọng
                    </span>
                  )
                ) : (
                  <span className="text-slate-400">Chờ dữ liệu đầy đủ</span>
                )}
              </div>
            </div>

            {/* Card 3: Môn Vượt & Đạt */}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-1.5">
              <span className="text-[11px] font-black uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Môn Bứt Phá & Đạt</span>
              </span>
              <div className="text-2xl sm:text-3xl font-black text-emerald-950">
                {data?.summary.surpassedCount} <span className="text-xs font-bold text-emerald-700">vượt</span> / {data?.summary.achievedCount} <span className="text-xs font-bold text-emerald-700">đạt</span>
              </div>
              <p className="text-[11px] text-emerald-800 font-medium">
                Vượt kỳ vọng &ge; +0.5 điểm
              </p>
            </div>

            {/* Card 4: Môn Cần nỗ lực & Báo động */}
            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 space-y-1.5">
              <span className="text-[11px] font-black uppercase text-rose-800 tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Môn Cần Lưu Tâm</span>
              </span>
              <div className="text-2xl sm:text-3xl font-black text-rose-950">
                {data?.summary.alertCount} <span className="text-xs font-bold text-rose-700">báo động</span> / {data?.summary.needEffortCount} <span className="text-xs font-bold text-rose-700">cần cố gắng</span>
              </div>
              <p className="text-[11px] text-rose-800 font-medium">
                Thấp hơn mục tiêu hoặc chuẩn
              </p>
            </div>
          </div>

          {/* Lời khuyên Cố vấn & Tự động Đánh giá */}
          {data?.summary.advisoryNotes && (
            <div className="p-4 rounded-2xl bg-amber-50/80 border-2 border-amber-200/90 flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3 flex-1 min-w-[280px]">
                <div className="w-8 h-8 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0 font-bold mt-0.5">
                  <Flame className="w-4.5 h-4.5 text-amber-700" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase text-amber-950">
                      Nhận Định & Lời Khuyên Cố Vấn Tự Động ({data.period.periodLabel}):
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                      data.summary.suggestedAdvisoryStatus === "DAT"
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : data.summary.suggestedAdvisoryStatus === "TIEN_TRIEN"
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-rose-100 text-rose-800 border-rose-300"
                    }`}>
                      Gợi ý: {data.summary.suggestedAdvisoryStatus === "DAT" ? "ĐẠT" : data.summary.suggestedAdvisoryStatus === "TIEN_TRIEN" ? "TIẾN TRIỂN" : "CHƯA ĐẠT"}
                    </span>
                  </div>
                  <p className="text-xs text-amber-900 font-medium leading-relaxed">
                    {data.summary.advisoryNotes}
                  </p>
                </div>
              </div>

              {/* Nút hành động cho GVCN */}
              {isTeacherView && onApplySuggestedStatus && (
                <button
                  type="button"
                  onClick={() => onApplySuggestedStatus(data.summary.suggestedAdvisoryStatus, data.summary.advisoryNotes)}
                  className="px-3.5 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <span>Áp dụng nhanh đánh giá cho mốc này</span>
                </button>
              )}
            </div>
          )}

          {/* Căn cứ Mục tiêu học tập dùng để xác định Điểm Mục Tiêu từng môn */}
          {data?.studentAcademicGoal && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F0FDFA] border border-teal-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <Target className="w-4 h-4 text-[#008B85] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold text-[#003B3A]">Nội dung mục tiêu học tập: </span>
                  <span className="text-slate-700 font-medium">
                    “{data.studentAcademicGoal.primaryGoalText}”
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {data.studentAcademicGoal.extractedRulesSummary &&
                data.studentAcademicGoal.extractedRulesSummary.length > 0 ? (
                  data.studentAcademicGoal.extractedRulesSummary.map((rule, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-[#003B3A] text-[11px] font-semibold"
                    >
                      {rule}
                    </span>
                  ))
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 text-[11px] font-medium">
                    {data.studentAcademicGoal.generalTargetSource || "Mặc định chuẩn trường"}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Sub-header Filter & Matrix Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
                  Chi Tiết Từng Môn Học ({filteredComparisons.length} môn):
                </span>
                <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                  (Dữ liệu điểm tổng kết từ sổ điểm GVBM)
                </span>
              </div>

              {/* Bộ lọc trạng thái */}
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-bold tabular-nums">
                <button
                  type="button"
                  onClick={() => setFilterMode("ALL")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    filterMode === "ALL" ? "bg-white text-slate-900 shadow-2xs font-black" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tất cả ({data?.comparisons.length || 0})
                </button>
                {explicitGoalSubjectsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterMode("GOAL_ONLY")}
                    className={`px-3 py-1 rounded-lg transition-all cursor-pointer inline-flex items-center gap-1 ${
                      filterMode === "GOAL_ONLY"
                        ? "bg-[#D97706] text-white shadow-2xs font-black"
                        : "text-amber-800 hover:text-amber-950"
                    }`}
                  >
                    <Target className="w-3 h-3" />
                    <span>Môn mục tiêu ({explicitGoalSubjectsCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterMode("NOT_ACHIEVED")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    filterMode === "NOT_ACHIEVED" ? "bg-white text-rose-700 shadow-2xs font-black" : "text-slate-600 hover:text-rose-600"
                  }`}
                >
                  Chưa đạt ({((data?.summary.alertCount || 0) + (data?.summary.needEffortCount || 0))})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("ACHIEVED")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    filterMode === "ACHIEVED" ? "bg-white text-emerald-700 shadow-2xs font-black" : "text-slate-600 hover:text-emerald-600"
                  }`}
                >
                  Đạt/Vượt ({data?.summary.achievedCount || 0})
                </button>
              </div>
            </div>

            {/* Chú thích màu nhấn môn gắn mục tiêu & cách tính Độ lệch Δ */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                {explicitGoalSubjectsCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 bg-amber-50 border border-amber-300 px-2.5 py-0.5 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                    <span>Dòng nổi bật màu hổ phách: Môn gắn trực tiếp với mục tiêu học tập ({explicitGoalSubjectsCount} môn)</span>
                  </span>
                )}
                <span className="text-slate-500">
                  Độ lệch (Δ) được tính giữa <strong>2 kỳ kiểm tra gần nhất có điểm</strong>.
                </span>
              </div>
            </div>

            {/* Bảng ma trận đối sánh (Sky-Line Academic Ledger Table) */}
            {filteredComparisons.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-xs font-bold">
                Không có môn học nào thuộc nhóm lọc này.
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse tabular-nums">
                    <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-3 pl-4 pr-3 font-semibold text-white">Môn học</th>
                        {(["KSĐN", "GK1", "CK1", "GK2", "CK2"] as const).map((pCode) => {
                          const isCurCol = selectedPeriod === pCode
                          return (
                            <th
                              key={pCode}
                              className={`py-3 px-2.5 text-center font-semibold ${
                                isCurCol ? "bg-[#005854] text-[#5EEAD4]" : "text-teal-100"
                              }`}
                            >
                              {pCode}
                            </th>
                          )
                        })}
                        <th className="py-3 px-3 text-center font-semibold text-[#5EEAD4]">
                          Độ lệch (Δ)
                        </th>
                        <th className="py-3 px-3 text-center font-semibold text-[#5EEAD4]">
                          Trạng thái
                        </th>
                        <th className="py-3 px-3 font-semibold text-teal-100">
                          Nhận xét của Thầy/Cô bộ môn
                        </th>
                        {isTeacherView && (
                          <th className="py-3 pl-3 pr-4 text-center font-semibold text-white">
                            Thao tác
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {filteredComparisons.map((row) => {
                        const isAlert = row.status === "ALERT"
                        const isNeedEffort = row.status === "NEED_EFFORT"
                        const isGoalLinked = Boolean(row.isExplicitGoalSubject)
                        const pScores = row.periodScores || {
                          KSĐN: selectedPeriod === "KSĐN" ? row.actualScore : null,
                          GK1: selectedPeriod === "GK1" ? row.actualScore : null,
                          CK1: selectedPeriod === "CK1" ? row.actualScore : null,
                          GK2: selectedPeriod === "GK2" ? row.actualScore : null,
                          CK2: selectedPeriod === "CK2" ? row.actualScore : null
                        }
                        const displayDelta = row.periodDelta !== undefined ? row.periodDelta : null
                        const displayDeltaLabel = row.periodDeltaLabel || null

                        const renderScoreCell = (score: number | null, pCode: string) => {
                          const isCurCol = selectedPeriod === pCode
                          if (score == null) {
                            return (
                              <span className="text-slate-300 font-normal">—</span>
                            )
                          }
                          const scoreStyle =
                            score >= 8.0
                              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                              : score >= 6.5
                              ? "bg-[#F0FDFA] text-[#003B3A] border-[#99F6E4]"
                              : score >= 5.0
                              ? "bg-amber-50 text-amber-900 border-amber-200"
                              : "bg-rose-50 text-rose-900 border-rose-200"

                          return (
                            <span
                              className={`inline-flex items-center justify-center min-w-[38px] px-2 py-0.5 rounded-lg text-xs font-bold border ${scoreStyle} ${
                                isCurCol ? "ring-2 ring-[#00A19A]/40 font-extrabold" : ""
                              }`}
                            >
                              {score}
                            </span>
                          )
                        }

                        return (
                          <tr
                            key={row.subjectId}
                            className={`transition-colors align-middle ${
                              isGoalLinked
                                ? "bg-amber-50/75 hover:bg-amber-50 border-l-4 border-l-[#D97706]"
                                : isAlert
                                ? "bg-rose-50/35 hover:bg-rose-50/60"
                                : isNeedEffort
                                ? "bg-amber-50/20 hover:bg-amber-50/40"
                                : "hover:bg-[#F8FAFC]"
                            }`}
                          >
                            {/* Tên môn + Highlight mục tiêu */}
                            <td className="py-3 pl-4 pr-3 font-bold text-slate-900 align-middle">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                    isGoalLinked
                                      ? "bg-[#D97706] text-white shadow-2xs"
                                      : "bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]"
                                  }`}
                                >
                                  {isGoalLinked ? (
                                    <Target className="w-3.5 h-3.5" />
                                  ) : (
                                    <BookOpen className="w-3.5 h-3.5" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-xs font-extrabold ${
                                        isGoalLinked ? "text-amber-950" : "text-[#003B3A]"
                                      }`}
                                    >
                                      {row.subjectName}
                                    </span>
                                    {isGoalLinked && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D97706] text-white shadow-2xs">
                                        Mục tiêu
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10.5px] text-slate-500 font-medium block mt-0.5">
                                    Chuẩn trường: {row.benchmarkScore}
                                    {row.targetScore != null ? ` • Mục tiêu: ${row.targetScore}` : ""}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* 5 cột điểm kiểm tra định kỳ: KSĐN, GK1, CK1, GK2, CK2 */}
                            {(["KSĐN", "GK1", "CK1", "GK2", "CK2"] as const).map((pCode) => (
                              <td
                                key={pCode}
                                className={`py-3 px-2.5 text-center align-middle ${
                                  selectedPeriod === pCode ? "bg-[#F0FDFA]/50" : ""
                                }`}
                              >
                                {renderScoreCell(pScores[pCode], pCode)}
                              </td>
                            ))}

                            {/* Độ lệch (Δ) giữa 2 kỳ gần nhất có điểm */}
                            <td className="py-3 px-3 text-center align-middle">
                              {displayDelta != null ? (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-xs font-extrabold ${
                                      displayDelta > 0
                                        ? "text-emerald-700 bg-emerald-100"
                                        : displayDelta === 0
                                        ? "text-[#00736E] bg-[#F0FDFA] border border-[#CCFBF1]"
                                        : displayDelta >= -0.9
                                        ? "text-amber-800 bg-amber-100"
                                        : "text-rose-700 bg-rose-100"
                                    }`}
                                  >
                                    {displayDelta > 0 ? `+${displayDelta}` : displayDelta}
                                  </span>
                                  {displayDeltaLabel && (
                                    <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                                      {displayDeltaLabel}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="inline-flex flex-col items-center">
                                  <span className="text-slate-300 font-semibold">—</span>
                                  {displayDeltaLabel && (
                                    <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                                      {displayDeltaLabel}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Huy hiệu trạng thái */}
                            <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                              <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${row.statusBadge}`}>
                                {row.statusLabel}
                              </span>
                            </td>

                            {/* Nhận xét của GVBM */}
                            <td className="py-3 px-3 text-slate-700 font-medium align-middle">
                              {row.teacherRemark ? (
                                <div className="flex items-start gap-1.5 max-w-xs">
                                  <MessageSquare className="w-3.5 h-3.5 text-[#00A19A] shrink-0 mt-0.5" />
                                  <span className="text-[11px] italic leading-tight text-slate-800">
                                    &ldquo;{row.teacherRemark}&rdquo;
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic">Chưa có nhận xét môn</span>
                              )}
                            </td>

                            {/* Hành động Cố vấn dành cho GVCN */}
                            {isTeacherView && (
                              <td className="py-3 pl-3 pr-4 text-center align-middle whitespace-nowrap">
                                {(isAlert || isNeedEffort || isGoalLinked) && onSelectForConsultation ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectForConsultation(row.subjectName, row.delta, row.actualScore, row.targetScore)}
                                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1 mx-auto cursor-pointer ${
                                      isAlert || isNeedEffort
                                        ? "bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-300"
                                        : "bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300"
                                    }`}
                                    title="Mở phiên tư vấn 1-1 cho môn này"
                                  >
                                    <Zap className={`w-3 h-3 ${isAlert || isNeedEffort ? "text-rose-600" : "text-amber-700"}`} />
                                    <span>Tư vấn môn</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Ổn định</span>
                                )}
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* History Timeline Trend (Xu hướng qua các kỳ) */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <span className="text-xs font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              <span>Diễn Biến Tiến Trình Qua Các Đợt Kiểm Tra Năm Học:</span>
            </span>

            <div className="grid grid-cols-5 gap-2 text-center">
              {data?.historyTimeline.map((item) => {
                const isCur = item.periodCode === selectedPeriod

                return (
                  <div
                    key={item.periodCode}
                    onClick={() => setSelectedPeriod(item.periodCode)}
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                      isCur
                        ? "bg-teal-900 text-white border-teal-950 shadow-sm"
                        : "bg-white text-slate-700 border-slate-200 hover:border-teal-400"
                    }`}
                  >
                    <span className="block text-[11px] font-black uppercase truncate">
                      {item.periodCode}
                    </span>
                    <span className="block text-sm font-black my-0.5">
                      {item.averageScore != null ? item.averageScore : "--"}
                    </span>
                    <span className={`block text-[9px] font-medium ${isCur ? "text-teal-200" : "text-slate-400"}`}>
                      {item.hasData ? `${item.subjectsCount} môn` : "Chờ điểm"}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
