"use client"
import { useState, useEffect, useCallback, useMemo } from "react"
import { getCurrentMonthYearKey, getBatchMonthYearKey, sortMonthYearKeysDesc } from "@/lib/surveyMonth"
import {
  suggestPreschoolForm,
  PRESCHOOL_FORM_REGISTRY,
  EVALUATION_FORM_CODES,
  PRESCHOOL_SYSTEM_OPTIONS,
  formatPreschoolSystemLabel,
  getEvaluationFormsBySystem,
} from "@/lib/preschool-workflow"
import {
  UserCheck, Baby, Settings, Search, Trash2,
  Mail, Loader2, Filter, Calendar, Clock, CheckCircle2, Layers,
  AlertCircle, X, RefreshCw, Users, Info, PlusCircle, Check, HelpCircle, Sparkles, Eye, FileText
} from "lucide-react"
import { EmailSendConfirmModal, EmailConfirmRecipient } from "@/components/EmailSendConfirmModal"
import { PreschoolFormPreviewModal } from "@/components/preschool/PreschoolFormPreviewModal"

// ─── Helpers ───

function Toast({ msg, type }: { msg: string; type: "ok" | "err" }) {
  return (
    <div className={`fixed top-5 right-5 z-[400] flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-xs sm:text-sm font-bold animate-in slide-in-from-top-3 duration-300 ${type === "ok" ? "bg-[#003B3A] text-white border-[#00736E]" : "bg-rose-600 text-white border-rose-500"}`}>
      {type === "ok" ? <CheckCircle2 className="w-5 h-5 text-[#00A19A]" /> : <AlertCircle className="w-5 h-5" />}
      {msg}
    </div>
  )
}

function Spin() {
  return <div className="flex justify-center py-20"><Loader2 className="w-10 h-10 text-[#00736E] animate-spin opacity-60" /></div>
}

function Empty({ text, sub }: { text: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center bg-slate-50/40 rounded-2xl border border-dashed border-slate-200 p-6 m-4">
      <div className="w-14 h-14 flex items-center justify-center mb-3 rounded-2xl bg-teal-50 border border-teal-100 text-[#00736E]">
        <UserCheck className="w-7 h-7" />
      </div>
      <p className="font-bold text-slate-700 text-sm">{text}</p>
      {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
    </div>
  )
}

function Field({ label, required, children, tooltip }: { label: string; required?: boolean; children: React.ReactNode; tooltip?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
        {label}
        {required && <span className="text-rose-500">*</span>}
        {tooltip && (
          <span className="text-slate-400 hover:text-slate-600 cursor-help" title={tooltip}>
            <HelpCircle className="w-3.5 h-3.5" />
          </span>
        )}
      </label>
      {children}
    </div>
  )
}

const inp = "w-full bg-white border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-800 outline-none appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20fill%3D%27none%27%20viewBox%3D%270%200%2020%2020%27%3E%3Cpath%20stroke%3D%27%2364748b%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%20stroke-width%3D%271.5%27%20d%3D%27m6%208%204%204%204-4%27%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_12px_center] bg-[length:16px_16px] pr-9 focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20 transition-colors placeholder:text-slate-400 shadow-2xs"

interface ConfirmState { msg: string; fn: () => void }
function ConfirmDialog({ open, onClose, onConfirm, message }: { open:boolean; onClose:()=>void; onConfirm:()=>void; message:string }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose}/>
      <div className="relative bg-white rounded-2xl border border-slate-200/80 shadow-xl p-6 max-w-[360px] w-full text-center animate-in zoom-in-95 duration-200">
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"><X className="w-4 h-4" /></button>
        <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto mb-4"><Trash2 className="w-5 h-5" /></div>
        <h3 className="text-sm font-bold text-slate-800 mb-1.5">Xác nhận xóa</h3>
        <p className="text-xs text-slate-500 font-normal leading-relaxed mb-5 px-1">{message}</p>
        <div className="flex gap-2.5">
          <button onClick={onClose} className="flex-1 py-2 px-3 rounded-xl border border-slate-200/70 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer">Hủy</button>
          <button onClick={() => { onConfirm(); onClose(); }} className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shadow-2xs">Xóa</button>
        </div>
      </div>
    </div>
  )
}

