"use client"
import { notify } from "@/lib/notify";
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";

import { useState, useEffect } from "react"
import Link from "next/link"
import {
  BookOpen, Calendar, User, Clock, AlertCircle, CheckCircle2,
  Sparkles, ArrowRight, MessageSquare, ShieldCheck, RefreshCw, ChevronRight, HelpCircle,
  Table, LayoutGrid, Edit3, Save, X, Feather, Star, Heart, Smile, Target, ClipboardList
} from "lucide-react"
import TriPartyWorkflowBanner from "@/components/advisory/TriPartyWorkflowBanner"

export default function StudentConsultationDiaryPage() {
  const [studentId, setStudentId] = useState("")
  const [studentName, setStudentName] = useState("")
  const [studentCode, setStudentCode] = useState("")
  const [className, setClassName] = useState("")
  const [academicYearId, setAcademicYearId] = useState("")

  const [consultations, setConsultations] = useState<any[]>([])
  const [reflections, setReflections] = useState<any[]>([])
  const [careerGuidance, setCareerGuidance] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"consultations" | "reflections" | "career_intensive">("consultations")
  const [viewMode, setViewMode] = useState<"table" | "cards">("table")

  // Modal Student Self-Reflection State for Consultation Session (Type A - Phản hồi sau tư vấn)
  const [selectedLog, setSelectedLog] = useState<any>(null)
  const [reflectionText, setReflectionText] = useState("")
  const [listenedScore, setListenedScore] = useState(5)
  const [understoodNextStep, setUnderstoodNextStep] = useState("Hiểu rõ các bước cần làm")
  const [goalSuitability, setGoalSuitability] = useState("Phù hợp với năng lực & kế hoạch")
  const [supportRequestText, setSupportRequestText] = useState("")
  const [wantsMoreDiscussion, setWantsMoreDiscussion] = useState(false)
  const [sharePostConsultWithParent, setSharePostConsultWithParent] = useState(true)
  const [savingReflection, setSavingReflection] = useState(false)
  const [toastMessage, setToastMessage] = useState("")

  // Form State for Type B - Tự đánh giá thực hiện mục tiêu (Tab 2)
  const [feeling, setFeeling] = useState("HAPPY")
  const [selfRating, setSelfRating] = useState(5)
  const [standaloneText, setStandaloneText] = useState("")
  const [resultsAndEvidence, setResultsAndEvidence] = useState("")
  const [standaloneDifficulties, setStandaloneDifficulties] = useState("")
  const [supportNeededText, setSupportNeededText] = useState("")
  const [adjustmentProposal, setAdjustmentProposal] = useState("")
  const [shareWithParent, setShareWithParent] = useState(false)
  const [savingStandalone, setSavingStandalone] = useState(false)

  useEffect(() => {
    fetch("/api/hocsinh/me", { cache: "no-store" })
      .then(r => {
        if (!r.ok) {
          window.location.href = "/login"
          return null
        }
        return r.json()
      })
      .then(data => {
        if (data && data.studentCode) {
          const sId = data.id || data.studentId
          setStudentId(sId)
          setStudentName(data.studentName || "Học sinh")
          setStudentCode(data.studentCode || "")
          setClassName(data.className || "")
          localStorage.setItem("currentStudent", JSON.stringify(data))
          loadConsultationLogs(sId, data.studentCode)
          loadStandaloneReflections(sId)
          loadCareerIntensiveGuidance(sId, data.studentCode)
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))

    if (typeof window !== "undefined") {
      const storedYear = localStorage.getItem("selectedAcademicYear") || ""
      setAcademicYearId(storedYear)
    }
  }, [])

  async function loadConsultationLogs(sId: string, sCode: string) {
    if (!sId && !sCode) return
    try {
      setLoading(true)
      const res = await fetch(`/api/advisory/consultations?studentId=${sId}&studentCode=${sCode}&_t=${Date.now()}`, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setConsultations(Array.isArray(data) ? data : [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function loadStandaloneReflections(sId: string) {
    if (!sId) return
    try {
      const res = await fetch("/api/advisory/reflections?studentId=" + sId, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setReflections(Array.isArray(data) ? data : [])
      }
    } catch (e) {
      console.error(e)
    }
  }

  async function loadCareerIntensiveGuidance(sId: string, sCode: string) {
    if (!sId && !sCode) return
    try {
      const res = await fetch(
        `/api/advisory/psych-suite?studentId=${encodeURIComponent(sId)}&studentCode=${encodeURIComponent(sCode)}&_t=${Date.now()}`,
        { cache: "no-store" }
      )
      if (res.ok) {
        const data = await res.json()
        setCareerGuidance(data?.careerIntensiveGuidance || null)
      }
    } catch (e) {
      console.error(e)
    }
  }

  function handleOpenReflectionModal(log: any) {
    setSelectedLog(log)
    setReflectionText(log.studentReflection || "")
  }

  async function handleSaveReflection() {
    if (!selectedLog) return
    try {
      setSavingReflection(true)
      const [res] = await Promise.all([
        fetch("/api/advisory/consultations", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedLog.id,
            studentReflection: reflectionText
          })
        }),
        fetch("/api/advisory/student-feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            studentCode,
            studentName,
            className,
            schoolYear: academicYearId || currentSchoolYearLabel(),
            feedbackType: "POST_CONSULTATION",
            consultationId: selectedLog.id,
            feelingAfter: reflectionText,
            listenedScore,
            understoodNextStep,
            goalSuitability,
            supportRequestText,
            wantsMoreDiscussion,
            shareWithParent: sharePostConsultWithParent,
          })
        })
      ])

      if (res.ok) {
        setToastMessage("Đã gửi phản hồi sau buổi tư vấn thành công! Kết quả đã đồng bộ sang GVCN.")
        setTimeout(() => setToastMessage(""), 4000)
        setSelectedLog(null)
        loadConsultationLogs(studentId, studentCode)
      } else {
        notify("Cập nhật không thành công, vui lòng thử lại.")
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSavingReflection(false)
    }
  }

  async function handleSaveStandaloneReflection() {
    if (!standaloneText.trim()) {
      notify("Vui lòng nhập việc đã thực hiện đối với mục tiêu của em nhé!")
      return
    }
    try {
      setSavingStandalone(true)
      const [res] = await Promise.all([
        fetch("/api/advisory/reflections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            academicYearId,
            feeling,
            selfRating,
            reflectionText: `${standaloneText}${resultsAndEvidence ? ` | Kết quả & minh chứng: ${resultsAndEvidence}` : ""}`,
            difficulties: `${standaloneDifficulties}${supportNeededText ? ` | Cần hỗ trợ: ${supportNeededText}` : ""}`,
            shareWithParent
          })
        }),
        fetch("/api/advisory/student-feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            studentCode,
            studentName,
            className,
            schoolYear: academicYearId || currentSchoolYearLabel(),
            feedbackType: "GOAL_SELF_ASSESSMENT",
            actionsTaken: standaloneText,
            resultsAndEvidence,
            difficultiesText: standaloneDifficulties,
            supportNeededText,
            adjustmentProposal,
            shareWithParent,
          })
        })
      ])

      if (res.ok) {
        setStandaloneText("")
        setResultsAndEvidence("")
        setStandaloneDifficulties("")
        setSupportNeededText("")
        setAdjustmentProposal("")
        setToastMessage("Đã lưu phiếu Tự đánh giá thực hiện mục tiêu thành công!")
        setTimeout(() => setToastMessage(""), 4000)
        loadStandaloneReflections(studentId)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSavingStandalone(false)
    }
  }

  async function handleToggleShareReflection(refItem: any) {
    try {
      const nextShare = !refItem.shareWithParent
      const res = await fetch("/api/advisory/reflections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: refItem.id,
          shareWithParent: nextShare
        })
      })
      if (res.ok) {
        setToastMessage(
          nextShare
            ? "Đã bật chia sẻ phiếu tự phản tư này với Ba Mẹ!"
            : "Đã chuyển phiếu tự phản tư sang chế độ chỉ gửi riêng cho CVHT."
        )
        setTimeout(() => setToastMessage(""), 3500)
        loadStandaloneReflections(studentId)
      }
    } catch (e) {
      console.error(e)
    }
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 font-sans text-slate-800 pb-20">
      
      {/* Sky-Line Academic Ledger Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#003B3A] text-[#5EEAD4]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Cố vấn học tập • Nhật ký 1:1 & Tự phản chiếu</span>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#003B3A]">
              Nhật ký Cố vấn GVCN & Tự đánh giá học sinh
            </h1>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Theo dõi nội dung các buổi cố vấn 1:1 cùng GVCN, gửi tự đánh giá sau buổi gặp và lưu lại nhật ký phản chiếu học tập.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-[#F8FAFC] px-4 py-2.5 rounded-xl border border-[#E2E8F0] shrink-0 tabular-nums">
            <div className="w-9 h-9 rounded-lg bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">Tổng buổi tham vấn 1:1</span>
              <span className="text-lg font-bold text-[#003B3A]">{consultations.length} buổi</span>
            </div>
          </div>
        </div>

        {/* Unified Student Advisory Navigation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <Link
              href="/hocsinh/portal/muc-tieu"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-[#003B3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Target className="w-3.5 h-3.5" />
              <span>1. Mục tiêu SMART</span>
            </Link>
            <Link
              href="/hocsinh/portal/nhat-ky-co-van"
              className="px-3 py-1.5 rounded-lg bg-[#003B3A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>2. Nhật ký cố vấn & Phản chiếu</span>
            </Link>
            <Link
              href="/hocsinh/portal/khao-sat-holland"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-[#003B3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>3. Khảo sát Holland</span>
            </Link>
          </div>
        </div>
      </div>

      {toastMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Lịch hẹn 1:1 & Nhắc việc từ CVHT */}
      {consultations.length > 0 && (
        <div className="bg-gradient-to-r from-teal-50 via-emerald-50/70 to-amber-50/60 rounded-3xl p-4 sm:p-5 border border-teal-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-[#003B3A] text-amber-300 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-900 text-white">
                  Phiên 1:1 gần nhất: {consultations[0]?.meetingDate ? new Date(consultations[0].meetingDate).toLocaleDateString("vi-VN") : "—"}
                </span>
                {consultations[0]?.deadline && (
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950">
                    ⏰ Hạn hoàn thành cam kết: {new Date(consultations[0].deadline).toLocaleDateString("vi-VN")}
                  </span>
                )}
              </div>
              <p className="text-xs font-extrabold text-slate-900">
                🚀 Cam kết hành động 1:1: "{consultations[0]?.nextActions || "Tiếp tục thực hiện kế hoạch mục tiêu tuần này"}"
              </p>
              {consultations[0]?.parentFeedback && (
                <p className="text-[11px] font-bold text-teal-800">
                  👨‍👩‍👧 Lời nhắn đồng hành từ Ba Mẹ: "{consultations[0].parentFeedback}"
                </p>
              )}
            </div>
          </div>
          {!consultations[0]?.studentReflection && (
            <button
              onClick={() => handleOpenReflectionModal(consultations[0])}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0 shadow-xs transition-all"
            >
              <Feather className="w-4 h-4" />
              <span>Viết phản tư sau buổi 1:1</span>
            </button>
          )}
        </div>
      )}

      {/* Main Tab Navigation Header */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        <button
          onClick={() => setActiveTab("consultations")}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all ${
            activeTab === "consultations"
              ? "bg-[#003B3A] text-white shadow-md"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="w-4 h-4 text-amber-300" />
          <span>A. Phản hồi sau tư vấn 1:1 ({consultations.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("reflections")}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === "reflections"
              ? "bg-[#003B3A] text-white shadow-md"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Feather className="w-4 h-4 text-amber-300" />
          <span>B. Tự đánh giá thực hiện mục tiêu ({reflections.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("career_intensive")}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === "career_intensive"
              ? "bg-[#003B3A] text-white shadow-md"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ClipboardList className="w-4 h-4 text-[#5EEAD4]" />
          <span>
            C. Tiến trình tư vấn Hướng nghiệp chuyên sâu ({careerGuidance?.sessionCount ?? 0})
          </span>
        </button>
      </div>

      {/* TAB 1: NHẬT KÝ CỐ VẤN GVCN & TỰ ĐÁNH GIÁ SAU CỐ VẤN */}
      {activeTab === "consultations" && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-[#003B3A] uppercase flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-amber-500" />
                <span>Bảng Nhật Ký Tham Vấn Chi Tiết & Tự Đánh Giá Đồng Bộ GVCN</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Xem lại 6 trường nội dung từ GVCN và thực hiện Tự Đánh Giá để đồng bộ trực tiếp vào Sổ quan sát của Thầy/Cô GVCN.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  onClick={() => setViewMode("table")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                    viewMode === "table" ? "bg-[#003B3A] text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>Dạng Bảng</span>
                </button>
                <button
                  onClick={() => setViewMode("cards")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                    viewMode === "cards" ? "bg-[#003B3A] text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Dạng Thẻ</span>
                </button>
              </div>

              <button
                onClick={() => loadConsultationLogs(studentId, studentCode)}
                className="p-2 rounded-xl bg-teal-50 text-teal-800 hover:bg-teal-100 transition-all"
                title="Làm mới dữ liệu"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-xs text-teal-800 font-extrabold animate-pulse space-y-2">
              <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p>Đang tải dữ liệu nhật ký tham vấn cố vấn...</p>
            </div>
          ) : consultations.length === 0 ? (
            <div className="py-16 text-center space-y-3 border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50/50">
              <div className="w-14 h-14 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center mx-auto text-2xl font-bold">
                📖
              </div>
              <h4 className="text-sm font-black text-slate-800">Chưa có nhật ký tham vấn nào được ghi nhận</h4>
              <p className="text-xs text-slate-500 font-medium max-w-md mx-auto leading-relaxed">
                Hiện tại Thầy/Cô GVCN chưa lưu nhật ký tham vấn trực tiếp nào cho em. Khi có buổi gặp cố vấn, thông tin làm việc sẽ tự động hiển thị đầy đủ tại đây.
              </p>
            </div>
          ) : viewMode === "table" ? (
            
            /* TABLE VIEW */
            <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-xs">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="border-b text-[11px] font-semibold">
                    <th className="p-3.5 border-r border-white/15 w-12 text-center font-semibold">STT</th>
                    <th className="p-3.5 border-r border-white/15 w-32 font-semibold">1. Ngày gặp</th>
                    <th className="p-3.5 border-r border-white/15 min-w-[180px] font-semibold">2. Nội dung trao đổi</th>
                    <th className="p-3.5 border-r border-white/15 min-w-[160px] font-semibold">3. Khó khăn ghi nhận</th>
                    <th className="p-3.5 border-r border-white/15 min-w-[180px] font-semibold">4. Hành động tiếp theo</th>
                    <th className="p-3.5 border-r border-white/15 w-28 font-semibold">5. Thời hạn</th>
                    <th className="p-3.5 border-r border-white/15 min-w-[140px] font-semibold">6. Ghi chú</th>
                    <th className="p-3.5 min-w-[200px] bg-[#003B3A] text-amber-200 font-semibold">7. Tự đánh giá sau buổi cố vấn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] font-semibold text-slate-800">
                  {consultations.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 border-r border-slate-200 text-center font-black text-slate-500 align-top">
                        #{consultations.length - idx}
                      </td>
                      
                      {/* 1. Ngày gặp */}
                      <td className="p-3.5 border-r border-slate-200 font-black text-slate-900 align-top bg-slate-50/50">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>{item.meetingDate ? new Date(item.meetingDate).toLocaleDateString("vi-VN") : "—"}</span>
                        </div>
                        <span className="text-[10px] text-teal-800 font-bold block mt-1">
                          GV: {item.evaluatorName || item.teacher?.teacherName || "GVCN"}
                        </span>
                      </td>

                      {/* 2. Nội dung trao đổi */}
                      <td className="p-3.5 border-r border-slate-200 align-top">
                        <div className="p-2.5 rounded-xl bg-teal-50/60 border border-teal-200/70 text-teal-950 font-bold leading-relaxed whitespace-pre-line">
                          {item.content || "Chưa ghi nhận nội dung"}
                        </div>
                      </td>

                      {/* 3. Khó khăn ghi nhận */}
                      <td className="p-3.5 border-r border-slate-200 align-top">
                        <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-amber-950 font-bold leading-relaxed whitespace-pre-line">
                          {item.difficulties || "Không có khó khăn phát sinh"}
                        </div>
                      </td>

                      {/* 4. Hành động tiếp theo */}
                      <td className="p-3.5 border-r border-slate-200 align-top">
                        <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 font-bold leading-relaxed whitespace-pre-line">
                          {item.nextActions || "Tiếp tục kế hoạch hiện tại"}
                        </div>
                      </td>

                      {/* 5. Thời hạn */}
                      <td className="p-3.5 border-r border-slate-200 align-top">
                        <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-black border border-rose-200 block text-center">
                          {item.deadline ? new Date(item.deadline).toLocaleDateString("vi-VN") : "Theo tiến độ"}
                        </span>
                      </td>

                      {/* 6. Ghi chú */}
                      <td className="p-3.5 border-r border-slate-200 align-top italic text-slate-700">
                        {item.notes ? '"' + item.notes + '"' : <span className="text-slate-400 font-normal">- Chưa có ghi chú</span>}
                      </td>

                      {/* 7. Tự đánh giá của Học sinh sau tham vấn */}
                      <td className="p-3.5 align-top space-y-2 bg-amber-50/20">
                        {item.studentReflection ? (
                          <div className="p-2.5 rounded-xl bg-emerald-100/80 border border-emerald-300 text-emerald-950 font-bold leading-relaxed space-y-1.5 shadow-2xs">
                            <span className="text-[10px] font-black text-emerald-900 uppercase block">💬 Đã tự đánh giá:</span>
                            <p className="text-xs font-bold">"{item.studentReflection}"</p>
                            <button
                              onClick={() => handleOpenReflectionModal(item)}
                              className="text-[10px] text-teal-800 hover:underline font-black flex items-center gap-1 pt-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Chỉnh sửa tự đánh giá</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleOpenReflectionModal(item)}
                            className="w-full p-2.5 rounded-xl bg-amber-400 text-slate-950 font-black hover:bg-amber-500 transition-all text-xs flex items-center justify-center gap-1.5 shadow-2xs"
                          >
                            <Feather className="w-4 h-4" />
                            <span>+ Tự Đánh Giá Sau Cố Vấn</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (

            /* CARDS VIEW */
            <div className="space-y-6">
              {consultations.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-xs hover:shadow-md transition-all space-y-4"
                >
                  {/* Header Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-[#003B3A] text-white text-xs font-black flex items-center justify-center shrink-0">
                        #{consultations.length - idx}
                      </span>
                      <div>
                        <span className="text-[10px] font-black text-slate-400 block">1. NGÀY GẶP CỐ VẤN</span>
                        <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-teal-600" />
                          <span>{item.meetingDate ? new Date(item.meetingDate).toLocaleDateString("vi-VN") : "Chưa có ngày"}</span>
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-teal-50 text-teal-900 border border-teal-200 text-xs font-black flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>{item.evaluatorName || item.teacher?.teacherName || "Giáo Viên Chủ Nhiệm"}</span>
                      </span>
                    </div>
                  </div>

                  {/* 6 Fields Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1.5">
                      <span className="text-[10px] font-black text-teal-950 uppercase tracking-wider block">💬 2. NỘI DUNG TRAO ĐỔI:</span>
                      <p className="text-xs font-bold text-teal-950 leading-relaxed whitespace-pre-line">{item.content || "Chưa ghi nhận nội dung"}</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                      <span className="text-xs font-semibold text-amber-900 block">3. Khó khăn ghi nhận:</span>
                      <p className="text-xs font-bold text-amber-950 leading-relaxed whitespace-pre-line">{item.difficulties || "Không có khó khăn phát sinh"}</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-1.5">
                      <span className="text-xs font-semibold text-emerald-900 block">4. Hành động tiếp theo:</span>
                      <p className="text-xs font-bold text-emerald-950 leading-relaxed whitespace-pre-line">{item.nextActions || "Tiếp tục duy trì kế hoạch"}</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">5. Thời hạn hoàn thành:</span>
                        <span className="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[11px] font-black border border-rose-200">
                          {item.deadline ? new Date(item.deadline).toLocaleDateString("vi-VN") : "Theo tiến độ"}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-700 font-semibold italic">
                        📝 6. GHI CHÚ TỪ GVCN: {item.notes ? '"' + item.notes + '"' : <span className="text-slate-400 font-normal">- Chưa có ghi chú</span>}
                      </div>
                    </div>
                  </div>

                  {/* 7. Student Self Reflection Card */}
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                        <Feather className="w-4 h-4 text-amber-600" />
                        <span>7. Tự đánh giá của học sinh sau buổi cố vấn:</span>
                      </span>

                      <button
                        onClick={() => handleOpenReflectionModal(item)}
                        className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 text-xs font-black hover:bg-amber-500 transition-all shadow-2xs flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{item.studentReflection ? "Chỉnh Sửa Đánh Giá" : "+ Tự Đánh Giá Sau Cố Vấn"}</span>
                      </button>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-amber-200 text-xs font-bold text-amber-950 leading-relaxed">
                      {item.studentReflection ? (
                        <p>"{item.studentReflection}"</p>
                      ) : (
                        <p className="text-slate-400 font-medium italic">
                          Em chưa tự đánh giá sau buổi gặp này. Hãy nhấn nút "+ Tự Đánh Giá Sau Cố Vấn" để phản chiếu tiến độ thực hiện nhé!
                        </p>
                      )}
                    </div>
                  </div>

                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NHẬT KÝ TỰ PHẢN CHIẾU CÁ NHÂN (REFLECTION LOG) */}
      {activeTab === "reflections" && (
        <div className="space-y-6">
          
          {/* New Standalone Reflection Form */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#003B3A] uppercase flex items-center gap-2">
                <Feather className="w-5 h-5 text-amber-500" />
                <span>Viết Nhật Ký Tự Phản Chiếu Cá Nhân Mới</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Dành ít phút để ghi lại cảm xúc, rèn luyện kỹ năng và tự nhìn lại chặng đường học tập của bản thân.
              </p>
            </div>

            {/* Feeling Selector */}
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                Hôm nay em cảm thấy thế nào?
              </label>
              <div className="flex flex-wrap gap-2.5">
                {[
                  { id: "HAPPY", label: "😄 Vui vẻ & Hào hứng" },
                  { id: "NORMAL", label: "😊 Bình thường" },
                  { id: "STRESSED", label: "😰 Căng thẳng / Lo lắng" },
                  { id: "TIRED", label: "😴 Mệt mỏi" }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFeeling(item.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                      feeling === item.id
                        ? "bg-amber-100 border-amber-400 text-amber-950 shadow-2xs scale-105"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Self Rating Star Selection */}
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-800 uppercase tracking-wider block">
                Em tự đánh giá mức độ chủ động học tập / rèn luyện (1 - 5 sao):
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelfRating(star)}
                    className="p-2 rounded-xl hover:bg-amber-50 transition-all text-xl"
                  >
                    <Star className={`w-6 h-6 ${star <= selfRating ? "text-amber-500 fill-amber-500" : "text-slate-300"}`} />
                  </button>
                ))}
                <span className="text-xs font-black text-amber-600 ml-2">{selfRating} / 5 Sao</span>
              </div>
            </div>

            {/* Reflection Text & Difficulties Input (Mục VI.B) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-800 block">
                  Việc đã thực hiện đối với mục tiêu (*):
                </label>
                <textarea
                  rows={2}
                  value={standaloneText}
                  onChange={(e) => setStandaloneText(e.target.value)}
                  placeholder="Ghi rõ các hành động, bài tập hoặc kế hoạch em đã thực hiện..."
                  className="w-full p-3 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-teal-500 bg-white"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-800 block">
                  Kết quả đạt được và minh chứng:
                </label>
                <textarea
                  rows={2}
                  value={resultsAndEvidence}
                  onChange={(e) => setResultsAndEvidence(e.target.value)}
                  placeholder="Điểm kiểm tra, sản phẩm học tập, thói quen cải thiện..."
                  className="w-full p-3 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-teal-500 bg-white"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-800 block">
                  Khó khăn gặp phải (Không trừ điểm rèn luyện khi chia sẻ khó khăn):
                </label>
                <textarea
                  rows={2}
                  value={standaloneDifficulties}
                  onChange={(e) => setStandaloneDifficulties(e.target.value)}
                  placeholder="Những môn học, thói quen hoặc vướng mắc em đang gặp trở ngại..."
                  className="w-full p-3 rounded-2xl border border-slate-200 text-xs font-semibold focus:border-amber-500 bg-white"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-800 block">
                  Hỗ trợ cần thêm & Đề xuất điều chỉnh mục tiêu:
                </label>
                <input
                  type="text"
                  value={supportNeededText}
                  onChange={(e) => setSupportNeededText(e.target.value)}
                  placeholder="Hỗ trợ cần thêm từ GVCN / GVBM / Tổ TLHN..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white mb-2"
                />
                <input
                  type="text"
                  value={adjustmentProposal}
                  onChange={(e) => setAdjustmentProposal(e.target.value)}
                  placeholder="Đề xuất điều chỉnh mốc thời gian hoặc mục tiêu (nếu có)..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                />
              </div>
            </div>

            {/* Privacy Scope Selection (3-Tier Privacy Compliance) */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <span>5. Phạm vi chia sẻ phiếu tự phản tư:</span>
                </span>
                <p className="text-[11px] text-slate-500 font-medium">
                  Mặc định phiếu tự phản tư chỉ chia sẻ riêng với Thầy/Cô CVHT. Em có thể bật nếu muốn chia sẻ cùng Ba Mẹ.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-black text-slate-800 shrink-0 bg-white px-3.5 py-2 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  checked={shareWithParent}
                  onChange={e => setShareWithParent(e.target.checked)}
                  className="w-4 h-4 accent-[#003B3A] rounded"
                />
                <span>{shareWithParent ? "👨‍👩‍👧 Chia sẻ cùng Ba Mẹ" : "🔒 Chỉ gửi riêng cho CVHT"}</span>
              </label>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={handleSaveStandaloneReflection}
                disabled={savingStandalone || !standaloneText.trim()}
                className="px-6 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#004D4A] text-white font-black text-xs flex items-center gap-2 shadow-md transition-all disabled:opacity-50"
              >
                <Save className="w-4 h-4 text-amber-300" />
                <span>{savingStandalone ? "Đang lưu..." : "Lưu Nhật Ký Tự Phản Chiếu"}</span>
              </button>
            </div>
          </div>

          {/* Past Reflection Log Entries */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
            <h4 className="text-sm font-bold text-[#003B3A]">
              Lịch sử các bài tự phản chiếu cá nhân & phản hồi từ CVHT ({reflections.length})
            </h4>

            {reflections.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-medium text-xs bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                Em chưa lưu nhật ký tự phản chiếu cá nhân nào.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reflections.map((ref: any, idx: number) => (
                  <div key={ref.id || idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 font-sans">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-black text-slate-400 uppercase">
                        {ref.createdAt ? new Date(ref.createdAt).toLocaleDateString("vi-VN") : "—"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleShareReflection(ref)}
                          title="Nhấn để thay đổi quyền chia sẻ với Ba Mẹ"
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border transition-all ${
                            ref.shareWithParent
                              ? "bg-teal-100 text-teal-900 border-teal-300 hover:bg-teal-200"
                              : "bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300"
                          }`}
                        >
                          {ref.shareWithParent ? "👨‍👩‍👧 Chia sẻ PHHS" : "🔒 Riêng với CVHT"}
                        </button>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black border border-amber-200">
                          {ref.feeling === "HAPPY" ? "😄 Vui vẻ" : ref.feeling === "STRESSED" ? "😰 Lo lắng" : ref.feeling === "TIRED" ? "😴 Mệt mỏi" : "😊 Bình thường"}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs font-bold text-slate-900 leading-relaxed bg-white p-3 rounded-xl border border-slate-200/80">
                      "{ref.reflectionText || ref.content}"
                    </p>

                    {ref.difficulties && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-950">
                        <span className="font-black uppercase text-[10px] text-amber-800 block">⚠️ Khó khăn chia sẻ:</span>
                        "{ref.difficulties}"
                      </div>
                    )}

                    {ref.advisorFeedback && (
                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-bold text-teal-950 space-y-1">
                        <span className="text-[10px] font-black text-teal-800 uppercase block">
                          💬 Phản hồi & Khích lệ từ Thầy/Cô CVHT:
                        </span>
                        <p>"{ref.advisorFeedback}"</p>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-amber-600 font-bold pt-1">
                      <span>Tự đánh giá rèn luyện:</span>
                      <div className="flex items-center gap-1">
                        {[...Array(ref.selfRating || 5)].map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* TAB 3: TIẾN TRÌNH TƯ VẤN HƯỚNG NGHIỆP CHUYÊN SÂU */}
      {activeTab === "career_intensive" && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden tabular-nums">
          <div className="px-5 py-4 bg-[#003B3A] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm sm:text-base font-bold">
                Tiến trình tư vấn Hướng nghiệp chuyên sâu — {studentName}
              </h3>
              <p className="text-xs text-teal-100/90">
                Đồng bộ trực tiếp từ Sổ theo dõi Hướng nghiệp chuyên sâu (GV Tâm lý / Tổ TLHN) •{" "}
                {careerGuidance?.sessionCount ?? 0} buổi tư vấn
              </p>
            </div>
            <Link
              href="/hocsinh/portal/khao-sat-holland"
              className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
            >
              Mở Khảo sát Holland
            </Link>
          </div>

          <div className="p-4 sm:p-5 space-y-4 bg-[#F8FAFC]/60">
            {Array.isArray(careerGuidance?.assignedCounselors) &&
              careerGuidance.assignedCounselors.length > 0 && (
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#003B3A] inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#008B85]" />
                    <span>GV phụ trách hướng nghiệp:</span>
                  </span>
                  {careerGuidance.assignedCounselors.map((c: any) => (
                    <span
                      key={c.teacherId}
                      className="px-2.5 py-0.5 rounded-full bg-[#F0FDFA] text-[#00736E] border border-teal-200 font-semibold"
                    >
                      {c.teacherName}
                      {c.teacherCode ? ` (${c.teacherCode})` : ""}
                    </span>
                  ))}
                </div>
              )}

            {careerGuidance?.notes && (
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 text-xs">
                <div className="font-bold text-[#003B3A] mb-1">Thông tin tiếp nhận ban đầu</div>
                <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                  {careerGuidance.notes}
                </p>
              </div>
            )}

            {!careerGuidance?.sessions || careerGuidance.sessions.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-[#CBD5E1] p-8 text-center space-y-2">
                <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-[#003B3A]">
                  Chưa có buổi tư vấn Hướng nghiệp chuyên sâu nào được ghi nhận
                </p>
                <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                  Khi Giáo viên Tâm lý / Tổ Tâm lý – Hướng nghiệp cập nhật nhật ký buổi tư vấn, nội
                  dung trao đổi và nhiệm vụ sau buổi tư vấn sẽ tự động đồng bộ tại đây.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {careerGuidance.sessions.map((s: any, idx: number, arr: any[]) => (
                  <div
                    key={s.id || idx}
                    className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-white text-[11px] font-bold">
                          Buổi {arr.length - idx}
                        </span>
                        {s.periodName && (
                          <span className="text-xs font-bold text-slate-800">{s.periodName}</span>
                        )}
                        {s.createdAt && (
                          <span className="text-[11px] text-slate-500">
                            • {new Date(s.createdAt).toLocaleDateString("vi-VN")}
                          </span>
                        )}
                        {s.counselorName && (
                          <span className="text-[11px] text-slate-500">• {s.counselorName}</span>
                        )}
                      </div>
                      {s.trackingLevel && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          {s.trackingLevel}
                        </span>
                      )}
                    </div>

                    {Array.isArray(s.tools) && s.tools.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">Công cụ:</span>
                        {s.tools.map((tool: string) => (
                          <span
                            key={tool}
                            className="px-2 py-0.5 rounded-md bg-teal-50 text-[#00736E] border border-teal-200 text-[11px] font-medium"
                          >
                            {tool}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {s.discussion || s.comment}
                    </div>

                    {s.homework && (
                      <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 text-xs">
                        <div className="font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                          <ClipboardList className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                          <span>Nhiệm vụ sau buổi tư vấn</span>
                        </div>
                        <p className="text-amber-950/90 whitespace-pre-line leading-relaxed">
                          {s.homework}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL THỰC HIỆN TỰ ĐÁNH GIÁ SAU BUỔI CỐ VẤN */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in duration-150 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-800 font-black">
                  <Feather className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Tự Đánh Giá Sau Buổi Cố Vấn ({selectedLog.meetingDate ? new Date(selectedLog.meetingDate).toLocaleDateString("vi-VN") : ""})
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">Kết quả sẽ tự động đồng bộ sang Sổ quan sát của Thầy/Cô GVCN</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Context */}
            <div className="p-3.5 rounded-2xl bg-teal-50/80 border border-teal-200 text-xs font-semibold text-teal-950 space-y-1">
              <span className="text-[10px] font-black text-teal-800 uppercase block">🚀 Hành động GVCN giao:</span>
              <p className="font-bold">"{selectedLog.nextActions || "Tiếp tục duy trì kế hoạch học tập hiện tại"}"</p>
            </div>

            {/* Reflection Textarea & Structured Fields (Mục VI.A) */}
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-black text-slate-800 block mb-1">
                  Cảm nhận của em sau buổi tư vấn (*):
                </label>
                <textarea
                  rows={3}
                  value={reflectionText}
                  onChange={(e) => setReflectionText(e.target.value)}
                  placeholder="Chia sẻ cảm nhận và những điều em tâm đắc sau buổi trao đổi với Thầy/Cô..."
                  className="w-full p-3 rounded-2xl border border-slate-300 text-xs font-semibold focus:border-teal-500 bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Mức độ được lắng nghe (1–5):</label>
                  <select
                    value={listenedScore}
                    onChange={e => setListenedScore(Number(e.target.value))}
                    className="w-full p-2 rounded-xl border border-slate-300 font-bold"
                  >
                    {[5, 4, 3, 2, 1].map(n => (
                      <option key={n} value={n}>{n} / 5</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hiểu việc cần làm tiếp theo:</label>
                  <select
                    value={understoodNextStep}
                    onChange={e => setUnderstoodNextStep(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="Hiểu rõ các bước cần làm">Hiểu rõ các bước cần làm</option>
                    <option value="Hiểu cơ bản, cần hướng dẫn thêm">Hiểu cơ bản, cần hướng dẫn thêm</option>
                    <option value="Còn băn khoăn">Còn băn khoăn</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Độ phù hợp của mục tiêu:</label>
                  <select
                    value={goalSuitability}
                    onChange={e => setGoalSuitability(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300 font-bold"
                  >
                    <option value="Phù hợp với năng lực & kế hoạch">Phù hợp với năng lực & kế hoạch</option>
                    <option value="Khá thử thách, cần cố gắng">Khá thử thách, cần cố gắng</option>
                    <option value="Cần điều chỉnh lại">Cần điều chỉnh lại</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Ý kiến, đề nghị hỗ trợ hoặc mong muốn trao đổi thêm:
                </label>
                <input
                  type="text"
                  value={supportRequestText}
                  onChange={e => setSupportRequestText(e.target.value)}
                  placeholder="Ghi rõ nội dung em cần Thầy/Cô hỗ trợ thêm (nếu có)..."
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
                <label className="inline-flex items-center gap-2 mt-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wantsMoreDiscussion}
                    onChange={e => setWantsMoreDiscussion(e.target.checked)}
                    className="rounded border-slate-300 text-[#003B3A]"
                  />
                  Em mong muốn được đặt lịch trao đổi thêm với Thầy/Cô
                </label>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div className="text-[11px] text-slate-600">
                  <strong>Quyền chia sẻ với Phụ huynh (PHHS):</strong>{' '}
                  {sharePostConsultWithParent
                    ? 'Nội dung cảm nhận & kế hoạch hành động sẽ hiển thị trên Cổng PHHS của Ba Mẹ.'
                    : 'Chỉ gửi riêng cho Thầy/Cô GVCN/CVHT, không hiển thị trên Cổng PHHS.'}
                </div>
                <label className="inline-flex items-center gap-1.5 font-bold text-[#003B3A] shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sharePostConsultWithParent}
                    onChange={e => setSharePostConsultWithParent(e.target.checked)}
                    className="rounded border-slate-300 text-[#003B3A]"
                  />
                  Chia sẻ PHHS
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-extrabold text-xs hover:bg-slate-50 transition-all"
              >
                Hủy bỏ
              </button>
              <button
                onClick={handleSaveReflection}
                disabled={savingReflection || !reflectionText.trim()}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center gap-2 shadow-md transition-all disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingReflection ? "Đang lưu tự đánh giá..." : "Lưu & Đồng Bộ Sang GVCN"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
