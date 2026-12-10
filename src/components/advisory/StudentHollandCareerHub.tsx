"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Compass,
  BookOpen,
  Target,
  CheckCircle2,
  Link2,
  Unlink2,
  RefreshCw,
  ClipboardCheck,
  Sparkles,
  Plus,
  Save,
  Calendar,
  UserCheck,
  ArrowRight,
  AlertCircle,
  BarChart3,
  MessageSquareText
} from "lucide-react"
import TeacherHollandResultViewer from "@/components/advisory/TeacherHollandResultViewer"
import SklPsychStatsDashboard from "@/components/advisory/SklPsychStatsDashboard"
import type {
  MappedStudentGoal,
  PeriodicEvaluationBasis
} from "@/lib/advisory/holland-goal-mapping"
import type { CareerIntensiveGuidanceSummary } from "@/lib/advisory/career-intensive-sync"

interface StudentHollandCareerHubProps {
  studentId: string
  studentCode?: string
  studentName?: string
  className?: string
  academicYearId?: string
  defaultClassId?: string
  classesList?: Array<{ id: string; className: string; gradeLevel?: string }>
  onNavigateTab?: (tab: "tracking" | "rubric_eval") => void
  onGoalUpdated?: () => void
}

interface HollandHubPayload {
  student: {
    id: string
    studentCode: string
    studentName: string
    classId: string
    className: string
    grade: string
  }
  latestCompleted: any | null
  mappedGoals: MappedStudentGoal[]
  periodicEvaluationBasis: PeriodicEvaluationBasis | null
  careerIntensiveGuidance: CareerIntensiveGuidanceSummary | null
}

function getTrackingLevelBadge(level: string) {
  const norm = (level || "").toLowerCase()
  if (norm.includes("đạt") || norm.includes("tốt") || norm.includes("hoàn thành")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200"
  }
  if (norm.includes("tiến bộ") || norm.includes("duy trì")) {
    return "bg-amber-50 text-amber-800 border-amber-200"
  }
  if (norm.includes("ưu tiên") || norm.includes("cần hỗ trợ") || norm.includes("cảnh báo")) {
    return "bg-rose-50 text-rose-700 border-rose-200"
  }
  return "bg-slate-100 text-slate-700 border-slate-200"
}

function getAchievementLabel(level: string) {
  switch (level) {
    case "DAT":
      return { text: "Đạt mục tiêu", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
    case "CHUA_DAT":
      return { text: "Chưa đạt", cls: "bg-rose-50 text-rose-700 border-rose-200" }
    default:
      return { text: "Đang tiến triển", cls: "bg-amber-50 text-amber-800 border-amber-200" }
  }
}

function formatViDate(iso?: string | null) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  })
}

