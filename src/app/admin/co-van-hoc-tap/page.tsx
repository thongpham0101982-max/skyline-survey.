"use client"
import { confirmDialog } from "@/lib/confirmDialog";
import { notify } from "@/lib/notify";

import { useState, useEffect, useMemo, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import SklPsychStatsDashboard from "@/components/advisory/SklPsychStatsDashboard"
import AdvisoryJourneyTab from "@/components/advisory/AdvisoryJourneyTab"
import AdvisoryEightStepDashboard from "@/components/advisory/AdvisoryEightStepDashboard"
import UnifiedStudentProgressMatrix from "@/components/advisory/UnifiedStudentProgressMatrix"
import AdminAdvisoryRolePreview, { type AdminRoleViewMode } from "@/components/advisory/AdminAdvisoryRolePreview"
import CareerGuidanceAssignmentPanel from "@/components/advisory/CareerGuidanceAssignmentPanel"
import AdvisoryPeriodicReportPanel from "@/components/advisory/AdvisoryPeriodicReportPanel"
import * as XLSX from "xlsx"
import { 
  Compass,
  Calendar, 
  Users, 
  Layers, 
  ShieldAlert, 
  BarChart3, 
  Search, 
  Filter, 
  Plus, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Award, 
  BookOpen, 
  Clock, 
  Heart, 
  Rocket, 
  Building2, 
  Eye, 
  FileText, 
  Sparkles, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  X, 
  Loader2,
  Check,
  Activity,
  Target,
  Percent,
  MessageSquare,
  Download,
  AlertCircle,
  Phone,
  Mail,
  UserCheck,
  Printer,
  Lock,
  Unlock,
  User,
  FileCheck,
  GraduationCap,
  HeartHandshake
} from "lucide-react"
import {
  getGradeCategoryWeights,
  calculateAdvisoryEvaluation,
  matchCategoryKey,
  AdvisoryCategoryWeight
} from "@/lib/advisory/advisoryWeights"

export default function AdminAdvisoryDashboard() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <div className="flex items-center gap-3 text-teal-800 font-extrabold text-sm">
          <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
          <span>Đang tải Quản Lý Cố Vấn Học Tập...</span>
        </div>
      </div>
    }>
      <AdminAdvisoryDashboardContent />
    </Suspense>
  )
}

