"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import {
  BarChart3,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  AlertTriangle,
  Users,
  CheckCircle2,
  ArrowRight,
  RotateCcw
} from "lucide-react"

export interface AdvisoryEightStepDashboardProps {
  role: "ADMIN" | "TEACHER"
  academicYearId?: string
  academicYearLabel?: string
  defaultCampusId?: string
  defaultClassId?: string
  deployedGrades?: string[]
  onOpenStudentProfile?: (student: {
    studentId: string
    studentCode: string
    studentName: string
    classId: string
    targetTab: string
    deepLink: string
  }) => void
}

interface StageDistItem {
  stepNumber: number
  code: string
  name: string
  shortName: string
  count: number
  completedCount: number
  percent: number
}

interface GroupSummaryItem {
  key: string
  label: string
  stageRangeLabel: string
  steps: number[]
  count: number
}

interface StudentJourneyRow {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  gradeLevel: string
  campusId: string
  campusName: string
  campusCode: string
  homeroomTeacherName: string
  statusColor: string
  currentStageNumber: number
  currentStageCode: string
  currentStageName: string
  currentStageStatus: string
  currentStageDeepLink: string
  b8StatusLabel: string | null
  hasGoals?: boolean
  progressOutcome?: "ACHIEVED" | "MAKING_PROGRESS" | "NO_PROGRESS" | "INSUFFICIENT_DATA"
  completedStagesCount: number
  overallProgressPercent: number
  loopCount: number
  nextBestAction?: {
    targetTab?: string
    taskTitle?: string
    priority?: string
  }
  journeyState?: {
    rubricApprovalStatus?: "DRAFT" | "PENDING_APPROVAL" | "APPROVED"
    isPublishedToParent?: boolean
  }
}

interface BreakdownRow {
  campusId: string
  campusName: string
  campusCode: string
  classId?: string
  className?: string
  gradeLevel?: string
  homeroomTeacherName?: string
  classCount?: number
  totalStudents: number
  progressedCount?: number
  evaluatedCount?: number
  noProgressCount?: number
  progressRateOnEvaluated?: number | null
  stageCounts: number[]
  stageCompletedCounts: number[]
}

const STAGE_LABELS: Record<number, { codeLabel: string; title: string; isLoop?: boolean }> = {
  1: { codeLabel: "B1", title: "Khởi tạo & Rà soát" },
  2: { codeLabel: "B2", title: "Tìm hiểu & Định hướng" },
  3: { codeLabel: "B3", title: "Mục tiêu SMART" },
  4: { codeLabel: "B4", title: "Kế hoạch hành động" },
  5: { codeLabel: "B5", title: "Theo dõi & Hỗ trợ", isLoop: true },
  6: { codeLabel: "B6", title: "Rà soát & Điều chỉnh", isLoop: true },
  7: { codeLabel: "B7", title: "Đánh giá Rubric kỳ" },
  8: { codeLabel: "B8", title: "Duyệt, Công bố" }
}

const PAGE_SIZE = 10

