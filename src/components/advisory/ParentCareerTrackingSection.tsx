"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Compass,
  CheckCircle2,
  MessageSquareText,
  Target,
  Calendar,
  UserCheck,
  Send,
  RefreshCw,
  BookOpen,
  AlertCircle,
  HeartHandshake
} from "lucide-react"
import TeacherHollandResultViewer from "@/components/advisory/TeacherHollandResultViewer"
import type {
  MappedStudentGoal,
  PeriodicEvaluationBasis
} from "@/lib/advisory/holland-goal-mapping"
import type { CareerIntensiveGuidanceSummary } from "@/lib/advisory/career-intensive-sync"

interface ParentCareerTrackingSectionProps {
  studentId: string
  studentCode?: string
  studentName?: string
  className?: string
  homeroomTeacherName?: string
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

function getLevelBadge(level?: string) {
  const n = (level || "").toLowerCase()
  if (n.includes("đạt") || n.includes("tốt") || n.includes("hoàn thành")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200"
  }
  if (n.includes("ưu tiên") || n.includes("cần hỗ trợ")) {
    return "bg-rose-50 text-rose-700 border-rose-200"
  }
  return "bg-amber-50 text-amber-800 border-amber-200"
}

export default function ParentCareerTrackingSection({
  studentId,
  studentCode,
  studentName = "Học sinh",
  className = "",
  homeroomTeacherName = "GVCN"
}: ParentCareerTrackingSectionProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [holland, setHolland] = useState<any | null>(null)
  const [guidance, setGuidance] = useState<CareerIntensiveGuidanceSummary | null>(null)
  const [mappedGoals, setMappedGoals] = useState<MappedStudentGoal[]>([])
  const [basis, setBasis] = useState<PeriodicEvaluationBasis | null>(null)

  const [parentFeedback, setParentFeedback] = useState("")
  const [savingFeedback, setSavingFeedback] = useState(false)
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null)