function AdminAdvisoryDashboardContent() {
  const searchParams = useSearchParams()
  const [roleViewMode, setRoleViewMode] = useState<AdminRoleViewMode>("ADMIN")
  const [activeTab, setActiveTab] = useState<"journey_dashboard" | "presets" | "dashboard" | "journey" | "consultations" | "periodic_report" | "requests" | "skl_psych" | "progress_matrix">("journey_dashboard")

  // Đồng bộ tab & chế độ xem theo vai trò từ URL searchParams
  useEffect(() => {
    const view = (searchParams.get("view") || "").toUpperCase()
    if (view === "GVCN" || view === "PHHS" || view === "HOC_SINH") {
      setRoleViewMode(view as AdminRoleViewMode)
    } else {
      setRoleViewMode("ADMIN")
    }
    const tab = searchParams.get("tab")
    if (tab === "journey_dashboard" || tab === "dashboard-8-buoc") {
      setActiveTab("journey_dashboard")
    } else if (tab === "consultations" || tab === "reports" || tab === "bao-cao-tong-hop" || tab === "bao-cao") {
      setActiveTab("consultations")
    } else if (tab === "dashboard") {
      setActiveTab("dashboard")
    } else if (tab === "presets") {
      setActiveTab("presets")
    } else if (tab === "requests") {
      setActiveTab("requests")
    } else if (tab === "skl_psych" || tab === "holland" || tab === "psych") {
      setActiveTab("skl_psych")
    } else if (tab === "journey") {
      setActiveTab("journey")
    } else if (tab === "progress_matrix" || tab === "tien-do") {
      setActiveTab("progress_matrix")
    } else if (tab === "periodic_report" || tab === "bao-cao-dinh-ky" || tab === "pdf") {
      setActiveTab("periodic_report")
    }
  }, [searchParams])

  // --- TAB 1: PRESETS STATE ---
  const [selectedGradeGroup, setSelectedGradeGroup] = useState<string>("K6_K8")
  const [presets, setPresets] = useState<any[]>([])
  const [loadingPresets, setLoadingPresets] = useState<boolean>(true)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [editingPreset, setEditingPreset] = useState<any>(null)
  const [savingPreset, setSavingPreset] = useState<boolean>(false)
  const [toastMessage, setToastMessage] = useState<string>("")

  const [presetRows, setPresetRows] = useState<Array<{ goalText: string; actionPreset: string }>>([{ goalText: "", actionPreset: "" }])
  const [presetForm, setPresetForm] = useState({
    gradeGroup: "K6_K8",
    category: "HOC_TAP",
    goalText: "",
    actionPreset: "",
    sortOrder: 1,
    status: "ACTIVE"
  })

  // --- TAB 2: DASHBOARD STATE ---
  const [academicYears, setAcademicYears] = useState<any[]>([])
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>("")
  const [campuses, setCampuses] = useState<any[]>([])
  const [selectedCampusId, setSelectedCampusId] = useState<string>("")
  const [selectedStatusColor, setSelectedStatusColor] = useState<string>("ALL")
  const [dashboardGradeFilter, setDashboardGradeFilter] = useState<string>("ALL")
  const [dashboardSubmissionFilter, setDashboardSubmissionFilter] = useState<"ALL" | "SUBMITTED" | "UNSUBMITTED">("ALL")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [loadingDashboard, setLoadingDashboard] = useState<boolean>(false)
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<any>(null)
  const [viewMode, setViewMode] = useState<"CLASS" | "STUDENT">("CLASS")
  const [selectedClassDetail, setSelectedClassDetail] = useState<any>(null)
  const [classStudentSearch, setClassStudentSearch] = useState<string>("")
  const [classDetailStatusFilter, setClassDetailStatusFilter] = useState<"ALL" | "SUBMITTED" | "UNSUBMITTED" | "GREEN" | "YELLOW" | "RED">("ALL")
  const [studentViewSearch, setStudentViewSearch] = useState<string>("")
  const [studentViewPage, setStudentViewPage] = useState<number>(1)

  // --- TAB 4: THEO DÕI HOẠT ĐỘNG TƯ VẤN (NEW) ---
  const [consultationSummaryData, setConsultationSummaryData] = useState<any>(null)
  const [loadingConsultations, setLoadingConsultations] = useState<boolean>(false)
  const [consultationStatusFilter, setConsultationStatusFilter] = useState<"ALL" | "CONSULTED" | "NOT_CONSULTED">("ALL")
  const [consultationSearchQuery, setConsultationSearchQuery] = useState<string>("")
  const [consultationViewMode, setConsultationViewMode] = useState<"OVERVIEW" | "CLASS" | "STUDENT">("OVERVIEW")
  const [classSortBy, setClassSortBy] = useState<"DEFAULT" | "LOWEST_PERCENT" | "HIGHEST_PERCENT" | "TOTAL_STUDENTS" | "SESSIONS">("DEFAULT")
  const [classProgressFilter, setClassProgressFilter] = useState<"ALL" | "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED">("ALL")
  const [selectedConsultationClass, setSelectedConsultationClass] = useState<any>(null)
  const [selectedConsultationStudent, setSelectedConsultationStudent] = useState<any>(null)
  const [classConsultationStudentSearch, setClassConsultationStudentSearch] = useState<string>("")
  const [classStudentFilterStatus, setClassStudentFilterStatus] = useState<"ALL" | "CONSULTED" | "NOT_CONSULTED">("ALL")
  const [expandedStudentIdInModal, setExpandedStudentIdInModal] = useState<string | null>(null)
  const [consultationModalTab, setConsultationModalTab] = useState<"STUDENTS" | "LOGS">("STUDENTS")
  const [isTeacherPdfModalOpen, setIsTeacherPdfModalOpen] = useState<boolean>(false)
  const [selectedTeacherPdfClassId, setSelectedTeacherPdfClassId] = useState<string>("ALL")
  const [teacherPdfSearchTerm, setTeacherPdfSearchTerm] = useState<string>("")

  function openTeacherPdfReport(targetClassId?: string, isAll = false) {
    const params = new URLSearchParams()
    if (selectedAcademicYearId) params.set("academicYearId", selectedAcademicYearId)
    if (selectedCampusId) params.set("campusId", selectedCampusId)
    if (appliedGrades.length > 0) params.set("grades", appliedGrades.join(","))
    params.set("autoPrint", "true")

    if (isAll || targetClassId === "ALL") {
      params.set("mode", "all")
    } else if (targetClassId) {
      params.set("classId", targetClassId)
    }

    const url = `/api/admin/advisory/export-teacher-pdf?${params.toString()}`
    window.open(url, "_blank")
  }

  // --- TỔNG HỢP TIẾN ĐỘ THEO CƠ SỞ ---
  const campusSummary = useMemo(() => {
    if (!consultationSummaryData?.classes) return []
    const map: Record<string, any> = {}
    consultationSummaryData.classes.forEach((cls: any) => {
      const key = cls.campusName || "Khác"
      if (!map[key]) {
        map[key] = {
          campusName: key,
          campusId: cls.campusId,
          totalClasses: 0,
          totalStudents: 0,
          consultedCount: 0,
          unconsultedCount: 0,
          totalSessions: 0,
          completedClasses: 0,
          notStartedClasses: 0,
          inProgressClasses: 0
        }
      }
      map[key].totalClasses += 1
      map[key].totalStudents += cls.totalStudents
      map[key].consultedCount += cls.consultedCount
      map[key].unconsultedCount += cls.unconsultedCount
      map[key].totalSessions += cls.totalSessions
      if (cls.consultedPercent === 100) {
        map[key].completedClasses += 1
      } else if (cls.consultedPercent === 0) {
        map[key].notStartedClasses += 1
      } else {
        map[key].inProgressClasses += 1
      }
    })
    return Object.values(map).map((c: any) => ({
      ...c,
      consultedPercent: c.totalStudents > 0 ? Math.round((c.consultedCount / c.totalStudents) * 1000) / 10 : 0
    })).sort((a, b) => b.consultedPercent - a.consultedPercent)
  }, [consultationSummaryData])

  // --- TỔNG HỢP TIẾN ĐỘ THEO KHỐI HỌC ---
  const gradeSummary = useMemo(() => {
    if (!consultationSummaryData?.classes) return []
    const map: Record<string, any> = {}
    consultationSummaryData.classes.forEach((cls: any) => {
      const key = cls.gradeLevel || "Khối"
      if (!map[key]) {
        map[key] = {
          gradeLevel: key,
          totalClasses: 0,
          totalStudents: 0,
          consultedCount: 0,
          unconsultedCount: 0,
          totalSessions: 0,
          completedClasses: 0,
          notStartedClasses: 0,
          inProgressClasses: 0
        }
      }
      map[key].totalClasses += 1
      map[key].totalStudents += cls.totalStudents
      map[key].consultedCount += cls.consultedCount
      map[key].unconsultedCount += cls.unconsultedCount
      map[key].totalSessions += cls.totalSessions
      if (cls.consultedPercent === 100) {
        map[key].completedClasses += 1
      } else if (cls.consultedPercent === 0) {
        map[key].notStartedClasses += 1
      } else {
        map[key].inProgressClasses += 1
      }
    })
    return Object.values(map).map((g: any) => ({
      ...g,
      consultedPercent: g.totalStudents > 0 ? Math.round((g.consultedCount / g.totalStudents) * 1000) / 10 : 0
    })).sort((a, b) => {
      const numA = parseInt(a.gradeLevel.replace(/\D/g, "")) || 0
      const numB = parseInt(b.gradeLevel.replace(/\D/g, "")) || 0
      return numA - numB
    })
  }, [consultationSummaryData])

  // --- PHÂN BỔ MỨC ĐỘ TIẾN ĐỘ TOÀN HỆ THỐNG ---
  const classDistribution = useMemo(() => {
    if (!consultationSummaryData?.classes) return { total: 0, completed: 0, inProgress: 0, notStarted: 0 }
    let completed = 0, inProgress = 0, notStarted = 0
    consultationSummaryData.classes.forEach((c: any) => {
      if (c.consultedPercent === 100) completed++
      else if (c.consultedPercent === 0) notStarted++
      else inProgress++
    })
    return {
      total: consultationSummaryData.classes.length,
      completed,
      inProgress,
      notStarted
    }
  }, [consultationSummaryData])

  // --- DANH SÁCH LỚP ĐƯỢC LỌC & SẮP XẾP ---
  const displayedClasses = useMemo(() => {
    if (!consultationSummaryData?.classes) return []
    let list = [...consultationSummaryData.classes]

    if (classProgressFilter === "NOT_STARTED") {
      list = list.filter((c: any) => c.consultedPercent === 0)
    } else if (classProgressFilter === "IN_PROGRESS") {
      list = list.filter((c: any) => c.consultedPercent > 0 && c.consultedPercent < 100)
    } else if (classProgressFilter === "COMPLETED") {
      list = list.filter((c: any) => c.consultedPercent === 100)
    }

    if (classSortBy === "LOWEST_PERCENT") {
      list.sort((a: any, b: any) => a.consultedPercent - b.consultedPercent || b.totalStudents - a.totalStudents)
    } else if (classSortBy === "HIGHEST_PERCENT") {
      list.sort((a: any, b: any) => b.consultedPercent - a.consultedPercent || b.totalStudents - a.totalStudents)
    } else if (classSortBy === "TOTAL_STUDENTS") {
      list.sort((a: any, b: any) => b.totalStudents - a.totalStudents)
    } else if (classSortBy === "SESSIONS") {
      list.sort((a: any, b: any) => b.totalSessions - a.totalSessions)
    }

    return list
  }, [consultationSummaryData, classProgressFilter, classSortBy])

  // --- SAO CHÉP DANH SÁCH LỚP CẦN ĐÔN ĐỐC (< 50%) ---
  function copySlowClassesList() {
    if (!consultationSummaryData?.classes) return
    const slowClasses = consultationSummaryData.classes.filter((c: any) => c.consultedPercent < 50)
    if (slowClasses.length === 0) {
      showToast("Tuyệt vời! Tất cả các lớp đều đã đạt tiến độ từ 50% trở lên.")
      return
    }

    let text = "📢 BẢNG ĐÔN ĐỐC TIẾN ĐỘ TƯ VẤN CỐ VẤN HỌC TẬP (CÁC LỚP TIẾN ĐỘ DƯỚI 50%):\n"
    slowClasses.forEach((c: any, i: number) => {
      text += `${i + 1}. Lớp ${c.className} (${c.campusName}) — GVCN: ${c.homeroomTeacherName}${c.homeroomTeacherPhone ? " — ĐT: " + c.homeroomTeacherPhone : ""}: Đã tư vấn ${c.consultedCount}/${c.totalStudents} HS (${c.consultedPercent}%), còn ${c.unconsultedCount} HS chưa gặp.\n`
    })
    text += "\nKính đề nghị các Thầy/Cô GVCN khẩn trương sắp xếp lịch tư vấn và cập nhật vào Sổ quan sát cố vấn học tập."

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(`Đã sao chép danh sách ${slowClasses.length} lớp cần đôn đốc vào bộ nhớ tạm!`)
      }).catch(() => {
        notify(text)
      })
    } else {
      notify(text)
    }
  }

  // --- CẤU HÌNH KHỐI LỚP TRIỂN KHAI CỐ VẤN HỌC TẬP (LƯU CSDL THEO NĂM HỌC) ---
  const [appliedGrades, setAppliedGrades] = useState<string[]>([])
  const [availableGrades, setAvailableGrades] = useState<string[]>(["1","2","3","4","5","6","7","8","9","10","11","12"])
  const [showGradeConfigPanel, setShowGradeConfigPanel] = useState<boolean>(false)
  const [draftGrades, setDraftGrades] = useState<string[]>([])
  const [savingGradeConfig, setSavingGradeConfig] = useState<boolean>(false)
  const [gradeConfigMeta, setGradeConfigMeta] = useState<{ updatedBy?: string | null; updatedAt?: string | null }>({})

  // Tải cấu hình khối triển khai từ CSDL theo năm học (fallback localStorage)
  useEffect(() => {
    let cancelled = false
    async function loadDeploymentConfig() {
      try {
        const qs = selectedAcademicYearId ? `?academicYearId=${encodeURIComponent(selectedAcademicYearId)}` : ""
        const res = await fetch(`/api/advisory/deployment-config${qs}`, { cache: "no-store" })
        if (res.ok) {
          const data = await res.json()
          if (!cancelled && Array.isArray(data.deployedGrades)) {
            setAppliedGrades(data.deployedGrades)
            setDraftGrades(data.deployedGrades)
            setGradeConfigMeta({ updatedBy: data.updatedBy, updatedAt: data.updatedAt })
            try {
              localStorage.setItem("co_van_applied_grades", JSON.stringify(data.deployedGrades))
            } catch {}
            return
          }
        }
      } catch {}
      try {
        const saved = localStorage.getItem("co_van_applied_grades")
        if (saved && !cancelled) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            setAppliedGrades(parsed)
            setDraftGrades(parsed)
          }
        }
      } catch {}
    }
    loadDeploymentConfig()
    return () => {
      cancelled = true
    }
  }, [selectedAcademicYearId])

  async function handleSaveAppliedGrades(grades: string[], closeAfterSave = false) {
    const sorted = Array.from(new Set(grades)).sort((a, b) => Number(a) - Number(b))
    const finalGrades = sorted.length >= availableGrades.length ? [] : sorted
    setSavingGradeConfig(true)
    try {
      const res = await fetch("/api/advisory/deployment-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId: selectedAcademicYearId,
          deployedGrades: finalGrades
        })
      })
      if (res.ok) {
        const data = await res.json()
        const savedList = Array.isArray(data.deployedGrades) ? data.deployedGrades : finalGrades
        setAppliedGrades(savedList)
        setDraftGrades(savedList)
        setGradeConfigMeta({ updatedBy: data.updatedBy, updatedAt: data.updatedAt })
        try {
          localStorage.setItem("co_van_applied_grades", JSON.stringify(savedList))
        } catch {}
        showToast(
          savedList.length === 0
            ? "Đã lưu cấu hình triển khai: Toàn trường (tất cả khối)."
            : `Đã lưu cấu hình triển khai: Khối ${savedList.join(", ")}. Toàn bộ số liệu đã cập nhật bám sát các khối này.`
        )
        if (closeAfterSave) setShowGradeConfigPanel(false)
      } else {
        const err = await res.json().catch(() => ({}))
        notify(err.error || "Không thể lưu cấu hình khối triển khai")
      }
    } catch (e: any) {
      notify("Lỗi kết nối khi lưu cấu hình: " + (e?.message || ""))
    } finally {
      setSavingGradeConfig(false)
    }
  }

  function formatDeployedGradesBadge(grades: string[]) {
    if (!grades || grades.length === 0) return "Toàn trường"
    const nums = grades.map(Number).filter(n => !Number.isNaN(n)).sort((a, b) => a - b)
    if (nums.length === grades.length && nums.length >= 3) {
      const isContiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)
      if (isContiguous) return `Khối ${nums[0]}–${nums[nums.length - 1]}`
    }
    if (grades.length <= 4) return `Khối ${grades.join(", ")}`
    return `${grades.length} khối triển khai`
  }

  // --- TAB 3: ADJUSTMENT REQUESTS STATE ---
  const [adjustmentRequests, setAdjustmentRequests] = useState<any[]>([])
  const [loadingRequests, setLoadingRequests] = useState<boolean>(false)
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>("ALL")
  const [studentRequestDetail, setStudentRequestDetail] = useState<any>(null)
  const [loadingStudentRequest, setLoadingStudentRequest] = useState<boolean>(false)
  const [adminReviewNote, setAdminReviewNote] = useState<string>("")
  const [actionLoading, setActionLoading] = useState<boolean>(false)

  const pendingRequestsCount = useMemo(() => {
    return Array.isArray(adjustmentRequests) ? adjustmentRequests.filter((r: any) => r.status === "PENDING").length : 0
  }, [adjustmentRequests])

  async function loadAdminAdjustmentRequests() {
    try {
      setLoadingRequests(true)
      const campusParam = selectedCampusId ? "&campusId=" + selectedCampusId : ""
      const statusParam = requestStatusFilter !== "ALL" ? "&status=" + requestStatusFilter : ""
      const res = await fetch("/api/advisory/goals/adjustment-request?academicYearId=" + selectedAcademicYearId + campusParam + statusParam + "&_t=" + Date.now(), { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setAdjustmentRequests(Array.isArray(data.requests) ? data.requests : [])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingRequests(false)
    }
  }

  async function handleAdminReview(requestId: string, status: "APPROVED" | "REJECTED", note?: string) {
    try {
      setActionLoading(true)
      const res = await fetch("/api/advisory/goals/adjustment-request", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: requestId,
          status,
          teacherResponse: note || (status === "APPROVED" ? "Admin đã phê duyệt mở khóa phiếu mục tiêu để em điều chỉnh." : "Yêu cầu chưa được chấp thuận.")
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setToastMessage(status === "APPROVED" ? "Đã phê duyệt mở khóa phiếu thành công!" : "Đã từ chối yêu cầu mở phiếu.")
        setTimeout(() => setToastMessage(""), 4000)
        loadAdminAdjustmentRequests()
        if (selectedStudentDetail) {
          const sId = selectedStudentDetail.id || selectedStudentDetail.studentId
          fetchStudentAdjustmentRequest(sId)
        }
      } else {
        notify(data.error || "Lỗi xử lý yêu cầu")
      }
    } catch (e: any) {
      notify("Lỗi kết nối: " + e.message)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleAdminForceUnlock(studentId: string) {
    if (!(await confirmDialog("Admin có chắc chắn muốn chủ động mở khóa phiếu mục tiêu cho học sinh này?"))) return
    try {
      setActionLoading(true)
      const res = await fetch("/api/advisory/goals/adjustment-request", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          academicYearId: selectedAcademicYearId,
          action: "FORCE_UNLOCK",
          teacherResponse: "Admin đã chủ động mở khóa phiếu mục tiêu để em điều chỉnh và nộp lại."
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setToastMessage("Đã chủ động mở khóa phiếu thành công cho học sinh!")
        setTimeout(() => setToastMessage(""), 4000)
        loadAdminAdjustmentRequests()
        fetchStudentAdjustmentRequest(studentId)
      } else {
        notify(data.error || "Lỗi khi mở khóa phiếu")
      }
    } catch (e: any) {
      notify("Lỗi kết nối: " + e.message)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleAdminLock(studentId: string) {
    if (!(await confirmDialog("Admin có chắc chắn muốn khóa lại phiếu mục tiêu của học sinh này?"))) return
    try {
      setActionLoading(true)
      const res = await fetch("/api/advisory/goals/adjustment-request", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          action: "LOCK"
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setToastMessage("Đã khóa lại phiếu mục tiêu thành công!")
        setTimeout(() => setToastMessage(""), 4000)
        loadAdminAdjustmentRequests()
        fetchStudentAdjustmentRequest(studentId)
      } else {
        notify(data.error || "Lỗi khi khóa phiếu")
      }
    } catch (e: any) {
      notify("Lỗi kết nối: " + e.message)
    } finally {
      setActionLoading(false)
    }
  }

  async function fetchStudentAdjustmentRequest(sId: string) {
    if (!sId) return
    try {
      setLoadingStudentRequest(true)
      const res = await fetch("/api/advisory/goals/adjustment-request?studentId=" + sId + "&academicYearId=" + selectedAcademicYearId + "&_t=" + Date.now(), { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setStudentRequestDetail(data.request || null)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingStudentRequest(false)
    }
  }

  const GRADE_GROUPS = [
    { key: "K1", label: "Khối 1", desc: "Học tập (50%), Sức khỏe (20%), Sở thích (15%), Phẩm chất (15%)" },
    { key: "K2", label: "Khối 2", desc: "Học tập (50%), Kỹ năng (20%), Sức khỏe (10%), Sở thích (10%), Phẩm chất (10%)" },
    { key: "K3", label: "Khối 3", desc: "Học tập (50%), Kỹ năng (20%), Sức khỏe (10%), Sở thích (10%), Phẩm chất (10%)" },
    { key: "K4_K5", label: "Khối 4 - 5", desc: "Học tập (50%), Sức khỏe (20%), Sở thích (15%), Phẩm chất (15%)" },
    { key: "K6_K8", label: "Khối 6 - 8", desc: "Học tập (50%), Thói quen (15%), Kỹ năng & Cảm xúc (15%), Định hướng (20%)" },
    { key: "K9_K12", label: "Khối 9 - 12", desc: "Học tập (50%), Thói quen (15%), Kỹ năng & Cảm xúc (15%), Định hướng (20%)" }
  ]

  const activeCategories = useMemo(() => {
    const list = getGradeCategoryWeights(selectedGradeGroup)
    return list.map(item => {
      let icon = BookOpen
      let color = "text-sky-700 bg-sky-50 border-sky-200"
      if (item.key === "SUC_KHOE") {
        icon = Heart
        color = "text-emerald-700 bg-emerald-50 border-emerald-200"
      } else if (item.key === "SO_THICH") {
        icon = Sparkles
        color = "text-teal-800 bg-teal-50 border-teal-200"
      } else if (item.key === "PHAM_CHAT") {
        icon = Award
        color = "text-amber-700 bg-amber-50 border-amber-200"
      } else if (item.key === "KY_NANG") {
        icon = Rocket
        color = "text-teal-800 bg-teal-50 border-teal-200"
      } else if (item.key === "THOI_QUEN") {
        icon = Clock
        color = "text-amber-700 bg-amber-50 border-amber-200"
      } else if (item.key === "KY_NANG_CAM_XUC") {
        icon = Heart
        color = "text-rose-700 bg-rose-50 border-rose-200"
      } else if (item.key === "DINH_HUONG") {
        icon = Rocket
        color = "text-teal-800 bg-teal-50 border-teal-200"
      }
      return {
        ...item,
        icon,
        color
      }
    })
  }, [selectedGradeGroup])

  // Load Presets
  useEffect(() => {
    loadPresets()
  }, [selectedGradeGroup])

  // Load Master Data once on mount
  useEffect(() => {
    loadAcademicYears()
    loadCampuses()
  }, [])

  // Load Adjustment Requests for badge count and requests tab
  useEffect(() => {
    if (selectedAcademicYearId) {
      loadAdminAdjustmentRequests()
    }
  }, [activeTab === "requests" ? "requests" : "badge", selectedAcademicYearId, selectedCampusId, requestStatusFilter])

  useEffect(() => {
    if (activeTab === "dashboard") {
      loadDashboard()
    }
  }, [activeTab, selectedCampusId, selectedAcademicYearId, selectedStatusColor, dashboardGradeFilter, appliedGrades])

  async function loadAcademicYears() {
    try {
      const res = await fetch("/api/academic-years?all=true")
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data)) {
          setAcademicYears(data)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(""), 4000)
  }

  async function loadPresets() {
    setLoadingPresets(true)
    try {
      const res = await fetch("/api/admin/advisory/presets?gradeGroup=" + selectedGradeGroup + "&_t=" + Date.now(), { cache: "no-store" })
      if (res.ok) {
        setPresets(await res.json())
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingPresets(false)
    }
  }

  async function handleSeedDefaults() {
    if (!(await confirmDialog("Bạn có chắc chắn muốn khôi phục danh mục Mục tiêu mẫu mặc định cho toàn bộ các khối?"))) return
    setLoadingPresets(true)
    try {
      const res = await fetch("/api/admin/advisory/presets?seed=true", { cache: "no-store" })
      if (res.ok) {
        showToast("Đã khôi phục thành công danh mục mục tiêu mẫu hệ thống!")
        loadPresets()
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingPresets(false)
    }
  }

  async function loadCampuses() {
    try {
      const res = await fetch("/api/campuses")
      if (res.ok) {
        setCampuses(await res.json())
      }
    } catch (e) {
      console.error(e)
    }
  }

  async function loadDashboard(overrideYearId?: string, overrideGrade?: string, overrideSearch?: string) {
    const yearId = overrideYearId !== undefined ? overrideYearId : selectedAcademicYearId
    const grade = overrideGrade !== undefined ? overrideGrade : dashboardGradeFilter
    const query = overrideSearch !== undefined ? overrideSearch : searchQuery
    const gradeParam =
      grade && grade !== "ALL"
        ? "&grade=" + encodeURIComponent(grade)
        : appliedGrades.length > 0
          ? "&grades=" + encodeURIComponent(appliedGrades.join(","))
          : ""
    setLoadingDashboard(true)
    try {
      const url = "/api/admin/advisory/dashboard?campusId=" + selectedCampusId + "&academicYearId=" + yearId + "&statusColor=" + selectedStatusColor + gradeParam + "&search=" + encodeURIComponent(query) + "&_t=" + Date.now()
      const res = await fetch(url, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setDashboardData(data)
        if (data.currentAcademicYearId && !selectedAcademicYearId) {
          setSelectedAcademicYearId(data.currentAcademicYearId)
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingDashboard(false)
    }
  }

  function exportDashboardGoalsExcel() {
    if (!dashboardData?.classes || dashboardData.classes.length === 0) {
      notify("Không có dữ liệu lớp để xuất báo cáo Excel!")
      return
    }

    try {
      const classRows = dashboardData.classes.map((cls: any, idx: number) => ({
        "STT": idx + 1,
        "Cơ sở": cls.campusName,
        "Lớp": cls.className,
        "Khối": cls.gradeLevel,
        "Giáo viên chủ nhiệm": cls.homeroomTeacherName,
        "SĐT GVCN": cls.homeroomTeacherPhone || "—",
        "Sỹ số (HS)": cls.totalStudents,
        "Đã nộp phiếu (HS)": cls.submittedCount,
        "Tỷ lệ nộp (%)": `${cls.submissionPercent}%`,
        "Chưa nộp phiếu (HS)": cls.unsubmittedCount,
        "HS Bình thường (Xanh)": cls.greenCount,
        "HS Cần theo dõi (Vàng)": cls.yellowCount,
        "HS Cần hỗ trợ (Đỏ)": cls.redCount,
        "GVCN đã nhận xét": cls.reviewedByTeacherCount,
        "PHHS đã ký cam kết": cls.parentSignedCount
      }))

      const studentRows = (dashboardData.students || []).map((st: any, idx: number) => ({
        "STT": idx + 1,
        "Mã học sinh": st.studentCode,
        "Họ và tên học sinh": st.studentName,
        "Giới tính": st.gender || "—",
        "Ngày sinh": st.dateOfBirth || "—",
        "Lớp": st.className,
        "Khối": st.gradeLevel,
        "Cơ sở": st.campusName,
        "Trạng thái phiếu": st.hasSubmitted ? `Đã nộp (${st.goalCount} mục tiêu)` : "Chưa điền",
        "Số mục tiêu": st.goalCount,
        "Mức cảnh báo": st.statusColor === "RED" ? "Cần hỗ trợ đặc biệt" : st.statusColor === "YELLOW" ? "Cần theo dõi thêm" : "Bình thường",
        "GVCN nhận xét": st.hasTeacherNotes ? (st.teacherComment || "Đã nhận xét") : "Chưa nhận xét",
        "PHHS ký xác nhận": st.parentSigned ? "Gia đình đã ký" : "Chưa ký",
        "Lời nhắn gửi từ Phụ huynh": st.parentMessage || "—",
        "Lời cam kết của học sinh": st.studentCommitment || "—"
      }))

      const unsubmittedRows = studentRows.filter((s: any) => s["Trạng thái phiếu"] === "Chưa điền")

      const wb = XLSX.utils.book_new()
      const wsClass = XLSX.utils.json_to_sheet(classRows)
      const wsUnsubmitted = XLSX.utils.json_to_sheet(unsubmittedRows)
      const wsStudent = XLSX.utils.json_to_sheet(studentRows)

      XLSX.utils.book_append_sheet(wb, wsClass, "Tien_Do_Theo_Lop")
      XLSX.utils.book_append_sheet(wb, wsUnsubmitted, "HS_Chua_Nop_Phieu")
      XLSX.utils.book_append_sheet(wb, wsStudent, "Chi_Tiet_Tat_Ca_HS")

      const dateStr = new Date().toISOString().slice(0, 10)
      XLSX.writeFile(wb, `BaoCao_PhieuMucTieu_SkyLine_${dateStr}.xlsx`)
    } catch (e: any) {
      notify("Lỗi xuất Excel: " + e.message)
    }
  }

  function exportClassSpecificGoalsExcel(cls: any) {
    if (!cls || !cls.students || cls.students.length === 0) {
      notify("Không có học sinh nào trong lớp để xuất Excel!")
      return
    }

    try {
      const rows = cls.students.map((st: any, idx: number) => ({
        "STT": idx + 1,
        "Mã học sinh": st.studentCode,
        "Họ và tên học sinh": st.studentName,
        "Giới tính": st.gender || "—",
        "Ngày sinh": st.dateOfBirth || "—",
        "Lớp": cls.className,
        "Cơ sở": cls.campusName,
        "GVCN": cls.homeroomTeacherName,
        "Trạng thái phiếu": st.hasSubmitted ? `Đã nộp (${st.goalCount} mục tiêu)` : "Chưa điền",
        "Mức cảnh báo": st.statusColor === "RED" ? "Cần hỗ trợ đặc biệt" : st.statusColor === "YELLOW" ? "Cần theo dõi thêm" : "Bình thường",
        "GVCN nhận xét": st.hasTeacherNotes ? (st.teacherComment || "Đã nhận xét") : "Chưa nhận xét",
        "PHHS ký xác nhận": st.parentSigned ? "Gia đình đã ký" : "Chưa ký",
        "Lời nhắn gửi của PHHS": st.parentMessage || "—",
        "Lời cam kết của học sinh": st.studentCommitment || "—",
        "Nội dung các mục tiêu": (st.goals || []).map((g: any, gIdx: number) => `${gIdx + 1}. [${g.category}] ${g.targetText}`).join("\n")
      }))

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      XLSX.utils.book_append_sheet(wb, ws, `Lop_${cls.className}`)

      const dateStr = new Date().toISOString().slice(0, 10)
      XLSX.writeFile(wb, `PhieuMucTieu_Lop_${cls.className}_${dateStr}.xlsx`)
    } catch (e: any) {
      notify("Lỗi xuất Excel lớp: " + e.message)
    }
  }

  // Load Consultation Summary Data
  async function loadConsultationSummary(overrideYearId?: string, overrideSearch?: string, overrideGrades?: string[]) {
    const yearId = overrideYearId !== undefined ? overrideYearId : selectedAcademicYearId
    const query = overrideSearch !== undefined ? overrideSearch : consultationSearchQuery
    const currentGrades = overrideGrades !== undefined ? overrideGrades : appliedGrades
    const gradesQuery = currentGrades && currentGrades.length > 0 ? "&grades=" + currentGrades.join(",") : ""

    setLoadingConsultations(true)
    try {
      const url = "/api/admin/advisory/consultations/summary?campusId=" + selectedCampusId + "&academicYearId=" + yearId + "&status=" + consultationStatusFilter + gradesQuery + "&search=" + encodeURIComponent(query) + "&_t=" + Date.now()
      const res = await fetch(url, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        setConsultationSummaryData(data)
        if (Array.isArray(data.availableGrades) && data.availableGrades.length > 0) {
          setAvailableGrades(data.availableGrades)
        }
      }
    } catch (e) {
      console.error("loadConsultationSummary error:", e)
    } finally {
      setLoadingConsultations(false)
    }
  }

  useEffect(() => {
    if (activeTab === "consultations") {
      loadConsultationSummary()
    }
  }, [activeTab, selectedCampusId, selectedAcademicYearId, consultationStatusFilter, appliedGrades])

  function exportConsultationsExcel() {
    if (!consultationSummaryData?.classes || consultationSummaryData.classes.length === 0) {
      notify("Không có dữ liệu lớp để xuất báo cáo Excel!")
      return
    }

    try {
      const classRows = consultationSummaryData.classes.map((cls: any, idx: number) => ({
        "STT": idx + 1,
        "Cơ sở": cls.campusName,
        "Lớp": cls.className,
        "Khối": cls.gradeLevel,
        "Giáo viên chủ nhiệm": cls.homeroomTeacherName,
        "SĐT GVCN": cls.homeroomTeacherPhone || "—",
        "Sỹ số (HS)": cls.totalStudents,
        "Số HS đã tư vấn": cls.consultedCount,
        "Tỷ lệ hoàn thành (%)": `${cls.consultedPercent}%`,
        "Số HS chưa tư vấn": cls.unconsultedCount,
        "Tổng số buổi tư vấn": cls.totalSessions
      }))

      const studentRows = (consultationSummaryData.students || []).map((st: any, idx: number) => ({
        "STT": idx + 1,
        "Mã học sinh": st.studentCode,
        "Họ và tên học sinh": st.studentName,
        "Giới tính": st.gender,
        "Lớp": st.className,
        "Khối": st.gradeLevel,
        "Cơ sở": st.campusName,
        "Trạng thái tư vấn": st.isConsulted ? "Đã tư vấn" : "Chưa tư vấn",
        "Số buổi tư vấn": st.sessionCount,
        "Ngày tư vấn gần nhất": st.latestMeetingDate ? new Date(st.latestMeetingDate).toLocaleDateString("vi-VN") : "—",
        "Cố vấn gần nhất": st.latestCounselor || "—",
        "Nội dung buổi gần nhất": st.logs?.[0]?.content || "—",
        "Khó khăn ghi nhận": st.logs?.[0]?.difficulties || "—",
        "Hành động tiếp theo": st.logs?.[0]?.nextActions || "—"
      }))

      const wb = XLSX.utils.book_new()

      // Sheet 1: Tổng hợp hệ thống theo Cơ sở
      const campusMap: Record<string, any> = {}
      consultationSummaryData.classes.forEach((cls: any) => {
        if (!campusMap[cls.campusName]) {
          campusMap[cls.campusName] = {
            "Cơ sở": cls.campusName,
            "Số lớp": 0,
            "Tổng số HS": 0,
            "Số HS đã tư vấn": 0,
            "Số HS chưa tư vấn": 0,
            "Tổng lượt tư vấn": 0
          }
        }
        campusMap[cls.campusName]["Số lớp"] += 1
        campusMap[cls.campusName]["Tổng số HS"] += cls.totalStudents
        campusMap[cls.campusName]["Số HS đã tư vấn"] += cls.consultedCount
        campusMap[cls.campusName]["Số HS chưa tư vấn"] += cls.unconsultedCount
        campusMap[cls.campusName]["Tổng lượt tư vấn"] += cls.totalSessions
      })

      const campusSummaryRows = Object.values(campusMap).map((c: any) => ({
        ...c,
        "Tỷ lệ hoàn thành (%)": c["Tổng số HS"] > 0 ? `${Math.round((c["Số HS đã tư vấn"] / c["Tổng số HS"]) * 1000) / 10}%` : "0%"
      }))

      // Sheet Danh sách HS chưa tư vấn để đôn đốc
      const unconsultedStudentRows = studentRows.filter((s: any) => s["Trạng thái tư vấn"] === "Chưa tư vấn")

      const wsSummary = XLSX.utils.json_to_sheet(campusSummaryRows)
      const wsClass = XLSX.utils.json_to_sheet(classRows)
      const wsUnconsulted = XLSX.utils.json_to_sheet(unconsultedStudentRows)
      const wsStudent = XLSX.utils.json_to_sheet(studentRows)

      XLSX.utils.book_append_sheet(wb, wsSummary, "Tong_Hop_Co_So")
      XLSX.utils.book_append_sheet(wb, wsClass, "Tien_Do_Theo_Lop")
      XLSX.utils.book_append_sheet(wb, wsUnconsulted, "HS_Chua_Tu_Van")
      XLSX.utils.book_append_sheet(wb, wsStudent, "Chi_Tiet_Tat_Ca_HS")

      const scopeText = appliedGrades.length > 0 ? `Khoi_${appliedGrades.join("_")}` : "Toan_Truong"
      const dateStr = new Date().toISOString().slice(0, 10)
      XLSX.writeFile(wb, `BaoCao_TienDo_TuVan_${scopeText}_${dateStr}.xlsx`)
    } catch (e: any) {
      notify("Lỗi xuất Excel: " + e.message)
    }
  }

  function exportClassSpecificConsultationsExcel(cls: any) {
    if (!cls) return
    const allClassLogs: any[] = []
    ;(cls.students || []).forEach((st: any) => {
      ;(st.logs || []).forEach((log: any) => {
        allClassLogs.push({
          "Mã học sinh": st.studentCode,
          "Họ và tên": st.studentName,
          "Giới tính": st.gender || "—",
          "Lớp": cls.className,
          "Cơ sở": cls.campusName,
          "Ngày gặp": log.meetingDate ? new Date(log.meetingDate).toLocaleDateString("vi-VN") : "—",
          "Người tư vấn": log.teacherName || cls.homeroomTeacherName || "Giáo viên Cố vấn",
          "Nội dung trao đổi": log.content || "—",
          "Khó khăn ghi nhận": log.difficulties || "—",
          "Kế hoạch / Hành động tiếp theo": log.nextActions || "—",
          "Hạn hoàn thành": log.deadline ? new Date(log.deadline).toLocaleDateString("vi-VN") : "—",
          "Ghi chú": log.notes || "—",
          "Học sinh tự đánh giá": log.studentReflection || "—"
        })
      })
    })

    if (allClassLogs.length === 0) {
      notify(`Lớp ${cls.className} hiện chưa có buổi nhật ký tư vấn nào được ghi nhận.`)
      return
    }

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(allClassLogs)
    XLSX.utils.book_append_sheet(wb, ws, `So_Nhat_Ky_${cls.className}`)
    XLSX.writeFile(wb, `So_Nhat_Ky_Tu_Van_${cls.className}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  function handleOpenCreateModal(categoryKey = "HOC_TAP") {
    setEditingPreset(null)
    setPresetForm({
      gradeGroup: selectedGradeGroup,
      category: categoryKey,
      goalText: "",
      actionPreset: "",
      sortOrder: (presets.filter(p => p.category === categoryKey).length || 0) + 1,
      status: "ACTIVE"
    })
    setIsModalOpen(true)
  }

  function handleOpenEditModal(item: any) {
    setEditingPreset(item)
    setPresetForm({
      gradeGroup: item.gradeGroup,
      category: item.category,
      goalText: item.goalText || "",
      actionPreset: item.actionPreset || "",
      sortOrder: item.sortOrder || 1,
      status: item.status || "ACTIVE"
    })
    setIsModalOpen(true)
  }

  async function handleSavePreset(e: React.FormEvent) {
    e.preventDefault()
    if (!presetForm.goalText.trim()) return notify("Vui lòng nhập nội dung mục tiêu mẫu")

    setSavingPreset(true)
    try {
      const method = editingPreset ? "PUT" : "POST"
      const payload = editingPreset ? { ...presetForm, id: editingPreset.id } : presetForm

      const res = await fetch("/api/admin/advisory/presets", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        showToast(editingPreset ? "Đã cập nhật mục tiêu mẫu!" : "Đã thêm mới mục tiêu mẫu!")
        setIsModalOpen(false)
        loadPresets()
      } else {
        const err = await res.json()
        notify(err.error || "Có lỗi xảy ra")
      }
    } catch (e: any) {
      notify(e.message)
    } finally {
      setSavingPreset(false)
    }
  }

  async function handleDeletePreset(id: string) {
    if (!(await confirmDialog("Bạn có chắc chắn muốn xóa mục tiêu mẫu này?"))) return
    try {
      const res = await fetch("/api/admin/advisory/presets?id=" + id, { method: "DELETE" })
      if (res.ok) {
        showToast("Đã xóa mục tiêu mẫu!")
        loadPresets()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const isMonitoringGroup =
    activeTab === "dashboard" || activeTab === "consultations" || activeTab === "journey" || activeTab === "periodic_report"

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto pb-16 font-sans text-slate-800">
      {/* Sky-Line Academic Ledger Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        {/* Top Row: Title + Global Filters + Role View */}
        <div className="px-4 sm:px-5 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="border-l-4 border-[#003B3A] pl-3.5">
            <h1 className="text-lg sm:text-xl font-bold text-[#003B3A] leading-tight">
              Quản lý Cố vấn học tập
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi mục tiêu, tư vấn 1:1, lộ trình đồng hành và hướng nghiệp toàn hệ thống
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Global Academic Year Selector */}
            <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
              <select
                aria-label="Chọn năm học"
                value={selectedAcademicYearId}
                onChange={e => setSelectedAcademicYearId(e.target.value)}
                className="bg-transparent text-slate-800 text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="">-- Chọn năm học --</option>
                {academicYears.map(y => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.status === "ACTIVE" ? "(Hiện tại)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Global Campus Selector */}
            <div className="inline-flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
              <select
                aria-label="Chọn cơ sở"
                value={selectedCampusId}
                onChange={e => setSelectedCampusId(e.target.value)}
                className="bg-transparent text-slate-800 text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="">Tất cả cơ sở</option>
                {campuses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.campusName}
                  </option>
                ))}
              </select>
            </div>

            {/* Global Deployed Grades Configuration Button */}
            {roleViewMode === "ADMIN" && (
              <button
                type="button"
                onClick={() => {
                  setDraftGrades(appliedGrades)
                  setShowGradeConfigPanel(prev => !prev)
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                  showGradeConfigPanel
                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                    : appliedGrades.length > 0
                      ? "bg-[#F0FDFA] text-[#003B3A] border-teal-300 hover:bg-teal-50"
                      : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100"
                }`}
                title="Cấu hình khối lớp triển khai Cố vấn học tập"
              >
                <Layers className={`w-3.5 h-3.5 shrink-0 ${showGradeConfigPanel ? "text-[#5EEAD4]" : "text-[#00736E]"}`} />
                <span>Khối triển khai:</span>
                <span className={showGradeConfigPanel ? "text-[#5EEAD4] font-bold" : "text-[#00736E] font-bold"}>
                  {formatDeployedGradesBadge(appliedGrades)}
                </span>
              </button>
            )}

            <div className="hidden sm:block h-5 w-px bg-[#E2E8F0] mx-0.5" />

            {/* Compact Role View Segmented Control */}
            <div className="inline-flex items-center bg-[#F1F5F9] p-0.5 rounded-xl border border-[#E2E8F0]">
              {([
                { id: "ADMIN", label: "Quản trị", icon: Building2 },
                { id: "GVCN", label: "GVCN", icon: UserCheck },
                { id: "PHHS", label: "Phụ huynh", icon: HeartHandshake },
                { id: "HOC_SINH", label: "Học sinh", icon: GraduationCap }
              ] as const).map(item => {
                const Icon = item.icon
                const isSelected = roleViewMode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoleViewMode(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? "bg-[#003B3A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Inline Deployed Grades Configuration Drawer */}
        {roleViewMode === "ADMIN" && showGradeConfigPanel && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="border-l-4 border-[#008B85] pl-3">
                <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                  Cấu hình khối lớp triển khai Cố vấn học tập
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mọi chỉ số KPI, tỷ lệ hoàn thành, bảng học sinh và báo cáo sẽ tính toán chính xác theo các khối được chọn.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 mr-0.5">Chọn nhanh:</span>
                {[
                  { label: "Toàn trường", grades: [] as string[] },
                  { label: "K2–K12", grades: ["2","3","4","5","6","7","8","9","10","11","12"] },
                  { label: "K6–K12", grades: ["6","7","8","9","10","11","12"] },
                  { label: "K9–K12", grades: ["9","10","11","12"] },
                  { label: "THPT (K10–K12)", grades: ["10","11","12"] },
                  { label: "THCS (K6–K9)", grades: ["6","7","8","9"] },
                  { label: "Tiểu học (K1–K5)", grades: ["1","2","3","4","5"] }
                ].map(preset => {
                  const isPresetActive =
                    preset.grades.length === draftGrades.length &&
                    preset.grades.every(g => draftGrades.includes(g))
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setDraftGrades(preset.grades)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isPresetActive
                          ? "bg-[#003B3A] text-white border-[#003B3A]"
                          : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                {availableGrades.map(g => {
                  const isSelected = draftGrades.length === 0 || draftGrades.includes(g)
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        if (draftGrades.length === 0) {
                          setDraftGrades(availableGrades.filter(item => item !== g))
                        } else if (draftGrades.includes(g)) {
                          const next = draftGrades.filter(item => item !== g)
                          setDraftGrades(next)
                        } else {
                          const next = [...draftGrades, g].sort((a, b) => Number(a) - Number(b))
                          setDraftGrades(next.length === availableGrades.length ? [] : next)
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? "bg-[#003B3A] text-white border-[#003B3A]"
                          : "bg-white text-slate-400 border-[#E2E8F0] hover:text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold ${
                          isSelected ? "bg-[#5EEAD4] text-[#003B3A]" : "border border-slate-300"
                        }`}
                      >
                        {isSelected ? "✓" : ""}
                      </span>
                      <span>Khối {g}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {gradeConfigMeta.updatedBy && (
                  <span className="text-[11px] text-slate-400 hidden xl:inline">
                    Cập nhật bởi {gradeConfigMeta.updatedBy}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowGradeConfigPanel(false)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-[#E2E8F0] text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={savingGradeConfig}
                  onClick={() => handleSaveAppliedGrades(draftGrades, true)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#004D4A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                >
                  {savingGradeConfig ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4]" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  )}
                  <span>Lưu cấu hình khối</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Navigation Tabs (Single Clean Row for Admin Mode) */}
        {roleViewMode === "ADMIN" && (
          <div className="px-4 sm:px-5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab("journey_dashboard")}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "journey_dashboard"
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Dashboard Cố vấn</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("progress_matrix")}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "progress_matrix"
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <Target className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Theo dõi tiến độ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isMonitoringGroup) setActiveTab("dashboard")
              }}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isMonitoringGroup
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Giám sát &amp; Báo cáo</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("skl_psych")}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "skl_psych"
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Hướng nghiệp &amp; Tâm lý</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("presets")}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "presets"
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Phiếu mẫu mục tiêu</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("requests")}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer tabular-nums ${
                activeTab === "requests"
                  ? "border-[#003B3A] text-[#003B3A] bg-white"
                  : "border-transparent text-slate-600 hover:text-[#003B3A] hover:bg-white/60"
              }`}
            >
              <Unlock className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Yêu cầu mở phiếu</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Sub-view switcher for Giám sát & Báo cáo group */}
        {roleViewMode === "ADMIN" && isMonitoringGroup && (
          <div className="px-4 sm:px-5 py-2 border-t border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-[#F8FAFC] p-0.5 rounded-xl border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setActiveTab("dashboard")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "dashboard"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Giám sát mục tiêu 360°</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("consultations")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "consultations"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Báo cáo tư vấn 1:1</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("journey")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "journey"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Lộ trình 8 giai đoạn</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("periodic_report")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "periodic_report"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Báo cáo định kỳ &amp; PDF</span>
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              Bộ lọc Năm học và Cơ sở phía trên đang áp dụng đồng bộ
            </span>
          </div>
        )}
      </div>

      {toastMessage && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage("")}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CHẾ ĐỘ XEM THEO VAI TRÒ: GIÁO VIÊN CHỦ NHIỆM / PHỤ HUYNH / HỌC SINH       */}
      {/* ========================================================================= */}
      {roleViewMode !== "ADMIN" && (
        <AdminAdvisoryRolePreview
          roleView={roleViewMode}
          academicYearId={selectedAcademicYearId}
          campusId={selectedCampusId}
          onExitRoleView={() => setRoleViewMode("ADMIN")}
          onSwitchRoleView={setRoleViewMode}
        />
      )}

      {/* ========================================================================= */}
      {/* CHẾ ĐỘ QUẢN TRỊ TOÀN HỆ THỐNG                                             */}
      {/* ========================================================================= */}
      {roleViewMode === "ADMIN" && (
      <>
      {/* TAB JOURNEY_DASHBOARD: DASHBOARD CỐ VẤN HỌC TẬP 8 BƯỚC */}
      {activeTab === "journey_dashboard" && (
        <AdvisoryEightStepDashboard
          role="ADMIN"
          academicYearId={selectedAcademicYearId}
          academicYearLabel={academicYears.find((y: any) => y.id === selectedAcademicYearId)?.name || ""}
          defaultCampusId={selectedCampusId || "ALL"}
          deployedGrades={appliedGrades}
        />
      )}

      {/* TAB PROGRESS_MATRIX: THEO DÕI TIẾN ĐỘ & TIẾN BỘ HỌC SINH (MỤC VIII & XI) */}
      {activeTab === "progress_matrix" && (
        <UnifiedStudentProgressMatrix
          role="ADMIN"
          academicYearId={selectedAcademicYearId}
          schoolYear={academicYears.find((y: any) => y.id === selectedAcademicYearId)?.name || ""}
          semester="HK1"
          defaultCampusId={selectedCampusId || "ALL"}
          deployedGrades={appliedGrades}
          campusesList={campuses.map((cp: any) => ({
            id: cp.id,
            campusName: cp.campusName || cp.name || "Cơ sở",
            campusCode: cp.campusCode,
          }))}
        />
      )}

      {/* TAB JOURNEY: LỘ TRÌNH CỐ VẤN & ĐỒNG HÀNH HỌC SINH TOÀN TRƯỜNG (8 GIAI ĐOẠN + NHẮC VIỆC THÔNG MINH) */}
      {activeTab === "journey" && (
        <AdvisoryJourneyTab
          key={`journey_${appliedGrades.join(",")}`}
          role="ADMIN"
          academicYearId={selectedAcademicYearId}
          selectedCampusId={selectedCampusId || "ALL"}
          campusesList={campuses.map((cp: any) => ({
            id: cp.id,
            campusName: cp.campusName || cp.name || "Cơ sở",
            campusCode: cp.campusCode
          }))}
        />
      )}

      {/* TAB PERIODIC_REPORT: BÁO CÁO GIÁM SÁT ĐỊNH KỲ 3 TRỤ CỘT & XUẤT PDF */}
      {activeTab === "periodic_report" && (
        <AdvisoryPeriodicReportPanel
          academicYearId={selectedAcademicYearId}
          campusId={selectedCampusId || "ALL"}
          appliedGrades={appliedGrades}
          availableGrades={availableGrades}
        />
      )}

      {/* TAB SKL_PSYCH: THỐNG KÊ HƯỚNG NGHIỆP • SKL_PSYCH (5 BỘ CÔNG CỤ CHUẨN HÓA) */}
      {/* ========================================================================= */}
      {activeTab === "skl_psych" && (
        <div className="space-y-6">
          <CareerGuidanceAssignmentPanel academicYearId={selectedAcademicYearId} />
          <SklPsychStatsDashboard
            role="ADMIN"
            academicYearId={selectedAcademicYearId}
            defaultCampusId={selectedCampusId || "ALL"}
            campusesList={campuses.map((cp: any) => ({
              id: cp.id,
              campusName: cp.campusName || cp.name || "Cơ sở",
              campusCode: cp.campusCode
            }))}
          />
        </div>
      )}

      {/* TAB REQUESTS: YÊU CẦU MỞ KHÓA ĐIỀU CHỈNH PHIẾU MỤC TIÊU */}
      {activeTab === "requests" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="border-l-4 border-[#003B3A] pl-3">
              <h2 className="text-sm sm:text-base font-bold text-[#003B3A]">
                Yêu cầu mở khóa điều chỉnh phiếu mục tiêu
              </h2>
              <p className="text-xs text-slate-500">
                Phê duyệt hoặc từ chối đề nghị mở khóa phiếu mục tiêu từ học sinh và phụ huynh
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#F1F5F9] p-0.5 border border-[#E2E8F0]">
                {([
                  { id: "ALL", label: "Tất cả" },
                  { id: "PENDING", label: "Chờ duyệt" },
                  { id: "APPROVED", label: "Đã mở khóa" },
                  { id: "REJECTED", label: "Từ chối" }
                ] as const).map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setRequestStatusFilter(st.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      requestStatusFilter === st.id
                        ? "bg-[#003B3A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={loadAdminAdjustmentRequests}
                disabled={loadingRequests}
                className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 border border-[#E2E8F0] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#008B85] ${loadingRequests ? "animate-spin" : ""}`} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                  <tr className="text-[11px] font-semibold">
                    <th className="py-3 px-3 text-white whitespace-nowrap">Học sinh</th>
                    <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Lớp &amp; Cơ sở</th>
                    <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Lý do đề nghị</th>
                    <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Thời gian gửi</th>
                    <th className="py-3 px-3 text-[#5EEAD4] whitespace-nowrap">Trạng thái</th>
                    <th className="py-3 px-3 text-white text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                  {loadingRequests ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-400 font-medium">
                        Đang tải danh sách yêu cầu mở phiếu...
                      </td>
                    </tr>
                  ) : adjustmentRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500 font-medium">
                        Không có yêu cầu mở khóa phiếu mục tiêu nào trong bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    adjustmentRequests.map((req: any) => {
                      const statusMeta =
                        req.status === "APPROVED"
                          ? { label: "Đã mở khóa", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
                          : req.status === "REJECTED"
                            ? { label: "Đã từ chối", cls: "bg-rose-50 text-rose-700 border-rose-200" }
                            : { label: "Chờ duyệt", cls: "bg-amber-50 text-amber-800 border-amber-200" }

                      return (
                        <tr key={req.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 align-middle">
                            <div className="font-semibold text-slate-900">{req.studentName || "Học sinh"}</div>
                            <div className="text-[11px] text-slate-500">{req.studentCode || "—"}</div>
                          </td>
                          <td className="py-3 px-3 align-middle">
                            <div className="font-semibold text-slate-800">{req.className || "—"}</div>
                            <div className="text-[11px] text-slate-500">{req.campusName || "—"}</div>
                          </td>
                          <td className="py-3 px-3 align-middle max-w-md">
                            <p className="text-slate-700 leading-relaxed">{req.reason || "—"}</p>
                            {req.teacherResponse && (
                              <p className="text-[11px] text-[#00736E] mt-1">
                                Phản hồi: {req.teacherResponse}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 align-middle text-slate-600 whitespace-nowrap">
                            {req.createdAt
                              ? new Date(req.createdAt).toLocaleString("vi-VN", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit"
                                })
                              : "—"}
                          </td>
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                            {req.status === "PENDING" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleAdminReview(req.id, "APPROVED")}
                                  className="px-2.5 py-1 rounded-lg bg-[#003B3A] hover:bg-[#004D4A] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  Phê duyệt
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleAdminReview(req.id, "REJECTED")}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  Từ chối
                                </button>
                              </div>
                            ) : req.status === "APPROVED" ? (
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleAdminLock(req.studentId)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Khóa lại
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Đã xử lý</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: QUẢN LÝ PHIẾU MẪU MỤC TIÊU (K1, K2, K3, K4-5, K6-8, K9-12) */}
      {/* ========================================================================= */}
      {activeTab === "presets" && (
        <div className="space-y-4">
          {/* Grade Level Group Selector Tabs */}
          <div className="bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="border-l-4 border-[#003B3A] pl-3">
                <h2 className="text-sm font-bold text-[#003B3A]">
                  Cấu hình phiếu mẫu mục tiêu theo khối (Khối 2 – Khối 12)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Chọn nhóm khối để xem, thêm mới hoặc chỉnh sửa danh mục mục tiêu gợi ý
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedDefaults}
                className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 border border-[#E2E8F0] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#008B85]" />
                <span>Khôi phục mẫu hệ thống</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1">
              {GRADE_GROUPS.map(grp => {
                const isSelected = grp.key === selectedGradeGroup
                return (
                  <button
                    key={grp.key}
                    type="button"
                    onClick={() => setSelectedGradeGroup(grp.key)}
                    className={`p-3 rounded-xl text-left border transition-colors flex flex-col justify-between cursor-pointer ${
                      isSelected
                        ? "bg-[#003B3A] text-white border-[#003B3A] shadow-2xs"
                        : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100"
                    }`}
                  >
                    <div>
                      <span className="font-bold text-xs block">{grp.label}</span>
                      <span
                        className={`text-[11px] leading-snug block mt-1 line-clamp-2 ${
                          isSelected ? "text-teal-100" : "text-slate-500"
                        }`}
                      >
                        {grp.desc}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Preset Categories & Items Grid */}
          {loadingPresets ? (
            <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center text-slate-500 space-y-3">
              <Loader2 className="w-8 h-8 text-teal-600 animate-spin mx-auto" />
              <p className="text-xs font-extrabold">Đang tải danh mục mục tiêu mẫu BGH...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeCategories.map(cat => {
                const CategoryIcon = cat.icon
                const catPresets = presets.filter(p => p.category === cat.key)

                return (
                  <div key={cat.key} className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between">
                    <div>
                      {/* Category Header */}
                      <div className={`p-4 border-b flex items-center justify-between ${cat.color}`}>
                        <div className="flex items-center gap-2.5">
                          <CategoryIcon className="w-5 h-5" />
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-black text-sm">{cat.label}</h3>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-900 text-white shadow-xs">
                                Trọng số {cat.weight}%
                              </span>
                            </div>
                            {cat.description && (
                              <p className="text-[10px] text-slate-600 font-medium mt-0.5">{cat.description}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/70 text-slate-700">
                            {catPresets.length} gợi ý
                          </span>
                          <button
                            onClick={() => handleOpenCreateModal(cat.key)}
                            className="px-3 py-1.5 rounded-xl bg-white text-slate-800 hover:bg-slate-100 text-xs font-black shadow-xs flex items-center gap-1 border border-slate-300"
                          >
                            <Plus className="w-3.5 h-3.5 text-teal-600" />
                            <span>Thêm</span>
                          </button>
                        </div>
                      </div>

                      {/* Presets List */}
                      <div className="p-4 space-y-3">
                        {catPresets.length === 0 ? (
                          <div className="p-6 text-center text-slate-400 text-xs font-medium border-2 border-dashed border-slate-200 rounded-2xl">
                            Chưa có mục tiêu mẫu nào trong nhóm này cho {selectedGradeGroup}.
                          </div>
                        ) : (
                          catPresets.map((item, idx) => (
                            <div key={item.id} className="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-all flex items-start justify-between gap-3 group">
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded-full bg-teal-100 text-[#003B3A] text-[10px] font-black flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <p className="text-xs font-extrabold text-slate-900 leading-snug">
                                    {item.goalText}
                                  </p>
                                </div>
                                {item.actionPreset && (
                                  <p className="text-[11px] text-teal-800 font-medium pl-7 bg-teal-50/60 py-1 px-2 rounded-lg border border-teal-100/60">
                                    <strong>Hành động gợi ý:</strong> {item.actionPreset}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
                                <button
                                  onClick={() => handleOpenEditModal(item)}
                                  className="p-1.5 rounded-lg hover:bg-teal-100 text-teal-700 transition-all"
                                  title="Chỉnh sửa"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeletePreset(item.id)}
                                  className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 transition-all"
                                  title="Xóa"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: DASHBOARD GIÁM SÁT 360° TOÀN TRƯỜNG */}
      {/* ========================================================================= */}
      {activeTab === "dashboard" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="border-l-4 border-[#003B3A] pl-3">
                <h2 className="text-sm font-bold text-[#003B3A]">
                  Giám sát tiến độ thiết lập mục tiêu 360°
                </h2>
                <p className="text-[11px] text-slate-500">
                  Lọc theo khối, mức cảnh báo hoặc trạng thái nộp phiếu mục tiêu
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Grade Filter */}
                <select
                  value={dashboardGradeFilter}
                  onChange={e => {
                    setDashboardGradeFilter(e.target.value)
                    loadDashboard(undefined, e.target.value)
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white text-slate-700 text-xs font-semibold border border-[#E2E8F0] outline-none cursor-pointer focus:border-[#008B85]"
                >
                  <option value="ALL">Tất cả khối học</option>
                  {(dashboardData?.availableGrades || ["1","2","3","4","5","6","7","8","9","10","11","12"]).map((g: string) => (
                    <option key={g} value={g}>Khối {g}</option>
                  ))}
                </select>

                {/* Status Color Filter */}
                <select
                  value={selectedStatusColor}
                  onChange={e => setSelectedStatusColor(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white text-slate-700 text-xs font-semibold border border-[#E2E8F0] outline-none cursor-pointer focus:border-[#008B85]"
                >
                  <option value="ALL">Tất cả trạng thái cảnh báo</option>
                  <option value="GREEN">Bình thường &amp; Phát triển</option>
                  <option value="YELLOW">Cần theo dõi thêm</option>
                  <option value="RED">Cần hỗ trợ đặc biệt</option>
                </select>

                {/* Submission Status Filter */}
                <select
                  value={dashboardSubmissionFilter}
                  onChange={e => setDashboardSubmissionFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-xl bg-white text-slate-700 text-xs font-semibold border border-[#E2E8F0] outline-none cursor-pointer focus:border-[#008B85]"
                >
                  <option value="ALL">Tất cả tiến độ nộp</option>
                  <option value="SUBMITTED">Đã nộp phiếu mục tiêu</option>
                  <option value="UNSUBMITTED">Chưa nộp phiếu mục tiêu</option>
                </select>

                {/* Search */}
                <div className="relative min-w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Tìm theo Tên HS, Mã HS, Lớp, GVCN..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && loadDashboard()}
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold border border-slate-300 outline-none"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => {
                        setSearchQuery("")
                        loadDashboard(undefined, undefined, "")
                      }}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => loadDashboard()}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-black hover:bg-[#004D4A] transition-all shadow-xs flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm kiếm</span>
                </button>

                <button
                  onClick={exportDashboardGoalsExcel}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 transition-all shadow-xs flex items-center gap-1.5"
                  title="Xuất báo cáo tiến độ mục tiêu ra file Excel"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất Excel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Executive Metrics Cards */}
          {dashboardData?.metrics && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-400">TỔNG SỐ HỌC SINH</span>
                <p className="text-2xl font-black text-[#003B3A]">{dashboardData.metrics.totalStudents} HS</p>
                <p className="text-[11px] text-slate-500 font-medium">Toàn hệ thống ({dashboardData.metrics.totalClasses} lớp)</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-emerald-600">ĐÃ NỘP PHIẾU MỤC TIÊU</span>
                <p className="text-2xl font-black text-emerald-600">
                  {dashboardData.metrics.submittedCount} HS <span className="text-sm font-bold">({dashboardData.metrics.submissionPercent}%)</span>
                </p>
                <p className="text-[11px] text-emerald-700 font-bold">Chưa nộp: {dashboardData.metrics.unsubmittedCount} HS</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-rose-600">PHÂN LOẠI CẢNH BÁO</span>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">Bình thường: {dashboardData.metrics.greenCount}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">Theo dõi: {dashboardData.metrics.yellowCount}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">Hỗ trợ: {dashboardData.metrics.redCount}</span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">Theo tiêu chí BGH</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-teal-800">GVCN ĐÁNH GIÁ & PHHS KÝ</span>
                <p className="text-2xl font-black text-teal-800">
                  {dashboardData.metrics.reviewedByTeacherCount} <span className="text-xs font-normal text-slate-500">Đã nhận xét</span>
                </p>
                <p className="text-[11px] text-teal-800 font-bold">PHHS đã ký: {dashboardData.metrics.parentSignedCount} gia đình</p>
              </div>
            </div>
          )}

          {/* Class & Student Goal Sheets Table */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm text-[#003B3A] uppercase tracking-wider flex items-center gap-2">
                  <span>DANH SÁCH PHIẾU MỤC TIÊU HỌC SINH CHI TIẾT</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                    {viewMode === "CLASS" ? `${dashboardData?.classes?.length || 0} Lớp` : `${dashboardData?.students?.length || 0} HS`}
                  </span>
                </h3>
                {dashboardGradeFilter !== "ALL" && (
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300">
                    Khối {dashboardGradeFilter}
                  </span>
                )}
                {dashboardSubmissionFilter !== "ALL" && (
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 border border-sky-300">
                    {dashboardSubmissionFilter === "SUBMITTED" ? "Đã nộp phiếu" : "Chưa nộp phiếu"}
                  </span>
                )}
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode("CLASS")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                    viewMode === "CLASS"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Xem theo Lớp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("STUDENT")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                    viewMode === "STUDENT"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Xem theo Học sinh</span>
                </button>
              </div>
            </div>

            {loadingDashboard ? (
              <div className="p-12 text-center text-slate-500 space-y-3">
                <Loader2 className="w-8 h-8 text-teal-600 animate-spin mx-auto" />
                <p className="text-xs font-extrabold">Đang tổng hợp dữ liệu toàn trường...</p>
              </div>
            ) : viewMode === "CLASS" ? (
              /* CLASS VIEW TABLE */
              (() => {
                const classList = (dashboardData?.classes || []).filter((cls: any) => {
                  if (dashboardSubmissionFilter === "SUBMITTED") return cls.submittedCount > 0
                  if (dashboardSubmissionFilter === "UNSUBMITTED") return cls.unsubmittedCount > 0
                  return true
                })

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-[11px] border-b font-semibold">
                          <th className="p-3 text-center w-12 font-semibold">STT</th>
                          <th className="p-3 font-semibold">Cơ sở</th>
                          <th className="p-3 font-semibold">Lớp & Khối</th>
                          <th className="p-3 font-semibold">Giáo viên / Cố vấn</th>
                          <th className="p-3 text-center font-semibold">Số lượng HS</th>
                          <th className="p-3 text-center font-semibold">Tiến độ nộp phiếu</th>
                          <th className="p-3 text-center font-semibold">Phân loại HS</th>
                          <th className="p-3 text-center font-semibold">GVCN & PHHS</th>
                          <th className="p-3 text-center font-semibold">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] text-xs font-bold">
                        {classList.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="p-8 text-center text-slate-400">
                              Không tìm thấy lớp học nào phù hợp với bộ lọc hiện tại.
                            </td>
                          </tr>
                        ) : (
                          classList.map((cls: any, idx: number) => (
                            <tr key={cls.classId || idx} className="hover:bg-slate-50/80 transition-colors">
                              <td className="p-3 text-center font-extrabold text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="p-3">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-extrabold text-xs">
                                  {cls.campusCode || cls.campusName}
                                </span>
                              </td>
                              <td className="p-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-black text-[#003B3A] text-sm">{cls.className}</span>
                                  {cls.gradeLevel && (
                                    <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[10px] font-black border border-teal-200">
                                      {cls.gradeLevel.replace(/^Khối\s*/, '')}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3">
                                <div className="space-y-0.5">
                                  <p className="text-slate-800 font-extrabold">{cls.homeroomTeacherName}</p>
                                  {cls.homeroomTeacherPhone && (
                                    <p className="text-[10px] text-slate-400 font-normal">{cls.homeroomTeacherPhone}</p>
                                  )}
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 font-black text-xs">
                                  {cls.totalStudents} HS
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                <div className="inline-flex flex-col items-center gap-1 min-w-[130px]">
                                  <span className={`px-2.5 py-1 rounded-full text-xs font-black inline-flex items-center gap-1 ${
                                    cls.submissionPercent === 100
                                      ? "bg-emerald-100 text-emerald-800"
                                      : cls.submissionPercent > 0
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-100 text-slate-500"
                                  }`}>
                                    <span>{cls.submittedCount} / {cls.totalStudents} HS</span>
                                    <span className="text-[10px] font-bold opacity-80">({cls.submissionPercent}%)</span>
                                  </span>
                                  <div className="w-28 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full transition-all ${
                                        cls.submissionPercent === 100 ? "bg-emerald-500" : cls.submissionPercent > 0 ? "bg-amber-500" : "bg-slate-300"
                                      }`}
                                      style={{ width: `${cls.submissionPercent}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200" title="Bình thường">
                                    {cls.greenCount || 0}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-200" title="Cần theo dõi">
                                    {cls.yellowCount || 0}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-bold border border-rose-200" title="Cần hỗ trợ">
                                    {cls.redCount || 0}
                                  </span>
                                </div>
                              </td>
                              <td className="p-3 text-center space-y-0.5">
                                <p className="text-[10px] text-emerald-700 font-extrabold">
                                  ✓ GVCN: {cls.reviewedByTeacherCount || 0}
                                </p>
                                <p className="text-[10px] text-teal-800 font-extrabold">
                                  ✓ PHHS: {cls.parentSignedCount || 0}
                                </p>
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  onClick={() => {
                                    setSelectedClassDetail(cls)
                                    setClassStudentSearch("")
                                    setClassDetailStatusFilter("ALL")
                                  }}
                                  className="px-3.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-black transition-all border border-teal-200 flex items-center gap-1.5 mx-auto"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Xem chi tiết</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )
              })()
            ) : (
              /* STUDENT VIEW TABLE WITH SEARCH & PAGINATION */
              (() => {
                const searchLow = studentViewSearch.trim().toLowerCase()
                const filteredStudents = (dashboardData?.students || []).filter((st: any) => {
                  if (dashboardSubmissionFilter === "SUBMITTED" && !st.hasSubmitted) return false
                  if (dashboardSubmissionFilter === "UNSUBMITTED" && st.hasSubmitted) return false
                  if (!searchLow) return true
                  return (
                    st.studentName?.toLowerCase().includes(searchLow) ||
                    st.studentCode?.toLowerCase().includes(searchLow) ||
                    st.className?.toLowerCase().includes(searchLow)
                  )
                })

                const pageSize = 50
                const totalPages = Math.ceil(filteredStudents.length / pageSize) || 1
                const curPage = Math.min(studentViewPage, totalPages)
                const startIdx = (curPage - 1) * pageSize
                const paginatedStudents = filteredStudents.slice(startIdx, startIdx + pageSize)

                return (
                  <div className="space-y-4">
                    {/* Quick Local Search Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                      <div className="relative flex-1 min-w-[240px]">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Lọc nhanh học sinh theo Tên, Mã HS hoặc Lớp..."
                          value={studentViewSearch}
                          onChange={e => {
                            setStudentViewSearch(e.target.value)
                            setStudentViewPage(1)
                          }}
                          className="w-full pl-9 pr-8 py-2 rounded-xl bg-white text-slate-800 text-xs font-bold border border-slate-300 outline-none"
                        />
                        {studentViewSearch && (
                          <button
                            onClick={() => setStudentViewSearch("")}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                        <span>Hiển thị <strong>{filteredStudents.length}</strong> học sinh</span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                          <tr className="text-[11px] border-b font-semibold">
                            <th className="p-3 text-center w-12 font-semibold">STT</th>
                            <th className="p-3 font-semibold">Mã HS & Họ Tên</th>
                            <th className="p-3 font-semibold">Lớp & Cơ sở</th>
                            <th className="p-3 font-semibold">Khối</th>
                            <th className="p-3 text-center font-semibold">Trạng thái Phiếu</th>
                            <th className="p-3 text-center font-semibold">Mức Cảnh báo</th>
                            <th className="p-3 text-center font-semibold">GVCN / PHHS</th>
                            <th className="p-3 text-center font-semibold">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] text-xs font-bold">
                          {paginatedStudents.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="p-8 text-center text-slate-400">
                                Không tìm thấy học sinh nào phù hợp với bộ lọc.
                              </td>
                            </tr>
                          ) : (
                            paginatedStudents.map((st: any, idx: number) => (
                              <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="p-3 text-center font-extrabold text-slate-400">
                                  {startIdx + idx + 1}
                                </td>
                                <td className="p-3">
                                  <p className="font-extrabold text-slate-900">{st.studentName}</p>
                                  <p className="text-[10px] text-slate-400 font-mono">{st.studentCode}</p>
                                </td>
                                <td className="p-3">
                                  <p className="text-slate-800 font-extrabold">{st.className}</p>
                                  <p className="text-[10px] text-teal-700 font-medium">{st.campusName}</p>
                                </td>
                                <td className="p-3">
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-black">
                                    {st.gradeLevel}
                                  </span>
                                </td>
                                <td className="p-3 text-center">
                                  {st.hasSubmitted ? (
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                                      Đã nộp ({st.goalCount} mục tiêu)
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold inline-flex items-center gap-1">
                                      Chưa điền
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  {st.statusColor === "RED" && (
                                    <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                                      Cần hỗ trợ đặc biệt
                                    </span>
                                  )}
                                  {st.statusColor === "YELLOW" && (
                                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                      Cần theo dõi thêm
                                    </span>
                                  )}
                                  {st.statusColor === "GREEN" && (
                                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                      Bình thường
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center space-y-0.5">
                                  <p className={`text-[10px] font-black ${st.hasTeacherNotes ? "text-emerald-700" : "text-slate-400"}`}>
                                    {st.hasTeacherNotes ? "✓ GVCN đã nhận xét" : "Chưa có nhận xét"}
                                  </p>
                                  <p className={`text-[10px] font-black ${st.parentSigned ? "text-teal-800" : "text-slate-400"}`}>
                                    {st.parentSigned ? "Gia đình đã ký" : "Gia đình chưa ký"}
                                  </p>
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    onClick={() => setSelectedStudentDetail(st)}
                                    className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-black transition-all border border-teal-200"
                                  >
                                    Xem chi tiết
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Bar */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                        <span className="text-xs text-slate-500 font-bold">
                          Trang <strong>{curPage}</strong> / <strong>{totalPages}</strong> (Tổng {filteredStudents.length} HS)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={curPage <= 1}
                            onClick={() => setStudentViewPage(p => Math.max(1, p - 1))}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 disabled:opacity-40 hover:bg-slate-100"
                          >
                            Trang trước
                          </button>
                          <button
                            type="button"
                            disabled={curPage >= totalPages}
                            onClick={() => setStudentViewPage(p => Math.min(totalPages, p + 1))}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 disabled:opacity-40 hover:bg-slate-100"
                          >
                            Trang sau
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()
            )}
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: THEO DÕI HOẠT ĐỘNG TƯ VẤN (ADMIN BGH CỐ VẤN HỌC TẬP) */}
      {/* ========================================================================= */}
      {activeTab === "consultations" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="border-l-4 border-[#003B3A] pl-3">
                <h2 className="text-sm font-bold text-[#003B3A]">
                  Báo cáo tiến độ tư vấn 1:1
                </h2>
                <p className="text-[11px] text-slate-500">
                  Lọc theo trạng thái hoàn thành tư vấn hoặc tìm lớp, giáo viên, học sinh
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Status Filter */}
                <select
                  value={consultationStatusFilter}
                  onChange={e => setConsultationStatusFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-xl bg-white text-slate-700 text-xs font-semibold border border-[#E2E8F0] outline-none cursor-pointer focus:border-[#008B85]"
                >
                  <option value="ALL">Tất cả trạng thái tư vấn</option>
                  <option value="CONSULTED">Đã có HS được tư vấn</option>
                  <option value="NOT_CONSULTED">Chưa có lượt tư vấn nào (0%)</option>
                  <option value="UNFINISHED">Còn HS chưa hoàn thành tư vấn</option>
                  <option value="COMPLETED">Đã hoàn thành tư vấn 100%</option>
                </select>

                {/* Search */}
                <div className="relative min-w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Tìm theo Tên, Mã HS, Lớp hoặc GVCN..."
                    value={consultationSearchQuery}
                    onChange={e => setConsultationSearchQuery(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && loadConsultationSummary()}
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold border border-slate-300 outline-none"
                  />
                  {consultationSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setConsultationSearchQuery("")
                        loadConsultationSummary(undefined, "")
                      }}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 transition-colors"
                      title="Xóa từ khóa tìm kiếm"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => loadConsultationSummary()}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-black hover:bg-[#004D4A] transition-all shadow-xs flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm kiếm</span>
                </button>

                <button
                  onClick={exportConsultationsExcel}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 transition-all shadow-xs flex items-center gap-1.5"
                  title="Xuất danh sách theo dõi tư vấn ra file Excel"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất Excel</span>
                </button>

                <button
                  onClick={() => setIsTeacherPdfModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-black hover:bg-[#003B3A] transition-all shadow-xs flex items-center gap-1.5"
                  title="Xuất bản đẹp PDF theo từng Giáo viên phụ trách"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Xuất PDF theo Giáo viên</span>
                </button>
              </div>
            </div>
          </div>

          {/* Executive Metrics Cards */}
          {consultationSummaryData?.metrics && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>TỔNG SỐ HỌC SINH</span>
                </span>
                <p className="text-2xl font-black text-[#003B3A]">{consultationSummaryData.metrics.totalStudents} HS</p>
                <p className="text-[11px] text-slate-500 font-medium">Toàn trường ({consultationSummaryData.metrics.totalClasses} lớp)</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-emerald-600 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>ĐÃ ĐƯỢC TƯ VẤN</span>
                </span>
                <p className="text-2xl font-black text-emerald-600">
                  {consultationSummaryData.metrics.totalConsulted} HS <span className="text-sm font-bold">({consultationSummaryData.metrics.consultedPercent}%)</span>
                </p>
                <div className="w-full bg-emerald-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${Math.min(consultationSummaryData.metrics.consultedPercent, 100)}%` }} />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-rose-600 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>HỌC SINH CHƯA TƯ VẤN</span>
                </span>
                <p className="text-2xl font-black text-rose-600">
                  {consultationSummaryData.metrics.totalUnconsulted} HS
                </p>
                <p className="text-[11px] text-rose-700 font-bold">Cần GVCN tiếp tục gặp gỡ</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-1">
                <span className="text-[10px] font-black uppercase text-teal-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-800" />
                  <span>TỔNG LƯỢT TƯ VẤN</span>
                </span>
                <p className="text-2xl font-black text-teal-800">
                  {consultationSummaryData.metrics.totalSessions} <span className="text-xs font-normal text-slate-500">phiên gặp</span>
                </p>
                <p className="text-[11px] text-teal-800 font-bold">Đã lưu trong Sổ quan sát GVCN</p>
              </div>
            </div>
          )}

          {/* Table Container */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <h3 className="font-black text-sm text-[#003B3A] uppercase tracking-wider flex items-center gap-2">
                <span>BÁO CÁO TỔNG HỢP TIẾN ĐỘ THỰC HIỆN TƯ VẤN</span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                  {consultationViewMode === "OVERVIEW"
                    ? `${campusSummary.length} Cơ sở • ${gradeSummary.length} Khối`
                    : consultationViewMode === "CLASS"
                    ? `${displayedClasses.length}/${consultationSummaryData?.classes?.length || 0} Lớp`
                    : `${consultationSummaryData?.students?.length || 0} HS`}
                </span>
              </h3>

              {/* View Mode Toggle (3 Modes) */}
              <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setConsultationViewMode("OVERVIEW")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                    consultationViewMode === "OVERVIEW"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Tổng Hợp Hệ Thống</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConsultationViewMode("CLASS")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                    consultationViewMode === "CLASS"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Tiến Độ Theo Lớp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConsultationViewMode("STUDENT")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                    consultationViewMode === "STUDENT"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Chi Tiết Học Sinh</span>
                </button>
              </div>
            </div>

            {loadingConsultations ? (
              <div className="p-12 text-center text-slate-500 space-y-3">
                <Loader2 className="w-8 h-8 text-teal-600 animate-spin mx-auto" />
                <p className="text-xs font-extrabold">Đang tổng hợp tiến độ hoạt động tư vấn toàn trường...</p>
              </div>
            ) : consultationViewMode === "OVERVIEW" ? (
              /* EXECUTIVE OVERVIEW DASHBOARD */
              <div className="space-y-6 pt-1">
                {/* 1. Class Progress Distribution & Action Bar */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-teal-600" />
                      <span>Phân bổ tiến độ các lớp:</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setClassProgressFilter("COMPLETED")
                        setConsultationViewMode("CLASS")
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-100/80 hover:bg-emerald-200 text-emerald-800 text-xs font-black transition-all flex items-center gap-1.5 border border-emerald-300 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{classDistribution.completed} lớp hoàn thành 100%</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setClassProgressFilter("IN_PROGRESS")
                        setConsultationViewMode("CLASS")
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-100/80 hover:bg-amber-200 text-amber-800 text-xs font-black transition-all flex items-center gap-1.5 border border-amber-300 shadow-2xs"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>{classDistribution.inProgress} lớp đang thực hiện</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setClassProgressFilter("NOT_STARTED")
                        setConsultationViewMode("CLASS")
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-100/80 hover:bg-rose-200 text-rose-800 text-xs font-black transition-all flex items-center gap-1.5 border border-rose-300 shadow-2xs"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>{classDistribution.notStarted} lớp chưa triển khai (0%)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={copySlowClassesList}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-all shrink-0"
                    title="Sao chép danh sách lớp tiến độ dưới 50% để gửi Zalo/Email đôn đốc"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-200" />
                    <span>Sao chép DS lớp cần đôn đốc (&lt; 50%)</span>
                  </button>
                </div>

                {/* 2. Campus Progress Breakdown Cards */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-teal-600" />
                      <span>BÁO CÁO TIẾN ĐỘ THEO TỪNG CƠ SỞ ({campusSummary.length} CƠ SỞ):</span>
                    </h4>
                    <span className="text-[11px] text-slate-400 font-medium">Bấm vào cơ sở để xem chi tiết danh sách lớp</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {campusSummary.map((campus: any) => (
                      <div
                        key={campus.campusName}
                        onClick={() => {
                          if (campus.campusId) setSelectedCampusId(campus.campusId)
                          setConsultationViewMode("CLASS")
                        }}
                        className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-teal-500 hover:shadow-md transition-all cursor-pointer space-y-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <h5 className="font-black text-sm text-[#003B3A] group-hover:text-teal-700 transition-colors">
                            {campus.campusName}
                          </h5>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            campus.consultedPercent >= 80 ? "bg-emerald-100 text-emerald-800" :
                            campus.consultedPercent >= 40 ? "bg-amber-100 text-amber-800" :
                            "bg-rose-100 text-rose-800"
                          }`}>
                            {campus.consultedPercent}%
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-2 rounded-full transition-all ${
                              campus.consultedPercent >= 80 ? "bg-emerald-500" :
                              campus.consultedPercent >= 40 ? "bg-amber-500" :
                              "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(campus.consultedPercent, 100)}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                          <div>
                            <span className="text-slate-400 text-[10px] block">Quy mô</span>
                            <span className="font-extrabold text-slate-800">{campus.totalClasses} lớp • {campus.totalStudents} HS</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] block">Đã tư vấn</span>
                            <span className="font-extrabold text-emerald-600">{campus.consultedCount} HS</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] block">Chưa tư vấn</span>
                            <span className="font-extrabold text-rose-600">{campus.unconsultedCount} HS</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] block">Tổng số buổi</span>
                            <span className="font-extrabold text-teal-800">{campus.totalSessions} buổi</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1 text-slate-500 font-bold group-hover:text-teal-700">
                          <span>{campus.completedClasses}/{campus.totalClasses} lớp đạt 100%</span>
                          <span className="inline-flex items-center gap-0.5">
                            <span>Chi tiết</span>
                            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Grade Matrix Progress Table */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-teal-600" />
                      <span>MA TRẬN TIẾN ĐỘ THEO TỪNG KHỐI HỌC ({gradeSummary.length} KHỐI):</span>
                    </h4>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-[11px] border-b font-semibold">
                          <th className="p-3 text-center w-12 font-semibold">STT</th>
                          <th className="p-3 font-semibold">Khối học</th>
                          <th className="p-3 text-center font-semibold">Số lớp</th>
                          <th className="p-3 text-center font-semibold">Tổng sỹ số</th>
                          <th className="p-3 text-center min-w-[180px] font-semibold">Đã tư vấn & Tỷ lệ (%)</th>
                          <th className="p-3 text-center font-semibold">Chưa tư vấn</th>
                          <th className="p-3 text-center font-semibold">Tổng số buổi</th>
                          <th className="p-3 text-center font-semibold">Đánh giá tiến độ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] font-bold">
                        {gradeSummary.map((grade: any, idx: number) => (
                          <tr key={grade.gradeLevel || idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3 text-center font-extrabold text-slate-400">{idx + 1}</td>
                            <td className="p-3">
                              <span className="font-black text-[#003B3A] text-sm">{grade.gradeLevel}</span>
                            </td>
                            <td className="p-3 text-center text-slate-800">{grade.totalClasses} lớp</td>
                            <td className="p-3 text-center text-slate-800 font-extrabold">{grade.totalStudents} HS</td>
                            <td className="p-3 text-center">
                              <div className="space-y-1">
                                <span className="font-black text-emerald-700 text-xs">
                                  {grade.consultedCount} / {grade.totalStudents} HS ({grade.consultedPercent}%)
                                </span>
                                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                  <div
                                    className="bg-emerald-500 h-1.5 rounded-full"
                                    style={{ width: `${Math.min(grade.consultedPercent, 100)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="p-3 text-center">
                              {grade.unconsultedCount > 0 ? (
                                <span className="text-rose-600 font-extrabold">{grade.unconsultedCount} HS</span>
                              ) : (
                                <span className="text-emerald-600 font-extrabold">0 HS (100%)</span>
                              )}
                            </td>
                            <td className="p-3 text-center text-teal-800 font-extrabold">{grade.totalSessions} buổi</td>
                            <td className="p-3 text-center">
                              {grade.consultedPercent >= 80 ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Đạt chỉ tiêu</span>
                                </span>
                              ) : grade.consultedPercent >= 40 ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>Đang tích cực</span>
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black inline-flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3 text-rose-600" />
                                  <span>Cần đẩy nhanh</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : consultationViewMode === "CLASS" ? (
              /* CLASS VIEW TABLE */
              <div className="space-y-4">
                {/* Class Filters & Sorting Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <span className="text-slate-400 text-[11px] mr-1">Lọc trạng thái:</span>
                    <button
                      type="button"
                      onClick={() => setClassProgressFilter("ALL")}
                      className={`px-3 py-1.5 rounded-xl transition-all ${
                        classProgressFilter === "ALL"
                          ? "bg-[#003B3A] text-white font-black shadow-xs"
                          : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                      }`}
                    >
                      Tất cả ({classDistribution.total})
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassProgressFilter("NOT_STARTED")}
                      className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1 ${
                        classProgressFilter === "NOT_STARTED"
                          ? "bg-rose-700 text-white font-black shadow-xs"
                          : "bg-white text-rose-700 hover:bg-rose-50 border border-rose-200"
                      }`}
                    >
                      <span>🔴 Chưa bắt đầu (0%)</span>
                      <span className="px-1.5 py-0.2 bg-rose-100 text-rose-800 rounded-full text-[10px] font-black">{classDistribution.notStarted}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassProgressFilter("IN_PROGRESS")}
                      className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1 ${
                        classProgressFilter === "IN_PROGRESS"
                          ? "bg-amber-600 text-white font-black shadow-xs"
                          : "bg-white text-amber-700 hover:bg-amber-50 border border-amber-200"
                      }`}
                    >
                      <span>🟡 Đang thực hiện</span>
                      <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded-full text-[10px] font-black">{classDistribution.inProgress}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassProgressFilter("COMPLETED")}
                      className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1 ${
                        classProgressFilter === "COMPLETED"
                          ? "bg-emerald-700 text-white font-black shadow-xs"
                          : "bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200"
                      }`}
                    >
                      <span>🟢 Hoàn thành 100%</span>
                      <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-black">{classDistribution.completed}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={classSortBy}
                      onChange={e => setClassSortBy(e.target.value as any)}
                      className="px-3 py-1.5 rounded-xl bg-white text-slate-800 text-xs font-black border border-slate-300 outline-none"
                    >
                      <option value="DEFAULT">Sắp xếp: Mặc định (Tên lớp)</option>
                      <option value="LOWEST_PERCENT">Sắp xếp: % Thấp nhất (Cần đôn đốc)</option>
                      <option value="HIGHEST_PERCENT">Sắp xếp: % Cao nhất</option>
                      <option value="TOTAL_STUDENTS">Sắp xếp: Sỹ số đông nhất</option>
                      <option value="SESSIONS">Sắp xếp: Nhiều lượt tư vấn nhất</option>
                    </select>

                    <button
                      type="button"
                      onClick={copySlowClassesList}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs font-black flex items-center gap-1 transition-all"
                      title="Sao chép danh sách lớp dưới 50% để gửi nhắc nhở GVCN"
                    >
                      <FileText className="w-3.5 h-3.5 text-rose-600" />
                      <span>Sao chép DS đôn đốc</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr className="text-[11px] border-b font-semibold">
                        <th className="p-3 text-center w-12 font-semibold">STT</th>
                        <th className="p-3 font-semibold">Cơ sở</th>
                        <th className="p-3 font-semibold">Lớp</th>
                        <th className="p-3 font-semibold">GVCN</th>
                        <th className="p-3 text-center font-semibold">Sỹ số</th>
                        <th className="p-3 text-center min-w-[180px] font-semibold">Số HS đã tư vấn</th>
                        <th className="p-3 text-center min-w-[140px] font-semibold">Học sinh chưa tư vấn</th>
                        <th className="p-3 text-center font-semibold">Tổng số buổi</th>
                        <th className="p-3 text-center font-semibold">Xem chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs font-bold">
                      {(!displayedClasses || displayedClasses.length === 0) ? (
                        <tr>
                          <td colSpan={9} className="p-8 text-center text-slate-400">
                            Không tìm thấy lớp học nào phù hợp với bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        displayedClasses.map((cls: any, idx: number) => (
                        <tr key={cls.classId || idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 text-center font-extrabold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="p-3">
                            <span className="text-slate-800 font-extrabold">{cls.campusName}</span>
                          </td>
                          <td className="p-3">
                            <span className="font-black text-[#003B3A] text-sm">{cls.className}</span>
                            {cls.gradeLevel && (
                              <span className="ml-2 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-[10px] font-black border border-teal-200">
                                {cls.gradeLevel}
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="text-slate-800 font-extrabold">
                              <p>{cls.homeroomTeacherName}</p>
                              {cls.homeroomTeacherPhone && (
                                <p className="text-[10px] text-slate-400 font-mono font-normal flex items-center gap-1 mt-0.5">
                                  <Phone className="w-3 h-3" />
                                  <span>{cls.homeroomTeacherPhone}</span>
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 font-black text-xs">
                              {cls.totalStudents} HS
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <div className="space-y-1">
                              <span className="font-black text-emerald-700 text-xs">
                                {cls.consultedCount} / {cls.totalStudents} HS ({cls.consultedPercent}%)
                              </span>
                              <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="bg-emerald-500 h-1.5 rounded-full transition-all"
                                  style={{ width: `${Math.min(cls.consultedPercent, 100)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            {cls.unconsultedCount > 0 ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs inline-flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                <span>{cls.unconsultedCount} HS</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>100% hoàn thành</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center font-extrabold text-teal-800">
                            {cls.totalSessions} buổi
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => openTeacherPdfReport(cls.classId)}
                                className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-50 text-teal-800 text-xs font-black transition-all border border-teal-200 inline-flex items-center gap-1 shadow-2xs hover:shadow-xs"
                                title="Xuất bản đẹp PDF theo Giáo viên phụ trách lớp này"
                              >
                                <Printer className="w-3.5 h-3.5 text-teal-800" />
                                <span>Xuất PDF GV</span>
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedConsultationClass(cls)
                                  setClassConsultationStudentSearch("")
                                  setClassStudentFilterStatus("ALL")
                                  setExpandedStudentIdInModal(null)
                                }}
                                className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-black transition-all border border-teal-200 inline-flex items-center gap-1.5 shadow-2xs hover:shadow-xs"
                              >
                                <Eye className="w-3.5 h-3.5 text-teal-600" />
                                <span>Chi tiết</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            ) : (
              /* STUDENT VIEW TABLE */
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                    <tr className="text-[11px] border-b font-semibold">
                      <th className="p-3 text-center w-12 font-semibold">STT</th>
                      <th className="p-3 font-semibold">Học sinh</th>
                      <th className="p-3 font-semibold">Lớp & Cơ sở</th>
                      <th className="p-3 text-center font-semibold">Trạng thái tư vấn</th>
                      <th className="p-3 text-center font-semibold">Số lượt gặp</th>
                      <th className="p-3 font-semibold">Lần tư vấn gần nhất</th>
                      <th className="p-3 text-center font-semibold">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs font-bold">
                    {(!consultationSummaryData?.students || consultationSummaryData.students.length === 0) ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          Không tìm thấy học sinh nào phù hợp với bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      consultationSummaryData.students.map((st: any, idx: number) => (
                        <tr key={st.id || idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 text-center font-extrabold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="p-3">
                            <p className="font-extrabold text-slate-900">{st.studentName}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{st.studentCode}</p>
                          </td>
                          <td className="p-3">
                            <p className="text-slate-800 font-extrabold">{st.className}</p>
                            <p className="text-[10px] text-teal-700 font-medium">{st.campusName}</p>
                          </td>
                          <td className="p-3 text-center">
                            {st.isConsulted ? (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Đã tư vấn</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black inline-flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                <span>Chưa tư vấn</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center font-extrabold text-teal-800">
                            {st.sessionCount} buổi
                          </td>
                          <td className="p-3">
                            {st.latestMeetingDate ? (
                              <div>
                                <p className="text-slate-800 font-bold">
                                  {new Date(st.latestMeetingDate).toLocaleDateString("vi-VN")}
                                </p>
                                <p className="text-[10px] text-slate-500 font-medium">
                                  Bởi: {st.latestCounselor}
                                </p>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic font-medium">Chưa có dữ liệu</span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <button
                              onClick={() => setSelectedConsultationStudent(st)}
                              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-black transition-all border border-teal-200"
                            >
                              Xem nhật ký
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: XEM CHI TIẾT TƯ VẤN THEO HỌC SINH CỦA LỚP */}
      {/* ========================================================================= */}
      {selectedConsultationClass && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-[#003B3A] to-teal-800 text-white flex items-center justify-between shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black uppercase tracking-wide">
                    CHI TIẾT HOẠT ĐỘNG TƯ VẤN — LỚP {selectedConsultationClass.className}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-bold">
                    {selectedConsultationClass.campusName}
                  </span>
                </div>
                <p className="text-xs text-teal-100 font-medium flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>GVCN: <strong>{selectedConsultationClass.homeroomTeacherName}</strong></span>
                  <span>Sỹ số: <strong>{selectedConsultationClass.totalStudents} HS</strong></span>
                  <span>Đã tư vấn: <strong className="text-emerald-300">{selectedConsultationClass.consultedCount} / {selectedConsultationClass.totalStudents} ({selectedConsultationClass.consultedPercent}%)</strong></span>
                  <span>Chưa tư vấn: <strong className="text-rose-300">{selectedConsultationClass.unconsultedCount} HS</strong></span>
                </p>
              </div>

              <button
                onClick={() => setSelectedConsultationClass(null)}
                className="p-2 rounded-full hover:bg-white/20 text-white transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Search & Filter inside Modal */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <div className="bg-slate-200/80 p-1 rounded-2xl flex items-center gap-1 border border-slate-300/60">
                  <button
                    onClick={() => setConsultationModalTab("STUDENTS")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      consultationModalTab === "STUDENTS"
                        ? "bg-white text-[#003B3A] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Theo dõi học sinh ({selectedConsultationClass.totalStudents})</span>
                  </button>
                  <button
                    onClick={() => setConsultationModalTab("LOGS")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      consultationModalTab === "LOGS"
                        ? "bg-white text-[#003B3A] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Sổ nhật ký tham vấn ({selectedConsultationClass.totalSessions} buổi)</span>
                  </button>
                </div>

                <button
                  onClick={() => exportClassSpecificConsultationsExcel(selectedConsultationClass)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs"
                  title="Xuất Sổ Nhật Ký Tham Vấn của lớp ra file Excel"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất Excel Sổ Lớp</span>
                </button>

                <button
                  onClick={() => openTeacherPdfReport(selectedConsultationClass.classId)}
                  className="px-3 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#003B3A] text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs"
                  title="Xuất bản in đẹp PDF theo Giáo viên phụ trách"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Xuất PDF Sổ GV</span>
                </button>
              </div>

              {consultationModalTab === "STUDENTS" && (
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                  <div className="relative min-w-56 max-w-xs flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Tìm theo tên hoặc mã HS..."
                      value={classConsultationStudentSearch}
                      onChange={e => setClassConsultationStudentSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white text-slate-800 text-xs font-bold border border-slate-300 outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setClassStudentFilterStatus("ALL")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        classStudentFilterStatus === "ALL"
                          ? "bg-[#003B3A] text-white shadow-xs"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      Tất cả ({selectedConsultationClass.totalStudents})
                    </button>
                    <button
                      onClick={() => setClassStudentFilterStatus("CONSULTED")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        classStudentFilterStatus === "CONSULTED"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50"
                      }`}
                    >
                      Đã tư vấn ({selectedConsultationClass.consultedCount})
                    </button>
                    <button
                      onClick={() => setClassStudentFilterStatus("NOT_CONSULTED")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        classStudentFilterStatus === "NOT_CONSULTED"
                          ? "bg-rose-600 text-white shadow-xs"
                          : "bg-white text-rose-700 border border-rose-200 hover:bg-rose-50"
                      }`}
                    >
                      Chưa tư vấn ({selectedConsultationClass.unconsultedCount})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Body Content */}
            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {consultationModalTab === "STUDENTS" ? (
                (() => {
                  const searchLow = classConsultationStudentSearch.trim().toLowerCase()
                  let list = (selectedConsultationClass.students || []).filter((st: any) =>
                    !searchLow ||
                    st.studentName.toLowerCase().includes(searchLow) ||
                    st.studentCode.toLowerCase().includes(searchLow)
                  )

                  if (classStudentFilterStatus === "CONSULTED") {
                    list = list.filter((s: any) => s.isConsulted)
                  } else if (classStudentFilterStatus === "NOT_CONSULTED") {
                    list = list.filter((s: any) => !s.isConsulted)
                  }

                  if (list.length === 0) {
                    return (
                      <div className="p-8 text-center text-slate-400 text-xs font-medium border-2 border-dashed border-slate-200 rounded-2xl">
                        Không tìm thấy học sinh nào phù hợp trong lớp {selectedConsultationClass.className}.
                      </div>
                    )
                  }

                  return list.map((st: any, idx: number) => {
                    const isExpanded = expandedStudentIdInModal === st.id
                    return (
                      <div
                        key={st.id || idx}
                        className="border border-slate-200 rounded-2xl bg-white p-4 shadow-2xs hover:shadow-xs transition-all space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-xs font-black flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div>
                              <p className="font-extrabold text-sm text-slate-900">{st.studentName}</p>
                              <p className="text-[11px] text-slate-400 font-mono">
                                Mã HS: {st.studentCode} • Giới tính: {st.gender || "—"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            {st.isConsulted ? (
                              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Đã tư vấn ({st.sessionCount} buổi)</span>
                              </span>
                            ) : (
                              <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black inline-flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                                <span>Chưa có buổi tư vấn nào</span>
                              </span>
                            )}

                            {st.isConsulted && (
                              <button
                                onClick={() => setExpandedStudentIdInModal(isExpanded ? null : st.id)}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all flex items-center gap-1"
                              >
                                <span>{isExpanded ? "Thu gọn" : "Xem nhật ký"}</span>
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Expanded Consultation Sessions Timeline */}
                        {isExpanded && (
                          <div className="pt-3 border-t border-slate-100 space-y-3 pl-10">
                            <p className="text-xs font-black text-[#003B3A] uppercase tracking-wider flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-teal-600" />
                              <span>LỊCH SỬ CÁC BUỔI GẶP THAM VẤN CỦA HỌC SINH ({st.logs?.length || 0} BUỔI):</span>
                            </p>

                            {st.logs && st.logs.length > 0 ? (
                              <div className="space-y-2.5">
                                {st.logs.map((log: any, logIdx: number) => (
                                  <div
                                    key={log.id || logIdx}
                                    className="p-3.5 rounded-xl border border-teal-100 bg-teal-50/40 text-xs space-y-2 font-medium"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700 border-b border-teal-100/60 pb-1.5">
                                      <span className="text-teal-900 font-extrabold flex items-center gap-1.5">
                                        <Calendar className="w-3.5 h-3.5 text-teal-700" />
                                        <span>Ngày gặp: {log.meetingDate ? new Date(log.meetingDate).toLocaleDateString("vi-VN") : "—"}</span>
                                      </span>
                                      <span className="text-slate-600">
                                        Người tư vấn: <strong className="text-slate-900">{log.teacherName}</strong>
                                      </span>
                                      {log.deadline && (
                                        <span className="text-amber-800 font-bold">
                                          Hạn hoàn thành: {new Date(log.deadline).toLocaleDateString("vi-VN")}
                                        </span>
                                      )}
                                    </div>

                                    <div className="space-y-1">
                                      <p className="text-slate-900">
                                        <strong>Nội dung trao đổi:</strong> {log.content}
                                      </p>
                                      {log.difficulties && (
                                        <p className="text-amber-900">
                                          <strong>Khó khăn ghi nhận:</strong> {log.difficulties}
                                        </p>
                                      )}
                                      {log.nextActions && (
                                        <p className="text-emerald-900 font-semibold">
                                          <strong>Kế hoạch / Hành động tiếp theo:</strong> {log.nextActions}
                                        </p>
                                      )}
                                      {log.notes && (
                                        <p className="text-slate-600 italic">
                                          <strong>Ghi chú:</strong> {log.notes}
                                        </p>
                                      )}
                                      {log.studentReflection && (
                                        <div className="p-2 rounded-lg bg-white border border-teal-200 text-teal-950 font-bold text-[11px] mt-1.5 shadow-2xs">
                                          💬 <strong>Học sinh tự đánh giá:</strong> "{log.studentReflection}"
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="p-3 text-xs text-slate-400 italic bg-slate-50 rounded-xl">
                                Chưa có chi tiết buổi tư vấn cụ thể nào.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })
                })()
              ) : (
                /* TAB SỔ NHẬT KÝ THAM VẤN TOÀN LỚP */
                (() => {
                  const allClassLogs: any[] = []
                  ;(selectedConsultationClass.students || []).forEach((st: any) => {
                    ;(st.logs || []).forEach((log: any) => {
                      allClassLogs.push({ ...log, studentName: st.studentName, studentCode: st.studentCode })
                    })
                  })

                  // Sắp xếp ngày gặp giảm dần
                  allClassLogs.sort((a, b) => new Date(b.meetingDate || 0).getTime() - new Date(a.meetingDate || 0).getTime())

                  if (allClassLogs.length === 0) {
                    return (
                      <div className="p-12 text-center text-slate-400 text-xs font-medium border-2 border-dashed border-slate-200 rounded-2xl">
                        Lớp {selectedConsultationClass.className} hiện chưa có buổi nhật ký tư vấn nào được ghi nhận.
                      </div>
                    )
                  }

                  return (
                    <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-2xs">
                      <table className="w-full text-xs text-left border-collapse bg-white">
                        <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                          <tr className="border-b text-[11px] font-semibold">
                            <th className="p-3 border-r border-white/15 w-12 text-center font-semibold">STT</th>
                            <th className="p-3 border-r border-white/15 w-28 whitespace-nowrap font-semibold">Ngày gặp</th>
                            <th className="p-3 border-r border-white/15 w-44 font-semibold">Học sinh</th>
                            <th className="p-3 border-r border-white/15 w-36 font-semibold">Người tư vấn</th>
                            <th className="p-3 border-r border-white/15 font-semibold">Nội dung trao đổi</th>
                            <th className="p-3 border-r border-white/15 font-semibold">Khó khăn ghi nhận</th>
                            <th className="p-3 border-r border-white/15 font-semibold">Kế hoạch tiếp theo</th>
                            <th className="p-3 border-r border-white/15 w-28 whitespace-nowrap font-semibold">Thời hạn</th>
                            <th className="p-3 font-semibold">Đánh giá của HS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {allClassLogs.map((log: any, idx: number) => (
                            <tr key={log.id || idx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="p-3 border-r border-slate-200 text-center font-bold text-slate-500">{idx + 1}</td>
                              <td className="p-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                                {log.meetingDate ? new Date(log.meetingDate).toLocaleDateString("vi-VN") : "—"}
                              </td>
                              <td className="p-3 border-r border-slate-200">
                                <p className="font-extrabold text-slate-900">{log.studentName}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{log.studentCode}</p>
                              </td>
                              <td className="p-3 border-r border-slate-200 font-bold text-slate-700">
                                {log.teacherName || selectedConsultationClass.homeroomTeacherName || "GV Cố vấn"}
                              </td>
                              <td className="p-3 border-r border-slate-200 text-slate-800 font-medium leading-relaxed max-w-xs">
                                {log.content || "—"}
                              </td>
                              <td className="p-3 border-r border-slate-200 text-amber-900 font-medium max-w-xs">
                                {log.difficulties || "—"}
                              </td>
                              <td className="p-3 border-r border-slate-200 text-teal-900 font-semibold max-w-xs">
                                {log.nextActions || "—"}
                              </td>
                              <td className="p-3 border-r border-slate-200 font-bold text-slate-600 whitespace-nowrap">
                                {log.deadline ? new Date(log.deadline).toLocaleDateString("vi-VN") : "—"}
                              </td>
                              <td className="p-3">
                                {log.studentReflection ? (
                                  <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-[11px] font-bold block">
                                    💬 {log.studentReflection}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">Chưa phản hồi</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                })()
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <div className="text-xs text-slate-500 font-medium">
                Dữ liệu hiển thị các buổi gặp tham vấn cá nhân Cố vấn học tập chuẩn hóa.
              </div>
              <button
                onClick={() => setSelectedConsultationClass(null)}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-black transition-all"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: XEM CHI TIẾT 1 HỌC SINH CỤ THỂ (TỪ BẢNG HỌC SINH) */}
      {/* ========================================================================= */}
      {selectedConsultationStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 bg-gradient-to-r from-[#003B3A] to-teal-800 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-black uppercase tracking-wide">
                  NHẬT KÝ TƯ VẤN: {selectedConsultationStudent.studentName}
                </h3>
                <p className="text-xs text-teal-100 font-medium mt-0.5">
                  Mã HS: {selectedConsultationStudent.studentCode} • Lớp: {selectedConsultationStudent.className} ({selectedConsultationStudent.campusName})
                </p>
              </div>
              <button
                onClick={() => setSelectedConsultationStudent(null)}
                className="p-2 rounded-full hover:bg-white/20 text-white transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {(!selectedConsultationStudent.logs || selectedConsultationStudent.logs.length === 0) ? (
                <div className="p-8 text-center text-slate-400 text-xs font-bold border-2 border-dashed border-slate-200 rounded-2xl">
                  Học sinh này chưa có buổi tư vấn nào được ghi nhận.
                </div>
              ) : (
                selectedConsultationStudent.logs.map((log: any, idx: number) => (
                  <div key={log.id || idx} className="p-4 rounded-2xl border border-teal-100 bg-teal-50/50 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[11px] font-bold border-b border-teal-200 pb-1.5">
                      <span className="text-teal-900 font-black">
                        📅 Ngày gặp: {log.meetingDate ? new Date(log.meetingDate).toLocaleDateString("vi-VN") : "—"}
                      </span>
                      <span className="text-slate-600">
                        Người tư vấn: <strong>{log.teacherName}</strong>
                      </span>
                    </div>

                    <p className="text-slate-900 font-medium">
                      <strong>Nội dung trao đổi:</strong> {log.content}
                    </p>
                    {log.difficulties && (
                      <p className="text-amber-900 font-medium">
                        <strong>Khó khăn ghi nhận:</strong> {log.difficulties}
                      </p>
                    )}
                    {log.nextActions && (
                      <p className="text-emerald-900 font-bold">
                        <strong>Kế hoạch tiếp theo:</strong> {log.nextActions}
                      </p>
                    )}
                    {log.deadline && (
                      <p className="text-slate-600 font-medium">
                        <strong>Hạn hoàn thành:</strong> {new Date(log.deadline).toLocaleDateString("vi-VN")}
                      </p>
                    )}
                    {log.studentReflection && (
                      <div className="p-2.5 rounded-xl bg-white border border-teal-200 text-teal-950 font-bold text-[11px] mt-2 shadow-2xs">
                        💬 <strong>Học sinh tự đánh giá:</strong> "{log.studentReflection}"
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                onClick={() => setSelectedConsultationStudent(null)}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-black transition-all"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DANH SÁCH HỌC SINH CHI TIẾT THEO LỚP (BGH) - NÂNG CẤP UX/UI */}
      {/* ========================================================================= */}
      {selectedClassDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200/90 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-[#003B3A] via-[#004D4B] to-[#00A19A] text-white flex flex-wrap items-center justify-between gap-4 shrink-0 relative overflow-hidden">
              <div className="space-y-1.5 z-10">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 text-white border border-white/20">
                    Chi Tiết Phiếu Mục Tiêu
                  </span>
                  <h3 className="text-lg font-black tracking-tight flex items-center gap-2">
                    Lớp {selectedClassDetail.className}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[11px] font-extrabold border border-emerald-400/30">
                    {selectedClassDetail.campusName}
                  </span>
                  {selectedClassDetail.gradeLevel && (
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-950/60 text-teal-200 text-[10px] font-black border border-teal-300/30">
                      {selectedClassDetail.gradeLevel}
                    </span>
                  )}
                </div>
                <div className="text-xs text-teal-100/90 font-medium flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-teal-300" />
                    GVCN: <strong className="text-white">{selectedClassDetail.homeroomTeacherName}</strong>
                    {selectedClassDetail.homeroomTeacherPhone && (
                      <span className="text-teal-200 text-[11px]">({selectedClassDetail.homeroomTeacherPhone})</span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-teal-300" />
                    Sĩ số: <strong className="text-white">{selectedClassDetail.totalStudents} HS</strong>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-teal-300" />
                    Đã nộp phiếu: <strong className="text-white">{selectedClassDetail.submittedCount} / {selectedClassDetail.totalStudents}</strong>
                    <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-white font-black text-[10.5px]">
                      {selectedClassDetail.submissionPercent}%
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => exportClassSpecificGoalsExcel(selectedClassDetail)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md shadow-emerald-900/20 flex items-center gap-1.5 cursor-pointer"
                  title="Xuất danh sách phiếu mục tiêu lớp này ra file Excel"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất Excel Lớp</span>
                </button>
                <button
                  onClick={() => setSelectedClassDetail(null)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                  title="Đóng cửa sổ"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
            </div>

            {/* Quick Search & Interactive Filter Pills */}
            <div className="p-3.5 sm:p-4 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="relative min-w-64 flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm học sinh theo tên hoặc mã HS trong lớp..."
                  value={classStudentSearch}
                  onChange={e => setClassStudentSearch(e.target.value)}
                  className="w-full pl-8.5 pr-8 py-2 rounded-xl bg-white text-slate-800 text-xs font-semibold border border-slate-200 focus:border-[#00A19A] focus:outline-none shadow-2xs transition-all"
                />
                {classStudentSearch && (
                  <button
                    onClick={() => setClassStudentSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter("ALL")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "ALL"
                      ? "bg-[#003B3A] text-white shadow-xs"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 shadow-2xs"
                  }`}
                >
                  <span>Tất cả</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "ALL" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}>
                    {selectedClassDetail.totalStudents || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter("SUBMITTED")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "SUBMITTED"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 shadow-2xs"
                  }`}
                >
                  <span>Đã nộp</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "SUBMITTED" ? "bg-white/20 text-white" : "bg-emerald-200 text-emerald-900"
                  }`}>
                    {selectedClassDetail.submittedCount || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter("UNSUBMITTED")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "UNSUBMITTED"
                      ? "bg-slate-700 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 shadow-2xs"
                  }`}
                >
                  <span>Chưa nộp</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "UNSUBMITTED" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                  }`}>
                    {selectedClassDetail.unsubmittedCount || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter(classDetailStatusFilter === "GREEN" ? "ALL" : "GREEN")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "GREEN"
                      ? "bg-teal-700 text-white shadow-xs"
                      : "bg-white text-teal-800 border border-teal-200 hover:bg-teal-50 shadow-2xs"
                  }`}
                >
                  <span>Bình thường</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "GREEN" ? "bg-white/20 text-white" : "bg-teal-100 text-teal-800"
                  }`}>
                    {selectedClassDetail.greenCount || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter(classDetailStatusFilter === "YELLOW" ? "ALL" : "YELLOW")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "YELLOW"
                      ? "bg-amber-600 text-white shadow-xs"
                      : "bg-white text-amber-800 border border-amber-300 hover:bg-amber-50 shadow-2xs"
                  }`}
                >
                  <span>Cần theo dõi</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "YELLOW" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                  }`}>
                    {selectedClassDetail.yellowCount || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setClassDetailStatusFilter(classDetailStatusFilter === "RED" ? "ALL" : "RED")}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                    classDetailStatusFilter === "RED"
                      ? "bg-rose-600 text-white shadow-xs"
                      : "bg-white text-rose-800 border border-rose-300 hover:bg-rose-50 shadow-2xs"
                  }`}
                >
                  <span>Cần hỗ trợ</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    classDetailStatusFilter === "RED" ? "bg-white/20 text-white" : "bg-rose-100 text-rose-900"
                  }`}>
                    {selectedClassDetail.redCount || 0}
                  </span>
                </button>
              </div>
            </div>

            {/* Student list table inside modal */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-white">
              {(() => {
                const searchLow = classStudentSearch.trim().toLowerCase()
                const filtered = (selectedClassDetail.students || []).filter((st: any) => {
                  const matchSearch = !searchLow ||
                    st.studentName?.toLowerCase().includes(searchLow) ||
                    st.studentCode?.toLowerCase().includes(searchLow)
                  if (!matchSearch) return false

                  if (classDetailStatusFilter === "SUBMITTED") return st.hasSubmitted
                  if (classDetailStatusFilter === "UNSUBMITTED") return !st.hasSubmitted
                  if (classDetailStatusFilter === "GREEN") return st.statusColor === "GREEN"
                  if (classDetailStatusFilter === "YELLOW") return st.statusColor === "YELLOW"
                  if (classDetailStatusFilter === "RED") return st.statusColor === "RED"
                  return true
                })

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center text-slate-400 text-xs font-medium border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                      Không tìm thấy học sinh nào phù hợp với bộ lọc trong lớp {selectedClassDetail.className}.
                    </div>
                  )
                }

                return (
                  <div className="rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-[11px] border-b font-semibold">
                          <th className="py-3 px-3 text-center w-12 font-bold">STT</th>
                          <th className="py-3 px-4 min-w-[200px] font-semibold">Mã HS & Họ Tên</th>
                          <th className="py-3 px-3 text-center w-24 font-semibold">Giới tính</th>
                          <th className="py-3 px-3 text-center min-w-[140px] font-semibold">Trạng thái Phiếu</th>
                          <th className="py-3 px-3 text-center min-w-[130px] font-semibold">Mức Cảnh Báo</th>
                          <th className="py-3 px-4 text-center min-w-[170px] font-semibold">GVCN & PHHS</th>
                          <th className="py-3 px-4 text-center min-w-[130px] font-semibold">Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] font-medium text-slate-700">
                        {filtered.map((st: any, idx: number) => (
                          <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-3 text-center text-slate-400 font-semibold align-middle">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4 align-middle">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 text-[#003B3A] font-black text-xs flex items-center justify-center shrink-0">
                                  {(st.studentName || "H").slice(-1)}
                                </div>
                                <div>
                                  <p className="font-bold text-[13px] text-slate-900 leading-snug">{st.studentName}</p>
                                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{st.studentCode}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center align-middle">
                              <span className={`inline-block px-2 py-0.5 rounded-lg text-[10.5px] font-bold ${
                                st.gender === "Nữ" ? "bg-rose-50 text-rose-700 border border-rose-200" : "bg-blue-50 text-blue-700 border border-blue-200"
                              }`}>
                                {st.gender || "—"}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center align-middle">
                              {st.hasSubmitted ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Đã nộp ({st.goalCount} mục tiêu)</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[10.5px] font-semibold">
                                  Chưa điền
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center align-middle">
                              {!st.hasSubmitted ? (
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-400 text-[10.5px] font-medium border border-slate-200">
                                  Chờ nộp phiếu
                                </span>
                              ) : st.statusColor === "RED" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-black">
                                  <AlertCircle className="w-3 h-3 text-rose-600" />
                                  <span>Cần hỗ trợ</span>
                                </span>
                              ) : st.statusColor === "YELLOW" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[10.5px] font-black">
                                  <AlertCircle className="w-3 h-3 text-amber-600" />
                                  <span>Cần theo dõi</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-black">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Bình thường</span>
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center align-middle space-y-1">
                              <div>
                                <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  st.hasTeacherNotes ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-slate-50 text-slate-400 border border-slate-200"
                                }`}>
                                  {st.hasTeacherNotes ? "✓ GVCN đã nhận xét" : "GVCN chưa nhận xét"}
                                </span>
                              </div>
                              <div>
                                <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  st.parentSigned ? "bg-teal-50 text-teal-800 border border-teal-200" : "bg-slate-50 text-slate-400 border border-slate-200"
                                }`}>
                                  {st.parentSigned ? "✓ PHHS đã ký" : "PHHS chưa ký"}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center align-middle">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStudentDetail(st)}
                                  className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-[#003B3A] text-xs font-bold transition-all border border-teal-200 shadow-2xs flex items-center gap-1 cursor-pointer"
                                  title="Xem chi tiết phiếu mục tiêu học sinh"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#00A19A]" />
                                  <span>Xem phiếu</span>
                                </button>
                                {st.hasSubmitted && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await handleAdminForceUnlock(st.id)
                                      loadDashboard()
                                    }}
                                    className="p-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition-all shadow-2xs cursor-pointer"
                                    title="Chủ động mở khóa phiếu mục tiêu cho học sinh này"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                  Lớp {selectedClassDetail.className} • {selectedClassDetail.campusName}
                </span>
                <span>Tổng: <strong className="text-slate-800">{selectedClassDetail.totalStudents} học sinh</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportClassSpecificGoalsExcel(selectedClassDetail)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất Excel Lớp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClassDetail(null)}
                  className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-all cursor-pointer"
                >
                  Đóng lại
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: THÊM / SỬA MỤC TIÊU MẪU (BGH) */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b pb-4">
              <h3 className="text-base font-black text-[#003B3A] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-teal-600" />
                <span>{editingPreset ? "Chỉnh Sửa Mục Tiêu Mẫu" : "Thêm Mục Tiêu Mẫu Mới (BGH)"}</span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePreset} className="space-y-4 text-xs font-bold">
              {/* Dynamic Design Banner Notice */}
              <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200 text-teal-900 space-y-1">
                <p className="font-black flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-teal-800">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  <span>CẤU HÌNH MỤC TIÊU MẪU LINH ĐỘNG (MULTI-SELECT)</span>
                </p>
                <p className="text-[11px] text-teal-800 font-medium leading-relaxed">
                  Mục tiêu mẫu tạo tại đây cho phép Học sinh <strong>chọn 1 hoặc nhiều mục tiêu</strong> trong cùng một nhóm. Phần <strong>Hành động gợi ý cho học sinh</strong> sẽ tự động ghép và hiện tương ứng khi học sinh tick chọn.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Khối học áp dụng:</label>
                  <select
                    value={presetForm.gradeGroup}
                    onChange={e => setPresetForm(p => ({ ...p, gradeGroup: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 font-extrabold outline-none"
                  >
                    {GRADE_GROUPS.map(g => (
                      <option key={g.key} value={g.key}>{g.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Nhóm mục tiêu:</label>
                  <select
                    value={presetForm.category}
                    onChange={e => setPresetForm(p => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 font-extrabold outline-none"
                  >
                    {getGradeCategoryWeights(presetForm.gradeGroup).map(c => (
                      <option key={c.key} value={c.key}>
                        {c.label} (Trọng số: {c.weight}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Rows: Multi Goal Content & Action Pairs */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <label className="block text-slate-800 font-black text-xs uppercase tracking-wider">
                    DANH SÁCH MỤC TIÊU CÓ THỂ CHỌN & HÀNH ĐỘNG GỢI Ý TƯƠNG ỨNG:
                  </label>
                  <span className="text-[10px] text-teal-700 font-bold bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                    {presetRows.length} mục tiêu mẫu
                  </span>
                </div>

                {presetRows.map((row, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 relative group">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-teal-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-teal-600 text-white text-[10px] flex items-center justify-center font-bold">
                          {idx + 1}
                        </span>
                        <span>Mục tiêu mẫu #{idx + 1}</span>
                      </span>

                      {presetRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setPresetRows(rows => rows.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 text-xs font-bold px-2 py-0.5 rounded-lg hover:bg-rose-50 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa dòng này</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-700 font-extrabold mb-1">
                        Nội dung mục tiêu gợi ý mẫu: <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={2}
                        required
                        placeholder="Nhập nội dung mục tiêu chuẩn để học sinh tham khảo chọn..."
                        value={row.goalText}
                        onChange={e => {
                          const val = e.target.value
                          setPresetRows(rows => rows.map((r, i) => i === idx ? { ...r, goalText: val } : r))
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-medium outline-none text-xs focus:border-teal-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-teal-900 font-extrabold mb-1">
                        Hành động gợi ý tương ứng cho học sinh:
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Gợi ý các bước hành động cụ thể khi học sinh chọn mục tiêu này..."
                        value={row.actionPreset}
                        onChange={e => {
                          const val = e.target.value
                          setPresetRows(rows => rows.map((r, i) => i === idx ? { ...r, actionPreset: val } : r))
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-medium outline-none text-xs focus:border-amber-500"
                      />
                    </div>
                  </div>
                ))}

                {!editingPreset && (
                  <button
                    type="button"
                    onClick={() => setPresetRows(rows => [...rows, { goalText: "", actionPreset: "" }])}
                    className="w-full py-2.5 rounded-2xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-black border border-dashed border-teal-300 flex items-center justify-center gap-2 transition-all"
                  >
                    <Plus className="w-4 h-4 text-teal-600" />
                    <span>Thêm 1 dòng mục tiêu chọn & hành động gợi ý mới</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Thứ tự sắp xếp:</label>
                  <input
                    type="number"
                    value={presetForm.sortOrder}
                    onChange={e => setPresetForm(p => ({ ...p, sortOrder: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 font-bold outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Trạng thái:</label>
                  <select
                    value={presetForm.status}
                    onChange={e => setPresetForm(p => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 font-bold outline-none"
                  >
                    <option value="ACTIVE">Đang hoạt động (ACTIVE)</option>
                    <option value="INACTIVE">Tạm ẩn (INACTIVE)</option>
                  </select>
                </div>
              </div>

              
              {/* Live Preview Box */}
              {presetRows.some(r => r.goalText) && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider flex items-center justify-between">
                    <span>XEM TRƯỚC HỌC SINH CHỌN MỤC TIÊU (PREVIEW)</span>
                    <span className="text-teal-700 font-bold">Tự động hiện hành động gợi ý</span>
                  </span>
                  <div className="space-y-2">
                    {presetRows.filter(r => r.goalText).map((r, i) => (
                      <div key={i} className="p-3 rounded-xl bg-white border border-teal-200 space-y-1 shadow-xs">
                        <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded-md bg-teal-600 text-white flex items-center justify-center text-[10px]">✓</span>
                          <span>{r.goalText}</span>
                        </p>
                        {r.actionPreset && (
                          <p className="text-[11px] text-teal-800 font-semibold bg-teal-50 p-1.5 rounded-lg border border-teal-100 pl-6">
                            <strong>Hành động gợi ý:</strong> {r.actionPreset}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-black hover:bg-slate-200"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={savingPreset}
                  className="px-6 py-2.5 rounded-xl bg-[#003B3A] text-white font-black hover:bg-[#004D4A] flex items-center gap-2"
                >
                  {savingPreset ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{editingPreset ? "Cập nhật" : "Thêm mới"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DRAWER: XEM CHI TIẾT PHIẾU MỤC TIÊU HỌC SINH */}
      {/* ========================================================================= */}
      {selectedStudentDetail && (() => {
        const studentEval = calculateAdvisoryEvaluation(
          selectedStudentDetail.goals?.map((g: any) => ({
            categoryKey: g.categoryKey,
            category: g.category,
            targetText: g.targetText,
            progressStatus: g.achievementLevel || g.progressStatus || "CHUA_DANH_GIA",
            goalCompletionLevel: g.goalCompletionLevel || (g.achievementLevel === "DAT" || g.achievementLevel === "HOAN_THANH" ? 5 : g.achievementLevel === "TIEN_TRIEN" ? 3 : g.achievementLevel === "CAN_CO_GANG" ? 2 : 1),
            initiativeLevel: g.initiativeLevel || 4,
            participationAttitude: g.participationAttitude || 4
          })) || [],
          selectedStudentDetail.gradeLevel,
          selectedStudentDetail.className
        )

        const formatAdvisoryCategory = (cat?: string) => {
          if (!cat) return { label: "Mục tiêu", color: "bg-teal-100 text-teal-900 border-teal-200" };
          const map: Record<string, { label: string; color: string }> = {
            HOC_TAP: { label: "Học tập", color: "bg-emerald-100 text-emerald-900 border-emerald-200" },
            SUC_KHOE: { label: "Sức khỏe & Thói quen", color: "bg-teal-100 text-teal-900 border-teal-200" },
            SO_THICH: { label: "Sở thích & Năng khiếu", color: "bg-pink-100 text-pink-900 border-pink-200" },
            PHAM_CHAT: { label: "Phẩm chất & Đạo đức", color: "bg-teal-50 text-teal-800 border-teal-200" },
            KY_NANG: { label: "Kỹ năng", color: "bg-sky-100 text-sky-900 border-sky-200" },
            THOI_QUEN: { label: "Thói quen", color: "bg-blue-100 text-blue-900 border-blue-200" },
            KY_NANG_CAM_XUC: { label: "Kỹ năng cảm xúc", color: "bg-teal-50 text-teal-800 border-teal-200" },
            DINH_HUONG: { label: "Định hướng phát triển", color: "bg-amber-100 text-amber-900 border-amber-200" }
          };
          return map[cat] || { label: cat.replace(/_/g, " "), color: "bg-teal-100 text-teal-900 border-teal-200" };
        };

        const formatAdvisoryStatus = (status?: string) => {
          if (!status) return { label: "Đang theo dõi", color: "bg-slate-100 text-slate-700 border-slate-200" };
          const map: Record<string, { label: string; color: string }> = {
            HOAN_THANH: { label: "Đã hoàn thành", color: "bg-emerald-100 text-emerald-800 border-emerald-200" },
            DAT: { label: "Đạt yêu cầu", color: "bg-emerald-100 text-emerald-800 border-emerald-200" },
            DANG_TIEN_TRIEN: { label: "Đang tiến triển", color: "bg-sky-100 text-sky-800 border-sky-200" },
            TIEN_TRIEN: { label: "Đang tiến triển", color: "bg-sky-100 text-sky-800 border-sky-200" },
            CAN_CO_GANG: { label: "Cần cố gắng", color: "bg-amber-100 text-amber-800 border-amber-200" },
            CHUA_DAT: { label: "Chưa đạt", color: "bg-rose-100 text-rose-800 border-rose-200" },
            CHUA_THUC_HIEN: { label: "Chưa thực hiện", color: "bg-slate-100 text-slate-700 border-slate-200" },
            CHUA_DANH_GIA: { label: "Chưa đánh giá", color: "bg-slate-100 text-slate-600 border-slate-200" }
          };
          return map[status] || { label: status.replace(/_/g, " "), color: "bg-slate-100 text-slate-700 border-slate-200" };
        };

        const renderSmartMeasurable = (val?: string) => {
          if (!val) return null;
          const trimmed = val.trim();
          if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
            try {
              const parsed = JSON.parse(trimmed);
              const items: any[] = Array.isArray(parsed) ? parsed : (parsed.targets || []);
              if (items.length > 0) {
                return (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {items.map((it: any, i: number) => {
                      const name = it.subjectName || it.subjectCode || it.name || "Môn học";
                      const target = it.overallTarget ?? it.targetScore ?? it.score ?? "";
                      return (
                        <span
                          key={i}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/90 text-xs shadow-2xs"
                        >
                          <span className="font-semibold text-slate-800">{name}:</span>
                          <span className="ml-1.5 font-black text-teal-800 bg-white px-1.5 py-0.2 rounded border border-teal-100">
                            {target}
                          </span>
                          {it.note && <span className="ml-1.5 text-slate-500 text-[10px]">({it.note})</span>}
                        </span>
                      );
                    })}
                  </div>
                );
              }
              if (parsed.targetGpa) {
                return (
                  <div className="mt-1">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-slate-800">
                      <span>Điểm trung bình mục tiêu:</span>
                      <span className="ml-1.5 font-black text-teal-800 bg-white px-1.5 py-0.2 rounded border border-teal-100">{parsed.targetGpa}</span>
                    </span>
                  </div>
                );
              }
            } catch {}
          }
          return <span className="text-slate-700 font-medium">{val}</span>;
        };

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto font-sans">
              {/* Modal Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b pb-4 gap-3">
                <div>
                  <h3 className="text-lg font-black text-[#003B3A] flex items-center gap-2">
                    <span>Chi Tiết Phiếu Mục Tiêu 360°: {selectedStudentDetail.studentName}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${studentEval.classificationColor}`}>
                      {studentEval.classificationLabel}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">
                    Mã HS: {selectedStudentDetail.studentCode} • Lớp: {selectedStudentDetail.className} • {selectedStudentDetail.campusName} • Khối: {studentEval.gradeLevel}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedStudentDetail.hasSubmitted && (
                    <button
                      type="button"
                      onClick={async () => {
                        await handleAdminForceUnlock(selectedStudentDetail.id)
                        await loadDashboard()
                        setSelectedStudentDetail(null)
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black transition-all shadow-xs flex items-center gap-1.5"
                      title="Mở khóa phiếu để học sinh có thể điều chỉnh và nộp lại"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Admin Mở Khóa Phiếu</span>
                    </button>
                  )}
                  <button onClick={() => setSelectedStudentDetail(null)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* KPI Banner: Weighted Score & 3 Rubric Criteria */}
              <div className="p-4 rounded-3xl bg-gradient-to-r from-teal-950 via-[#003B3A] to-sky-950 text-white shadow-md space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <span className="text-[10px] font-black uppercase text-teal-300 tracking-wider flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-teal-400" />
                      <span>KẾT QUẢ THEO DÕI CỐ VẤN HỌC TẬP CÓ TRỌNG SỐ</span>
                    </span>
                    <p className="text-xs text-teal-100 font-medium">
                      Đo lường tự động theo ma trận trọng số nhóm và 3 tiêu chí Rubric chuẩn (1 - 5)
                    </p>
                  </div>
                  <div className="flex items-baseline gap-2 bg-white/10 px-4 py-2 rounded-2xl border border-white/15">
                    <span className="text-2xl font-black text-emerald-400">{studentEval.overallPercent}%</span>
                    <span className="text-xs font-bold text-teal-200">({studentEval.overallRubricScore} / 5.0 ⭐)</span>
                  </div>
                </div>

                {/* 3 Criteria Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-white/10 border border-white/15">
                    <span className="text-[10px] font-extrabold text-teal-200 uppercase block">1. Hoàn thành mục tiêu</span>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="text-base font-black text-white">{studentEval.overallGoalCompletion} / 5.0</span>
                      <span className="text-[10px] font-bold text-teal-300">Thang 1 - 5</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white/10 border border-white/15">
                    <span className="text-[10px] font-extrabold text-teal-200 uppercase block">2. Mức độ chủ động</span>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="text-base font-black text-white">{studentEval.overallInitiative} / 5.0</span>
                      <span className="text-[10px] font-bold text-teal-300">Thang 1 - 5</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white/10 border border-white/15">
                    <span className="text-[10px] font-extrabold text-teal-200 uppercase block">3. Thái độ tham gia</span>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="text-base font-black text-white">{studentEval.overallParticipation} / 5.0</span>
                      <span className="text-[10px] font-bold text-teal-300">Thang 1 - 5</span>
                    </div>
                  </div>
                </div>

                {/* Category Weight Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {studentEval.categories.map(cat => (
                    <div key={cat.categoryKey} className="p-2 rounded-xl bg-black/20 text-xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-extrabold text-white truncate">{cat.categoryLabel.replace(/^\d+\.\s*/, '')}</span>
                        <span className="font-bold text-teal-300 shrink-0 ml-1">{cat.weight}%</span>
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-teal-200">{cat.subGoalsCount} mục tiêu nhỏ</span>
                        <span className="text-xs font-black text-emerald-300">{cat.averagePercent}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Goals details */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                    CHI TIẾT CÁC MỤC TIÊU NHỎ ĐÃ THIẾT LẬP ({selectedStudentDetail.goals?.length || 0}):
                  </span>
                </div>

                {(!selectedStudentDetail.goals || selectedStudentDetail.goals.length === 0) ? (
                  <div className="p-8 text-center text-slate-400 text-xs font-bold border-2 border-dashed border-slate-200 rounded-2xl">
                    Học sinh chưa điền nội dung mục tiêu.
                  </div>
                ) : (
                  selectedStudentDetail.goals.map((g: any, idx: number) => {
                    const catInfo = formatAdvisoryCategory(g.category);
                    const statusInfo = formatAdvisoryStatus(g.achievementLevel || g.progressStatus);

                    return (
                      <div key={g.id || idx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${catInfo.color}`}>
                            {catInfo.label}
                          </span>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="text-slate-500 font-bold">Trạng thái:</span>
                            <span className={`px-2 py-0.5 rounded-md font-bold border ${statusInfo.color}`}>
                              {statusInfo.label}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs font-extrabold text-slate-900 leading-relaxed">
                          <span className="text-teal-800">Mục tiêu:</span> {g.targetText}
                        </p>

                        {/* SMART criteria breakdown if present */}
                        {(g.smartSpecific || g.smartMeasurable || g.smartAchievable || g.smartRelevant || g.smartTimeBound) && (
                          <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2 text-[11px]">
                            <span className="text-[10px] font-black text-teal-800 uppercase tracking-wider block">Tiêu chí SMART:</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-700">
                              {g.smartSpecific && <p><strong>S (Cụ thể):</strong> {g.smartSpecific}</p>}
                              {g.smartMeasurable && (
                                <div className="sm:col-span-2">
                                  <strong className="block text-slate-800 mb-0.5">M (Đo lường):</strong>
                                  {renderSmartMeasurable(g.smartMeasurable)}
                                </div>
                              )}
                              {g.smartAchievable && <p><strong>A (Khả thi):</strong> {g.smartAchievable}</p>}
                              {g.smartRelevant && <p><strong>R (Thực tế):</strong> {g.smartRelevant}</p>}
                              {g.smartTimeBound && <p><strong>T (Thời hạn):</strong> {g.smartTimeBound}</p>}
                            </div>
                          </div>
                        )}

                        {/* Actions */}
                        {g.actions && g.actions.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-black text-teal-800 uppercase tracking-wider block">Kế hoạch hành động:</span>
                            <div className="space-y-1">
                              {g.actions.map((act: any, aIdx: number) => (
                                <p key={act.id || aIdx} className="text-xs text-teal-900 font-medium bg-teal-50/80 p-2 rounded-xl border border-teal-100">
                                  ⚡ {act.actionText}
                                </p>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Support Requests */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          {g.teacherSupportRequest && (
                            <div className="p-2 rounded-xl bg-sky-50 border border-sky-100 text-sky-900">
                              <strong>Thầy Cô hỗ trợ:</strong> {g.teacherSupportRequest}
                            </div>
                          )}
                          {g.parentSupportRequest && (
                            <div className="p-2 rounded-xl bg-amber-50 border border-amber-100 text-amber-900">
                              <strong>Gia đình hỗ trợ:</strong> {g.parentSupportRequest}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {/* 3-Party Endorsements: Student, Family, Homeroom Teacher */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {/* Student */}
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5 text-amber-950">
                    <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider block">1. Cam kết của học sinh</span>
                    <p className="font-medium text-[11px] italic">
                      "{selectedStudentDetail.studentCommitment || "Chưa nhập lời cam kết"}"
                    </p>
                  </div>

                  {/* Parent */}
                  <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-1.5 text-teal-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider">2. Phụ huynh đồng hành</span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${selectedStudentDetail.parentSigned ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                        {selectedStudentDetail.parentSigned ? "✓ Đã ký" : "Chưa ký"}
                      </span>
                    </div>
                    <p className="font-medium text-[11px] italic">
                      "{selectedStudentDetail.parentMessage || "Chưa có lời nhắn từ cha mẹ"}"
                    </p>
                  </div>

                  {/* Homeroom Teacher */}
                  <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-1.5 text-teal-950">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider">3. Ý kiến GVCN / Cố vấn</span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${selectedStudentDetail.signedByTeacher ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                        {selectedStudentDetail.signedByTeacher ? "✓ Đã ký" : "Chưa ký"}
                      </span>
                    </div>
                    <p className="font-medium text-[11px] italic">
                      "{selectedStudentDetail.teacherComment || "Chưa có nhận xét của GVCN"}"
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t flex items-center justify-between">
                <span className="text-xs text-slate-500 font-bold">
                  Khóa/Mở khóa phiếu được ghi nhận trong lịch sử hệ thống
                </span>
                <button
                  onClick={() => setSelectedStudentDetail(null)}
                  className="px-6 py-2.5 rounded-xl bg-slate-100 text-slate-800 font-black hover:bg-slate-200 text-xs transition-all"
                >
                  Đóng lại
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ========================================================================= */}
      {/* MODAL: XUẤT BẢN ĐẸP PDF THEO TỪNG GIÁO VIÊN PHỤ TRÁCH */}
      {/* ========================================================================= */}
      {isTeacherPdfModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-teal-600 to-emerald-600 text-white flex items-center justify-between shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                    <Printer className="w-4 h-4 text-teal-700" />
                  </div>
                  <h3 className="text-base font-black uppercase tracking-wide">
                    XUẤT BẢN ĐẸP PDF THEO TỪNG GIÁO VIÊN PHỤ TRÁCH
                  </h3>
                </div>
                <p className="text-xs text-teal-700 font-medium">
                  Định dạng A4 chuẩn Ban Giám Hiệu • Có ma trận tiến độ, danh sách học sinh, nhật ký tư vấn & khung chữ ký
                </p>
              </div>

              <button
                onClick={() => setIsTeacherPdfModalOpen(false)}
                className="p-2 rounded-full hover:bg-white/20 text-white transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions & Search */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="relative flex-1 min-w-[280px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Tìm theo tên Giáo viên, Lớp học hoặc Cơ sở..."
                  value={teacherPdfSearchTerm}
                  onChange={e => setTeacherPdfSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white text-slate-800 text-xs font-bold border border-slate-300 outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-600"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTeacherPdfReport(undefined, true)}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#003B3A] text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-xs"
                  title="Xuất trọn bộ tài liệu cho toàn bộ các Giáo viên phụ trách đang lọc"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Xuất tất cả ({consultationSummaryData?.classes?.length || 0} Giáo viên)</span>
                </button>
              </div>
            </div>

            {/* Teacher List */}
            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {(() => {
                const searchLow = teacherPdfSearchTerm.trim().toLowerCase()
                const list = (consultationSummaryData?.classes || []).filter((cls: any) =>
                  !searchLow ||
                  cls.homeroomTeacherName.toLowerCase().includes(searchLow) ||
                  cls.className.toLowerCase().includes(searchLow) ||
                  cls.campusName.toLowerCase().includes(searchLow)
                )

                if (list.length === 0) {
                  return (
                    <div className="p-10 text-center text-slate-400 text-xs font-medium border-2 border-dashed border-slate-200 rounded-2xl">
                      Không tìm thấy Giáo viên phụ trách hoặc Lớp nào khớp với từ khóa tìm kiếm.
                    </div>
                  )
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {list.map((cls: any, idx: number) => {
                      const isComplete = cls.consultedPercent === 100
                      const isLow = cls.consultedPercent < 50

                      return (
                        <div
                          key={cls.classId || idx}
                          className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-teal-400 hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div>
                                <h4 className="font-black text-sm text-[#003B3A] flex items-center gap-1.5">
                                  <UserCheck className="w-4 h-4 text-teal-800 shrink-0" />
                                  <span>{cls.homeroomTeacherName}</span>
                                </h4>
                                <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                                  Lớp <strong>{cls.className}</strong> ({cls.gradeLevel}) • {cls.campusName}
                                </p>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                                isComplete ? "bg-emerald-100 text-emerald-800" :
                                isLow ? "bg-rose-100 text-rose-800" :
                                "bg-amber-100 text-amber-800"
                              }`}>
                                {cls.consultedPercent}%
                              </span>
                            </div>

                            {/* Stats */}
                            <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl text-center text-xs">
                              <div>
                                <span className="text-[10px] text-slate-400 font-bold block">Sĩ số</span>
                                <span className="font-black text-slate-800">{cls.totalStudents} HS</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-emerald-600 font-bold block">Đã tư vấn</span>
                                <span className="font-black text-emerald-700">{cls.consultedCount} HS</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-rose-600 font-bold block">Chưa tư vấn</span>
                                <span className="font-black text-rose-700">{cls.unconsultedCount} HS</span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-[11px] text-teal-800 font-bold">
                              {cls.totalSessions} buổi tư vấn ghi nhận
                            </span>
                            <button
                              type="button"
                              onClick={() => openTeacherPdfReport(cls.classId)}
                              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-50 text-teal-800 text-xs font-black transition-all border border-teal-200 flex items-center gap-1.5 shadow-2xs hover:shadow-xs"
                            >
                              <Printer className="w-3.5 h-3.5 text-teal-800" />
                              <span>Xuất PDF Giáo Viên</span>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Khổ giấy A4 tự động căn chỉnh • Trình duyệt hỗ trợ "Lưu dưới dạng PDF" (Save as PDF)
              </span>
              <button
                type="button"
                onClick={() => setIsTeacherPdfModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-black transition-all"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}

    </div>
  )
}
