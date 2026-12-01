"use client"
// @ts-nocheck

import { useState, useEffect } from "react"
import {
  Sparkles, Save, Heart, CheckCircle2, Compass, Send, BookOpen, User,
  Check, Info, CheckSquare, HelpCircle, Award, Feather, FileText, ArrowRight,
  ShieldCheck, Edit3, History, Clock, MessageSquare, AlertCircle, Users, Lock,
  Key, Target, Calendar, Flame, Play, RefreshCw
} from "lucide-react"
import Link from "next/link"
import { GoalMultiSelector } from "@/components/advisory/GoalMultiSelector"
import { K1GoalForm, K1GoalData } from "@/components/advisory/K1GoalForm"
import { GoalUnlockWizard } from "@/components/advisory/GoalUnlockWizard"
import { GoalUnlockCard } from "@/components/advisory/GoalUnlockCard"
import { AcademicComparisonWidget } from "@/components/advisory/AcademicComparisonWidget"
import { getGradeCategoryWeights, matchCategoryKey } from "@/lib/advisory/advisoryWeights"
import TriPartyWorkflowBanner from "@/components/advisory/TriPartyWorkflowBanner"
import StudentActionEvidencePanel from "@/components/advisory/StudentActionEvidencePanel"

export default function StudentGoalPortalPage() {
  const [studentId, setStudentId] = useState("")
  const [studentName, setStudentName] = useState("Học sinh Sky-Line")
  const [studentGrade, setStudentGrade] = useState("K8")
  const [gradeLevel, setGradeLevel] = useState("K8")
  const [className, setClassName] = useState("")
  const [academicYearId, setAcademicYearId] = useState("")
  
  // Subject Target List (Điểm số mục tiêu theo môn học đối sánh)
  const [subjectTargetList, setSubjectTargetList] = useState<Array<{ subjectName: string; targetScore: string }>>([
    { subjectName: "Toán học", targetScore: "8.5" },
    { subjectName: "Ngữ văn", targetScore: "8.0" },
    { subjectName: "Tiếng Anh", targetScore: "8.5" }
  ])
  
  const [activeStage, setActiveStage] = useState<1 | 2 | 3>(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toastMessage, setToastMessage] = useState("")
  const [presets, setPresets] = useState<any[]>([])
  const [submittedAt, setSubmittedAt] = useState<string | null>(null)
  const [trackingLogs, setTrackingLogs] = useState<any[]>([])
  const [rawGoalsList, setRawGoalsList] = useState<any[]>([])
  const [existingSheetData, setExistingSheetData] = useState<any>(null)
  
  // Unlock Sprint States (Stage 2)
  const [goalSheetId, setGoalSheetId] = useState("")
  const [stage1GoalItems, setStage1GoalItems] = useState<Array<{ category: string, targetText: string }>>([])
  const [unlockData, setUnlockData] = useState<any>(null)
  const [unlockHistory, setUnlockHistory] = useState<any[]>([])
  const [showWizard, setShowWizard] = useState(false)

  // Adjustment Request States (Yêu cầu mở phiếu điều chỉnh)
  const [adjustmentRequest, setAdjustmentRequest] = useState<any>(null)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [requestReason, setRequestReason] = useState("")
  const [submittingRequest, setSubmittingRequest] = useState(false)

  // Goal Form Data States - Dynamic Multi Custom Goals per Category
  const [selectedPresetGoals, setSelectedPresetGoals] = useState<Record<string, boolean>>({})
  const [k1GoalsList, setK1GoalsList] = useState<K1GoalData[]>([])
  const [customGoals, setCustomGoals] = useState<Record<string, any>>({
    HOC_TAP: { items: [{ targetText: "", actionText: "" }], teacherSupport: "", parentSupport: "" },
    THOI_QUEN: { items: [{ targetText: "", actionText: "" }], teacherSupport: "", parentSupport: "" },
    KY_NANG_CAM_XUC: { items: [{ targetText: "", actionText: "" }], teacherSupport: "", parentSupport: "" },
    DINH_HUONG: { items: [{ targetText: "", actionText: "" }], teacherSupport: "", parentSupport: "" }
  })
  
  const [studentCommitment, setStudentCommitment] = useState("")
  const [fingerprintStamped, setFingerprintStamped] = useState(false)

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
          setStudentName(data.studentName)
          setClassName(data.className || "")
          
          function parseGradeLevel(gInput: any, cInput: any): string {
            const gStr = String(gInput || "").trim()
            const cStr = String(cInput || "").trim()
            const combined = (gStr + " " + cStr).toUpperCase()
            
            if (cStr.startsWith("1.") || cStr.startsWith("1INT") || cStr.startsWith("1UK") || cStr.startsWith("1S") || combined.includes("KHỐI 1") || combined.includes("LỚP 1") || gStr === "1" || gStr === "K1") {
              return "K1"
            }
            const match = combined.match(/(?:KHỐI|LỚP|K)?\s*(\d{1,2})/)
            if (match && match[1]) {
              return "K" + parseInt(match[1], 10)
            }
            return "K1"
          }

          const ayId = data.academicYearId || (typeof window !== "undefined" ? localStorage.getItem("selectedAcademicYear") || "" : "")
          if (ayId) setAcademicYearId(ayId)

          let parsedGrade = parseGradeLevel(data.grade, data.className)

          setStudentGrade(parsedGrade)
          setGradeLevel(parsedGrade)
          localStorage.setItem("currentStudent", JSON.stringify(data))

          fetchGoalsForStudent(sId, parsedGrade, ayId)
          fetchUnlockData(sId, ayId)
          fetchAdjustmentRequest(sId, ayId)
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  async function fetchGoalsForStudent(sId: string, gLevel: string, ayIdParam?: string) {
    if (!sId) return
    try {
      setLoading(true)
      const curAY = ayIdParam !== undefined ? ayIdParam : academicYearId
      const res = await fetch(`/api/advisory/goals?studentId=${sId}&academicYearId=${curAY}&gradeLevel=${gLevel}&_t=${Date.now()}`, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setPresets(data.presets || [])
        setTrackingLogs(data.trackingLogs || [])
        if (data.adjustmentRequest) {
          setAdjustmentRequest(data.adjustmentRequest)
        }

        if (data.existingSheet) {
          setExistingSheetData(data.existingSheet)
          setRawGoalsList(data.existingSheet.goals || data.goals || [])
          setGoalSheetId(data.existingSheet.id)
          setStudentCommitment(data.existingSheet.studentCommitment || "")
          setFingerprintStamped(!!data.existingSheet.signedByStudent)
          
          const rawGoals = data.existingSheet.goals || []
          const extractedList: Array<{ id: string, category: string, targetText: string }> = []
          rawGoals.forEach((g: any, idx: number) => {
            if (g.targetText && g.targetText.trim()) {
              extractedList.push({
                id: g.id || `goal-${idx}`,
                category: g.category,
                targetText: g.targetText.trim()
              })
            }
          })
          setStage1GoalItems(extractedList)

          const loadedK1: K1GoalData[] = rawGoals.map((g: any) => ({
            category: g.category,
            targetText: g.targetText || "",
            actionText: g.actions?.[0]?.actionText || ""
          }))
          setK1GoalsList(loadedK1)

          if (data.existingSheet.submittedAt) {
            setSubmittedAt(new Date(data.existingSheet.submittedAt).toLocaleDateString("vi-VN"))
          }
          const customMap: Record<string, any> = {
            HOC_TAP: { items: [], teacherSupport: "", parentSupport: "" },
            THOI_QUEN: { items: [], teacherSupport: "", parentSupport: "" },
            KY_NANG_CAM_XUC: { items: [], teacherSupport: "", parentSupport: "" },
            DINH_HUONG: { items: [], teacherSupport: "", parentSupport: "" }
          }

          rawGoals.forEach((g: any) => {
            let catKey = g.category
            if (catKey === "THOI_QUEN_SUC_KHOE") catKey = "THOI_QUEN"
            if (catKey === "KY_NANG_SO_THICH" || catKey === "PHAM_CHAT") catKey = "KY_NANG_CAM_XUC"

            if (catKey && customMap[catKey]) {
              if (g.teacherSupportRequest) customMap[catKey].teacherSupport = g.teacherSupportRequest
              if (g.parentSupportRequest) customMap[catKey].parentSupport = g.parentSupportRequest
              
              if (g.targetText) {
                customMap[catKey].items.push({
                  targetText: g.targetText || "",
                  actionText: g.actions?.[0]?.actionText || "",
                  teacherSupport: g.teacherSupportRequest || "",
                  parentSupport: g.parentSupportRequest || ""
                })
              }
            }
          })

          Object.keys(customMap).forEach(cat => {
            if (customMap[cat].items.length === 0) {
              customMap[cat].items = [{ targetText: "", actionText: "" }]
            }
          })

          setCustomGoals(customMap)

          // Trích xuất mục tiêu điểm môn học nếu có
          const hocTapRaw = rawGoals.find((g: any) => g.category === "HOC_TAP" && g.smartMeasurable)
          if (hocTapRaw && hocTapRaw.smartMeasurable) {
            try {
              const parsed = JSON.parse(hocTapRaw.smartMeasurable)
              if (Array.isArray(parsed) && parsed.length > 0) {
                setSubjectTargetList(parsed.map((item: any) => ({
                  subjectName: item.subjectName || "",
                  targetScore: String(item.overallTarget || item.targetScore || "8.0")
                })))
              }
            } catch (e) {
              console.error("Lỗi parse subjectTargets:", e)
            }
          }
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function fetchAdjustmentRequest(sId: string, ayIdParam?: string) {
    if (!sId) return
    try {
      const res = await fetch(`/api/advisory/goals/adjustment-request?studentId=${sId}&academicYearId=${academicYearId}&_t=${Date.now()}`, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setAdjustmentRequest(data.request || null)
      }
    } catch (e) {
      console.error(e)
    }
  }

  async function handleSendAdjustmentRequest() {
    if (!requestReason.trim()) {
      alert("Vui lòng nhập lý do xin mở phiếu để điều chỉnh.")
      return
    }
    try {
      setSubmittingRequest(true)
      const res = await fetch("/api/advisory/goals/adjustment-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          academicYearId,
          reason: requestReason.trim()
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setShowRequestModal(false)
        setRequestReason("")
        setToastMessage("Đã gửi yêu cầu mở phiếu điều chỉnh tới Thầy/Cô GVCN thành công!")
        setTimeout(() => setToastMessage(""), 5000)
        fetchAdjustmentRequest(studentId)
      } else {
        alert(data.error || "Lỗi khi gửi yêu cầu. Vui lòng thử lại.")
      }
    } catch (e: any) {
      alert("Lỗi kết nối: " + (e.message || "Vui lòng thử lại."))
    } finally {
      setSubmittingRequest(false)
    }
  }

  async function handleCancelAdjustmentRequest() {
    if (!confirm("Em có chắc chắn muốn hủy yêu cầu mở phiếu điều chỉnh này không?")) return
    try {
      setSubmittingRequest(true)
      const res = await fetch("/api/advisory/goals/adjustment-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          academicYearId,
          action: "CANCEL"
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setToastMessage("Đã hủy yêu cầu mở phiếu thành công.")
        setTimeout(() => setToastMessage(""), 5000)
        fetchAdjustmentRequest(studentId)
      } else {
        alert(data.error || "Lỗi khi hủy yêu cầu.")
      }
    } catch (e: any) {
      alert("Lỗi kết nối: " + (e.message || "Vui lòng thử lại."))
    } finally {
      setSubmittingRequest(false)
    }
  }

  async function fetchUnlockData(sId: string, ayIdParam?: string) {
    if (!sId) return
    try {
      const res = await fetch(`/api/advisory/goals/unlock?studentId=${sId}&academicYearId=${academicYearId}&_t=${Date.now()}`, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setUnlockData(data.activeUnlock || null)
        setUnlockHistory(data.history || [])
      }
    } catch (e) {
      console.error(e)
    }
  }

  async function handleSaveK1Goals(data: { goals: K1GoalData[]; studentCommitment: string; fingerprintStamped: boolean }) {
    if (submittedAt && !isUnlockedForEdit) {
      alert("Phiếu mục tiêu đã được gửi cho GVCN nên không thể chỉnh sửa.")
      return
    }
    if (!studentId) {
      alert("Chưa xác định được thông tin học sinh. Vui lòng đăng nhập lại.")
      return
    }
    try {
      setSaving(true)
      const goalListPayload = data.goals.map(g => ({
        category: g.category,
        targetText: g.targetText,
        actions: g.actionText ? [{ actionText: g.actionText }] : []
      }))

      const res = await fetch("/api/advisory/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          academicYearId,
          gradeLevel: "K1",
          goals: goalListPayload,
          studentCommitment: data.studentCommitment,
          signedByStudent: data.fingerprintStamped
        })
      })

      const resData = await res.json().catch(() => ({}))
      if (res.ok && resData.success) {
        setSubmittedAt(new Date().toLocaleDateString("vi-VN"))
        setToastMessage("Đã LƯU & GỬI BẢNG MỤC TIÊU KHỐI 1 về Quản lý Cố Vấn Học Tập & GVCN thành công!")
        setTimeout(() => setToastMessage(""), 5000)
        fetchGoalsForStudent(studentId, gradeLevel)
        fetchAdjustmentRequest(studentId)
      } else {
        alert(resData.error || "Lỗi khi lưu phiếu mục tiêu. Vui lòng thử lại.")
      }
    } catch (e: any) {
      console.error(e)
      alert("Lỗi kết nối khi lưu phiếu: " + (e.message || "Vui lòng thử lại."))
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveGoals() {
    if (submittedAt && !isUnlockedForEdit) {
      alert("Phiếu mục tiêu đã được gửi cho GVCN nên không thể chỉnh sửa.")
      return
    }

    if (!studentId) {
      alert("Chưa xác định được thông tin học sinh. Vui lòng đăng nhập lại.")
      return
    }

    try {
      setSaving(true)
      const goalListPayload: any[] = []

      // Collect ALL custom specific goals added by student
      Object.keys(customGoals).forEach(cat => {
        const catObj = customGoals[cat]
        if (catObj && catObj.items && Array.isArray(catObj.items)) {
          catObj.items.forEach((item: any) => {
            if (item.targetText && item.targetText.trim()) {
              goalListPayload.push({
                category: cat,
                targetText: item.targetText.trim(),
                teacherSupportRequest: item.teacherSupport || catObj.teacherSupport || null,
                parentSupportRequest: item.parentSupport || catObj.parentSupport || null,
                actions: item.actionText ? [{ actionText: item.actionText.trim() }] : []
              })
            }
          })
        }
      })

      // Đính kèm điểm mục tiêu môn học vào mục tiêu HỌC TẬP
      if (goalListPayload.length > 0 && subjectTargetList.length > 0) {
        const hocTapGoal = goalListPayload.find(g => g.category === "HOC_TAP")
        if (hocTapGoal) {
          hocTapGoal.subjectTargets = subjectTargetList.map(st => ({
            subjectName: st.subjectName,
            overallTarget: parseFloat(st.targetScore) || 8.0
          }))
        }
      }

      if (goalListPayload.length === 0) {
        alert("Vui lòng chọn hoặc gõ ít nhất 1 mục tiêu cụ thể trước khi lưu phiếu.")
        setSaving(false)
        return
      }

      const res = await fetch("/api/advisory/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          academicYearId,
          gradeLevel,
          goals: goalListPayload,
          studentCommitment,
          signedByStudent: fingerprintStamped
        })
      })

      const resData = await res.json().catch(() => ({}))

      if (res.ok && resData.success) {
        setSubmittedAt(new Date().toLocaleDateString("vi-VN"))
        setToastMessage("Đã LƯU & GỬI PHIẾU MỤC TIÊU Khối " + gradeLevel.replace("K","") + " về Quản lý Cố Vấn Học Tập & GVCN thành công!")
        setTimeout(() => setToastMessage(""), 5000)
        fetchGoalsForStudent(studentId, gradeLevel)
        fetchUnlockData(studentId)
        fetchAdjustmentRequest(studentId)
      } else {
        alert(resData.error || "Lỗi khi lưu phiếu mục tiêu. Vui lòng thử lại.")
      }
    } catch (e: any) {
      console.error(e)
      alert("Lỗi kết nối khi lưu phiếu: " + (e.message || "Vui lòng thử lại."))
    } finally {
      setSaving(false)
    }
  }

  const isK1 = gradeLevel === "K1" || gradeLevel === "1" || studentGrade === "K1" || (className && (className.startsWith("1.") || className.startsWith("1INT") || className.startsWith("1UK") || className.startsWith("1S") || className.includes("Khối 1")))
  const isHighSchool = ["K9", "K10", "K11", "K12", "9", "10", "11", "12"].includes(gradeLevel) || ["K9", "K10", "K11", "K12", "9", "10", "11", "12"].includes(studentGrade) || (className && /(?:^|[\s_])(9|10|11|12)[A-Z._]/i.test(className))
  const isSubmitted = !!submittedAt
  const isUnlockedForEdit = Boolean(adjustmentRequest && adjustmentRequest.status === "APPROVED")
  const canEdit = !isSubmitted || isUnlockedForEdit
  const isPendingAdjustment = Boolean(adjustmentRequest && adjustmentRequest.status === "PENDING")
  const isRejectedAdjustment = Boolean(adjustmentRequest && adjustmentRequest.status === "REJECTED")

  // Target Categories matching official Word/PDF Form Template and Grade Weights
  const dynamicWeightCats = getGradeCategoryWeights(gradeLevel, className)
  const secondaryCategories = dynamicWeightCats.map((cat, idx) => ({
    key: cat.key,
    number: String(idx + 1),
    title: cat.label.replace(/^[0-9.]+\s*/, ''),
    weight: cat.weight,
    hint: cat.description || "Điền mục tiêu cụ thể và hành động tương ứng..."
  }))

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-12 text-center text-teal-800 font-extrabold text-sm animate-pulse space-y-2">
        <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p>Đang nạp Sổ Mục Tiêu Năm Học cho {studentName}...</p>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 font-sans text-slate-800 pb-20">
      
      {/* Sky-Line Academic Ledger Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#003B3A] text-[#5EEAD4]">
                <Target className="w-3.5 h-3.5" />
                <span>Cố vấn học tập • Khối {gradeLevel.replace("K", "")}</span>
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {studentName} {className ? `(${className})` : ""}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#003B3A]">
              Kế hoạch phát triển & Mục tiêu cá nhân
            </h1>
            <p className="text-xs text-slate-600">
              Lập mục tiêu SMART năm học, mở khóa hành động 7 ngày và theo dõi đồng hành cùng GVCN & Gia đình.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chuyển xem khối"
              value={gradeLevel}
              onChange={(e) => {
                const newG = e.target.value
                setGradeLevel(newG)
                if (studentId) fetchGoalsForStudent(studentId, newG)
              }}
              className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] text-[#003B3A] font-semibold text-xs focus:outline-none border border-[#CBD5E1] cursor-pointer"
            >
              <option value="K1">Khối 1</option>
              <option value="K2">Khối 2</option>
              <option value="K3">Khối 3</option>
              <option value="K4">Khối 4 – 5</option>
              <option value="K8">Khối 6 – 8</option>
              <option value="K9">Khối 9 – 12 (Mở khóa SMART)</option>
            </select>

            <Link
              href="/hocsinh/portal/ho-tro"
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Heart className="w-3.5 h-3.5 fill-white" />
              <span>Hỗ trợ SOS</span>
            </Link>
          </div>
        </div>

        {/* Unified Student Advisory Navigation + Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <Link
              href="/hocsinh/portal/muc-tieu"
              className="px-3 py-1.5 rounded-lg bg-[#003B3A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Target className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>1. Mục tiêu SMART</span>
            </Link>
            <Link
              href="/hocsinh/portal/nhat-ky-co-van"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-[#003B3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>2. Nhật ký cố vấn & Phản chiếu</span>
            </Link>
            <Link
              href="/hocsinh/portal/khao-sat-holland"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-[#003B3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>3. Khảo sát Holland</span>
            </Link>
          </div>

          <div className="flex items-center gap-2 flex-wrap tabular-nums">
            {isSubmitted ? (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-xs inline-flex items-center gap-1.5 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Đã gửi GVCN ({submittedAt})</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold text-xs inline-flex items-center gap-1.5 border border-amber-200">
                <Clock className="w-3.5 h-3.5" />
                <span>Bản nháp — Chưa gửi</span>
              </span>
            )}
            {isHighSchool && (
              <span className="px-2.5 py-1 rounded-full bg-[#F0FDFA] text-[#00736E] font-semibold text-xs inline-flex items-center gap-1 border border-[#99F6E4]">
                <Key className="w-3 h-3" />
                <span>Có Giai đoạn 2: Mở khóa 7 ngày</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* BẢNG ĐỒNG BỘ CHU TRÌNH CỐ VẤN 3 BÊN (8 BƯỚC) */}
      <TriPartyWorkflowBanner
        goals={rawGoalsList}
        viewerRole="STUDENT"
      />

      {/* 3-STAGE PROGRESS STEPPER */}
      <div className="bg-white rounded-2xl p-2 border border-slate-200 shadow-xs flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveStage(1)}
          className={`flex-1 min-w-[200px] py-3 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activeStage === 1
              ? "bg-[#003B3A] text-white shadow-sm"
              : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200"
          }`}
        >
          <div className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-black ${
            activeStage === 1 ? "bg-white text-[#003B3A]" : "bg-slate-200 text-slate-600"
          }`}>
            1
          </div>
          <span>1. Mục Tiêu Năm Học</span>
          {isSubmitted && <Check className="w-4 h-4 text-emerald-400" />}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveStage(2)
            setShowWizard(false)
          }}
          className={`flex-1 min-w-[200px] py-3 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activeStage === 2
              ? "bg-[#003B3A] text-white shadow-sm"
              : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200"
          }`}
        >
          <div className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-black ${
            activeStage === 2 ? "bg-white text-[#003B3A]" : "bg-slate-200 text-slate-600"
          }`}>
            2
          </div>
          <span>2. Nhật Ký Hành Động 7 Ngày & Mở Khóa Mục Tiêu</span>
          {unlockData && unlockData.status === "IN_PROGRESS" && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-[10px] text-white font-bold">
              Đang Sprint 7 ngày
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveStage(3)}
          className={`flex-1 min-w-[200px] py-3 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activeStage === 3
              ? "bg-[#003B3A] text-white shadow-sm"
              : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200"
          }`}
        >
          <div className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-black ${
            activeStage === 3 ? "bg-white text-[#003B3A]" : "bg-slate-200 text-slate-600"
          }`}>
            3
          </div>
          <span>3. Theo Dõi Tiến Trình</span>
          {trackingLogs.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
              {trackingLogs.length}
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* STAGE 1: MỤC TIÊU NĂM HỌC (GIỮ NGUYÊN 100% CẤU TRÚC GIAI ĐOẠN 1) */}
      {/* ========================================================================= */}
      {activeStage === 1 && (
        <div className="space-y-6">
          {/* Quick CTA banner to Stage 2 if High School and Submitted */}
          {isHighSchool && isSubmitted && (
            <div className="bg-gradient-to-r from-teal-900 to-sky-900 rounded-2xl p-4 text-white flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md border border-teal-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 font-bold">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-xs uppercase tracking-wider text-amber-300">GIAI ĐOẠN 2 SẴN SÀNG</h4>
                  <p className="text-xs text-teal-100 font-medium">
                    Phiếu mục tiêu năm học đã nộp. Em có thể bước vào <strong>Giai đoạn 2: Mở khóa mục tiêu (Sprint 7 ngày)</strong> bất kỳ lúc nào!
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setActiveStage(2)
                  setShowWizard(false)
                }}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition-all shrink-0 flex items-center gap-1.5 shadow-sm"
              >
                <span>Chuyển sang Giai đoạn 2</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Lock & Adjustment Status Banners */}
          {isSubmitted && (
            <>
              {isUnlockedForEdit ? (
                <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 rounded-2xl p-4 text-emerald-950 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-600 text-white rounded-xl shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase text-emerald-950 flex items-center gap-2">
                        <span>🔓 PHIẾU ĐÃ ĐƯỢC MỞ KHÓA ĐỂ EM HIỆU CHỈNH</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 text-[10px] font-black">CHẾ ĐỘ ĐIỀN LẠI</span>
                      </h3>
                      <p className="text-xs text-emerald-800 font-medium mt-0.5">
                        Thầy/Cô GVCN ({adjustmentRequest?.reviewedBy || "Giáo viên"}) đã mở quyền chỉnh sửa cho em. {adjustmentRequest?.teacherResponse ? <strong>Lời nhắn: "{adjustmentRequest.teacherResponse}"</strong> : "Em có thể chỉnh sửa các mục tiêu, hành động và bấm 'LƯU & GỬI LẠI PHIẾU' để nộp lại nhé!"}
                      </p>
                    </div>
                  </div>
                  <span className="px-4 py-2 bg-emerald-600 text-white rounded-2xl font-black text-xs shrink-0 shadow-sm flex items-center gap-1.5">
                    <Edit3 className="w-4 h-4" />
                    <span>ĐANG ĐƯỢC PHÉP SỬA</span>
                  </span>
                </div>
              ) : isPendingAdjustment ? (
                <div className="bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-100 border-2 border-amber-400 rounded-3xl p-5 text-amber-950 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-amber-500 text-white rounded-2xl shrink-0 shadow-sm">
                      <Clock className="w-6 h-6 animate-spin" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase text-amber-950 flex items-center gap-2">
                        <span>⏳ ĐANG CHỜ GVCN / BAN GIÁM HIỆU DUYỆT MỞ PHIẾU</span>
                      </h3>
                      <p className="text-xs text-amber-800 font-medium mt-0.5">
                        Em đã gửi yêu cầu xin mở phiếu ngày {adjustmentRequest?.createdAt ? new Date(adjustmentRequest.createdAt).toLocaleDateString("vi-VN") : ""}. Lý do: <em>"{adjustmentRequest?.reason}"</em>. Vui lòng chờ Thầy/Cô xét duyệt.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelAdjustmentRequest}
                    disabled={submittingRequest}
                    className="px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded-2xl font-black text-xs shrink-0 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    ✕ Hủy yêu cầu
                  </button>
                </div>
              ) : isRejectedAdjustment ? (
                <div className="bg-gradient-to-r from-rose-50 via-pink-50 to-rose-100 border-2 border-rose-300 rounded-3xl p-5 text-rose-950 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-rose-500 text-white rounded-2xl shrink-0 shadow-sm">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase text-rose-950">YÊU CẦU MỞ PHIẾU CHƯA ĐƯỢC CHẤP THUẬN</h3>
                      <p className="text-xs text-rose-800 font-medium mt-0.5">
                        Thầy/Cô phản hồi: <strong>"{adjustmentRequest?.teacherResponse || "Chưa phù hợp điều chỉnh lúc này."}"</strong>. Em có thể trao đổi thêm với Thầy/Cô hoặc gửi lại lý do cụ thể hơn.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(true)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl font-black text-xs shrink-0 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Gửi lại yêu cầu mở phiếu</span>
                  </button>
                </div>
              ) : (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 text-amber-950 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-amber-500 text-white rounded-2xl shrink-0 shadow-sm">
                      <Lock className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase text-amber-950">PHIẾU MỤC TIÊU ĐÃ GỬI CHO GVCN — CHẾ ĐỘ CHỈ XEM</h3>
                      <p className="text-xs text-amber-800 font-medium">
                        Phiếu mục tiêu năm học đã được gửi chính thức ngày <strong className="text-amber-950 font-black">{submittedAt}</strong>. Nếu cần điều chỉnh, em hãy bấm nút <strong>"Yêu Cầu Mở Phiếu"</strong> bên cạnh để gửi đề xuất cho GVCN.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(true)}
                    className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-500 hover:from-amber-600 hover:to-amber-600 text-white rounded-2xl font-black text-xs shrink-0 shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Yêu Cầu Mở Phiếu Để Hiệu Chỉnh</span>
                  </button>
                </div>
              )}
            </>
          )}

          {isK1 ? (
            <K1GoalForm
              studentName={studentName}
              studentGrade={studentGrade}
              className={className}
              initialGoals={k1GoalsList}
              initialCommitment={studentCommitment}
              isSubmitted={isSubmitted}
              isUnlockedForEdit={isUnlockedForEdit}
              onSave={handleSaveK1Goals}
            />
          ) : (
            <div className="bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-md space-y-6">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900 uppercase">
                    BẢNG ĐIỀN MỤC TIÊU & HÀNH ĐỘNG NĂM HỌC — KHỐI {gradeLevel.replace("K", "")}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">
                    Điền mục tiêu cụ thể, hành động tương ứng và nội dung cần Thầy Cô / Ba Mẹ đồng hành
                  </p>
                </div>
                <div className="text-xs font-black text-teal-800 bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                  {secondaryCategories.length} Nhóm Mục Tiêu Chuẩn
                </div>
              </div>

              {secondaryCategories.map((cat) => {
                const catObj = customGoals[cat.key] || { items: [{ targetText: "", actionText: "" }], teacherSupport: "", parentSupport: "" }
                const items = catObj.items || [{ targetText: "", actionText: "" }]

                return (
                  <div key={cat.key} className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#003B3A] text-white text-xs font-black flex items-center justify-center">
                          {cat.number}
                        </span>
                        <h3 className="text-sm font-black text-slate-900">{cat.title}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black border border-amber-300">
                          Trọng số: {cat.weight}%
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 italic hidden sm:inline">{cat.hint}</span>
                    </div>

                    {/* GỢI Ý MỤC TIÊU CHUẨN CỦA KHỐI */}
                    {presets && presets.length > 0 && canEdit && (() => {
                      const catPresets = presets.filter(p => matchCategoryKey(p.category, gradeLevel) === cat.key || p.category === cat.key)
                      if (catPresets.length === 0) return null
                      return (
                        <div className="bg-white/90 p-3 rounded-2xl border border-teal-200/80 shadow-2xs space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-black text-teal-800 uppercase tracking-wider">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>Gợi ý mục tiêu chuẩn Khối {gradeLevel.replace("K", "")}:</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {catPresets.map((p, pIdx) => (
                              <button
                                key={p.id || pIdx}
                                type="button"
                                onClick={() => {
                                  const currentItems = catObj.items || []
                                  const lastItem = currentItems[currentItems.length - 1]
                                  let nextItems = [...currentItems]
                                  if (lastItem && !lastItem.targetText && !lastItem.actionText) {
                                    nextItems[nextItems.length - 1] = {
                                      ...lastItem,
                                      targetText: p.goalText,
                                      actionText: p.actionPreset || ""
                                    }
                                  } else {
                                    nextItems.push({
                                      targetText: p.goalText,
                                      actionText: p.actionPreset || ""
                                    })
                                  }
                                  setCustomGoals({
                                    ...customGoals,
                                    [cat.key]: { ...catObj, items: nextItems }
                                  })
                                }}
                                className="text-left text-[11px] font-bold py-1 px-2.5 rounded-xl bg-teal-50/80 hover:bg-teal-100 text-teal-900 border border-teal-200 transition-all flex items-center gap-1 shadow-2xs cursor-pointer group"
                                title={"Chọn nhanh: " + p.goalText}
                              >
                                <span className="text-teal-600 font-extrabold group-hover:scale-125 transition-transform">+</span>
                                <span className="line-clamp-1">{p.goalText}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })()}

                    <div className="space-y-3">
                      {items.map((item: any, idx: number) => (
                        <div key={idx} className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-teal-800">
                              Mục tiêu {idx + 1}:
                            </span>
                            {canEdit && items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextItems = items.filter((_: any, i: number) => i !== idx)
                                  setCustomGoals({
                                    ...customGoals,
                                    [cat.key]: { ...catObj, items: nextItems }
                                  })
                                }}
                                className="text-[11px] text-rose-600 font-bold hover:underline"
                              >
                                Xóa mục tiêu này
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                Nội dung mục tiêu:
                              </label>
                              <input
                                type="text"
                                readOnly={!canEdit}
                                value={item.targetText || ""}
                                onChange={(e) => {
                                  const nextItems = [...items]
                                  nextItems[idx] = { ...nextItems[idx], targetText: e.target.value }
                                  setCustomGoals({
                                    ...customGoals,
                                    [cat.key]: { ...catObj, items: nextItems }
                                  })
                                }}
                                placeholder="Ví dụ: Đạt IELTS 6.5, dậy lúc 5h30 sáng..."
                                className={`w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${
                                  !canEdit ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed" : "border-slate-300 focus:border-teal-500"
                                }`}
                              />
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                Hành động cụ thể:
                              </label>
                              <input
                                type="text"
                                readOnly={!canEdit}
                                value={item.actionText || ""}
                                onChange={(e) => {
                                  const nextItems = [...items]
                                  nextItems[idx] = { ...nextItems[idx], actionText: e.target.value }
                                  setCustomGoals({
                                    ...customGoals,
                                    [cat.key]: { ...catObj, items: nextItems }
                                  })
                                }}
                                placeholder="Ví dụ: Luyện đề mỗi tối 45 phút..."
                                className={`w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${
                                  !canEdit ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed" : "border-slate-300 focus:border-teal-500"
                                }`}
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextItems = [...items, { targetText: "", actionText: "" }]
                            setCustomGoals({
                              ...customGoals,
                              [cat.key]: { ...catObj, items: nextItems }
                            })
                          }}
                          className="text-xs font-black text-teal-700 hover:text-teal-900 flex items-center gap-1.5 py-1 px-2 rounded-lg hover:bg-teal-50"
                        >
                          + Thêm mục tiêu trong nhóm này
                        </button>
                      )}

                      {/* KHỐI ĐĂNG KÝ MỤC TIÊU ĐIỂM SỐ CÁC MÔN HỌC ĐỂ ĐỐI SÁNH ĐỊNH KỲ */}
                      {cat.key === "HOC_TAP" && (
                        <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/90 space-y-3 mt-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Target className="w-4 h-4 text-teal-700" />
                              <span className="text-xs font-black text-teal-950 uppercase">
                                Đăng ký điểm số mục tiêu môn học (Để hệ thống tự động đối sánh khi có điểm kiểm tra định kỳ)
                              </span>
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSubjectTargetList([...subjectTargetList, { subjectName: "Môn mới", targetScore: "8.0" }])
                                }}
                                className="px-2.5 py-1 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold transition-all shadow-xs cursor-pointer"
                              >
                                + Thêm môn
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                            {subjectTargetList.map((st, stIdx) => (
                              <div key={stIdx} className="bg-white p-2.5 rounded-xl border border-teal-200 shadow-2xs space-y-1">
                                <div className="flex items-center justify-between">
                                  <input
                                    type="text"
                                    readOnly={!canEdit}
                                    value={st.subjectName}
                                    onChange={(e) => {
                                      const next = [...subjectTargetList]
                                      next[stIdx].subjectName = e.target.value
                                      setSubjectTargetList(next)
                                    }}
                                    className="font-bold text-xs text-slate-800 bg-transparent focus:outline-none w-24 truncate"
                                    placeholder="Tên môn..."
                                  />
                                  {canEdit && subjectTargetList.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => setSubjectTargetList(subjectTargetList.filter((_, i) => i !== stIdx))}
                                      className="text-slate-400 hover:text-rose-500 text-xs font-black px-1"
                                      title="Xóa môn này"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-slate-500 font-medium">Mục tiêu:</span>
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="10"
                                    readOnly={!canEdit}
                                    value={st.targetScore}
                                    onChange={(e) => {
                                      const next = [...subjectTargetList]
                                      next[stIdx].targetScore = e.target.value
                                      setSubjectTargetList(next)
                                    }}
                                    className={`w-14 p-1 rounded-lg border text-center font-black text-xs ${
                                      !canEdit ? "bg-slate-50 text-slate-600 border-slate-200" : "border-teal-300 focus:border-teal-600 bg-teal-50/30"
                                    }`}
                                  />
                                  <span className="text-[10px] text-slate-500 font-bold">đ</span>
                                </div>
                              </div>
                            ))}
                          </div>
                          <p className="text-[10px] text-teal-800 italic">
                            💡 Điểm mục tiêu này sẽ được đối sánh trực tiếp với kết quả thi các đợt KSĐN, GK1, CK1, GK2, CK2 từ Sổ điểm của Thầy Cô bộ môn!
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Nội dung cần Thầy Cô hỗ trợ:
                        </label>
                        <input
                          type="text"
                          readOnly={!canEdit}
                          value={catObj.teacherSupport || ""}
                          onChange={(e) => {
                            setCustomGoals({
                              ...customGoals,
                              [cat.key]: { ...catObj, teacherSupport: e.target.value }
                            })
                          }}
                          placeholder="Thầy Cô hỗ trợ cung cấp tài liệu, hướng dẫn phương pháp..."
                          className={`w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${
                            !canEdit ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed" : "border-slate-300 focus:border-teal-500"
                          }`}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Nội dung cần Ba Mẹ hỗ trợ:
                        </label>
                        <input
                          type="text"
                          readOnly={!canEdit}
                          value={catObj.parentSupport || ""}
                          onChange={(e) => {
                            setCustomGoals({
                              ...customGoals,
                              [cat.key]: { ...catObj, parentSupport: e.target.value }
                            })
                          }}
                          placeholder="Ba Mẹ động viên, nhắc nhở giờ giấc, tạo không gian yên tĩnh..."
                          className={`w-full p-2.5 rounded-xl border text-xs font-semibold focus:outline-none ${
                            !canEdit ? "bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed" : "border-slate-300 focus:border-teal-500"
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-600 inline-block" />
                  <span>Em cam kết sẽ:</span>
                </label>
                <textarea
                  rows={3}
                  readOnly={!canEdit}
                  value={studentCommitment}
                  onChange={(e) => !isSubmitted && setStudentCommitment(e.target.value)}
                  placeholder="Chủ động và nghiêm túc thực hiện những mục tiêu đã đề ra, duy trì kỷ luật, thói quen tự học..."
                  className={`w-full p-4 rounded-2xl border-2 text-xs font-semibold focus:outline-none ${
                    isSubmitted ? "bg-slate-100/80 text-slate-700 border-slate-200 cursor-not-allowed" : "border-slate-200 focus:border-teal-500"
                  }`}
                />
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 border-2 border-slate-200">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => !isSubmitted && setFingerprintStamped(!fingerprintStamped)}
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl transition-all shadow-md ${
                      isSubmitted
                        ? "bg-slate-200 text-slate-500 cursor-not-allowed shadow-none"
                        : fingerprintStamped
                        ? "bg-rose-500 text-white shadow-rose-200 scale-105"
                        : "bg-white text-slate-400 border-2 border-dashed border-slate-300 hover:border-rose-400"
                    }`}
                  >
                    👉
                  </button>
                  <div>
                    <p className="text-xs font-black text-slate-800">
                      {fingerprintStamped ? "🔴 Đã đóng dấu vân tay xác nhận cam kết!" : "Chưa đóng dấu ấn vân tay"}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {isSubmitted ? "Phiếu đã được đóng dấu cam kết và gửi về GVCN" : "Nhấn vào dấu tay để xác nhận cam kết cá nhân"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {!canEdit ? (
                    <>
                      <button
                        type="button"
                        disabled
                        className="w-full sm:w-auto px-8 py-3.5 rounded-2xl font-black text-xs bg-slate-400 text-slate-100 cursor-not-allowed shadow-none flex items-center justify-center gap-2"
                      >
                        <Lock className="w-4 h-4 text-slate-200" />
                        <span>ĐÃ GỬI CHO GVCN (KHÔNG THỂ SỬA)</span>
                      </button>

                      {!isPendingAdjustment ? (
                        <button
                          type="button"
                          onClick={() => setShowRequestModal(true)}
                          className="w-full sm:w-auto px-6 py-3.5 rounded-2xl font-black text-xs bg-gradient-to-r from-amber-500 to-amber-500 hover:from-amber-600 hover:to-amber-600 text-white shadow-md hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>YÊU CẦU MỞ PHIẾU ĐỂ HIỆU CHỈNH</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="px-4 py-2.5 rounded-xl font-semibold text-xs bg-amber-50 text-amber-900 border border-amber-200 inline-flex items-center gap-2">
                            <Clock className="w-4 h-4 text-amber-600" />
                            <span>Đang chờ GVCN phê duyệt mở phiếu</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleCancelAdjustmentRequest}
                            disabled={submittingRequest}
                            className="px-4 py-3 rounded-2xl font-bold text-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 transition-all cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      )}
                    </>
                  ) : isUnlockedForEdit ? (
                    <button
                      type="button"
                      onClick={handleSaveGoals}
                      disabled={saving}
                      className="w-full sm:w-auto px-6 py-3 rounded-xl font-semibold text-xs bg-[#003B3A] hover:bg-[#005250] text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4 text-[#5EEAD4]" />
                      <span>{saving ? "Đang lưu..." : "Lưu & gửi phiếu cho GVCN"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveGoals}
                      disabled={saving}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-2xl font-black text-xs bg-[#003B3A] hover:bg-[#002D2C] text-white shadow-teal-950/20 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4 text-teal-300" />
                      <span>{saving ? "Đang gửi..." : "LƯU & GỬI PHIẾU MỤC TIÊU CHO GVCN"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STAGE 2: NHẬT KÝ HÀNH ĐỘNG 7 NGÀY & MỞ KHÓA MỤC TIÊU */}
      {/* ========================================================================= */}
      {activeStage === 2 && (
        <div className="space-y-6">
          <StudentActionEvidencePanel
            studentId={studentId}
            academicYearId={academicYearId}
            goals={rawGoalsList}
            existingSheet={existingSheetData}
            onUpdated={() => fetchGoalsForStudent(studentId, gradeLevel, academicYearId)}
          />

          {!isHighSchool ? (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center space-y-2">
              <p className="text-xs font-bold text-slate-600">
                ✓ Em có thể cập nhật trực tiếp Nhật ký hành động 7 ngày & Minh chứng ở bảng trên.
              </p>
            </div>
          ) : !unlockData || showWizard ? (
            <GoalUnlockWizard
              studentId={studentId}
              goalSheetId={goalSheetId}
              academicYearId={academicYearId}
              goals={stage1GoalItems}
              stage1Goals={stage1GoalItems}
              onFinish={(createdUnlock) => {
                setUnlockData(createdUnlock)
                setShowWizard(false)
                setToastMessage("Đã mở khóa mục tiêu thành công! Bắt đầu Sprint 7 ngày.")
                setTimeout(() => setToastMessage(""), 5000)
                fetchUnlockData(studentId)
              }}
              onCancel={() => {
                if (unlockData) setShowWizard(false)
                else setActiveStage(1)
              }}
            />
          ) : (
            <div className="space-y-6">
              <GoalUnlockCard
                unlock={unlockData}
                onSprintCompleted={(updated) => {
                  setUnlockData(updated)
                  setToastMessage("Chúc mừng em đã hoàn thành Sprint 7 ngày!")
                  setTimeout(() => setToastMessage(""), 5000)
                  fetchUnlockData(studentId)
                }}
                onStartNewSprint={() => setShowWizard(true)}
              />

              {/* Lịch sử các đợt mở khóa trước nếu có */}
              {unlockHistory.length > 1 && (
                <div className="bg-white rounded-3xl p-6 border-2 border-slate-200 shadow-sm space-y-4">
                  <h4 className="font-black text-xs uppercase text-slate-700 tracking-wider">
                    LỊCH SỬ CÁC ĐỢT MỞ KHÓA MỤC TIÊU ({unlockHistory.length - 1} đợt trước)
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {unlockHistory.filter(u => u.id !== unlockData.id).map(prevU => (
                      <div key={prevU.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-800">{prevU.targetText}</p>
                          <p className="text-[11px] text-slate-500">
                            Chìa khóa: <strong>{prevU.selectedKey}</strong> • Bắt đầu: {new Date(prevU.startDate).toLocaleDateString("vi-VN")}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-700">
                          {prevU.status === "COMPLETED" ? "ĐÃ HOÀN THÀNH" : "ĐANG CHẠY"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STAGE 3: THEO DÕI TIẾN TRÌNH & NHẬT KÝ ĐÁNH GIÁ CỦA GVCN */}
      {/* ========================================================================= */}
      {activeStage === 3 && (
        <div className="space-y-6">
          {/* BẢNG ĐỐI SÁNH KẾT QUẢ KIỂM TRA ĐỊNH KỲ VỚI MỤC TIÊU HỌC TẬP */}
          <AcademicComparisonWidget
            studentId={studentId}
            academicYearId={academicYearId}
            defaultPeriod="GK1"
          />

          <div className="bg-white rounded-3xl p-6 border-2 border-slate-100 shadow-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
                  <History className="w-5 h-5 text-teal-600" />
                  <span>LỊCH SỬ PHIẾU & NHẬT KÝ THEO DÕI ĐÁNH GIÁ CỦA GVCN</span>
                </h3>
              <p className="text-xs text-slate-500 font-medium">
                Ghi nhận các mốc đánh giá, nhận xét động viên và đồng hành từ Giáo viên Chủ nhiệm
              </p>
            </div>
            <span className="text-xs font-black text-teal-700 bg-teal-50 px-3 py-1 rounded-full border border-teal-100">
              {trackingLogs.length} Nhật ký ghi nhận
            </span>
          </div>

          {trackingLogs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                    <th className="p-3 rounded-l-xl font-semibold">Mốc kiểm tra</th>
                    <th className="p-3 font-semibold">Nội dung mục tiêu</th>
                    <th className="p-3 font-semibold">Trạng thái tiến độ</th>
                    <th className="p-3 rounded-r-xl font-semibold">Nhận xét của GVCN / Thầy Cô</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {trackingLogs.map((log: any, idx: number) => {
                    const checkPointNames: Record<string, string> = {
                      DAU_NAM: "1. Mốc Đầu Năm Học",
                      GIUA_KY_1: "2. Mốc Giữa Học Kỳ 1",
                      CUOI_KY_1: "3. Mốc Cuối Học Kỳ 1",
                      GIUA_KY_2: "4. Mốc Giữa Học Kỳ 2",
                      CUOI_NAM: "5. Mốc Cuối Năm Học"
                    }
                    return (
                      <tr key={log.id || idx} className="hover:bg-slate-50/80">
                        <td className="p-3 font-bold text-slate-900">
                          {checkPointNames[log.checkPoint] || log.checkPoint}
                        </td>
                        <td className="p-3 font-medium text-slate-800">{log.targetText}</td>
                        <td className="p-3">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4]">
                            {log.progressStatus || "Tiến triển tốt"}
                          </span>
                        </td>
                        <td className="p-3 font-semibold text-slate-700 bg-amber-50/40 rounded-xl">
                          {log.teacherNotes || "Chờ Thầy Cô nhận xét"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-500">Chưa có nhật ký theo dõi từ GVCN</p>
              <p className="text-[11px] text-slate-400">Sau khi em nhấn "LƯU & GỬI PHIẾU MỤC TIÊU", Thầy Cô GVCN sẽ theo dõi và gửi nhận xét động viên em tại đây!</p>
            </div>
          )}
          </div>
        </div>
      )}
      {/* ========================================================================= */}
      {/* MODAL: YÊU CẦU MỞ PHIẾU ĐIỀU CHỈNH MỤC TIÊU */}
      {/* ========================================================================= */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl border-2 border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 uppercase">
                    Yêu Cầu Mở Phiếu Điều Chỉnh
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Gửi yêu cầu tới Thầy/Cô GVCN để mở lại quyền chỉnh sửa
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-sm transition-all"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-950">
                <Info className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Hướng dẫn học sinh:</span>
              </p>
              <p className="pl-5 text-amber-800">
                Phiếu mục tiêu của em hiện đang ở trạng thái đã khóa sau khi nộp. Hãy nêu rõ lý do em muốn điều chỉnh (ví dụ: bổ sung mục tiêu môn học, thay đổi kế hoạch rèn luyện sau buổi tham vấn...) để Thầy/Cô GVCN xem xét phê duyệt.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-slate-800 block">
                Lý do xin mở lại phiếu để điều chỉnh <span className="text-rose-500">*</span>:
              </label>
              <textarea
                rows={4}
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="Ví dụ: Thưa Thầy/Cô, sau khi trao đổi và nhận được tư vấn, em muốn bổ sung thêm mục tiêu rèn luyện thói quen tự học và điều chỉnh lại kế hoạch hành động cụ thể để đạt kết quả tốt hơn..."
                className="w-full p-3.5 rounded-2xl border-2 border-slate-200 focus:border-amber-500 focus:outline-none text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                disabled={submittingRequest}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSendAdjustmentRequest}
                disabled={submittingRequest}
                className="px-6 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 via-amber-600 to-amber-500 hover:from-amber-600 hover:to-amber-600 text-white shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submittingRequest ? "Đang gửi yêu cầu..." : "Gửi Yêu Cầu Tới GVCN"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