// Helper to get name initials
function getInitials(name: string) {
  if (!name) return "GV"
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
  return (parts[parts.length - 2].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

function formatSurveyDateVi(isoDate?: string | null) {
  if (!isoDate) return ""
  const raw = String(isoDate).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-")
    return `${d}/${m}/${y}`
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return raw
  return `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}/${dt.getFullYear()}`
}

// ─── Props ───
interface Props {
  academicYears: any[]
  initialPeriods: any[]
  teachers: any[]
  departments: any[]
  campuses: any[]
  grades: string[]
  giaoVuCSUsers?: any[]
  currentUser?: {
    id: string
    role: string
    campusIds: string[]
    fullName?: string
    email?: string
    primaryCampus?: { id: string; campusCode: string; campusName: string } | null
  } | null
  rolePermissions?: any[]
}

export function PhanCongMamNonClient({
  academicYears = [],
  initialPeriods = [],
  teachers = [],
  departments = [],
  campuses = [],
  grades = [],
  giaoVuCSUsers = [],
  currentUser = null,
  rolePermissions = []
}: Props) {
  const userRole = (currentUser?.role || "").toUpperCase()
  const isAdmin =
    userRole === "ADMIN" ||
    userRole === "SUPER_ADMIN" ||
    ["KTDBCL", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "BGH_MN", "NHOM_TRUONG_MN", "GDCS"].includes(userRole)
  const isPreschoolModule = (m: string) =>
    m === "PCKS_MAM_NON" || m === "PHAN_CONG_MAM_NON" || m === "PHAN_CONG_KHAO_SAT" || m === "PRESCHOOL_INPUT_ASSESSMENTS"
  const canCreate = isAdmin || rolePermissions.some(p => isPreschoolModule(p.module) && p.canCreate)
  const canUpdate = isAdmin || rolePermissions.some(p => isPreschoolModule(p.module) && p.canUpdate)
  const canDelete = isAdmin || rolePermissions.some(p => isPreschoolModule(p.module) && p.canDelete)
  const [confirmingStage3, setConfirmingStage3] = useState(false)
  const [showLeaderGuide, setShowLeaderGuide] = useState(true)
  const [aMonthFilter, setAMonthFilter] = useState("all")

  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null)
  const notify = (msg: string, type: "ok" | "err" = "ok") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3200) }
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)

  // ─── Year ───
  const defaultYear = academicYears.find(y => y.status === "ACTIVE" || !y.isOff) || academicYears[0]
  const [yearId, setYearId] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("selectedAcademicYear")
      if (stored && academicYears.some(y => y.id === stored)) return stored
    }
    return defaultYear?.id || ""
  })
  useEffect(() => {
    const syncYear = () => {
      const stored = localStorage.getItem("selectedAcademicYear")
      if (stored && academicYears.some(y => y.id === stored)) {
        setYearId(stored)
      } else if (defaultYear?.id) {
        setYearId(defaultYear.id)
      }
    }
    window.addEventListener("academicYearChanged", syncYear)
    return () => window.removeEventListener("academicYearChanged", syncYear)
  }, [academicYears, defaultYear?.id])

  // ─── Periods ───
  const isSystemWide =
    userRole === "ADMIN" ||
    userRole === "SUPER_ADMIN" ||
    ["KTDBCL", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "BAN_DHCM", "TB_DHCM", "BGH", "BAN_GIAM_HIEU"].includes(userRole)

  const filterBatchesByCampus = useCallback((list: any[]) => {
    const activeOnly = (list || []).map((p: any) => ({
      ...p,
      batches: (p.batches || []).filter((b: any) => b.status === "ACTIVE")
    }))
    const allowedIds = currentUser?.campusIds || []
    if (isSystemWide || allowedIds.length === 0) return activeOnly
    return activeOnly.map((p: any) => ({
      ...p,
      batches: (p.batches || []).filter((b: any) => {
        if (!b.campusId) {
          return allowedIds.some((id: string) => {
            const campus = campuses.find((c: any) => c.id === id)
            if (!campus) return false
            return (b.name || "").includes(campus.campusCode) || (b.name || "").includes(campus.campusName)
          })
        }
        return allowedIds.includes(b.campusId)
      })
    }))
  }, [isSystemWide, currentUser, campuses])

  const [periods, setPeriods] = useState<any[]>(() => filterBatchesByCampus(initialPeriods))
  const [pLoading, setPLoading] = useState(false)

  const fetchPeriods = useCallback(async () => {
    if (!yearId) return
    setPLoading(true)
    try {
      const r = await fetch(`/api/preschool-input-assessments?academicYearId=${yearId}`)
      if (r.ok) {
        const data = await r.json()
        setPeriods(filterBatchesByCampus(data))
      }
    } finally { setPLoading(false) }
  }, [yearId, filterBatchesByCampus])

  useEffect(() => { fetchPeriods() }, [fetchPeriods])

  // ─── Assignment State ───
  const [aPeriodId, setAPeriodId] = useState("")
  const [aBatchId, setABatchId] = useState("")
  const [aRoleMode, setARoleMode] = useState<"TEACHER" | "MEDICAL_B4A" | "TRIAL_B6" | "PSYCHOLOGY_B7">("TEACHER")
  const [aGrades, setAGrades] = useState<string[]>([])
  const [aSurveySystem, setASurveySystem] = useState<"ALL" | "HE_S" | "HE_GLOBAL">("ALL")
  const [aSelectedFormCode, setASelectedFormCode] = useState<string>("")
  const [previewFormState, setPreviewFormState] = useState<{
    open: boolean
    formCode: string
    surveySystem?: string
    ageGroup?: string
    selectable?: boolean
  }>({ open: false, formCode: "" })
  const [aDeptId, setADeptId] = useState("")
  const [aSelectedTeachers, setASelectedTeachers] = useState<string[]>([])
  const [aSearchTeacher, setASearchTeacher] = useState("")
  const [aSurveyDate, setASurveyDate] = useState("")
  const [aSurveyStartTime, setASurveyStartTime] = useState("")
  const [aSurveyEndTime, setASurveyEndTime] = useState("")
  const [aSurveyTimeNote, setASurveyTimeNote] = useState("")
  const [assignments, setAssignments] = useState<any[]>([])
  const [assignLoading, setAssignLoading] = useState(false)
  const [hideAssignmentHistory, setHideAssignmentHistory] = useState(true)
  const [aSaving, setASaving] = useState(false)
  const [aNotifyingId, setANotifyingId] = useState<string | null>(null)
  const [aNotifyingAll, setANotifyingAll] = useState(false)
  const [emailConfirmState, setEmailConfirmState] = useState<{
    open: boolean
    mode: "SINGLE" | "BULK"
    targetAssignment?: any
  }>({ open: false, mode: "BULK" })

  // Mặc định để trống Kỳ khảo sát (chỉ tự chọn khi URL truyền ?periodId=...)
  useEffect(() => {
    if (periods.length > 0 && !aPeriodId) {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search)
        const qPeriodId = params.get("periodId")
        if (qPeriodId && periods.some(p => p.id === qPeriodId)) {
          setAPeriodId(qPeriodId)
          return
        }
      }
    } else if (aPeriodId && !periods.some(p => p.id === aPeriodId)) {
      setAPeriodId("")
    }
  }, [periods, aPeriodId])

  // ─── Computed ───
  const aSelPeriod = useMemo(() => periods.find(p => p.id === aPeriodId), [periods, aPeriodId])

  const aLatestBatch = useMemo(() => {
    if (!aSelPeriod?.batches || aSelPeriod.batches.length === 0) return null
    const sorted = [...aSelPeriod.batches].sort((a: any, b: any) => {
      const dateA = a.startDate ? new Date(a.startDate).getTime() : 0
      const dateB = b.startDate ? new Date(b.startDate).getTime() : 0
      if (dateB !== dateA) return dateB - dateA
      const ca = a.createdAt ? new Date(a.createdAt).getTime() : 0
      const cb = b.createdAt ? new Date(b.createdAt).getTime() : 0
      if (cb !== ca) return cb - ca
      return (b.id || "").localeCompare(a.id || "")
    })
    return sorted[0] || null
  }, [aSelPeriod])

  const [showCustomBatch, setShowCustomBatch] = useState(false)

  // Mặc định để trống Đợt khảo sát khi đổi kỳ (chỉ tự chọn khi URL truyền ?batchId=...)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const qBatchId = params.get("batchId")
      if (qBatchId && aSelPeriod?.batches?.some((b: any) => b.id === qBatchId)) {
        setABatchId(qBatchId)
        setShowCustomBatch(false)
        return
      }
    }
    setABatchId("")
    setShowCustomBatch(false)
  }, [aPeriodId, aSelPeriod])

  const aActiveBatch = useMemo(() => {
    if (!aPeriodId || !aBatchId || aBatchId === "all") return null
    return periods.find(p => p.id === aPeriodId)?.batches?.find((b: any) => b.id === aBatchId)
  }, [periods, aPeriodId, aBatchId])

  const [uiStage, setUiStage] = useState<"STAGE_1" | "STAGE_2" | "">("")
  const [uiForm, setUiForm] = useState<string>("")
  const [uiProbationForm, setUiProbationForm] = useState<string>("")

  // Auto-detect stage based on batch start date or default to empty on load
  useEffect(() => {
    if (aActiveBatch) {
      const dateObj = new Date(aActiveBatch.startDate)
      const isStage2 = !isNaN(dateObj.getTime()) && dateObj.getMonth() >= 0 && dateObj.getMonth() <= 4
      setUiStage(isStage2 ? "STAGE_2" : "STAGE_1")
    } else if (aPeriodId) {
      const now = new Date()
      const isStage2 = now.getMonth() >= 0 && now.getMonth() <= 4
      setUiStage(isStage2 ? "STAGE_2" : "STAGE_1")
    } else {
      setUiStage("")
    }
  }, [aActiveBatch, aPeriodId])

  const formOptions = [
    "12 đến 18 tháng",
    "18 đến 24 tháng",
    "24 đến 36 tháng",
    "3 đến 4 tuổi",
    "4 đến 5 tuổi",
    "5 đến 6 tuổi"
  ]

  // Map Selected Grade and Stage to Survey Form
  useEffect(() => {
    const grade = aGrades[0]
    if (grade) {
      // Map Probation form statically
      if (grade === "Nhà trẻ 12-18 tháng") setUiProbationForm("Mẫu phiếu học thử 12_18")
      else if (grade === "Nhà trẻ 18-24 tháng") setUiProbationForm("Mẫu phiếu học thử 18 đến 24 tháng")
      else if (grade === "Nhà trẻ 24-36 tháng") setUiProbationForm("Mẫu phiếu học thử 24 đến 36")
      else if (grade === "Mẫu giáo bé") setUiProbationForm("Mẫu phiếu 3 đến 4 tuổi")
      else if (grade === "Mẫu giáo nhỡ") setUiProbationForm("Mẫu phiếu 4 đến 5 tuổi")
      else if (grade === "Mẫu giáo lớn") setUiProbationForm("Mẫu phiếu 5 đến 6 tuổi")
      else setUiProbationForm("")

      if (grade === "Mẫu phiếu học thử") {
        setUiForm("Mẫu phiếu học thử")
        return
      }
      if (uiStage) {
        let targetForm = ""
        if (uiStage === "STAGE_2") {
          if (grade === "Nhà trẻ 12-18 tháng") targetForm = "12 đến 18 tháng"
          else if (grade === "Nhà trẻ 18-24 tháng") targetForm = "18 đến 24 tháng"
          else if (grade === "Nhà trẻ 24-36 tháng") targetForm = "24 đến 36 tháng"
          else if (grade === "Mẫu giáo bé") targetForm = "3 đến 4 tuổi"
          else if (grade === "Mẫu giáo nhỡ") targetForm = "4 đến 5 tuổi"
          else if (grade === "Mẫu giáo lớn") targetForm = "5 đến 6 tuổi"
        } else {
          if (grade === "Nhà trẻ 12-18 tháng") targetForm = "12 đến 18 tháng"
          else if (grade === "Nhà trẻ 18-24 tháng") targetForm = "18 đến 24 tháng"
          else if (grade === "Nhà trẻ 24-36 tháng") targetForm = "18 đến 24 tháng"
          else if (grade === "Mẫu giáo bé") targetForm = "24 đến 36 tháng"
          else if (grade === "Mẫu giáo nhỡ") targetForm = "3 đến 4 tuổi"
          else if (grade === "Mẫu giáo lớn") targetForm = "4 đến 5 tuổi"
        }
        if (targetForm && targetForm !== uiForm) {
          setUiForm(targetForm)
        }
      }
    } else if (!grade) {
      setUiForm("")
      setUiProbationForm("")
    }
  }, [aGrades, uiStage, uiForm])

  // Select Grade / Form mapping from Statistics Panel click
  const selectGradeFromStats = (grade: string) => {
    const normalized = (grade || "").trim()
    if (!normalized) return

    let targetGrade = "";
    let targetForm = "";

    if (normalized === "12 đến 18 tháng") {
      targetGrade = "Nhà trẻ 12-18 tháng";
      targetForm = "12 đến 18 tháng";
    } else if (normalized === "18 đến 24 tháng") {
      targetGrade = "Nhà trẻ 18-24 tháng";
      targetForm = "18 đến 24 tháng";
    } else if (normalized === "24 đến 36 tháng") {
      targetGrade = "Nhà trẻ 24-36 tháng";
      targetForm = uiStage === "STAGE_2" ? "24 đến 36 tháng" : "18 đến 24 tháng";
    } else if (normalized === "3 đến 4 tuổi" || normalized === "Mẫu giáo bé") {
      targetGrade = "Mẫu giáo bé";
      targetForm = uiStage === "STAGE_2" ? "3 đến 4 tuổi" : "24 đến 36 tháng";
    } else if (normalized === "4 đến 5 tuổi" || normalized === "Mẫu giáo nhỡ") {
      targetGrade = "Mẫu giáo nhỡ";
      targetForm = uiStage === "STAGE_2" ? "4 đến 5 tuổi" : "3 đến 4 tuổi";
    } else if (normalized === "5 đến 6 tuổi" || normalized === "Mẫu giáo lớn") {
      targetGrade = "Mẫu giáo lớn";
      targetForm = uiStage === "STAGE_2" ? "5 đến 6 tuổi" : "4 đến 5 tuổi";
    }

    if (targetGrade) {
      // Toggle selection support
      if (aGrades.includes(targetGrade) && uiForm === targetForm) {
        setAGrades([])
        setUiForm("")
        notify("Đã bỏ chọn Nhóm tuổi")
      } else {
        setAGrades([targetGrade]);
        if (targetForm) setUiForm(targetForm);
        notify(`Đã chọn Khối: ${targetGrade}`);
      }
    }
  }

  const isStatsGroupSelected = (g: string) => {
    const norm = (g || "").trim();
    if (norm === "12 đến 18 tháng") {
      return aGrades.includes("Nhà trẻ 12-18 tháng");
    }
    if (norm === "18 đến 24 tháng") {
      return aGrades.includes("Nhà trẻ 18-24 tháng");
    }
    if (norm === "24 đến 36 tháng") {
      return aGrades.includes("Nhà trẻ 24-36 tháng");
    }
    if (norm === "3 đến 4 tuổi" || norm === "Mẫu giáo bé") {
      return aGrades.includes("Mẫu giáo bé");
    }
    if (norm === "4 đến 5 tuổi" || norm === "Mẫu giáo nhỡ") {
      return aGrades.includes("Mẫu giáo nhỡ");
    }
    if (norm === "5 đến 6 tuổi" || norm === "Mẫu giáo lớn") {
      return aGrades.includes("Mẫu giáo lớn");
    }
    return false;
  }

  // ─── Student stats state ───
  const [studentsList, setStudentsList] = useState<any[]>([])
  const [statsLoading, setStatsLoading] = useState(false)
  const [periodAssignedBatchIds, setPeriodAssignedBatchIds] = useState<Set<string>>(new Set())

  const fetchPeriodAssignedBatches = useCallback(async () => {
    if (!aPeriodId) {
      setPeriodAssignedBatchIds(new Set())
      return
    }
    try {
      const res = await fetch(`/api/preschool-input-assessment-assignments?periodId=${aPeriodId}&batchId=all`)
      if (res.ok) {
        const allAsg = await res.json()
        const bIds = new Set<string>()
        for (const a of allAsg || []) {
          if (a.batchId) bIds.add(String(a.batchId))
        }
        setPeriodAssignedBatchIds(bIds)
      }
    } catch {}
  }, [aPeriodId])

  useEffect(() => {
    fetchPeriodAssignedBatches()
  }, [fetchPeriodAssignedBatches])

  const fetchStudentStats = useCallback(async () => {
    if (!aPeriodId) {
      setStudentsList([])
      return
    }
    setStatsLoading(true)
    try {
      let url = `/api/preschool-input-assessment-students?periodId=${aPeriodId}`
      if (aBatchId && aBatchId !== "all" && aBatchId !== "") url += `&batchId=${aBatchId}`
      const res = await fetch(url)
      if (res.ok) {
        const students = await res.json()
        setStudentsList(students)
      } else {
        setStudentsList([])
      }
    } catch (e) {
      console.error(e)
      setStudentsList([])
    } finally {
      setStatsLoading(false)
    }
  }, [aPeriodId, aBatchId])

  useEffect(() => {
    fetchStudentStats()
  }, [fetchStudentStats])

  // Khi đang ẩn lịch sử phân công: KHÔNG hiển thị thống kê các đợt đã được phân công giáo viên
  const visibleStudentsList = useMemo(() => {
    if (!hideAssignmentHistory) return studentsList
    return studentsList.filter((s: any) => {
      if (s.batchId && periodAssignedBatchIds.has(String(s.batchId))) return false
      return true
    })
  }, [studentsList, hideAssignmentHistory, periodAssignedBatchIds])

  const studentStats = useMemo(() => {
    const counts: Record<string, number> = {}
    visibleStudentsList.forEach((s: any) => {
      const g = s.grade || "Chưa xác định"
      counts[g] = (counts[g] || 0) + 1
    })
    return counts
  }, [visibleStudentsList])

  // Find currently active age group based on selection state
  const activeGroup = useMemo(() => {
    return Object.keys(studentStats).find(g => isStatsGroupSelected(g))
  }, [studentStats, aGrades, uiForm, uiStage])

  // Filter students by active group
  const filteredGroupStudents = useMemo(() => {
    if (!activeGroup) return []
    return visibleStudentsList.filter((s) => (s.grade || "").trim() === activeGroup.trim())
  }, [activeGroup, visibleStudentsList])

  const aGradesStr = aGrades.join(",")

  // ─── Fetch Assignments ───
  const fetchAssignments = useCallback(async () => {
    if (!aPeriodId) {
      setAssignments([])
      setASelectedTeachers([])
      return
    }
    setAssignLoading(true)
    try {
      let url = `/api/preschool-input-assessment-assignments?periodId=${aPeriodId}`
      if (aBatchId && aBatchId !== "all" && aBatchId !== "") url += `&batchId=${aBatchId}&exactBatch=1`
      else if (aBatchId === "all") url += `&batchId=all`
      if (aGradesStr) url += `&grade=${encodeURIComponent(aGradesStr)}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setAssignments(data)
        // Chỉ tự động tích chọn GV khi đã chọn rõ 1 đợt cụ thể VÀ 1 nhóm tuổi/vai trò (tránh kéo lịch sử cũ vào danh sách chọn)
        if (aGradesStr && aBatchId && aBatchId !== "all") {
          setASelectedTeachers(Array.from(new Set(data.map((a: any) => a.userId).filter(Boolean))))
        } else {
          setASelectedTeachers([])
        }
      }
    } catch (e) {
      notify("Lỗi khi tải danh sách phân công", "err")
    } finally { setAssignLoading(false) }
  }, [aPeriodId, aBatchId, aGradesStr])

  useEffect(() => { fetchAssignments() }, [fetchAssignments])

  // ─── Toggle Teacher in Selection List ───
  const toggleTeacher = (userId: string) => {
    setASelectedTeachers(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    )
  }

  // Memoized Filtered Teacher List
  const filteredTeachers = useMemo(() => {
    if (!aDeptId && !aSearchTeacher.trim()) return []
    return teachers
      .filter(t => t.user)
      .filter(t => !aDeptId || t.departmentId === aDeptId)
      .filter(t => {
        if (!aSearchTeacher) return true
        const search = aSearchTeacher.toLowerCase()
        return (t.teacherName || "").toLowerCase().includes(search) || 
               (t.teacherCode || "").toLowerCase().includes(search)
      })
  }, [teachers, aDeptId, aSearchTeacher])

  // Check if all filtered teachers are selected
  const isAllFilteredSelected = useMemo(() => {
    if (filteredTeachers.length === 0) return false
    return filteredTeachers.every(t => aSelectedTeachers.includes(t.user.id))
  }, [filteredTeachers, aSelectedTeachers])

  // Toggle All filtered teachers selection
  const toggleSelectAll = () => {
    if (isAllFilteredSelected) {
      const filteredIds = filteredTeachers.map(t => t.user.id)
      setASelectedTeachers(prev => prev.filter(id => !filteredIds.includes(id)))
      notify("Đã bỏ chọn giáo viên đã lọc")
    } else {
      const filteredIds = filteredTeachers.map(t => t.user.id)
      setASelectedTeachers(prev => {
        const newIds = filteredIds.filter(id => !prev.includes(id))
        return [...prev, ...newIds]
      })
      notify("Đã chọn toàn bộ giáo viên đã lọc")
    }
  }

  // ─── Save / Notify / Delete Actions ───
  const SPECIAL_PRESCHOOL_TAGS = ["Y_TE_B4A", "HOC_TRAI_NGHIEM_B6", "TAM_LY_B7"]
  const switchRoleMode = (mode: "TEACHER" | "MEDICAL_B4A" | "TRIAL_B6" | "PSYCHOLOGY_B7") => {
    setARoleMode(mode)
    if (mode === "MEDICAL_B4A") {
      setAGrades(["Y_TE_B4A"])
      const medicalDept = departments.find((d: any) => {
        const n = String(d.name || "").toLowerCase().normalize("NFC")
        return n.includes("y tế") || n.includes("y te") || n.includes("sức khỏe")
      })
      if (medicalDept) setADeptId(medicalDept.id)
    } else if (mode === "TRIAL_B6") {
      setAGrades(["HOC_TRAI_NGHIEM_B6"])
    } else if (mode === "PSYCHOLOGY_B7") {
      setAGrades(["TAM_LY_B7"])
      const psyDept = departments.find((d: any) => {
        const n = String(d.name || "").toLowerCase().normalize("NFC")
        return n.includes("tâm lý") || n.includes("tam ly") || n.includes("học đường")
      })
      if (psyDept) setADeptId(psyDept.id)
    } else {
      setAGrades((prev) => prev.filter((g) => !SPECIAL_PRESCHOOL_TAGS.includes(g)))
    }
  }

  const saveAssignments = async () => {
    if (!aPeriodId) return notify("Vui lòng chọn Kỳ khảo sát", "err")
    const effectiveGrades =
      aRoleMode === "MEDICAL_B4A"
        ? ["Y_TE_B4A"]
        : aRoleMode === "TRIAL_B6"
          ? ["HOC_TRAI_NGHIEM_B6"]
          : aRoleMode === "PSYCHOLOGY_B7"
            ? ["TAM_LY_B7"]
            : aGrades.filter((g) => !SPECIAL_PRESCHOOL_TAGS.includes(g))
    if (effectiveGrades.length === 0) return notify("Vui lòng chọn Nhóm tuổi/Khối học cần phân công", "err")
    if (aSelectedTeachers.length === 0) {
      return notify(
        aRoleMode === "MEDICAL_B4A"
          ? "Vui lòng chọn ít nhất một nhân sự Tổ Y tế để phân công"
          : aRoleMode === "PSYCHOLOGY_B7"
            ? "Vui lòng chọn ít nhất một GV Tâm lý để phân công"
            : aRoleMode === "TRIAL_B6"
              ? "Vui lòng chọn ít nhất một GV phụ trách Học trải nghiệm"
              : "Vui lòng chọn ít nhất một Giáo viên để phân công",
        "err"
      )
    }
    if (!aSurveyDate.trim() || !aSurveyStartTime.trim() || !aSurveyEndTime.trim()) {
      return notify("Vui lòng chọn bắt buộc Ngày khảo sát và Thời gian khảo sát (Từ giờ – Đến giờ) trước khi xác nhận phân công", "err")
    }
    if (aSurveyEndTime <= aSurveyStartTime) {
      return notify("Giờ kết thúc (Đến giờ) phải lớn hơn Giờ bắt đầu (Từ giờ)", "err")
    }
    
    setASaving(true)
    try {
      const effectiveFormCode =
        aRoleMode === "PSYCHOLOGY_B7"
          ? "BM.KTĐBCL.09"
          : aRoleMode === "TEACHER"
            ? aSelectedFormCode ||
              (effectiveGrades[0]
                ? suggestPreschoolForm({
                    grade: effectiveGrades[0],
                    surveySystem: aSurveySystem === "HE_GLOBAL" ? "Hệ Global" : "Hệ S",
                  }).suggestedFormCode
                : null)
            : null
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN",
          periodId: aPeriodId,
          batchId: aBatchId,
          grade: effectiveGrades,
          userIds: aSelectedTeachers,
          surveySystem: aRoleMode === "TEACHER" ? aSurveySystem : "ALL",
          formCode: effectiveFormCode,
          surveyDate: aSurveyDate || null,
          surveyStartTime: aSurveyStartTime || null,
          surveyEndTime: aSurveyEndTime || null,
          surveyTimeNote: aSurveyTimeNote.trim() || null,
        })
      })
      if (res.ok) { 
        notify(
          aRoleMode === "MEDICAL_B4A"
            ? "Lưu phân công Tổ Y tế (B4A — Chiều cao, Cân nặng) thành công!"
            : "Lưu phân công giáo viên mầm non thành công!"
        )
        fetchAssignments()
        fetchPeriodAssignedBatches()
      } else {
        const errData = await res.json().catch(() => null)
        notify(errData?.error || "Lỗi khi lưu phân công", "err")
      }
    } catch { notify("Có lỗi xảy ra", "err") }
    finally { setASaving(false) }
  }

  const sendTeacherNotification = async (assignmentId: string, teacherName: string) => {
    if (!canUpdate) return
    setANotifyingId(assignmentId)
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "NOTIFY_SINGLE", assignmentId })
      })
      if (res.ok) {
        const result = await res.json()
        if (result.success && result.sentCount > 0) { notify(`Đã gửi email thông báo cho GV ${teacherName}!`) }
        else { notify(`Lỗi gửi email: ${result.errors?.[0] || "Không gửi được email"}`, "err") }
      } else { notify("Lỗi kết nối gửi thông báo", "err") }
    } catch { notify("Lỗi gửi thông báo", "err") }
    finally { setANotifyingId(null) }
  }

  const sendAllNotifications = async (selectedAssignmentIds?: string[]) => {
    if (!canUpdate) return
    if (assignments.length === 0) return notify("Không có giáo viên nào được phân công để gửi thông báo", "err")
    if (Array.isArray(selectedAssignmentIds) && selectedAssignmentIds.length === 0) {
      return notify("Vui lòng chọn ít nhất 1 giáo viên để gửi email", "err")
    }
    setANotifyingAll(true)
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NOTIFY_ALL",
          periodId: aPeriodId,
          batchId: aBatchId,
          grade: aGrades,
          ...(Array.isArray(selectedAssignmentIds) && selectedAssignmentIds.length > 0
            ? { assignmentIds: selectedAssignmentIds }
            : {})
        })
      })
      if (res.ok) {
        const result = await res.json()
        if (result.success) {
          notify(`Đã gửi thông báo thành công cho ${result.sentCount} giáo viên!`)
          if (result.failedCount > 0) notify(`Gửi thất bại cho ${result.failedCount} giáo viên`, "err")
        } else { notify("Gửi thông báo hàng loạt thất bại", "err") }
      } else { notify("Lỗi kết nối", "err") }
    } catch { notify("Lỗi gửi thông báo", "err") }
    finally { setANotifyingAll(false) }
  }

  const openSingleEmailConfirm = (assign: any) => {
    if (!canUpdate || !assign) return
    setEmailConfirmState({ open: true, mode: "SINGLE", targetAssignment: assign })
  }

  const openBulkEmailConfirm = () => {
    if (!canUpdate) return
    if (assignments.length === 0) return notify("Không có giáo viên nào được phân công để gửi thông báo", "err")
    setEmailConfirmState({ open: true, mode: "BULK" })
  }

  const deleteAssignment = async (id: string, teacherName: string) => {
    if (!canDelete) return
    try {
      const res = await fetch(`/api/preschool-input-assessment-assignments?id=${id}`, { method: "DELETE" })
      if (res.ok) { 
        notify(`Đã hủy phân công cho GV ${teacherName}`)
        fetchAssignments()
        fetchPeriodAssignedBatches()
      } else { 
        notify("Lỗi khi hủy phân công", "err") 
      }
    } catch { notify("Lỗi hệ thống", "err") }
  }

  const updateDelegation = async (assignmentId: string, delegatedUserId: string) => {
    if (!canUpdate) return
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE_DELEGATION", assignmentId, delegatedUserId: delegatedUserId || null })
      })
      if (res.ok) {
        notify("Cập nhật ủy quyền thành công!")
        fetchAssignments()
      } else {
        notify("Lỗi khi cập nhật ủy quyền", "err")
      }
    } catch {
      notify("Có lỗi xảy ra", "err")
    }
  }

  const toggleGradeSelection = (g: string) => {
    if (aGrades.includes(g)) {
      setAGrades([])
      setUiForm("")
      notify(`Đã bỏ chọn Khối ${g}`)
    } else {
      setAGrades([g])
      notify(`Đã chọn Khối ${g}`)
    }
  }

  const toggleStageSelection = (stage: "STAGE_1" | "STAGE_2") => {
    if (uiStage === stage) {
      setUiStage("")
      notify("Đã bỏ chọn Giai đoạn")
    } else {
      setUiStage(stage)
      notify(`Đã chọn ${stage === "STAGE_1" ? "Giai đoạn 1 (01/06 – 31/12)" : "Giai đoạn 2 (01/01 – 31/05)"}`)
    }
  }

  const totalPreschoolChildren = useMemo(() => {
    return Object.values(studentStats).reduce((a, b) => a + b, 0)
  }, [studentStats])

  return (
    <div className="space-y-5 font-sans max-w-[1440px] mx-auto pb-16">
      {toast && <Toast msg={toast.msg} type={toast.type} />}
      {confirm && <ConfirmDialog open={true} onClose={() => setConfirm(null)} onConfirm={confirm.fn} message={confirm.msg} />}

      {/* ─── HƯỚNG DẪN PHÂN CÔNG TRỰC QUAN CHO NHÓM TRƯỞNG CƠ SỞ (BÁM SÁT QUY CHẾ MẦM NON 2026) ─── */}
      {(() => {
        const step1Done = Boolean(aPeriodId && aBatchId)
        const step2Done = aGrades.length > 0
        const step3Done = assignments.length > 0
        const assignedTeacherCount = new Set(assignments.map((a: any) => a.userId || a.user?.id).filter(Boolean)).size

        const guideSteps = [
          {
            num: 1,
            tag: "B3 • Ngữ cảnh",
            title: "Chọn Kỳ, Đợt & Nhóm tuổi",
            desc: "Kiểm tra đúng Kỳ/Đợt khảo sát và Giai đoạn. Bấm trực tiếp vào thẻ Thống kê Trẻ theo Nhóm tuổi để tự động chọn Khối & Biểu mẫu 2026 (BM.KTĐBCL.01–11).",
            done: step1Done,
            statusText: step1Done ? `Đã chọn đợt (${totalPreschoolChildren} trẻ)` : "Chưa chọn Kỳ/Đợt",
          },
          {
            num: 2,
            tag: "B4A–B7 • Vai trò",
            title: "Phân công đủ vai trò theo Quy chế",
            desc: "Chọn Đánh giá MN chuẩn (B5/B4B) cho từng nhóm tuổi có trẻ; phân công Tổ Y tế (B4A — thể chất) và bổ sung Học trải nghiệm (B6) / Tâm lý (B7 — BM.09) nếu phát sinh.",
            done: step2Done,
            statusText: step2Done ? `Đang chọn ${aGrades.length} phạm vi` : "Chọn vai trò & nhóm tuổi",
          },
          {
            num: 3,
            tag: "Lưu & Thông báo",
            title: "Chọn GV, Lưu & Gửi thông báo",
            desc: "Tích chọn Giáo viên ở khung bên phải → bấm Xác nhận & Lưu phân công → gửi Email thông báo để GV thực hiện đánh giá và hoàn tất nhập kết quả đúng hạn.",
            done: step3Done,
            statusText: step3Done ? `Đã phân công ${assignedTeacherCount} GV (${assignments.length} lượt)` : "Chưa có lượt phân công",
          },
          {
            num: 4,
            tag: "B3 • Chốt tiến độ",
            title: "Xác nhận hoàn thành phân công (B3)",
            desc: "Sau khi phân công đủ các nhóm tuổi & vai trò của đợt, bấm nút Xác nhận hoàn thành phân công (B3) để đồng bộ tiến độ Điều hành Khảo sát (B1–B13).",
            done: false,
            statusText: "Thực hiện sau khi đủ GV",
          },
        ]

        return (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-xs overflow-hidden">
            <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#003B3A] text-white flex items-center justify-center shrink-0">
                  <Info className="w-4 h-4 text-[#5EEAD4]" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                    Hướng dẫn Phân công Khảo sát cho Nhóm trưởng cơ sở
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Quy trình 4 bước trực quan bám sát Quy chế Khảo sát đầu vào Mầm non 2026 (B1–B13)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderGuide(prev => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-slate-50 text-xs font-semibold text-[#003B3A] transition-colors cursor-pointer"
              >
                <span>{showLeaderGuide ? "Thu gọn hướng dẫn" : "Mở hướng dẫn 4 bước"}</span>
              </button>
            </div>

            {showLeaderGuide && (
              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  {guideSteps.map((st) => (
                    <div
                      key={st.num}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                        st.done
                          ? "bg-[#F0FDFA]/70 border-[#99F6E4]"
                          : "bg-white border-[#E2E8F0]"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                              st.done
                                ? "bg-[#003B3A] text-white"
                                : "bg-slate-100 text-[#003B3A]"
                            }`}
                          >
                            {st.done ? <Check className="w-3 h-3 text-[#5EEAD4]" /> : <span>Bước {st.num}</span>}
                            <span>{st.done ? `Bước ${st.num}` : ""}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-[#00736E]">{st.tag}</span>
                        </div>
                        <div className="text-xs font-bold text-[#003B3A] leading-snug">{st.title}</div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{st.desc}</p>
                      </div>
                      <div className={`pt-2 border-t text-[11px] font-semibold tabular-nums flex items-center gap-1.5 ${
                        st.done ? "border-[#CCFBF1] text-[#059669]" : "border-slate-100 text-slate-500"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.done ? "bg-[#059669]" : "bg-slate-300"}`} />
                        <span>{st.statusText}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="font-bold text-amber-900">Lưu ý theo Quy chế Mầm non 2026:</strong>{" "}
                    Giáo viên được phân công vui lòng thực hiện đánh giá đúng biểu mẫu nhóm tuổi và hoàn tất nhập kết quả đầy đủ, đúng hạn trên hệ thống. Nhóm trưởng cơ sở rà soát, ký xác nhận kết quả (B6/B9A) trước khi trình GĐCS phê duyệt (B10); Giáo vụ cơ sở phối hợp theo dõi tiến độ.
                  </p>
                </div>
              </div>
            )}
          </div>
        )
      })()}

      {/* ─── TOP CONTEXT CARD: CẤU HÌNH KỲ, ĐỢT, GIAI ĐOẠN & THỐNG KÊ NHÓM TUỔI MẦM NON ─── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#003B3A]/5 via-[#00736E]/5 to-transparent border-b border-slate-200/70 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#00736E] text-white flex items-center justify-center shadow-2xs">
              <Baby className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-bold text-[#003B3A]">Ngữ cảnh Kỳ Khảo sát & Thống kê Nhóm tuổi Mầm non</h2>
              {aPeriodId && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00A19A]/15 text-[#005854] border border-[#00A19A]/25">
                  Tổng: {totalPreschoolChildren} trẻ
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(() => {
              const curMk = getCurrentMonthYearKey()
              const periodBatches = aSelPeriod?.batches || []
              const monthKeys = sortMonthYearKeysDesc([
                curMk,
                ...periodBatches.map((b: any) => getBatchMonthYearKey(b))
              ])
              return (
                <select
                  value={aMonthFilter}
                  onChange={e => {
                    const nextM = e.target.value
                    setAMonthFilter(nextM)
                    if (nextM !== "all") {
                      const matched = periodBatches.filter((b: any) => getBatchMonthYearKey(b) === nextM)
                      if (matched.length > 0) {
                        setABatchId(matched[0].id)
                        setShowCustomBatch(true)
                      } else {
                        setABatchId("all")
                      }
                    } else {
                      setABatchId("all")
                    }
                  }}
                  aria-label="Lọc theo Tháng khảo sát Mầm non"
                  className="bg-white border border-slate-200 hover:border-[#008B85] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#003B3A] outline-none cursor-pointer tabular-nums"
                >
                  <option value="all">Tất cả Tháng</option>
                  {monthKeys.map(mk => (
                    <option key={mk} value={mk}>
                      Tháng {mk}{mk === curMk ? " (Hiện tại)" : ""}
                    </option>
                  ))}
                </select>
              )
            })()}
            {aPeriodId && (canCreate || canUpdate) && (
              <button
                type="button"
                disabled={confirmingStage3}
                onClick={async () => {
                  try {
                    setConfirmingStage3(true)
                    const normalizedBatchId = (aBatchId && aBatchId !== "all" && aBatchId !== "null") ? aBatchId : null
                    const res = await fetch("/api/admin/entrance-progress", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "CONFIRM",
                        targetScope: normalizedBatchId ? "BATCH" : "PERIOD",
                        periodId: aPeriodId,
                        batchId: normalizedBatchId,
                        isPreschool: true,
                        stageNumber: 3,
                        status: "COMPLETED",
                        note: `Xác nhận hoàn thành phân công khảo sát Mầm non (${assignments.length} lượt phân công).`,
                      }),
                    })
                    const data = await res.json()
                    if (res.ok && data.success) {
                      notify("Đã xác nhận hoàn thành phân công Mầm non (Bước 3) và đồng bộ tiến độ!")
                    } else {
                      notify(data.error || "Không thể xác nhận hoàn thành phân công", "err")
                    }
                  } catch {
                    notify("Lỗi kết nối khi xác nhận Bước 3", "err")
                  } finally {
                    setConfirmingStage3(false)
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#003B3A] hover:bg-[#005250] text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>{confirmingStage3 ? "Đang xác nhận..." : "Xác nhận hoàn thành phân công (B3)"}</span>
              </button>
            )}
            <button 
              type="button"
              onClick={fetchPeriods} 
              disabled={pLoading}
              title="Làm mới dữ liệu"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005854] bg-teal-50/70 hover:bg-teal-100/80 border border-teal-200/70 rounded-xl transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00736E] ${pLoading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {/* 3 cột: Kỳ khảo sát | Đợt khảo sát | Giai đoạn đánh giá */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-4">
              <Field label="Kỳ Khảo sát Mầm non" required>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <select 
                    value={aPeriodId} 
                    onChange={e => {
                      setAPeriodId(e.target.value)
                      setAGrades([])
                      setUiForm("")
                    }} 
                    className={`${inp} pl-10`}
                  >
                    <option value="">-- Chọn kỳ khảo sát --</option>
                    {periods.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                  </select>
                </div>
              </Field>
            </div>

            <div className="md:col-span-4">
              <Field label="Đợt khảo sát" tooltip="Chọn đợt khảo sát cần phân công giáo viên">
                {!aPeriodId ? (
                  <div className="h-[42px] px-3.5 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs font-medium text-slate-400 flex items-center">
                    -- Chọn đợt khảo sát --
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <select
                      value={aBatchId}
                      onChange={e => {
                        setABatchId(e.target.value)
                        setAGrades([])
                        setUiForm("")
                      }}
                      className={`${inp} h-[42px] text-xs flex-1 min-w-0 tabular-nums`}
                    >
                      <option value="">-- Chọn đợt khảo sát --</option>
                      {(aSelPeriod?.batches || [])
                        .filter((b: any) => !aMonthFilter || aMonthFilter === "all" || getBatchMonthYearKey(b) === aMonthFilter || b.id === aBatchId)
                        .map((b: any) => (
                          <option key={b.id} value={b.id}>
                            {b.name} {b.id === aLatestBatch?.id ? "(Mới nhất)" : ""}
                          </option>
                        ))}
                    </select>
                    {aLatestBatch && aBatchId === aLatestBatch.id && (
                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200 shrink-0">
                        Mới nhất
                      </span>
                    )}
                  </div>
                )}
              </Field>
            </div>

            <div className="md:col-span-4">
              <Field
                label="Giai đoạn Đánh giá"
                tooltip="Giai đoạn 1: từ 01/06 đến 31/12 hàng năm · Giai đoạn 2: từ 01/01 đến 31/05 hàng năm"
              >
                <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                  {[
                    { id: "STAGE_1", name: "Giai đoạn 1", range: "01/06 – 31/12" },
                    { id: "STAGE_2", name: "Giai đoạn 2", range: "01/01 – 31/05" }
                  ].map(s => {
                    const isSel = uiStage === s.id;
                    return (
                      <button
                        type="button"
                        key={s.id} 
                        onClick={() => toggleStageSelection(s.id as any)}
                        title={`${s.name}: Áp dụng từ ngày ${s.range}`}
                        className={`min-h-[42px] py-1.5 flex items-center justify-center gap-2 px-3 rounded-xl border cursor-pointer transition-all duration-200 text-xs ${
                          isSel
                            ? "font-bold shadow-2xs border-[#00736E] bg-[#00736E] text-white"
                            : "bg-white border-slate-200/90 text-slate-700 hover:border-teal-300 hover:bg-teal-50/40 font-medium"
                        }`}
                      >
                        <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${isSel ? "border-white bg-white text-[#00736E]" : "border-slate-300"}`}>
                          {isSel && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <div className="flex flex-col items-start leading-tight min-w-0">
                          <span className="truncate font-semibold">{s.name}</span>
                          <span className={`text-[10px] font-medium whitespace-nowrap ${isSel ? "text-[#CCFBF1]" : "text-slate-500"}`}>
                            Từ {s.range}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </Field>
            </div>
          </div>

          {/* Thống kê Nhóm tuổi Mầm non */}
          {aPeriodId && (() => {
            const normalizeAgeKey = (val: string) => {
              const s = String(val || "").toLowerCase().trim()
              if (s.includes("12") && s.includes("18")) return "NT_12_18"
              if (s.includes("18") && s.includes("24")) return "NT_18_24"
              if (s.includes("24") && s.includes("36")) return "NT_24_36"
              if (s.includes("3 đến 4") || s.includes("3-4") || s.includes("mẫu giáo bé")) return "MG_BE"
              if (s.includes("4 đến 5") || s.includes("4-5") || s.includes("mẫu giáo nhỡ")) return "MG_NHO"
              if (s.includes("5 đến 6") || s.includes("5-6") || s.includes("mẫu giáo lớn")) return "MG_LON"
              return s
            }
            const assignedByAgeKey = new Map<string, Set<string>>()
            for (const asg of (assignments || [])) {
              const k = normalizeAgeKey(asg.grade || "")
              if (!k) continue
              if (!assignedByAgeKey.has(k)) assignedByAgeKey.set(k, new Set<string>())
              if (asg.userId || asg.user?.id) assignedByAgeKey.get(k)!.add(asg.userId || asg.user?.id)
            }
            const statEntries = Object.entries(studentStats)
            const coveredCount = statEntries.filter(([g]) => (assignedByAgeKey.get(normalizeAgeKey(g))?.size || 0) > 0).length
            const missingGroups = statEntries
              .filter(([g]) => (assignedByAgeKey.get(normalizeAgeKey(g))?.size || 0) === 0)
              .map(([g]) => g)

            return (
            <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#003B3A]">
                  <Users className="w-4 h-4 text-[#00736E]" />
                  <span>Thống kê Trẻ theo Nhóm tuổi (Bấm vào thẻ nhóm tuổi để tự động chọn Khối & Mẫu phiếu)</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setHideAssignmentHistory((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      hideAssignmentHistory
                        ? "bg-[#003B3A] text-white border-[#003B3A]"
                        : "bg-white text-slate-600 border-[#CBD5E1] hover:border-[#00A19A]"
                    }`}
                    title="Ẩn hoặc hiện số lượng GV & bảng lịch sử đã phân công"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>{hideAssignmentHistory ? "Đang ẩn lịch sử phân công (Bấm để xem)" : "Ẩn lịch sử phân công"}</span>
                  </button>
                  {!hideAssignmentHistory && statEntries.length > 0 && !statsLoading && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${
                        missingGroups.length === 0
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {missingGroups.length === 0
                        ? `Đã phủ phân công ${coveredCount}/${statEntries.length} nhóm tuổi`
                        : `Đã phủ ${coveredCount}/${statEntries.length} nhóm • Còn thiếu ${missingGroups.length} nhóm`}
                    </span>
                  )}
                  {statsLoading && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#00736E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải...
                    </span>
                  )}
                </div>
              </div>

              {statEntries.length === 0 ? (
                <p className="text-xs text-slate-500 font-normal text-center py-3.5 px-3 bg-white rounded-xl border border-dashed border-slate-200">
                  {statsLoading
                    ? "Đang cập nhật dữ liệu trẻ..."
                    : hideAssignmentHistory && studentsList.length > 0
                      ? "Đợt này đã được phân công giáo viên (đang ẩn thống kê các đợt đã phân công). Vui lòng chọn đợt mới chưa phân công hoặc bấm \"Đang ẩn lịch sử phân công\" để xem lại."
                      : "Không tìm thấy danh sách trẻ chưa phân công trong đợt này"}
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {statEntries.map(([grade, count]) => {
                      const isStandard = ["12 đến 18 tháng", "18 đến 24 tháng", "24 đến 36 tháng", "3 đến 4 tuổi", "4 đến 5 tuổi", "5 đến 6 tuổi", "12 đến 24 tháng", "18 đến 36 tháng", "Mẫu giáo bé", "Mẫu giáo nhỡ", "Mẫu giáo lớn"].includes(grade);
                      const isActive = isStatsGroupSelected(grade);
                      const total = totalPreschoolChildren || 1;
                      const pct = Math.round((count / total) * 100);
                      const gvCount = assignedByAgeKey.get(normalizeAgeKey(grade))?.size || 0;

                      return (
                        <div
                          key={grade}
                          onClick={() => isStandard && selectGradeFromStats(grade)}
                          className={`flex flex-col justify-between p-3 rounded-xl border transition-all select-none ${
                            !isStandard 
                              ? "bg-slate-50 border-slate-200/50 text-slate-400 cursor-not-allowed" 
                              : isActive 
                                ? "bg-[#003B3A] border-[#003B3A] text-white shadow-sm cursor-pointer" 
                                : gvCount === 0
                                  ? "bg-white border-amber-200 hover:border-amber-400 hover:bg-amber-50/30 cursor-pointer"
                                  : "bg-white border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className={`text-xs font-bold leading-tight truncate ${isActive ? "text-white" : "text-slate-700"}`}>
                              {grade}
                            </span>
                            {isActive && isStandard ? (
                              <div className="w-4 h-4 rounded-full bg-[#00A19A] flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 text-white" />
                              </div>
                            ) : !hideAssignmentHistory ? (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 tabular-nums ${
                                  gvCount > 0
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {gvCount > 0 ? `${gvCount} GV` : "Chưa PC"}
                              </span>
                            ) : null}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-baseline gap-1.5">
                              <span className={`text-lg font-black leading-none ${isActive ? "text-white" : "text-[#003B3A]"}`}>
                                {count}
                              </span>
                              <span className={`text-[11px] font-medium ${isActive ? "text-teal-200" : "text-slate-400"}`}>
                                trẻ ({pct}%)
                              </span>
                            </div>
                            <div className={`w-full h-1 rounded-full overflow-hidden ${isActive ? "bg-white/20" : "bg-slate-100"}`}>
                              <div 
                                className={`h-full rounded-full transition-all duration-300 ${isActive ? "bg-[#00A19A]" : "bg-[#00736E]"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {activeGroup && (
                    <div className="mt-2.5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden animate-in slide-in-from-top-2 duration-200">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                        <span className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#00736E]" />
                          Danh sách trẻ nhóm {activeGroup} ({filteredGroupStudents.length})
                        </span>
                        <button 
                          type="button" 
                          onClick={() => selectGradeFromStats(activeGroup)}
                          className="text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer"
                          title="Đóng danh sách"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {filteredGroupStudents.length === 0 ? (
                        <div className="p-4 text-xs text-slate-400 font-normal text-center">Không có học sinh trong nhóm này.</div>
                      ) : (
                        <div className="overflow-x-auto max-h-[260px] overflow-y-auto custom-scrollbar">
                          <table className="w-full text-left border-collapse tabular-nums">
                            <thead className="sticky top-0 z-10 bg-[#003B3A] border-b border-[#003B3A]">
                              <tr>
                                <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-center w-12">STT</th>
                                <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Họ và tên</th>
                                <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Ngày sinh</th>
                                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Mã học sinh</th>
                                <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hệ / Cơ sở</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                              {filteredGroupStudents.map((stud, idx) => {
                                const rawDob = stud.dateOfBirth ? String(stud.dateOfBirth).trim() : "";
                                let dobLabel = "—";
                                if (rawDob) {
                                  if (/^\d{4}-\d{2}-\d{2}/.test(rawDob)) {
                                    const d = new Date(rawDob);
                                    dobLabel = isNaN(d.getTime()) ? rawDob : d.toLocaleDateString("vi-VN");
                                  } else {
                                    dobLabel = rawDob;
                                  }
                                }
                                const sysText = stud.registeredSystem || stud.systemName || stud.surveySystem || "";
                                const campusText = stud.admissionCampus || "";
                                return (
                                  <tr key={stud.id || idx} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                                    <td className="py-2.5 px-3 text-center font-semibold text-slate-500">{idx + 1}</td>
                                    <td className="py-2.5 px-3 font-semibold text-[#003B3A]">{stud.fullName || "—"}</td>
                                    <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">{dobLabel}</td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-[#00736E] whitespace-nowrap">{stud.studentCode || "—"}</td>
                                    <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                                      {[sysText, campusText].filter(Boolean).join(" · ") || "—"}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            )
          })()}
        </div>
      </div>

      {/* ─── MAIN 2-COLUMN WORKSPACE: BƯỚC 1 (KHỐI & MẪU PHIẾU) & BƯỚC 2 (CHỌN GIÁO VIÊN & LƯU) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column (5/12): Phạm vi & Ánh xạ khảo sát */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-[#00A19A] text-white flex items-center justify-center text-xs font-bold tabular-nums">1</span>
              <h2 className="font-bold text-white text-sm">Phạm vi Nhóm tuổi &amp; Biểu mẫu 2026</h2>
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between space-y-5">
            {!aPeriodId ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 p-4">
                <Info className="w-6 h-6 text-slate-300 mb-2" />
                <p className="text-xs font-medium">Vui lòng chọn Kỳ khảo sát để hiển thị phạm vi &amp; ánh xạ</p>
              </div>
            ) : (
              <>
                {/* Chọn vai trò phân công: GV đánh giá chuẩn (B5/B4B), Tổ Y tế (B4A), Học trải nghiệm (B6), Tâm lý (B7) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#003B3A] block">Vai trò &amp; Mẫu phiếu phân công</label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => switchRoleMode("TEACHER")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        aRoleMode === "TEACHER"
                          ? "bg-[#003B3A] text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Đánh giá MN chuẩn (B5/B4B)
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRoleMode("MEDICAL_B4A")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        aRoleMode === "MEDICAL_B4A"
                          ? "bg-[#008B85] text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Tổ Y tế (B4A · Thể chất)
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRoleMode("TRIAL_B6")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        aRoleMode === "TRIAL_B6"
                          ? "bg-[#00736E] text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Học trải nghiệm (B6)
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRoleMode("PSYCHOLOGY_B7")}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        aRoleMode === "PSYCHOLOGY_B7"
                          ? "bg-[#003B3A] text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Khảo sát Tâm lý (B7 · BM.09)
                    </button>
                  </div>
                </div>

                {aRoleMode === "MEDICAL_B4A" || aRoleMode === "TRIAL_B6" || aRoleMode === "PSYCHOLOGY_B7" ? (
                  <div className="p-4 bg-[#F0FDFA] border border-teal-200 rounded-xl space-y-2.5 text-xs">
                    <div className="font-bold text-[#003B3A] flex items-center justify-between gap-2">
                      <span>
                        {aRoleMode === "MEDICAL_B4A"
                          ? "Phân công Tổ Y tế (Bước B4A)"
                          : aRoleMode === "TRIAL_B6"
                            ? "Phân công Học trải nghiệm (Bước B6)"
                            : "Phân công Khảo sát Tâm lý (Bước B7)"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white text-[#00736E] border border-teal-200 text-[10px] font-semibold">
                        {aRoleMode === "MEDICAL_B4A"
                          ? "Chiều cao · Cân nặng · BMI"
                          : aRoleMode === "TRIAL_B6"
                            ? "Phiếu Học trải nghiệm"
                            : "Mẫu BM.KTĐBCL.09"}
                      </span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {aRoleMode === "MEDICAL_B4A" ? (
                        <>Nhân sự <strong>Tổ Y tế</strong> được phân công sẽ mở đúng phiếu <strong>B4A: Y tế kiểm tra thể chất</strong> trên Cổng GV, nhập Chiều cao, Cân nặng, BMI &amp; ký số đồng bộ về Hồ sơ Mầm non.</>
                      ) : aRoleMode === "TRIAL_B6" ? (
                        <>Giáo viên phụ trách <strong>B6 Học trải nghiệm</strong> sẽ mở đúng <strong>Phiếu đánh giá Học trải nghiệm (Mầm non)</strong> trên Cổng GV cho toàn bộ trẻ trong đợt đã chọn và xác nhận ký số hoàn thành.</>
                      ) : (
                        <>Giáo viên <strong>Tâm lý</strong> được phân công sẽ mở đúng <strong>Phiếu sàng lọc &amp; phỏng vấn tâm lý (BM.KTĐBCL.09)</strong> trên Cổng GV và xác nhận ký số đồng bộ về tab B7 Hồ sơ Mầm non.</>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-[#00736E] font-medium">
                        → Chọn nhân sự ở cột bên phải rồi bấm <strong>Xác nhận &amp; Lưu phân công</strong>.
                      </p>
                      {aRoleMode === "PSYCHOLOGY_B7" && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFormState({
                              open: true,
                              formCode: "BM.KTĐBCL.09",
                              surveySystem: "ALL",
                              selectable: false,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#CCFBF1] text-[#003B3A] border border-[#99F6E4] text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#008B85]" />
                          <span>Xem trước mẫu BM.09</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                <>
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-[#003B3A] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#00736E]" />
                    <span>Nhóm tuổi tương ứng</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {grades.map(g => {
                      const isChecked = aGrades.includes(g)
                      const bmS = suggestPreschoolForm({ grade: g, surveySystem: "Hệ S" }).suggestedFormCode
                      return (
                        <button 
                          key={g} 
                          type="button"
                          onClick={() => toggleGradeSelection(g)}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-all text-xs text-left ${
                            isChecked 
                              ? "bg-[#003B3A] border-[#003B3A] text-white font-semibold shadow-xs" 
                              : "bg-white border-[#E2E8F0] text-slate-700 hover:border-[#00A19A] hover:bg-[#F0FDFA]/50 font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isChecked ? "border-[#5EEAD4] bg-[#00A19A] text-white" : "border-slate-300"}`}>
                              {isChecked && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span className="truncate">{g}</span>
                          </span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 tabular-nums ${isChecked ? "bg-white/15 text-[#5EEAD4]" : "bg-slate-100 text-slate-500"}`}>
                            {bmS.replace("BM.KTĐBCL.", "BM.")}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Chọn Hệ & Mẫu phiếu Khảo sát Đầu vào (Nhóm trưởng chủ động xem trước & chọn) */}
                <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3 text-xs">
                  <div className="font-bold text-[#003B3A] flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#00736E]" />
                      <span>Chọn Hệ &amp; Mẫu phiếu khảo sát đầu vào</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#00736E]">Nhóm trưởng có thể xem trước</span>
                  </div>

                  {/* Bộ chọn Hệ: Tất cả / Hệ S / Hệ Global */}
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-[#E2E8F0] rounded-xl">
                    {[
                      { code: "ALL", label: "Tự động theo trẻ" },
                      ...PRESCHOOL_SYSTEM_OPTIONS.map((s) => ({ code: s.code, label: s.name })),
                    ].map((opt) => {
                      const isSel = aSurveySystem === opt.code
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => {
                            setASurveySystem(opt.code as any)
                            if (aGrades[0]) {
                              const sug = suggestPreschoolForm({
                                grade: aGrades[0],
                                surveySystem: opt.code === "HE_GLOBAL" ? "Hệ Global" : "Hệ S",
                              }).suggestedFormCode
                              setASelectedFormCode(sug)
                            }
                          }}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            isSel
                              ? opt.code === "HE_GLOBAL"
                                ? "bg-[#00A19A] text-white"
                                : "bg-[#003B3A] text-white"
                              : "text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>

                  {aGrades.length === 0 ? (
                    <p className="text-slate-500 text-[11px]">Chọn nhóm tuổi phía trên để chọn &amp; xem trước mẫu phiếu BM.KTĐBCL tương ứng.</p>
                  ) : (() => {
                    const activeG = aGrades[0]
                    const bmS = suggestPreschoolForm({ grade: activeG, surveySystem: "Hệ S" }).suggestedFormCode
                    const bmG = suggestPreschoolForm({ grade: activeG, surveySystem: "Hệ Global" }).suggestedFormCode
                    const autoSuggested = aSurveySystem === "HE_GLOBAL" ? bmG : bmS
                    const effectiveCode = aSelectedFormCode || autoSuggested
                    const effectiveDef = PRESCHOOL_FORM_REGISTRY[effectiveCode]

                    return (
                      <div className="space-y-2.5">
                        {/* Dropdown chọn mẫu phiếu lọc theo đúng Hệ + nút Xem trước A4 */}
                        <div className="flex items-center gap-2">
                          <select
                            value={effectiveCode}
                            onChange={(e) => setASelectedFormCode(e.target.value)}
                            aria-label="Chọn mẫu phiếu khảo sát đầu vào"
                            className="flex-1 min-w-0 bg-white border border-[#CBD5E1] focus:border-[#00A19A] rounded-xl px-3 py-2 text-xs font-semibold text-[#003B3A] outline-none"
                          >
                            {aSurveySystem === "ALL" ? (
                              <>
                                <optgroup label="Phiếu Khảo sát Đầu vào Mầm non — Hệ S (6 mẫu)">
                                  {getEvaluationFormsBySystem("HE_S").map((def) => (
                                    <option key={def.code} value={def.code}>
                                      {def.code} — {def.shortTitle}{def.code === autoSuggested ? " ★ (Gợi ý chuẩn)" : ""}
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label="PHIẾU KHẢO SÁT ĐẦU VÀO MẦM NON GLOBAL (3 mẫu)">
                                  {getEvaluationFormsBySystem("HE_GLOBAL").map((def) => (
                                    <option key={def.code} value={def.code}>
                                      {def.code} — {def.shortTitle}{def.code === autoSuggested ? " ★ (Gợi ý chuẩn)" : ""}
                                    </option>
                                  ))}
                                </optgroup>
                              </>
                            ) : (
                              getEvaluationFormsBySystem(aSurveySystem).map((def) => (
                                <option key={def.code} value={def.code}>
                                  {def.code} — {def.shortTitle}{def.code === autoSuggested ? " ★ (Gợi ý chuẩn)" : ""}
                                </option>
                              ))
                            )}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFormState({
                                open: true,
                                formCode: effectiveCode,
                                surveySystem: aSurveySystem === "ALL" ? effectiveDef?.system : aSurveySystem,
                                ageGroup: activeG,
                                selectable: true,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                            title="Xem trước nội dung chi tiết mẫu phiếu A4"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#5EEAD4]" />
                            <span>Xem trước</span>
                          </button>
                        </div>

                        {/* So sánh nhanh 2 mẫu Hệ S & Hệ Global của nhóm tuổi đang chọn */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFormState({
                                open: true,
                                formCode: bmS,
                                surveySystem: "HE_S",
                                ageGroup: activeG,
                                selectable: true,
                              })
                            }
                            className={`flex items-center justify-between gap-2 bg-white border rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                              effectiveCode === bmS ? "border-[#003B3A] bg-[#F0FDFA]/50" : "border-[#E2E8F0] hover:border-[#00A19A]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[10px] text-slate-500">Mẫu Hệ S</div>
                              <div className="font-bold text-[#003B3A] tabular-nums truncate">{bmS}</div>
                            </div>
                            <Eye className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
                          </button>
                          {bmG !== bmS && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewFormState({
                                  open: true,
                                  formCode: bmG,
                                  surveySystem: "HE_GLOBAL",
                                  ageGroup: activeG,
                                  selectable: true,
                                })
                              }
                              className={`flex items-center justify-between gap-2 bg-white border rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                                effectiveCode === bmG ? "border-[#00A19A] bg-[#F0FDFA]" : "border-[#E2E8F0] hover:border-[#00A19A]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[10px] text-slate-500">Mẫu Hệ Global</div>
                                <div className="font-bold text-[#00736E] tabular-nums truncate">{bmG}</div>
                              </div>
                              <Eye className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-[#E2E8F0]">
                          <span>Bộ tiêu chí ({uiStage === "STAGE_1" ? "GĐ 1" : "GĐ 2"}):</span>
                          <span className="font-semibold text-slate-700">{uiForm || activeG}</span>
                        </div>
                      </div>
                    )
                  })()}
                </div>
                </>
                )}

                {/* Thời gian khảo sát & Ngày tháng năm (Bắt buộc) */}
                <div className={`p-4 border rounded-xl space-y-3 tabular-nums transition-colors ${!aSurveyDate || !aSurveyStartTime || !aSurveyEndTime ? "bg-[#FFFBEB]/60 border-amber-300/80" : "bg-[#F8FAFC] border-[#E2E8F0]"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#00736E]" />
                      <span>Thời gian khảo sát &amp; Ngày thực hiện <span className="text-rose-500">*</span></span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setASurveyStartTime("08:00")
                          setASurveyEndTime("11:30")
                        }}
                        className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-white border border-slate-200 text-slate-600 hover:border-[#00736E] hover:text-[#003B3A] transition-colors cursor-pointer"
                      >
                        Sáng (08:00 – 11:30)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setASurveyStartTime("13:00")
                          setASurveyEndTime("17:00")
                        }}
                        className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-white border border-slate-200 text-slate-600 hover:border-[#00736E] hover:text-[#003B3A] transition-colors cursor-pointer"
                      >
                        Chiều (13:00 – 17:00)
                      </button>
                      {(aSurveyDate || aSurveyStartTime || aSurveyEndTime || aSurveyTimeNote) && (
                        <button
                          type="button"
                          onClick={() => {
                            setASurveyDate("")
                            setASurveyStartTime("")
                            setASurveyEndTime("")
                            setASurveyTimeNote("")
                          }}
                          className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          Xóa lịch
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ngày khảo sát (Ngày/Tháng/Năm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={aSurveyDate}
                        onChange={e => setASurveyDate(e.target.value)}
                        className="w-full bg-white border border-slate-200/90 rounded-xl px-3 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Từ giờ <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="time"
                          required
                          value={aSurveyStartTime}
                          onChange={e => setASurveyStartTime(e.target.value)}
                          className="w-full bg-white border border-slate-200/90 rounded-xl px-2 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Đến giờ <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="time"
                          required
                          value={aSurveyEndTime}
                          onChange={e => setASurveyEndTime(e.target.value)}
                          className="w-full bg-white border border-slate-200/90 rounded-xl px-2 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Phòng / Ghi chú ca (tuỳ chọn)
                    </label>
                    <input
                      type="text"
                      value={aSurveyTimeNote}
                      onChange={e => setASurveyTimeNote(e.target.value)}
                      placeholder="VD: Phòng Mầm non Tầng 1 · Ca sáng..."
                      className="w-full bg-white border border-slate-200/90 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20 placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column (7/12): Phân công Giáo viên & Lưu */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#003B3A] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-[#00A19A] text-white flex items-center justify-center text-xs font-bold tabular-nums">2</span>
              <h2 className="font-bold text-white text-sm">Chọn Giáo viên phụ trách Mầm non</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs text-[#5EEAD4] font-semibold tabular-nums">
                Đã chọn {aSelectedTeachers.length} giáo viên
              </span>
              <button 
                type="button"
                onClick={saveAssignments} 
                disabled={aSaving || !canCreate}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-white text-xs font-semibold rounded-xl bg-[#00A19A] hover:bg-[#008B85] active:scale-[0.99] transition-all shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {aSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Xác nhận &amp; Lưu phân công</span>
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4 flex-1 flex flex-col">
            {/* Filters Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#00736E]">
                    <Users className="w-4 h-4" />
                  </div>
                  <select value={aDeptId} onChange={e => setADeptId(e.target.value)} className={`${inp} pl-9`}>
                    <option value="">-- Chọn Tổ chuyên môn --</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-7 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    placeholder="Tìm tên hoặc mã giáo viên..."
                    value={aSearchTeacher} 
                    onChange={e => setASearchTeacher(e.target.value)}
                    className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200/90 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-[#00736E] transition-colors shadow-2xs" 
                  />
                  {aSearchTeacher && (
                    <button type="button" onClick={() => setASearchTeacher("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                
                {filteredTeachers.length > 0 && (
                  <label className="flex items-center gap-1.5 cursor-pointer bg-teal-50/60 border border-teal-200/80 px-3 py-2.5 rounded-xl hover:bg-teal-100/70 transition-colors shrink-0 text-xs font-bold text-[#005854]">
                    <input 
                      type="checkbox" 
                      checked={isAllFilteredSelected} 
                      onChange={toggleSelectAll} 
                      className="w-3.5 h-3.5 rounded focus:ring-teal-500 cursor-pointer accent-[#00736E]"
                    />
                    <span>Chọn hết ({filteredTeachers.length})</span>
                  </label>
                )}
              </div>
            </div>

            {/* Grid of Teachers */}
            <div className="max-h-[300px] overflow-y-auto pr-1 border border-slate-200/70 p-3 rounded-xl bg-slate-50/40 custom-scrollbar flex-1">
              {!aDeptId && !aSearchTeacher.trim() ? (
                <div className="text-center py-10 text-xs text-slate-400 flex flex-col items-center justify-center gap-2 h-full">
                  <div className="w-11 h-11 bg-teal-50 border border-teal-100 rounded-2xl flex items-center justify-center text-[#00736E]">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="font-bold text-slate-600">Chọn Tổ chuyên môn hoặc gõ tìm kiếm tên Giáo viên</span>
                  <span className="text-[11px] text-slate-400">Danh sách giáo viên sẽ xuất hiện tại đây để bạn tích chọn nhiều người cùng lúc</span>
                </div>
              ) : filteredTeachers.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 font-normal">Không tìm thấy giáo viên phù hợp</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {filteredTeachers.map(t => {
                    const userId = t.user.id
                    const isChecked = aSelectedTeachers.includes(userId)
                    const initials = getInitials(t.teacherName)

                    return (
                      <div 
                        key={t.id} 
                        onClick={() => toggleTeacher(userId)}
                        className={`flex flex-col p-3 rounded-xl cursor-pointer border transition-all ${
                          isChecked 
                            ? "border-[#00736E] bg-teal-50/60 shadow-2xs" 
                            : "bg-white border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/20"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                              isChecked ? "bg-[#00736E] text-white" : "bg-teal-50 text-[#005854]"
                            }`}>
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate" title={t.teacherName}>{t.teacherName}</div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">{t.teacherCode}</div>
                            </div>
                          </div>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ml-1.5 ${
                            isChecked ? "border-[#00736E] bg-[#00736E] text-white" : "border-slate-300"
                          }`}>
                            {isChecked && <Check className="w-2.5 h-2.5" />}
                          </div>
                        </div>
                        
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                          {t.departmentRel?.name && (
                            <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded truncate max-w-[160px]" title={t.departmentRel.name}>
                              {t.departmentRel.name}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── BẢNG TỔNG HỢP DANH SÁCH ĐÃ PHÂN CÔNG MẦM NON ─── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/70 bg-gradient-to-r from-[#003B3A]/5 via-[#00736E]/5 to-transparent">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00736E] text-white flex items-center justify-center shadow-2xs">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Danh sách Phân công Mầm non Hiện tại
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00A19A]/15 text-[#005854] border border-[#00A19A]/25">
                  {assignments.length} bản ghi
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-normal">Quản lý giáo viên phụ trách khảo sát mầm non, ủy quyền giáo vụ và gửi thông báo</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHideAssignmentHistory((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#003B3A] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#00736E]" />
              <span>{hideAssignmentHistory ? "Hiện danh sách đã phân công" : "Thu gọn lịch sử"}</span>
            </button>
            <button
              type="button"
              onClick={openBulkEmailConfirm}
              disabled={aNotifyingAll || assignments.length === 0 || !canUpdate || !aPeriodId}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl text-white bg-[#00736E] hover:bg-[#005854] active:scale-[0.99] transition-all shadow-2xs disabled:opacity-40 cursor-pointer"
            >
              {aNotifyingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              <span>Gửi thông báo tất cả</span>
            </button>
          </div>
        </div>

        {hideAssignmentHistory ? null : assignLoading ? (
          <Spin />
        ) : assignments.length === 0 ? (
          <Empty
            text="Chưa có giáo viên nào được phân công"
            sub={!aPeriodId ? "Hãy chọn Kỳ khảo sát ở cấu hình trên để bắt đầu" : "Chọn nhóm tuổi, chọn giáo viên và bấm Lưu phân công để tạo cấu hình mới"}
          />
        ) : (
          <div className="overflow-x-auto animate-in fade-in duration-300">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="text-[11px] font-semibold whitespace-nowrap">
                  <th className="px-4 py-3 text-teal-100 w-12 text-center">#</th>
                  <th className="px-4 py-3 text-white">Giáo viên phụ trách</th>
                  <th className="px-4 py-3 text-[#5EEAD4]">Nhóm tuổi / Biểu mẫu</th>
                  <th className="px-4 py-3 text-teal-100">Đợt khảo sát</th>
                  <th className="px-4 py-3 text-[#5EEAD4]">Thời gian khảo sát</th>
                  <th className="px-4 py-3 text-teal-100">Ủy quyền Giáo vụ CS</th>
                  <th className="px-4 py-3 text-teal-100">Ngày giao</th>
                  <th className="px-4 py-3 text-white text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white tabular-nums">
                {assignments.map((assign: any, idx: number) => {
                  const t = teachers.find(teach => teach.user?.id === assign.userId)
                  const tName = t?.teacherName || assign.user?.fullName || "Chưa rõ danh tính"
                  const tCode = t?.teacherCode || "GV000"
                  const tEmail = t?.email || assign.user?.email || "—"
                  const isNotifying = aNotifyingId === assign.id
                  const initials = getInitials(tName)

                  return (
                    <tr key={assign.id} className="hover:bg-teal-50/30 transition-colors">
                      <td className="px-4 py-2.5 text-slate-400 text-center font-semibold">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold bg-teal-50 border border-teal-200/70 text-[#005854] shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-slate-800">{tName}</div>
                            <div className="text-[11px] text-slate-400 font-normal">{tCode} • {tEmail}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {assign.grade === "Y_TE_B4A" ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                            B4A · Y tế (Chiều cao &amp; Cân nặng)
                          </span>
                        ) : assign.grade === "HOC_TRAI_NGHIEM_B6" || assign.grade === "Học trải nghiệm" ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-teal-50 text-[#00736E] border border-teal-200">
                            B6 · Học trải nghiệm
                          </span>
                        ) : assign.grade === "TAM_LY_B7" || assign.grade === "Tâm lý" ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                            B7 · Khảo sát Tâm lý (BM.09)
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-teal-50 text-[#005854] border border-teal-200/70">
                              {assign.grade}
                            </span>
                            {assign.surveySystem && assign.surveySystem !== "ALL" && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#003B3A] text-white">
                                {formatPreschoolSystemLabel(assign.surveySystem)}
                              </span>
                            )}
                            {assign.formCode && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewFormState({
                                    open: true,
                                    formCode: assign.formCode,
                                    surveySystem: assign.surveySystem || undefined,
                                    ageGroup: assign.grade,
                                    selectable: false,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#00736E] border border-[#99F6E4] cursor-pointer tabular-nums"
                                title="Xem trước mẫu phiếu đã phân công"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{assign.formCode}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {assign.batch ? (
                          <span className="text-[10px] font-semibold uppercase text-slate-700 bg-slate-100 border border-slate-200/70 px-2 py-0.5 rounded-md max-w-[160px] truncate inline-block" title={assign.batch.name}>
                            {assign.batch.name?.split(" | ")[0]}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-normal italic">Tất cả đợt</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {assign.surveyDate || assign.surveyStartTime || assign.surveyEndTime || assign.surveyTimeNote ? (
                          <div className="space-y-0.5 text-[11px]">
                            {assign.surveyDate && (
                              <div className="font-semibold text-[#003B3A] flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#00736E] shrink-0" />
                                <span>{formatSurveyDateVi(assign.surveyDate)}</span>
                              </div>
                            )}
                            {(assign.surveyStartTime || assign.surveyEndTime) && (
                              <div className="font-medium text-[#00736E] flex items-center gap-1">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {assign.surveyStartTime && assign.surveyEndTime
                                    ? `${assign.surveyStartTime} – ${assign.surveyEndTime}`
                                    : assign.surveyStartTime || assign.surveyEndTime}
                                </span>
                              </div>
                            )}
                            {assign.surveyTimeNote && (
                              <div className="text-[10.5px] text-slate-500">{assign.surveyTimeNote}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Chưa xếp lịch</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={assign.delegatedUserId || ""}
                          onChange={(e) => updateDelegation(assign.id, e.target.value)}
                          disabled={!canUpdate}
                          className="block w-full min-w-[140px] rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#00736E] transition-colors shadow-2xs disabled:opacity-50"
                        >
                          <option value="">-- Giáo vụ CS --</option>
                          {giaoVuCSUsers.map((user) => (
                            <option key={user.id} value={user.id}>{user.fullName}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="text-xs text-slate-500 font-normal">
                          {assign.createdAt ? new Date(assign.createdAt).toLocaleDateString("vi-VN", {
                            year: "numeric", month: "2-digit", day: "2-digit"
                          }) : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openSingleEmailConfirm(assign)}
                            disabled={isNotifying || !canUpdate}
                            title="Kiểm tra & gửi email thông báo phân công"
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                          >
                            {isNotifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirm({ msg: `Bạn có chắc chắn muốn hủy phân công khảo sát của giáo viên ${tName}?`, fn: () => deleteAssignment(assign.id, tName) })}
                            disabled={!canDelete}
                            title="Hủy phân công"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Cảnh báo & Xác nhận Gửi Email Phân công Mầm non */}
      {(() => {
        const rawCampus =
          currentUser?.primaryCampus?.campusName ||
          currentUser?.primaryCampus?.campusCode ||
          ""
        const cleanCampus = rawCampus.replace(/^cơ\s*sở\s*/i, "").trim()
        const senderLabel = cleanCampus
          ? `Giáo vụ cơ sở ${cleanCampus}${currentUser?.fullName ? ` (${currentUser.fullName})` : ""}`
          : `Giáo vụ cơ sở${currentUser?.fullName ? ` (${currentUser.fullName})` : ""}`
        const subjectPrefix = cleanCampus ? `[SSM - ${cleanCampus}]` : "[SSM]"
        return (
      <EmailSendConfirmModal
        open={emailConfirmState.open}
        onClose={() => setEmailConfirmState({ open: false, mode: "BULK" })}
        loading={aNotifyingAll || Boolean(aNotifyingId)}
        mode={emailConfirmState.mode}
        periodName={periods.find((p: any) => p.id === aPeriodId)?.name || "Kỳ khảo sát Mầm non"}
        senderSummary={senderLabel}
        subjectPreview={`${subjectPrefix} Phân công Khảo sát Năng lực Đầu vào Mầm non`}
        ccHint={
          currentUser?.email
            ? `ktdbcl@skylineschool.edu.vn, Giáo vụ cơ sở & ${currentUser.email}`
            : "ktdbcl@skylineschool.edu.vn & Giáo vụ cơ sở"
        }
        batchLabel={
          emailConfirmState.mode === "SINGLE"
            ? emailConfirmState.targetAssignment?.batch?.name || "Tất cả đợt"
            : aBatchId && aBatchId !== "all"
            ? periods
                .find((p: any) => p.id === aPeriodId)
                ?.batches?.find((b: any) => b.id === aBatchId)?.name || "Đợt đã chọn"
            : "Tất cả các đợt (Toàn kỳ)"
        }
        isAllBatches={
          emailConfirmState.mode === "BULK" && (!aBatchId || aBatchId === "all")
        }
        recipients={(() => {
          const sourceList =
            emailConfirmState.mode === "SINGLE"
              ? emailConfirmState.targetAssignment
                ? [emailConfirmState.targetAssignment]
                : []
              : assignments
          return sourceList.map((assign: any): EmailConfirmRecipient => {
            const t = teachers.find((teach) => teach.user?.id === assign.userId)
            const tName = t?.teacherName || assign.user?.fullName || "Chưa rõ danh tính"
            const tEmail = t?.email || assign.user?.email || ""
            return {
              key: assign.id,
              teacherName: tName,
              teacherEmail: tEmail,
              batchName: assign.batch?.name || "Tất cả đợt",
              scopeLabel: assign.grade || "Mầm non",
            }
          })
        })()}
        onConfirm={async (selectedKeys) => {
          if (emailConfirmState.mode === "SINGLE" && emailConfirmState.targetAssignment) {
            const assign = emailConfirmState.targetAssignment
            const t = teachers.find((teach) => teach.user?.id === assign.userId)
            const tName = t?.teacherName || assign.user?.fullName || ""
            await sendTeacherNotification(assign.id, tName)
          } else {
            await sendAllNotifications(selectedKeys)
          }
          setEmailConfirmState({ open: false, mode: "BULK" })
        }}
      />
        )
      })()}

      {/* Modal Xem trước & Chọn mẫu phiếu Khảo sát Đầu vào Mầm non */}
      <PreschoolFormPreviewModal
        open={previewFormState.open}
        onClose={() => setPreviewFormState({ open: false, formCode: "" })}
        formCode={previewFormState.formCode}
        surveySystem={previewFormState.surveySystem}
        ageGroupOverride={previewFormState.ageGroup}
        campusName={currentUser?.primaryCampus?.campusName || "Hệ thống Giáo dục Sky-Line"}
        onSelectForm={
          previewFormState.selectable
            ? (code) => {
                setASelectedFormCode(code)
                const def = PRESCHOOL_FORM_REGISTRY[code]
                if (def?.system === "HE_GLOBAL") setASurveySystem("HE_GLOBAL")
                else if (def?.system === "HE_S") setASurveySystem("HE_S")
                notify(`Đã chọn mẫu phiếu ${code}${def?.shortTitle ? ` (${def.shortTitle})` : ""}`)
              }
            : undefined
        }
      />
    </div>
  )
}