export default function AdvisoryEightStepDashboard({
  role,
  academicYearId = "",
  academicYearLabel = "",
  defaultCampusId = "ALL",
  defaultClassId = "ALL",
  deployedGrades,
  onOpenStudentProfile
}: AdvisoryEightStepDashboardProps) {
  const [term, setTerm] = useState<"HK1" | "HK2">("HK1")
  const [campusId, setCampusId] = useState<string>(defaultCampusId || "ALL")
  const [grade, setGrade] = useState<string>("ALL")
  const [classId, setClassId] = useState<string>(defaultClassId || "ALL")

  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [payload, setPayload] = useState<any>(null)

  // Selection state: either a single step (1..8), a group ("B1_B2"..), OR a progress outcome filter
  const [selectedStageNumber, setSelectedStageNumber] = useState<number | null>(null)
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null)
  const [selectedOutcomeFilter, setSelectedOutcomeFilter] = useState<
    "ACHIEVED" | "MAKING_PROGRESS" | "NO_PROGRESS" | "INSUFFICIENT_DATA" | null
  >(null)
  const [hasUserPickedStage, setHasUserPickedStage] = useState<boolean>(false)

  // Right panel student list local search & pagination
  const [localSearch, setLocalSearch] = useState<string>("")
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Bottom breakdown table mode
  const [breakdownMode, setBreakdownMode] = useState<"CAMPUS" | "CLASS">(
    role === "ADMIN" ? "CAMPUS" : "CLASS"
  )
  const [showCompletionAudit, setShowCompletionAudit] = useState<boolean>(false)

  // Sync external campus/class props from parent Masthead
  useEffect(() => {
    const nextCampus = defaultCampusId || "ALL"
    setCampusId(prev => {
      if (prev !== nextCampus) {
        setGrade("ALL")
        if (!defaultClassId || defaultClassId === "ALL") {
          setClassId("ALL")
        }
        return nextCampus
      }
      return prev
    })
  }, [defaultCampusId, defaultClassId])

  useEffect(() => {
    if (defaultClassId && defaultClassId !== "ALL") {
      setClassId(defaultClassId)
    }
  }, [defaultClassId])

  // Switch breakdown table automatically to CLASS when a single campus is selected
  useEffect(() => {
    if (role !== "ADMIN" || campusId !== "ALL") {
      setBreakdownMode("CLASS")
    }
  }, [role, campusId])

  const deployedGradesKey = useMemo(
    () => (Array.isArray(deployedGrades) ? deployedGrades.join(",") : ""),
    [deployedGrades]
  )

  useEffect(() => {
    if (Array.isArray(deployedGrades) && deployedGrades.length > 0) {
      if (grade !== "ALL" && !deployedGrades.includes(grade)) {
        setGrade("ALL")
        setClassId("ALL")
      }
    }
    setHasUserPickedStage(false)
  }, [deployedGradesKey])

  const loadDashboardData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (academicYearId) params.set("academicYearId", academicYearId)
      params.set("term", term)
      if (campusId && campusId !== "ALL") params.set("campusId", campusId)
      if (grade && grade !== "ALL") params.set("grade", grade)
      if (classId && classId !== "ALL") params.set("classId", classId)
      if (role === "ADMIN" && deployedGradesKey) {
        params.set("grades", deployedGradesKey)
      }

      const res = await fetch(`/api/advisory/journey?${params.toString()}`, {
        cache: "no-store"
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || `Không thể tải dữ liệu Dashboard (HTTP ${res.status})`)
      }
      setPayload(data)
    } catch (err: any) {
      setError(err?.message || "Lỗi kết nối khi tải Dashboard Cố vấn học tập")
    } finally {
      setLoading(false)
    }
  }, [academicYearId, term, campusId, grade, classId, role, deployedGradesKey, deployedGrades !== undefined])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const stageDistribution: StageDistItem[] = useMemo(() => {
    const raw = payload?.dashboardSummary?.stageDistribution
    if (Array.isArray(raw) && raw.length === 8) return raw
    return [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
      stepNumber: n,
      code: `STAGE_${n}`,
      name: STAGE_LABELS[n].title,
      shortName: STAGE_LABELS[n].title,
      count: 0,
      completedCount: 0,
      percent: 0
    }))
  }, [payload])

  const groupSummary: GroupSummaryItem[] = useMemo(() => {
    const raw = payload?.dashboardSummary?.groupSummary
    if (Array.isArray(raw) && raw.length === 4) return raw
    return [
      { key: "B1_B2", label: "Khởi tạo và định hướng", stageRangeLabel: "B1–B2", steps: [1, 2], count: 0 },
      { key: "B3_B4", label: "Mục tiêu và kế hoạch", stageRangeLabel: "B3–B4", steps: [3, 4], count: 0 },
      { key: "B5_B6", label: "Theo dõi và điều chỉnh", stageRangeLabel: "B5–B6", steps: [5, 6], count: 0 },
      { key: "B7_B8", label: "Đánh giá và công bố", stageRangeLabel: "B7–B8", steps: [7, 8], count: 0 }
    ]
  }, [payload])

  const totalStudents: number = payload?.dashboardSummary?.totalStudents ?? 0
  const progressSummary = payload?.dashboardSummary?.progressSummary || {
    totalStudents,
    withGoalsCount: 0,
    evaluatedCount: 0,
    achievedCount: 0,
    makingProgressCount: 0,
    progressedCount: 0,
    noProgressCount: 0,
    insufficientDataCount: totalStudents,
    progressRateOnEvaluated: null,
    progressRateOnGoalStudents: null,
    progressRateOnTotal: null,
    evaluationCoverageRate: null
  }
  const b8StatusBreakdown = payload?.dashboardSummary?.b8StatusBreakdown || {
    waitingApproval: 0,
    approvedPendingPublish: 0,
    published: 0
  }
  const allStudents: StudentJourneyRow[] = Array.isArray(payload?.studentJourneys)
    ? payload.studentJourneys
    : []
  const campusBreakdown: BreakdownRow[] = Array.isArray(payload?.dashboardSummary?.campusBreakdown)
    ? payload.dashboardSummary.campusBreakdown
    : []
  const classBreakdown: BreakdownRow[] = Array.isArray(payload?.dashboardSummary?.classBreakdown)
    ? payload.dashboardSummary.classBreakdown
    : []
  const filterOptions = payload?.filterOptions || { campuses: [], grades: [], classes: [] }
  const dataQuality = payload?.scopeMeta?.dataQuality || null
  const lastUpdatedAt: string | null = payload?.lastUpdatedAt || null

  // Default to the stage with the most students when valid data loads (unless user explicitly picked)
  useEffect(() => {
    if (!payload) return
    if (hasUserPickedStage && (selectedStageNumber !== null || selectedGroupKey !== null)) {
      return
    }
    const maxStage = stageDistribution.reduce(
      (best, cur) => (cur.count > best.count ? cur : best),
      stageDistribution[0]
    )
    setSelectedGroupKey(null)
    setSelectedStageNumber(maxStage ? maxStage.stepNumber : 1)
  }, [payload, stageDistribution, hasUserPickedStage, selectedStageNumber, selectedGroupKey])

  // Reset pagination whenever selection or search changes
  useEffect(() => {
    setCurrentPage(1)
  }, [selectedStageNumber, selectedGroupKey, selectedOutcomeFilter, localSearch, campusId, grade, classId, term])

  // Students belonging to the currently selected stage, group, or progress outcome (BEFORE local search)
  const stageScopedStudents = useMemo(() => {
    if (selectedOutcomeFilter) {
      return allStudents.filter(
        st => (st.progressOutcome || "INSUFFICIENT_DATA") === selectedOutcomeFilter
      )
    }
    if (selectedGroupKey) {
      const grp = groupSummary.find(g => g.key === selectedGroupKey)
      if (!grp) return allStudents
      return allStudents.filter(st => grp.steps.includes(st.currentStageNumber))
    }
    if (selectedStageNumber !== null) {
      return allStudents.filter(st => st.currentStageNumber === selectedStageNumber)
    }
    return allStudents
  }, [allStudents, selectedStageNumber, selectedGroupKey, selectedOutcomeFilter, groupSummary])

  // Apply local search
  const filteredStudents = useMemo(() => {
    const q = localSearch.trim().toLowerCase()
    if (!q) return stageScopedStudents
    return stageScopedStudents.filter(
      st =>
        st.studentName.toLowerCase().includes(q) ||
        st.studentCode.toLowerCase().includes(q) ||
        st.className.toLowerCase().includes(q) ||
        st.campusName.toLowerCase().includes(q)
    )
  }, [stageScopedStudents, localSearch])

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE))
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredStudents.slice(start, start + PAGE_SIZE)
  }, [filteredStudents, currentPage])

  const maxStageCount = useMemo(
    () => Math.max(...stageDistribution.map(s => s.count), 1),
    [stageDistribution]
  )

  const handleSelectStage = (stepNumber: number) => {
    setHasUserPickedStage(true)
    setSelectedOutcomeFilter(null)
    setSelectedGroupKey(null)
    setSelectedStageNumber(stepNumber)
  }

  const handleSelectGroup = (groupKey: string) => {
    setHasUserPickedStage(true)
    setSelectedOutcomeFilter(null)
    if (selectedGroupKey === groupKey) {
      // Toggle off -> return to stage with max count
      const maxStage = stageDistribution.reduce(
        (best, cur) => (cur.count > best.count ? cur : best),
        stageDistribution[0]
      )
      setSelectedGroupKey(null)
      setSelectedStageNumber(maxStage ? maxStage.stepNumber : 1)
    } else {
      setSelectedStageNumber(null)
      setSelectedGroupKey(groupKey)
    }
  }

  const handleSelectOutcomeFilter = (
    outcome: "ACHIEVED" | "MAKING_PROGRESS" | "NO_PROGRESS" | "INSUFFICIENT_DATA"
  ) => {
    setHasUserPickedStage(true)
    if (selectedOutcomeFilter === outcome) {
      setSelectedOutcomeFilter(null)
      const maxStage = stageDistribution.reduce(
        (best, cur) => (cur.count > best.count ? cur : best),
        stageDistribution[0]
      )
      setSelectedGroupKey(null)
      setSelectedStageNumber(maxStage ? maxStage.stepNumber : 1)
    } else {
      setSelectedGroupKey(null)
      setSelectedStageNumber(null)
      setSelectedOutcomeFilter(outcome)
    }
  }

  const handleCampusFilterChange = (nextCampusId: string) => {
    setCampusId(nextCampusId)
    setGrade("ALL")
    setClassId("ALL")
    setHasUserPickedStage(false)
  }

  const handleGradeFilterChange = (nextGrade: string) => {
    setGrade(nextGrade)
    setClassId("ALL")
    setHasUserPickedStage(false)
  }

  const handleClassFilterChange = (nextClassId: string) => {
    setClassId(nextClassId)
    setHasUserPickedStage(false)
  }

  const handleDrillDownCell = (
    targetMode: "CAMPUS" | "CLASS",
    row: BreakdownRow,
    stepNumber?: number
  ) => {
    if (targetMode === "CAMPUS") {
      setCampusId(row.campusId)
      setGrade("ALL")
      setClassId("ALL")
      setBreakdownMode("CLASS")
    } else if (row.classId) {
      if (row.campusId) setCampusId(row.campusId)
      if (row.gradeLevel) setGrade(row.gradeLevel)
      setClassId(row.classId)
    }
    if (stepNumber !== undefined) {
      setHasUserPickedStage(true)
      setSelectedGroupKey(null)
      setSelectedStageNumber(stepNumber)
    } else {
      setHasUserPickedStage(false)
    }
  }

  const handleOpenStudent = (st: StudentJourneyRow) => {
    const targetTab = st.nextBestAction?.targetTab || "journey"
    const deepLink =
      st.currentStageDeepLink ||
      `/teacher/co-van-hoc-tap?classId=${encodeURIComponent(st.classId)}&studentId=${encodeURIComponent(st.studentId)}&tab=${encodeURIComponent(targetTab)}`
    if (onOpenStudentProfile) {
      onOpenStudentProfile({
        studentId: st.studentId,
        studentCode: st.studentCode,
        studentName: st.studentName,
        classId: st.classId,
        targetTab,
        deepLink
      })
    } else {
      window.open(deepLink, "_blank", "noopener,noreferrer")
    }
  }

  const activeSelectionTitle = useMemo(() => {
    if (selectedOutcomeFilter) {
      const outcomeLabels: Record<string, string> = {
        ACHIEVED: "Tiến bộ · Đạt mục tiêu",
        MAKING_PROGRESS: "Tiến bộ · Có tiến bộ so với mục tiêu",
        NO_PROGRESS: "Rà soát · Chưa ghi nhận tiến bộ",
        INSUFFICIENT_DATA: "Rà soát · Chưa đủ dữ liệu đánh giá"
      }
      return outcomeLabels[selectedOutcomeFilter] || "Danh sách học sinh"
    }
    if (selectedGroupKey) {
      const grp = groupSummary.find(g => g.key === selectedGroupKey)
      return grp ? `${grp.stageRangeLabel} · ${grp.label}` : "Danh sách học sinh"
    }
    if (selectedStageNumber !== null && STAGE_LABELS[selectedStageNumber]) {
      const meta = STAGE_LABELS[selectedStageNumber]
      return `${meta.codeLabel} · ${meta.title}`
    }
    return "Toàn bộ học sinh"
  }, [selectedOutcomeFilter, selectedGroupKey, selectedStageNumber, groupSummary])

  const breakdownRows = breakdownMode === "CAMPUS" ? campusBreakdown : classBreakdown

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* 1. ĐẦU TRANG & BỘ LỌC LIÊN ĐỘNG (Cơ sở -> Khối -> Lớp) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="border-l-4 border-[#003B3A] pl-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#003B3A] leading-tight">
                Dashboard Cố vấn học tập
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold">
                {term === "HK1" ? "Học kỳ 1" : "Học kỳ 2"}
                {academicYearLabel ? ` · ${academicYearLabel}` : ""}
              </span>
              {role === "ADMIN" && Array.isArray(payload?.scopeMeta?.deployedGrades) && payload.scopeMeta.deployedGrades.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#003B3A] border border-[#E2E8F0] text-[11px] font-semibold tabular-nums">
                  Khối áp dụng: {payload.scopeMeta.deployedGrades.join(", ")}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi phân bổ học sinh theo bước hiện hành (B1–B8), đối chiếu cơ sở/lớp và mở trực tiếp hồ sơ xử lý
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#008B85]" />
                <span>
                  Cập nhật:{" "}
                  {new Date(lastUpdatedAt).toLocaleString("vi-VN", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })}
                </span>
              </span>
            )}

            <div className="inline-flex rounded-xl bg-[#F1F5F9] p-0.5 border border-[#E2E8F0]">
              {(["HK1", "HK2"] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTerm(t)
                    setHasUserPickedStage(false)
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    term === t
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Học kỳ {t === "HK1" ? "1" : "2"}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadDashboardData}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 border border-[#E2E8F0] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#008B85] ${loading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* Cascading Filters: Cơ sở -> Khối -> Lớp */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9]">
          {role === "ADMIN" && (
            <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
              <select
                aria-label="Lọc theo cơ sở"
                value={campusId}
                onChange={e => handleCampusFilterChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">
                  Tất cả cơ sở ({filterOptions.campuses?.length || 0})
                </option>
                {(filterOptions.campuses || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.campusName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5">
            <Layers className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
            <select
              aria-label="Lọc theo khối"
              value={grade}
              onChange={e => handleGradeFilterChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="ALL">
                Tất cả khối ({filterOptions.grades?.length || 0})
              </option>
              {(filterOptions.grades || []).map((g: string) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5">
            <Users className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
            <select
              aria-label="Lọc theo lớp"
              value={classId}
              onChange={e => handleClassFilterChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="ALL">
                Tất cả lớp ({filterOptions.classes?.length || 0})
              </option>
              {(filterOptions.classes || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.className}
                  {role === "ADMIN" && campusId === "ALL" && c.campusCode ? ` (${c.campusCode})` : ""}
                </option>
              ))}
            </select>
          </div>

          {(campusId !== "ALL" || grade !== "ALL" || classId !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setCampusId(defaultCampusId || "ALL")
                setGrade("ALL")
                setClassId(defaultClassId || "ALL")
                setHasUserPickedStage(false)
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại phạm vi</span>
            </button>
          )}

          <div className="ml-auto text-xs text-slate-600 tabular-nums">
            Tổng học sinh trong phạm vi:{" "}
            <strong className="text-[#003B3A]">{totalStudents.toLocaleString("vi-VN")} HS</strong>
          </div>
        </div>

        {/* Data quality warning if duplicate records detected */}
        {dataQuality && dataQuality.duplicateStudentCodes?.length > 0 && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Lưu ý chất lượng dữ liệu:</strong> Phát hiện{" "}
              {dataQuality.duplicateStudentCodes.length} mã học sinh có nhiều hơn 1 bản ghi trong phạm vi
              truy vấn ({dataQuality.rawRecordCount} bản ghi gốc → đã khử trùng còn{" "}
              {dataQuality.uniqueStudentCount} học sinh duy nhất theo hồ sơ hiện hành).
            </div>
          </div>
        )}
      </div>

      {/* ERROR STATE */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-800 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Không thể tải dữ liệu Dashboard Cố vấn học tập</div>
              <div className="mt-0.5 text-rose-700">{error}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 2. HÀNG TỔNG QUAN: 4 THẺ NHÓM BƯỚC (B1-B2, B3-B4, B5-B6, B7-B8) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        {groupSummary.map(grp => {
          const isSelected = selectedGroupKey === grp.key
          const sharePct = totalStudents > 0 ? Math.round((grp.count / totalStudents) * 100) : 0
          return (
            <button
              key={grp.key}
              type="button"
              onClick={() => handleSelectGroup(grp.key)}
              aria-pressed={isSelected}
              className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#00A19A] ${
                isSelected
                  ? "bg-[#003B3A] text-white border-[#003B3A] shadow-xs"
                  : "bg-white text-slate-800 border-[#E2E8F0] hover:border-[#008B85]/60 hover:bg-[#F8FAFC]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    isSelected
                      ? "bg-white/15 text-[#5EEAD4]"
                      : "bg-[#F0FDFA] text-[#00736E] border border-teal-200/80"
                  }`}
                >
                  {grp.stageRangeLabel}
                </span>
                <span className={`text-xs font-semibold ${isSelected ? "text-teal-100" : "text-slate-500"}`}>
                  {totalStudents > 0 ? `${sharePct}%` : "0%"}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className={`text-2xl font-bold ${isSelected ? "text-white" : "text-[#003B3A]"}`}>
                  {loading ? "—" : grp.count.toLocaleString("vi-VN")}
                  <span className={`text-xs font-medium ml-1 ${isSelected ? "text-teal-100" : "text-slate-500"}`}>
                    HS
                  </span>
                </span>
              </div>
              <div className={`mt-1 text-xs font-medium ${isSelected ? "text-teal-50" : "text-slate-600"}`}>
                {grp.label}
              </div>
            </button>
          )
        })}
      </div>

      {/* 2B. TỶ LỆ HỌC SINH TIẾN BỘ SO VỚI MỤC TIÊU & RÀ SOÁT CẢI TIẾN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch tabular-nums">
        {/* Trái (7/12): Tỷ lệ HS tiến bộ so với mục tiêu */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#003B3A]">
                Tỷ lệ Học sinh tiến bộ so với mục tiêu
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Chỉ tính trên bằng chứng đánh giá thực tế (Rubric kỳ, Check-in mốc kiểm tra, kết quả mục tiêu)
              </p>
            </div>
            <div className="text-right">
              {progressSummary.evaluatedCount > 0 ? (
                <>
                  <div className="text-xl font-bold text-emerald-700 leading-none">
                    {progressSummary.progressRateOnEvaluated}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {progressSummary.progressedCount}/{progressSummary.evaluatedCount} HS đã đánh giá
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-bold text-slate-500">Chưa có đối tượng đánh giá</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    0/{progressSummary.withGoalsCount} HS có mục tiêu đã chấm tiến bộ
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Stacked progress distribution bar */}
          <div className="space-y-1.5">
            <div className="w-full h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden flex border border-[#E2E8F0]">
              {totalStudents > 0 && progressSummary.achievedCount > 0 && (
                <div
                  style={{ width: `${(progressSummary.achievedCount / totalStudents) * 100}%` }}
                  className="h-full bg-emerald-600"
                  title={`Đạt mục tiêu: ${progressSummary.achievedCount} HS`}
                />
              )}
              {totalStudents > 0 && progressSummary.makingProgressCount > 0 && (
                <div
                  style={{ width: `${(progressSummary.makingProgressCount / totalStudents) * 100}%` }}
                  className="h-full bg-[#00A19A]"
                  title={`Có tiến bộ: ${progressSummary.makingProgressCount} HS`}
                />
              )}
              {totalStudents > 0 && progressSummary.noProgressCount > 0 && (
                <div
                  style={{ width: `${(progressSummary.noProgressCount / totalStudents) * 100}%` }}
                  className="h-full bg-rose-500"
                  title={`Chưa tiến bộ: ${progressSummary.noProgressCount} HS`}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Bao phủ mục tiêu:{" "}
                <strong className="text-[#003B3A]">
                  {progressSummary.withGoalsCount}/{totalStudents} HS
                </strong>
                {totalStudents > 0
                  ? ` (${Math.round((progressSummary.withGoalsCount / totalStudents) * 100)}%)`
                  : ""}
              </span>
              <span>
                Độ phủ đánh giá tiến bộ:{" "}
                <strong className="text-[#003B3A]">
                  {progressSummary.evaluatedCount}/{progressSummary.withGoalsCount} HS có mục tiêu
                </strong>
                {progressSummary.evaluationCoverageRate !== null
                  ? ` (${progressSummary.evaluationCoverageRate}%)`
                  : ""}
              </span>
            </div>
          </div>

          {/* 4 Clickable Outcome Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
            {(
              [
                {
                  key: "ACHIEVED",
                  label: "Đạt mục tiêu",
                  count: progressSummary.achievedCount,
                  dot: "bg-emerald-600",
                  activeCls: "bg-emerald-700 text-white border-emerald-700"
                },
                {
                  key: "MAKING_PROGRESS",
                  label: "Có tiến bộ",
                  count: progressSummary.makingProgressCount,
                  dot: "bg-[#00A19A]",
                  activeCls: "bg-[#00736E] text-white border-[#00736E]"
                },
                {
                  key: "NO_PROGRESS",
                  label: "Chưa tiến bộ",
                  count: progressSummary.noProgressCount,
                  dot: "bg-rose-500",
                  activeCls: "bg-rose-700 text-white border-rose-700"
                },
                {
                  key: "INSUFFICIENT_DATA",
                  label: "Chưa đủ dữ liệu",
                  count: progressSummary.insufficientDataCount,
                  dot: "bg-slate-400",
                  activeCls: "bg-slate-700 text-white border-slate-700"
                }
              ] as const
            ).map(item => {
              const active = selectedOutcomeFilter === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectOutcomeFilter(item.key)}
                  className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? item.activeCls
                      : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${active ? "bg-white" : item.dot}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="text-sm font-bold mt-0.5">
                    {item.count.toLocaleString("vi-VN")} HS
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Phải (5/12): Rà soát & Đề xuất cải tiến so với mục tiêu */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-col justify-between space-y-2.5">
          <div>
            <h3 className="text-sm font-bold text-[#003B3A]">
              Rà soát &amp; Cải tiến so với mục tiêu
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Phát hiện khoảng trống dữ liệu và nhóm học sinh cần ưu tiên can thiệp
            </p>
          </div>

          <div className="space-y-2 text-xs flex-1">
            {totalStudents === 0 ? (
              <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-slate-500">
                Chưa có học sinh trong phạm vi lọc để phân tích cải tiến.
              </div>
            ) : (
              <>
                {progressSummary.noProgressCount > 0 && (
                  <div className="p-2.5 rounded-xl bg-rose-50/80 border border-rose-200 flex items-start justify-between gap-2">
                    <div className="text-rose-900">
                      <span className="font-bold">{progressSummary.noProgressCount} HS chưa tiến bộ</span> so với mục tiêu — ưu tiên tư vấn 1:1 (B5) và điều chỉnh kế hoạch hành động (B6).
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectOutcomeFilter("NO_PROGRESS")}
                      className="px-2 py-1 rounded-lg bg-white text-rose-700 border border-rose-200 text-[11px] font-semibold shrink-0 hover:bg-rose-100 cursor-pointer"
                    >
                      Xem DS
                    </button>
                  </div>
                )}

                {progressSummary.withGoalsCount - progressSummary.evaluatedCount > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 flex items-start justify-between gap-2">
                    <div className="text-amber-900">
                      <span className="font-bold">
                        {progressSummary.withGoalsCount - progressSummary.evaluatedCount} HS đã có mục tiêu nhưng chưa đánh giá tiến bộ
                      </span>{" "}
                      — đôn đốc GVCN cập nhật Check-in mốc kiểm tra hoặc chấm Rubric kỳ (B7).
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectOutcomeFilter("INSUFFICIENT_DATA")}
                      className="px-2 py-1 rounded-lg bg-white text-amber-800 border border-amber-200 text-[11px] font-semibold shrink-0 hover:bg-amber-100 cursor-pointer"
                    >
                      Rà soát
                    </button>
                  </div>
                )}

                {totalStudents - progressSummary.withGoalsCount > 0 && (
                  <div className="p-2.5 rounded-xl bg-[#F0FDFA] border border-teal-200 flex items-start justify-between gap-2">
                    <div className="text-[#003B3A]">
                      <span className="font-bold">
                        {totalStudents - progressSummary.withGoalsCount} HS chưa thiết lập mục tiêu SMART
                      </span>{" "}
                      — hoàn tất bước B3 để đủ cơ sở đo lường tiến bộ.
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectStage(3)}
                      className="px-2 py-1 rounded-lg bg-white text-[#00736E] border border-teal-200 text-[11px] font-semibold shrink-0 hover:bg-teal-50 cursor-pointer"
                    >
                      Mở B3
                    </button>
                  </div>
                )}

                {progressSummary.noProgressCount === 0 &&
                  progressSummary.withGoalsCount === totalStudents &&
                  progressSummary.evaluatedCount === totalStudents && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        100% học sinh trong phạm vi đã có mục tiêu, đã được đánh giá và ghi nhận tiến bộ/đạt mục tiêu.
                      </span>
                    </div>
                  )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. KHU VỰC CHÍNH: BỐ CỤC DESKTOP 7/5 (TRÁI: BIỂU ĐỒ 8 BƯỚC | PHẢI: DANH SÁCH HS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* CỘT TRÁI (7/12): BIỂU ĐỒ THANH NGANG 8 BƯỚC */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#008B85]" />
              <div>
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Phân bổ học sinh theo bước hiện hành (B1–B8)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mỗi học sinh được đếm đúng 1 lần tại bước hiện hành. Bấm vào từng bước để xem danh sách chi tiết bên phải.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCompletionAudit(prev => !prev)}
              className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-[#00736E] border border-[#E2E8F0] text-[11px] font-semibold cursor-pointer"
            >
              {showCompletionAudit ? "Ẩn tỷ lệ Đạt từng bước" : "Đối chiếu tỷ lệ Đạt từng bước"}
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
              <span>Đang tổng hợp tiến độ 8 bước...</span>
            </div>
          ) : (
            <div className="space-y-2 tabular-nums">
              {stageDistribution.map(st => {
                const meta = STAGE_LABELS[st.stepNumber] || {
                  codeLabel: `B${st.stepNumber}`,
                  title: st.shortName
                }
                const isSelected = selectedGroupKey === null && selectedStageNumber === st.stepNumber
                const isInSelectedGroup =
                  selectedGroupKey !== null &&
                  Boolean(groupSummary.find(g => g.key === selectedGroupKey)?.steps.includes(st.stepNumber))
                const widthPct =
                  totalStudents > 0 && st.count > 0
                    ? Math.max(Math.round((st.count / maxStageCount) * 100), 4)
                    : 0

                return (
                  <button
                    key={st.stepNumber}
                    type="button"
                    onClick={() => handleSelectStage(st.stepNumber)}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#00A19A] ${
                      isSelected
                        ? "bg-[#F0FDFA] border-[#008B85] shadow-2xs"
                        : isInSelectedGroup
                          ? "bg-[#F8FAFC] border-teal-200"
                          : "bg-white border-[#F1F5F9] hover:border-[#E2E8F0] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="sm:w-52 shrink-0 flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                            isSelected
                              ? "bg-[#003B3A] text-white"
                              : "bg-[#F1F5F9] text-[#003B3A]"
                          }`}
                        >
                          {meta.codeLabel}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {meta.title}
                        </span>
                        {meta.isLoop && (
                          <span
                            className="text-[10px] font-medium text-[#00736E] bg-teal-50 border border-teal-200/70 px-1.5 py-0.2 rounded shrink-0"
                            title="Bước có thể lặp lại nhiều vòng trong kỳ"
                          >
                            Lặp
                          </span>
                        )}
                      </div>

                      <div className="flex-1 flex items-center gap-2.5">
                        <div className="flex-1 h-5 rounded-lg bg-[#F1F5F9] overflow-hidden border border-[#E2E8F0]/70">
                          {widthPct > 0 && (
                            <div
                              style={{ width: `${widthPct}%` }}
                              className={`h-full rounded-lg transition-all ${
                                isSelected ? "bg-[#003B3A]" : "bg-[#00A19A]"
                              }`}
                            />
                          )}
                        </div>
                        <span
                          className={`w-16 text-right text-xs font-bold shrink-0 ${
                            st.count > 0 ? "text-[#003B3A]" : "text-slate-400"
                          }`}
                        >
                          {st.count.toLocaleString("vi-VN")} HS
                        </span>
                      </div>
                    </div>

                    {/* B8 Sub-status breakdown when stage 8 has students */}
                    {st.stepNumber === 8 && st.count > 0 && (
                      <div className="mt-1.5 sm:pl-54 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          Chờ duyệt: {b8StatusBreakdown.waitingApproval}
                        </span>
                        <span className="text-[#00736E] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                          Đã duyệt (Chờ công bố): {b8StatusBreakdown.approvedPendingPublish}
                        </span>
                        <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          Đã công bố: {b8StatusBreakdown.published}
                        </span>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Optional independent "Đạt" rate audit strip (clearly separated from "Đang ở bước này") */}
          {showCompletionAudit && (
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#003B3A]">
                  Đối chiếu độc lập tỷ lệ hoàn thành (Đạt) theo từng bước
                </span>
                <span className="text-[11px] text-slate-500">
                  Công thức: Số HS đạt điều kiện bước / Tổng HS đủ điều kiện ({totalStudents} HS)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
                {stageDistribution.map(st => {
                  const meta = STAGE_LABELS[st.stepNumber]
                  return (
                    <div
                      key={st.stepNumber}
                      className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-0.5"
                    >
                      <div className="text-[11px] font-semibold text-slate-600">
                        {meta.codeLabel} · {meta.title}
                      </div>
                      <div className="text-xs font-bold text-[#003B3A]">
                        {totalStudents === 0 ? (
                          <span className="text-slate-400 font-medium">Chưa có đối tượng tính</span>
                        ) : (
                          <>
                            Đạt {st.completedCount}/{totalStudents}{" "}
                            <span className="text-[#00736E]">({st.percent}%)</span>
                          </>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Đang ở bước này: {st.count} HS
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* CỘT PHẢI (5/12): DANH SÁCH HỌC SINH CHI TIẾT */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A]">{activeSelectionTitle}</h3>
                <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                  {localSearch.trim()
                    ? `Tìm thấy ${filteredStudents.length.toLocaleString("vi-VN")} / ${stageScopedStudents.length.toLocaleString("vi-VN")} HS của bước đang chọn`
                    : `Tổng cộng ${stageScopedStudents.length.toLocaleString("vi-VN")} HS đang ở phạm vi này`}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#003B3A] text-white text-xs font-bold tabular-nums shrink-0">
                {stageScopedStudents.length.toLocaleString("vi-VN")} HS
              </span>
            </div>

            {/* Local Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={localSearch}
                onChange={e => setLocalSearch(e.target.value)}
                placeholder="Tìm tên, mã HS, lớp hoặc cơ sở..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85]"
              />
            </div>
          </div>

          {/* Student List Body */}
          <div className="divide-y divide-[#E2E8F0] min-h-[360px] tabular-nums">
            {loading ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Đang tải danh sách học sinh...
              </div>
            ) : paginatedStudents.length === 0 ? (
              <div className="p-10 text-center space-y-1">
                <div className="text-xs font-semibold text-slate-600">
                  {stageScopedStudents.length === 0
                    ? "Không có học sinh nào đang ở bước này"
                    : "Không tìm thấy học sinh khớp từ khóa"}
                </div>
                <div className="text-[11px] text-slate-400">
                  {stageScopedStudents.length === 0
                    ? "Chọn bước khác trên biểu đồ bên trái hoặc điều chỉnh bộ lọc phía trên."
                    : "Thử xóa hoặc đổi từ khóa tìm kiếm."}
                </div>
              </div>
            ) : (
              paginatedStudents.map(st => {
                const stMeta = STAGE_LABELS[st.currentStageNumber]
                return (
                  <div
                    key={st.studentId}
                    className="px-4 py-3 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenStudent(st)}
                        className="text-left font-semibold text-xs text-[#003B3A] hover:text-[#008B85] hover:underline inline-flex items-center gap-1 cursor-pointer max-w-full"
                        title="Mở hồ sơ Cố vấn học tập"
                      >
                        <span className="truncate">{st.studentName}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                      </button>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{st.studentCode || "—"}</span>
                        <span>·</span>
                        <span className="font-medium text-slate-700">{st.className}</span>
                        <span>·</span>
                        <span>{st.campusName}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold whitespace-nowrap">
                        {stMeta ? `${stMeta.codeLabel} · ${stMeta.title}` : st.currentStageName}
                      </span>
                      {st.b8StatusLabel && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                            st.b8StatusLabel === "Đã công bố"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : st.b8StatusLabel.startsWith("Đã duyệt")
                                ? "bg-teal-50 text-[#00736E] border-teal-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {st.b8StatusLabel}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Pagination Footer */}
          {filteredStudents.length > PAGE_SIZE && (
            <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500">
                Trang <strong className="text-slate-800">{currentPage}</strong> / {totalPages}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  aria-label="Trang trước"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  aria-label="Trang sau"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. BẢNG DƯỚI: ĐỐI CHIẾU B1-B8 THEO CƠ SỞ / LỚP (SKY-LINE ACADEMIC LEDGER TABLE) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="border-l-4 border-[#003B3A] pl-3">
            <h3 className="text-sm font-bold text-[#003B3A]">
              Đối chiếu tiến độ 8 bước theo {breakdownMode === "CAMPUS" ? "Cơ sở" : "Lớp"}
            </h3>
            <p className="text-[11px] text-slate-500">
              {breakdownMode === "CAMPUS"
                ? "Bấm vào tên cơ sở để đi xuống danh sách lớp, hoặc bấm trực tiếp vào từng ô bước để lọc danh sách học sinh"
                : "Bấm vào tên lớp hoặc từng ô bước B1–B8 để lọc nhanh danh sách học sinh tương ứng"}
            </p>
          </div>

          {role === "ADMIN" && (
            <div className="inline-flex rounded-xl bg-[#F1F5F9] p-0.5 border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setBreakdownMode("CAMPUS")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  breakdownMode === "CAMPUS"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Theo cơ sở ({campusBreakdown.length})
              </button>
              <button
                type="button"
                onClick={() => setBreakdownMode("CLASS")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  breakdownMode === "CLASS"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Theo lớp ({classBreakdown.length})
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead className="bg-[#003B3A] border-b border-[#003B3A]">
              <tr className="text-[11px] font-semibold">
                <th className="py-3 px-3 text-white whitespace-nowrap min-w-[180px]">
                  {breakdownMode === "CAMPUS" ? "Cơ sở" : "Lớp & GVCN"}
                </th>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                  <th
                    key={n}
                    className="py-3 px-2.5 text-teal-100 text-center whitespace-nowrap"
                    title={STAGE_LABELS[n].title}
                  >
                    B{n}
                  </th>
                ))}
                <th className="py-3 px-3 text-[#5EEAD4] text-right whitespace-nowrap">
                  Tiến bộ / Đạt
                </th>
                <th className="py-3 px-3 text-white text-right whitespace-nowrap">
                  Tổng HS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-slate-400">
                    Đang tải bảng đối chiếu...
                  </td>
                </tr>
              ) : breakdownRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-slate-500">
                    Chưa có dữ liệu trong phạm vi lọc hiện tại.
                  </td>
                </tr>
              ) : (
                <>
                  {breakdownRows.map(row => {
                    const rowKey = breakdownMode === "CAMPUS" ? row.campusId : row.classId || row.className
                    return (
                      <tr
                        key={rowKey}
                        className="transition-colors align-middle hover:bg-[#F8FAFC]"
                      >
                        <td className="py-3 px-3 align-middle">
                          <button
                            type="button"
                            onClick={() => handleDrillDownCell(breakdownMode, row)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-[#003B3A] group-hover:text-[#008B85] inline-flex items-center gap-1">
                              <span>
                                {breakdownMode === "CAMPUS" ? row.campusName : row.className}
                              </span>
                              <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {breakdownMode === "CAMPUS"
                                ? `${row.classCount || 0} lớp`
                                : `${row.campusName} · ${row.homeroomTeacherName || "GVCN"}`}
                            </div>
                          </button>
                        </td>
                        {[0, 1, 2, 3, 4, 5, 6, 7].map(idx => {
                          const val = row.stageCounts?.[idx] ?? 0
                          return (
                            <td key={idx} className="py-3 px-2 text-center align-middle">
                              <button
                                type="button"
                                onClick={() => handleDrillDownCell(breakdownMode, row, idx + 1)}
                                className={`min-w-[32px] px-2 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                  val > 0
                                    ? "bg-[#F0FDFA] text-[#003B3A] hover:bg-[#003B3A] hover:text-white border border-teal-200/70"
                                    : "text-slate-400 hover:bg-slate-100"
                                }`}
                                title={`Xem ${val} HS tại B${idx + 1} (${STAGE_LABELS[idx + 1].title})`}
                              >
                                {val}
                              </button>
                            </td>
                          )
                        })}
                        <td className="py-3 px-3 text-right align-middle whitespace-nowrap">
                          {(row.evaluatedCount || 0) > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                              {row.progressedCount || 0}/{row.evaluatedCount} ({row.progressRateOnEvaluated}%)
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Chưa đánh giá</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right align-middle font-bold text-[#003B3A]">
                          {row.totalStudents.toLocaleString("vi-VN")}
                        </td>
                      </tr>
                    )
                  })}

                  {/* Reconciliation Totals Row */}
                  <tr className="bg-[#F8FAFC] font-bold border-t-2 border-[#E2E8F0]">
                    <td className="py-3 px-3 text-[#003B3A]">
                      Tổng cộng ({breakdownRows.length}{" "}
                      {breakdownMode === "CAMPUS" ? "cơ sở" : "lớp"})
                    </td>
                    {stageDistribution.map(st => (
                      <td key={st.stepNumber} className="py-3 px-2 text-center text-[#003B3A]">
                        {st.count}
                      </td>
                    ))}
                    <td className="py-3 px-3 text-right text-emerald-700 whitespace-nowrap">
                      {progressSummary.evaluatedCount > 0
                        ? `${progressSummary.progressedCount}/${progressSummary.evaluatedCount} (${progressSummary.progressRateOnEvaluated}%)`
                        : "Chưa đánh giá"}
                    </td>
                    <td className="py-3 px-3 text-right text-[#00736E]">
                      {totalStudents.toLocaleString("vi-VN")}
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