export default function StudentHollandCareerHub({
  studentId,
  studentCode,
  studentName,
  className,
  academicYearId,
  defaultClassId = "ALL",
  classesList = [],
  onNavigateTab,
  onGoalUpdated
}: StudentHollandCareerHubProps) {
  const [viewMode, setViewMode] = useState<"STUDENT_HUB" | "CLASS_STATS">("STUDENT_HUB")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [payload, setPayload] = useState<HollandHubPayload | null>(null)

  const [advisorNote, setAdvisorNote] = useState("")
  const [publishToParent, setPublishToParent] = useState(true)
  const [consultStatus, setConsultStatus] = useState("NONE")
  const [savingNote, setSavingNote] = useState(false)
  const [noteMessage, setNoteMessage] = useState<string | null>(null)

  const [togglingGoalId, setTogglingGoalId] = useState<string | null>(null)
  const [showCreateGoal, setShowCreateGoal] = useState(false)
  const [newGoalTitle, setNewGoalTitle] = useState("")
  const [newGoalAction, setNewGoalAction] = useState("")
  const [creatingGoal, setCreatingGoal] = useState(false)

  const fetchHubData = useCallback(async () => {
    if (!studentId) return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ studentId })
      if (studentCode) qs.set("studentCode", studentCode)
      const res = await fetch(`/api/advisory/holland?${qs.toString()}`, {
        cache: "no-store"
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải dữ liệu Holland & Tư vấn hướng nghiệp")
      }
      setPayload({
        student: json.student,
        latestCompleted: json.latestCompleted || null,
        mappedGoals: Array.isArray(json.mappedGoals) ? json.mappedGoals : [],
        periodicEvaluationBasis: json.periodicEvaluationBasis || null,
        careerIntensiveGuidance: json.careerIntensiveGuidance || null
      })
      setAdvisorNote(json.latestCompleted?.advisorReviewNote || "")
      setPublishToParent(Boolean(json.latestCompleted?.isPublishedToParent ?? true))
      setConsultStatus(json.latestCompleted?.consultationRequestStatus || "NONE")
    } catch (err: any) {
      setError(err?.message || "Lỗi kết nối máy chủ")
    } finally {
      setLoading(false)
    }
  }, [studentId, studentCode])

  useEffect(() => {
    setViewMode("STUDENT_HUB")
    setNoteMessage(null)
    fetchHubData()
  }, [fetchHubData])

  const handleToggleGoalLink = async (goal: MappedStudentGoal) => {
    if (!payload?.latestCompleted?.id) return
    setTogglingGoalId(goal.id)
    try {
      const res = await fetch("/api/advisory/holland", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.latestCompleted.id,
          action: goal.isLinked ? "UNLINK_STUDENT_GOAL" : "LINK_STUDENT_GOAL",
          goalId: goal.id
        })
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể cập nhật liên kết mục tiêu")
      }
      await fetchHubData()
      onGoalUpdated?.()
    } catch (err: any) {
      setNoteMessage(err?.message || "Lỗi khi gắn kết mục tiêu")
    } finally {
      setTogglingGoalId(null)
    }
  }

  const handleCreateAndLinkGoal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payload?.latestCompleted?.id || !newGoalTitle.trim()) return
    setCreatingGoal(true)
    try {
      const res = await fetch("/api/advisory/holland", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.latestCompleted.id,
          action: "LINK_STUDENT_GOAL",
          createGoalTitle: newGoalTitle.trim(),
          createGoalAction: newGoalAction.trim(),
          createGoalCategory: "DINH_HUONG"
        })
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tạo mục tiêu định hướng")
      }
      setNewGoalTitle("")
      setNewGoalAction("")
      setShowCreateGoal(false)
      await fetchHubData()
      onGoalUpdated?.()
    } catch (err: any) {
      setNoteMessage(err?.message || "Lỗi tạo mục tiêu")
    } finally {
      setCreatingGoal(false)
    }
  }

  const handleSaveAdvisorNote = async () => {
    if (!payload?.latestCompleted?.id) return
    setSavingNote(true)
    setNoteMessage(null)
    try {
      const res = await fetch("/api/advisory/holland", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.latestCompleted.id,
          action: "ADVISOR_REVIEW_AND_PUBLISH",
          advisorReviewNote: advisorNote.trim(),
          isPublishedToParent: publishToParent,
          ...(payload.latestCompleted.consultationRequested
            ? { consultationRequestStatus: consultStatus }
            : {})
        })
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu nhận xét cố vấn")
      }
      setNoteMessage("Đã lưu nhận xét định kỳ vào hồ sơ Holland và đồng bộ với Định hướng nghề nghiệp.")
      await fetchHubData()
    } catch (err: any) {
      setNoteMessage(err?.message || "Lỗi khi lưu nhận xét")
    } finally {
      setSavingNote(false)
    }
  }

  const basis = payload?.periodicEvaluationBasis
  const holland = payload?.latestCompleted
  const guidance = payload?.careerIntensiveGuidance
  const mappedGoals = payload?.mappedGoals || []
  const displayName = payload?.student?.studentName || studentName || "Học sinh"
  const displayCode = payload?.student?.studentCode || studentCode || ""
  const displayClass = payload?.student?.className || className || ""

  return (
    <div className="space-y-4">
      {/* Top Masthead & Segmented Mode Switcher */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="w-4 h-4 text-[#008B85]" />
              <h2 className="text-base font-bold text-[#003B3A]">
                Hồ sơ Holland, Tư vấn Hướng nghiệp & Đối chiếu Mục tiêu
              </h2>
              {basis?.hollandCode && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#003B3A] text-[#5EEAD4] tabular-nums">
                  Mã {basis.hollandCode}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {displayName}
              {displayCode ? ` (${displayCode})` : ""}
              {displayClass ? ` • Lớp ${displayClass}` : ""} — Tổng hợp dữ liệu khảo sát RIASEC và nhật ký tư vấn hướng nghiệp làm cơ sở đánh giá định kỳ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-1">
              <button
                type="button"
                onClick={() => setViewMode("STUDENT_HUB")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  viewMode === "STUDENT_HUB"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Hồ sơ HS đang chọn</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("CLASS_STATS")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  viewMode === "CLASS_STATS"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Thống kê SKL_PSYCH cả lớp</span>
              </button>
            </div>

            {viewMode === "STUDENT_HUB" && (
              <button
                type="button"
                onClick={fetchHubData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Làm mới</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mode 2: Class-wide SKL_PSYCH Dashboard */}
      {viewMode === "CLASS_STATS" ? (
        <SklPsychStatsDashboard
          role="TEACHER"
          academicYearId={academicYearId}
          defaultClassId={defaultClassId}
          classesList={classesList}
        />
      ) : loading ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-sm text-slate-500">
          Đang tổng hợp kết quả Holland, nhật ký tư vấn hướng nghiệp và mục tiêu của học sinh...
        </div>
      ) : error ? (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchHubData}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 3-Pillar Unified Academic Ledger Strip */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
              {/* Pillar 1: Holland */}
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">1. Khảo sát Holland (RIASEC)</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      basis?.hasHolland
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {basis?.hasHolland ? "Đã hoàn thành" : "Chưa có dữ liệu"}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-xl font-bold text-[#003B3A]">
                    {basis?.hollandCode || "—"}
                  </span>
                  {holland?.submittedAt && (
                    <span className="text-xs text-slate-500">
                      Nộp ngày {formatViDate(holland.submittedAt)}
                    </span>
                  )}
                </div>
                {basis?.recommendedCombos && basis.recommendedCombos.length > 0 && (
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-1">
                    Tổ hợp gợi ý: <span className="font-semibold text-[#00736E]">{basis.recommendedCombos.slice(0, 3).join(" • ")}</span>
                  </p>
                )}
              </div>

              {/* Pillar 2: Career Counseling Log */}
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">2. Nhật ký Tư vấn Hướng nghiệp</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      basis?.hasCareerCounseling
                        ? getTrackingLevelBadge(basis.latestSessionLevel || "")
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {basis?.hasCareerCounseling
                      ? basis.latestSessionLevel || "Đang theo dõi"
                      : "Chưa ghi nhận buổi"}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-xl font-bold text-[#003B3A]">
                    {guidance?.sessionCount || 0} buổi
                  </span>
                  {basis?.latestSessionPeriod && (
                    <span className="text-xs text-slate-500">
                      Gần nhất: {basis.latestSessionPeriod}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-1">
                  {guidance?.assignedCounselors && guidance.assignedCounselors.length > 0
                    ? `GV phụ trách: ${guidance.assignedCounselors.map(c => c.teacherName).join(", ")}`
                    : guidance?.sessions?.[0]?.counselorName
                    ? `GV tư vấn: ${guidance.sessions[0].counselorName}`
                    : "Dữ liệu đồng bộ tự động từ phân hệ Hỗ trợ & Tư vấn chuyên sâu."}
                </p>
              </div>

              {/* Pillar 3: Goal Mapping */}
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">3. Đối chiếu Mục tiêu SMART</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      basis?.readinessLevel === "FULL"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : basis?.readinessLevel === "PARTIAL"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {basis?.readinessLevel === "FULL"
                      ? "Đủ cơ sở đánh giá"
                      : basis?.readinessLevel === "PARTIAL"
                      ? "Cần bổ sung liên kết"
                      : "Chưa đủ dữ liệu"}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-xl font-bold text-[#003B3A]">
                    {basis?.linkedGoalCount || 0} đã gắn
                  </span>
                  <span className="text-xs text-slate-500">
                    / {basis?.mappedGoalCount || 0} liên quan ({basis?.totalGoalCount || 0} mục tiêu)
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {onNavigateTab && (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigateTab("tracking")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#00736E] hover:text-[#003B3A] cursor-pointer"
                      >
                        <span>Mở Mục tiêu SMART</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <span className="text-slate-300">•</span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab("rubric_eval")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#00736E] hover:text-[#003B3A] cursor-pointer"
                      >
                        <span>Đánh giá Rubric định kỳ</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Full Interactive Holland RIASEC Result Viewer */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#003B3A]" />
              <h3 className="text-sm font-bold text-[#003B3A]">
                Chi tiết Kết quả Khảo sát Holland (RIASEC) & Gợi ý Nghề nghiệp ILO
              </h3>
            </div>
            <div className="p-4">
              {holland ? (
                <TeacherHollandResultViewer
                  compactHeader
                  data={{
                    studentName: displayName,
                    studentCode: displayCode,
                    className: displayClass,
                    submittedAt: holland.submittedAt,
                    status: holland.status,
                    hollandCode: holland.hollandCode,
                    scores: holland.scores,
                    maxScorePerGroup: 18,
                    combinedInterpretation:
                      holland.reportSummary?.combinedInterpretation || null,
                    studentReflection: holland.studentReflection || null
                  }}
                />
              ) : (
                <div className="py-8 text-center text-xs text-slate-500">
                  Học sinh <span className="font-semibold text-slate-700">{displayName}</span> chưa hoàn thành bài Khảo sát Holland (RIASEC) trên Cổng Học sinh.
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Periodic Evaluation Basis & Advisor Review */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#003B3A]" />
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Cơ sở Đánh giá Học sinh Định kỳ (Tổng hợp cho Cố vấn học tập)
                </h3>
              </div>
              {basis?.suggestedAdvisorRemark && holland?.id && (
                <button
                  type="button"
                  onClick={() => setAdvisorNote(basis.suggestedAdvisorRemark)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-xs font-semibold text-[#00736E] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Chèn gợi ý tổng hợp từ dữ liệu</span>
                </button>
              )}
            </div>

            <div className="p-4 space-y-3">
              {basis?.suggestedAdvisorRemark && (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-slate-700 leading-relaxed">
                  <div className="font-semibold text-[#003B3A] mb-1">
                    Tóm tắt căn cứ định kỳ tự động (Holland + Nhật ký tư vấn + Mục tiêu):
                  </div>
                  <p>{basis.suggestedAdvisorRemark}</p>
                </div>
              )}

              {holland?.id ? (
                <div className="space-y-3">
                  {/* Chỉ hiển thị dải xử lý đề nghị 1:1 khi học sinh thực sự gửi yêu cầu */}
                  {holland.consultationRequested && (
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="font-bold text-amber-900">
                          Học sinh đề nghị Tư vấn 1:1 về kết quả Holland
                        </div>
                        {holland.consultationRequestTopic && (
                          <p className="text-amber-950 font-medium">
                            Chủ đề: {holland.consultationRequestTopic}
                          </p>
                        )}
                        {holland.consultationRequestNote && (
                          <p className="text-amber-900/90">{holland.consultationRequestNote}</p>
                        )}
                      </div>
                      <select
                        value={consultStatus}
                        onChange={e => setConsultStatus(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-950 focus:outline-none focus:border-[#008B85]"
                      >
                        <option value="PENDING">Chờ xếp lịch 1:1</option>
                        <option value="SCHEDULED">Đã xếp lịch hẹn 1:1</option>
                        <option value="COMPLETED">Đã hoàn thành tư vấn 1:1</option>
                      </select>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Nhận định định kỳ của GVCN / Cố vấn học tập (lưu vào hồ sơ Holland & Định hướng nghề nghiệp)
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00736E] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={publishToParent}
                          onChange={e => setPublishToParent(e.target.checked)}
                          className="rounded border-slate-300 text-[#008B85] focus:ring-[#008B85]"
                        />
                        <span>Công bố tới Phụ huynh</span>
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={advisorNote}
                      onChange={e => setAdvisorNote(e.target.value)}
                      placeholder="Ghi nhận sự phù hợp giữa mã Holland, tiến trình tư vấn hướng nghiệp và mức độ hoàn thành mục tiêu học tập của học sinh..."
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#008B85]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-500">
                        {noteMessage ? (
                          <span className="text-emerald-700 font-medium">{noteMessage}</span>
                        ) : holland.advisorName ? (
                          <span>Cập nhật gần nhất bởi: {holland.advisorName}</span>
                        ) : (
                          <span>Nhận định này hỗ trợ Cố vấn đối chiếu nhanh khi chấm Rubric và trao đổi phụ huynh.</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveAdvisorNote}
                        disabled={savingNote}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingNote ? "Đang lưu..." : "Lưu nhận định cố vấn"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Học sinh chưa có bài Khảo sát Holland hoàn thành. Khi học sinh hoàn thành khảo sát, Cố vấn có thể lưu nhận định tổng hợp và gắn kết mục tiêu trực tiếp tại đây.
                </p>
              )}
            </div>
          </div>

          {/* Section 2: Goal Mapping Table (Sky-Line Academic Ledger Table) */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#008B85]" />
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Đối chiếu & Gắn kết Mục tiêu SMART Liên quan của Học sinh
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-slate-700 tabular-nums">
                  {mappedGoals.length} mục tiêu
                </span>
              </div>

              {holland?.id && (
                <button
                  type="button"
                  onClick={() => setShowCreateGoal(v => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo & gắn mục tiêu định hướng</span>
                </button>
              )}
            </div>

            {showCreateGoal && holland?.id && (
              <form
                onSubmit={handleCreateAndLinkGoal}
                className="p-4 bg-[#F0FDFA]/60 border-b border-[#CCFBF1] space-y-3"
              >
                <div className="text-xs font-bold text-[#003B3A]">
                  Thêm mục tiêu Định hướng nghề nghiệp gắn trực tiếp với mã Holland {basis?.hollandCode || ""}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nội dung mục tiêu định hướng
                    </label>
                    <input
                      type="text"
                      required
                      value={newGoalTitle}
                      onChange={e => setNewGoalTitle(e.target.value)}
                      placeholder="VD: Tìm hiểu 3 trường đại học khối Kinh doanh (tổ hợp D01) trước cuối HK1"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Hành động cụ thể / Nhiệm vụ đồng hành (tuỳ chọn)
                    </label>
                    <input
                      type="text"
                      value={newGoalAction}
                      onChange={e => setNewGoalAction(e.target.value)}
                      placeholder="VD: Lập bảng so sánh chuẩn đầu ra & điểm chuẩn 3 năm gần nhất"
                      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateGoal(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={creatingGoal || !newGoalTitle.trim()}
                    className="px-4 py-1.5 rounded-lg bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {creatingGoal ? "Đang tạo..." : "Lưu & gắn vào hồ sơ"}
                  </button>
                </div>
              </form>
            )}

            {mappedGoals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Học sinh chưa có mục tiêu SMART nào trong năm học. Cố vấn có thể bấm{" "}
                <span className="font-semibold text-[#003B3A]">Tạo & gắn mục tiêu định hướng</span> ở trên hoặc mở tab Mục tiêu SMART để hướng dẫn học sinh thiết lập.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                        Mục tiêu SMART của học sinh
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                        Đối chiếu Holland & Tư vấn hướng nghiệp
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4]">
                        Mức liên kết
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                        Tiến độ hiện tại
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white text-right">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {mappedGoals.map(goal => {
                      const ach = getAchievementLabel(goal.achievementLevel)
                      const rowHighlight = goal.isLinked
                        ? "bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]"
                        : goal.alignmentLevel === "HIGH"
                        ? "bg-amber-50/40 hover:bg-amber-50/70"
                        : "hover:bg-[#F8FAFC]"

                      return (
                        <tr key={goal.id} className={`transition-colors align-middle ${rowHighlight}`}>
                          <td className="py-3 px-3 align-middle max-w-md">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                  goal.isLinked
                                    ? "bg-[#003B3A] text-[#5EEAD4] border-[#003B3A]"
                                    : goal.isCareerRelated
                                    ? "bg-teal-50 text-[#00736E] border-teal-200"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              >
                                {goal.categoryLabel}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {goal.actionsCount > 0
                                  ? `${goal.completedActionsCount}/${goal.actionsCount} hành động`
                                  : "Chưa thêm hành động"}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-900 leading-snug">
                              {goal.targetText}
                            </div>
                            {goal.smartSummary && (
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {goal.smartSummary}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle max-w-sm">
                            {goal.matchedSignals.length > 0 && (
                              <div className="flex flex-wrap gap-1 mb-1">
                                {goal.matchedSignals.map((sig, idx) => (
                                  <span
                                    key={`${goal.id}-sig-${idx}`}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      sig.type === "LINKED"
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : sig.type === "COUNSELING"
                                        ? "bg-amber-50 text-amber-800 border-amber-200"
                                        : "bg-[#F0FDFA] text-[#00736E] border-[#99F6E4]"
                                    }`}
                                  >
                                    {sig.label}
                                  </span>
                                ))}
                              </div>
                            )}
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {goal.rationale}
                            </p>
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            {goal.isLinked ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Đã gắn chính thức</span>
                              </span>
                            ) : goal.alignmentLevel === "HIGH" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <span>Đề xuất gắn kết</span>
                              </span>
                            ) : goal.alignmentLevel === "MEDIUM" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 text-[#00736E] border border-teal-200">
                                <span>Có liên quan</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                Độc lập
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ach.cls}`}
                            >
                              {ach.text}
                            </span>
                            {goal.signedByTeacher && (
                              <div className="text-[11px] text-emerald-700 mt-1">
                                GVCN đã ký duyệt
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                            {holland?.id ? (
                              <button
                                type="button"
                                disabled={togglingGoalId === goal.id}
                                onClick={() => handleToggleGoalLink(goal)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                                  goal.isLinked
                                    ? "bg-white text-slate-600 border-[#E2E8F0] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                                    : "bg-[#003B3A] text-white border-[#003B3A] hover:bg-[#005250]"
                                }`}
                              >
                                {goal.isLinked ? (
                                  <>
                                    <Unlink2 className="w-3 h-3" />
                                    <span>Bỏ gắn</span>
                                  </>
                                ) : (
                                  <>
                                    <Link2 className="w-3 h-3" />
                                    <span>Gắn kết</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Chưa có Holland</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section 4: Career Intensive Counseling Log (from Counseling Teacher / Tổ TLHN) */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-[#008B85]" />
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Nhật ký Theo dõi Tư vấn Hướng nghiệp Chuyên sâu (GV Tư vấn / Tổ TLHN)
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-slate-700 tabular-nums">
                  {guidance?.sessionCount || 0} buổi
                </span>
              </div>
              {guidance?.latestLevel && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getTrackingLevelBadge(
                    guidance.latestLevel
                  )}`}
                >
                  Trạng thái gần nhất: {guidance.latestLevel}
                </span>
              )}
            </div>

            {!guidance || guidance.sessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Chưa có buổi tư vấn hướng nghiệp chuyên sâu nào được GV Tư vấn ghi nhận cho học sinh này.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {guidance.sessions.map((session, idx) => (
                  <div key={session.id || idx} className="p-4 space-y-2.5 hover:bg-[#F8FAFC]/60 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#003B3A]">
                          {session.periodName || `Buổi tư vấn #${guidance.sessions.length - idx}`}
                        </span>
                        {session.counselorName && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                            <UserCheck className="w-3 h-3 text-[#008B85]" />
                            {session.counselorName}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {formatViDate(session.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getTrackingLevelBadge(
                          session.trackingLevel
                        )}`}
                      >
                        {session.trackingLevel || "Đang theo dõi"}
                      </span>
                    </div>

                    {session.discussion && (
                      <div className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {session.discussion}
                      </div>
                    )}

                    {session.homework && (
                      <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-3 py-2 text-xs text-[#003B3A]">
                        <span className="font-semibold">Nhiệm vụ sau buổi tư vấn: </span>
                        <span>{session.homework}</span>
                      </div>
                    )}

                    {session.tools && session.tools.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] text-slate-500">Công cụ tham khảo:</span>
                        {session.tools.map((tool, tIdx) => (
                          <span
                            key={tIdx}
                            className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