  const loadCareerData = useCallback(async () => {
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
        throw new Error(json.error || "Không thể tải dữ liệu hướng nghiệp của con")
      }
      setHolland(json.latestCompleted || null)
      setGuidance(json.careerIntensiveGuidance || null)
      setMappedGoals(Array.isArray(json.mappedGoals) ? json.mappedGoals : [])
      setBasis(json.periodicEvaluationBasis || null)
      setParentFeedback(json.latestCompleted?.parentFeedback || "")
    } catch (err: any) {
      setError(err?.message || "Lỗi kết nối khi tải hồ sơ hướng nghiệp")
    } finally {
      setLoading(false)
    }
  }, [studentId, studentCode])

  useEffect(() => {
    setFeedbackNotice(null)
    loadCareerData()
  }, [loadCareerData])

  const handleSubmitParentFeedback = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!holland?.id) return
    setSavingFeedback(true)
    setFeedbackNotice(null)
    try {
      const res = await fetch("/api/advisory/holland", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: holland.id,
          action: "PARENT_FEEDBACK",
          parentFeedback: parentFeedback.trim()
        })
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể gửi phản hồi đồng hành")
      }
      setFeedbackNotice("Đã xác nhận xem báo cáo hướng nghiệp và gửi ý kiến đồng hành đến GVCN.")
      await loadCareerData()
    } catch (err: any) {
      setFeedbackNotice(err?.message || "Lỗi gửi phản hồi")
    } finally {
      setSavingFeedback(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
        Đang tải hồ sơ Hướng nghiệp & Khảo sát Holland của {studentName}...
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-rose-50 rounded-2xl border border-rose-200 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={loadCareerData}
          className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    )
  }

  const careerGoals = mappedGoals.filter(g => g.isLinked || g.isCareerRelated)

  return (
    <div className="space-y-4">
      {/* 1. Unified 3-Pillar Career Progress Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">1. Khảo sát Holland (RIASEC)</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  holland
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                }`}
              >
                {holland ? "Đã công bố" : "Chưa có báo cáo"}
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[#003B3A]">
                {holland?.hollandCode || "—"}
              </span>
              {holland?.submittedAt && (
                <span className="text-[11px] text-slate-500">
                  Ngày {formatViDate(holland.submittedAt)}
                </span>
              )}
            </div>
            {basis?.recommendedCombos && basis.recommendedCombos.length > 0 && (
              <p className="text-[11px] text-[#00736E] font-semibold mt-1 line-clamp-1">
                Tổ hợp gợi ý: {basis.recommendedCombos.slice(0, 3).join(" • ")}
              </p>
            )}
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">2. Tư vấn Hướng nghiệp chuyên sâu</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  guidance && guidance.sessionCount > 0
                    ? getLevelBadge(guidance.latestLevel)
                    : "bg-slate-100 text-slate-500 border-slate-200"
                }`}
              >
                {guidance && guidance.sessionCount > 0
                  ? guidance.latestLevel || "Đang theo dõi"
                  : "Chưa có buổi"}
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[#003B3A]">
                {guidance?.sessionCount || 0} buổi
              </span>
              {guidance?.sessions?.[0]?.periodName && (
                <span className="text-[11px] text-slate-500">
                  Gần nhất: {guidance.sessions[0].periodName}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
              {guidance?.sessions?.[0]?.counselorName
                ? `GV tư vấn: ${guidance.sessions[0].counselorName}`
                : "Theo dõi tiến trình định hướng cùng Tổ Tâm lý – Hướng nghiệp"}
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">3. Mục tiêu định hướng liên quan</span>
              <button
                type="button"
                onClick={loadCareerData}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00736E] hover:text-[#003B3A] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Làm mới</span>
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[#003B3A]">
                {careerGoals.length} mục tiêu
              </span>
              <span className="text-[11px] text-slate-500">
                / {mappedGoals.length} mục tiêu năm học
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {holland?.parentAcknowledged
                ? "Phụ huynh đã xác nhận đồng hành hướng nghiệp"
                : "Mời Quý Phụ huynh xem và gửi ý kiến đồng hành bên dưới"}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Interactive Holland RIASEC Result Viewer */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#003B3A]" />
            <h3 className="text-sm font-bold text-[#003B3A]">
              Kết quả Khảo sát Holland (RIASEC) & Gợi ý Ngành nghề của {studentName}
            </h3>
          </div>
          {holland?.hollandCode && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#003B3A] text-[#5EEAD4] tabular-nums">
              Mã {holland.hollandCode}
            </span>
          )}
        </div>
        <div className="p-4">
          {holland ? (
            <TeacherHollandResultViewer
              compactHeader
              data={{
                studentName,
                studentCode,
                className,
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
            <div className="py-8 text-center text-xs text-slate-500 space-y-1">
              <Compass className="w-7 h-7 mx-auto text-slate-300" />
              <p className="font-semibold text-slate-700">
                Chưa có báo cáo Khảo sát Holland công bố cho {studentName}
              </p>
              <p>
                Khi con hoàn thành bài khảo sát Holland và GVCN ({homeroomTeacherName}) công bố kết quả, hồ sơ chi tiết sẽ tự động hiển thị tại đây.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 3. Advisor Review & Parent Companion Feedback */}
      {holland && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#008B85]" />
              <h3 className="text-sm font-bold text-[#003B3A]">
                Nhận định Cố vấn & Phản hồi Đồng hành của Gia đình
              </h3>
            </div>
            {holland.parentAcknowledged && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                <span>Gia đình đã xác nhận</span>
              </span>
            )}
          </div>
          <div className="p-4 space-y-3">
            {holland.advisorReviewNote && (
              <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] p-3 text-xs text-[#003B3A] leading-relaxed">
                <div className="font-bold mb-1">
                  Nhận định định hướng từ GVCN / Cố vấn ({holland.advisorName || homeroomTeacherName}):
                </div>
                <p>{holland.advisorReviewNote}</p>
              </div>
            )}

            <form onSubmit={handleSubmitParentFeedback} className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Ý kiến & cam kết đồng hành hướng nghiệp của Quý Phụ huynh cùng con
              </label>
              <textarea
                rows={2}
                value={parentFeedback}
                onChange={e => setParentFeedback(e.target.value)}
                placeholder="Chia sẻ quan sát sở thích tại nhà, nguyện vọng gia đình hoặc nội dung muốn trao đổi thêm cùng GVCN / Tổ TLHN..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  {feedbackNotice ? (
                    <span className="text-emerald-700 font-semibold">{feedbackNotice}</span>
                  ) : (
                    <span className="text-slate-500">
                      Phản hồi sẽ được gửi trực tiếp tới GVCN ({homeroomTeacherName}).
                    </span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={savingFeedback}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>
                    {savingFeedback
                      ? "Đang gửi..."
                      : holland.parentAcknowledged
                      ? "Cập nhật ý kiến đồng hành"
                      : "Xác nhận xem & Gửi ý kiến"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Career-Linked SMART Goals */}
      {careerGoals.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2">
            <Target className="w-4 h-4 text-[#008B85]" />
            <h3 className="text-sm font-bold text-[#003B3A]">
              Mục tiêu SMART của con gắn với định hướng nghề nghiệp ({careerGoals.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white">
                    Mục tiêu của con
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">
                    Mối liên hệ với Holland & Tư vấn
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                    Trạng thái
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {careerGoals.map(g => (
                  <tr key={g.id} className="hover:bg-[#F8FAFC] transition-colors align-middle">
                    <td className="py-2.5 px-3">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] mb-1">
                        {g.categoryLabel}
                      </span>
                      <div className="font-semibold text-slate-900">{g.targetText}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600">{g.rationale}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          g.achievementLevel === "DAT"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {g.achievementLevel === "DAT" ? "Đạt mục tiêu" : "Đang tiến triển"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Career Intensive Counseling Sessions Log */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-[#008B85]" />
            <h3 className="text-sm font-bold text-[#003B3A]">
              Nhật ký Tư vấn Hướng nghiệp Chuyên sâu ({guidance?.sessionCount || 0} buổi)
            </h3>
          </div>
          {guidance?.latestLevel && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getLevelBadge(
                guidance.latestLevel
              )}`}
            >
              Trạng thái: {guidance.latestLevel}
            </span>
          )}
        </div>
        {!guidance || guidance.sessions.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Chưa ghi nhận buổi tư vấn hướng nghiệp chuyên sâu nào từ Tổ Tâm lý – Hướng nghiệp cho {studentName}.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {guidance.sessions.map((s, idx) => (
              <div key={s.id || idx} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#003B3A]">
                      {s.periodName || `Buổi tư vấn #${guidance.sessions.length - idx}`}
                    </span>
                    {s.counselorName && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                        <UserCheck className="w-3 h-3 text-[#008B85]" />
                        {s.counselorName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                      <Calendar className="w-3 h-3" />
                      {formatViDate(s.createdAt)}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getLevelBadge(
                      s.trackingLevel
                    )}`}
                  >
                    {s.trackingLevel || "Đang theo dõi"}
                  </span>
                </div>
                {s.discussion && (
                  <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                    {s.discussion}
                  </p>
                )}
                {s.homework && (
                  <div className="rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] px-3 py-2 text-[#003B3A]">
                    <span className="font-semibold">Nhiệm vụ con thực hiện sau buổi tư vấn: </span>
                    <span>{s.homework}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
