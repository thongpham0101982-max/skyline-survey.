"use client"
import { useState, useEffect, useCallback, useMemo } from "react"
import {
  UserCheck, GraduationCap, BookOpen, Layers, Search, Trash2,
  Mail, Edit2, Loader2, Filter, Calendar, UserPlus, CheckCircle2,
  AlertCircle, X, Plus, RefreshCw, Users, ExternalLink, ArrowUpRight, Sparkles, Check, RotateCcw,
  Award, ShieldCheck, Zap, FileCheck2, School, Clock, Download, Eye
} from "lucide-react"
import { EmailSendConfirmModal, EmailConfirmRecipient } from "@/components/EmailSendConfirmModal"
import {
  getCurrentMonthYearKey,
  getBatchMonthYearKey,
  getStudentSurveyMonthKey,
  sortMonthYearKeysDesc
} from "@/lib/surveyMonth"
import {
  analyzeStudentAcademicAndRegulation,
  matchRecommendedSubjectIds,
  AdmissionRegulationConfig,
  DEFAULT_ADMISSION_REGULATIONS,
  parseAdmissionRegulationConfig,
  isStudentEligibleByRegulation,
  exportEligibleStudentsRegulationExcel,
  getStudentK12Track,
  K12TrackType,
  isIntlSystemCode,
  isPreschoolSystem
} from "@/lib/admissionRegulationEngine"

// ─── Helpers ───
function getInitials(name?: string) {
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

function Empty({ icon: Icon, text, sub }: { icon: any; text: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-2xl bg-teal-50/70 border border-teal-100 flex items-center justify-center mb-3 text-[#00736E]">
        <Icon className="w-7 h-7 opacity-75" />
      </div>
      <p className="font-bold text-slate-700 text-sm">{text}</p>
      {sub && <p className="text-xs text-slate-400 mt-1 font-normal">{sub}</p>}
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-center gap-0.5 text-[11px] font-semibold text-slate-600 ml-0.5">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}

const inp = "w-full bg-white border border-slate-200/90 rounded-xl pl-3.5 pr-8 py-2.5 text-xs sm:text-sm font-medium text-slate-800 outline-none appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20fill%3D%27none%27%20viewBox%3D%270%200%2020%2020%27%3E%3Cpath%20stroke%3D%27%2364748b%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%20stroke-width%3D%271.5%27%20d%3D%27m6%208%204%204%204-4%27%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_12px_center] bg-[length:16px_16px] focus:ring-2 focus:ring-teal-500/20 focus:border-[#00736E] hover:border-slate-300 transition-all placeholder:text-slate-400 shadow-2xs"

interface ConfirmState { msg: string; fn: () => void }
function ConfirmDialog({ open, onClose, onConfirm, message }: { open:boolean; onClose:()=>void; onConfirm:()=>void; message:string }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}/>
      <div className="relative bg-white rounded-2xl border border-slate-200/80 shadow-xl p-6 max-w-[360px] w-full text-center animate-in zoom-in-95 duration-200">
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-all cursor-pointer"><X className="w-4 h-4" /></button>
        <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-100 text-rose-500 flex items-center justify-center mx-auto mb-4 shadow-2xs"><Trash2 className="w-5 h-5" /></div>
        <h3 className="text-base font-bold text-slate-800 tracking-normal mb-1.5">Xác nhận xóa</h3>
        <p className="text-xs text-slate-500 font-normal leading-relaxed mb-5 px-1">{message}</p>
        <div className="flex gap-2.5">
          <button onClick={onClose} className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer">Hủy</button>
          <button onClick={() => { onConfirm(); onClose(); }} className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 shadow-xs transition-all cursor-pointer">Xóa</button>
        </div>
      </div>
    </div>
  )
}

// ─── Props ───
interface Props {
  mode?: "k12" | "transfer"
  academicYears: any[]
  initialPeriods: any[]
  teachers: any[]
  departments: any[]
  subjects: any[]
  eduSystems: any[]
  grades: string[]
  campuses: any[]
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

function isTransferPeriodItem(p: any): boolean {
  if (!p) return false
  const name = String(p.name || "").toLowerCase()
  const hasBatch = (p.batches || []).some((b: any) => {
    const bName = String(b?.name || "").toLowerCase()
    return bName.includes("chuyen_he") || bName.includes("chuyển hệ") || bName.includes("chuyen he")
  })
  return name.includes("chuyển hệ") || name.includes("chuyen he") || name.includes("chuyenhe") || hasBatch
}

export function PhanCongK12Client({
  mode = "k12",
  academicYears = [],
  initialPeriods = [],
  teachers = [],
  departments = [],
  subjects: initialSubjects = [],
  eduSystems = [],
  grades = [],
  campuses = [],
  currentUser = null,
  rolePermissions = []
}: Props) {
  const userRole = (currentUser?.role || "").toUpperCase()
  const isAdmin = userRole === "ADMIN" || ["KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "KHAO_THI", "ĐBCL", "DBCL"].includes(userRole)
  const canCreate = isAdmin || (rolePermissions.some(p => (p.module === "PHAN_CONG_K12" || p.module === "PHAN_CONG_KHAO_SAT" || p.module === "INPUT_ASSESSMENTS_ASSIGNMENTS" || p.module === "INPUT_ASSESSMENTS") && p.canCreate))
  const canUpdate = isAdmin || (rolePermissions.some(p => (p.module === "PHAN_CONG_K12" || p.module === "PHAN_CONG_KHAO_SAT" || p.module === "INPUT_ASSESSMENTS_ASSIGNMENTS" || p.module === "INPUT_ASSESSMENTS") && p.canUpdate))
  const canDelete = isAdmin || (rolePermissions.some(p => (p.module === "PHAN_CONG_K12" || p.module === "PHAN_CONG_KHAO_SAT" || p.module === "INPUT_ASSESSMENTS_ASSIGNMENTS" || p.module === "INPUT_ASSESSMENTS") && p.canDelete))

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

  // ─── Chuẩn quy trình chất lượng Sky-Line: Chọn Danh sách Hệ S / Hệ I (riêng Chuyển hệ không tách Hệ S/I, áp dụng Quy chế Hệ I) ───
  const isTransferMode = mode === "transfer"
  const [activeK12Track, setActiveK12Track] = useState<K12TrackType>(isTransferMode ? "HE_I" : "HE_S")
  const [trackStudentCounts, setTrackStudentCounts] = useState<{ heS: number; heI: number }>({ heS: 0, heI: 0 })
  const [hideAssignmentHistory, setHideAssignmentHistory] = useState(true)
  const [showEmptySessions, setShowEmptySessions] = useState(false)

  // ─── Grades ───
  const [activeGrades, setActiveGrades] = useState<string[]>(grades)

  useEffect(() => {
    setActiveGrades(grades)
  }, [grades])

  // ─── Periods ───
  const [periods, setPeriods] = useState<any[]>(initialPeriods)
  const [pLoading, setPLoading] = useState(false)

  const visiblePeriods = useMemo(() => {
    const activeBatchesPeriods = periods
      .map(p => ({
        ...p,
        totalBatchesCount: (p.batches || []).length,
        batches: (p.batches || []).filter((b: any) => b.status === "ACTIVE")
      }))
      // Ẩn các Kỳ khảo sát mà toàn bộ các đợt bên trong đã chuyển sang Hoàn thành (0 đợt đang mở)
      .filter(p => p.totalBatchesCount === 0 || p.batches.length > 0)

    if (!currentUser?.role) return activeBatchesPeriods
    if (isAdmin) return activeBatchesPeriods
    const allowedIds = currentUser.campusIds || []
    if (allowedIds.length > 0) {
      return activeBatchesPeriods
        .map(p => ({
          ...p,
          batches: (p.batches || []).filter((b: any) => {
            if (!b.campusId) {
              return allowedIds.some((id: string) => {
                const campus = campuses.find((c: any) => c.id === id)
                if (!campus) return false
                return b.name.includes(campus.campusCode) || b.name.includes(campus.campusName)
              })
            }
            return allowedIds.includes(b.campusId)
          })
        }))
        .filter(p => p.totalBatchesCount === 0 || p.batches.length > 0)
    }
    return activeBatchesPeriods
  }, [periods, currentUser, campuses, isAdmin, userRole])

  const fetchPeriods = useCallback(async () => {
    if (!yearId) return
    setPLoading(true)
    try {
      const [periodsRes, gradesRes] = await Promise.all([
        fetch(`/api/input-assessments?academicYearId=${yearId}&t=${Date.now()}`),
        fetch(`/api/input-assessments?getGrades=true&academicYearId=${yearId}&t=${Date.now()}`)
      ])
      if (periodsRes.ok) {
        const fetchedPeriods = await periodsRes.json()
        const filtered = Array.isArray(fetchedPeriods)
          ? fetchedPeriods.filter((p: any) => (mode === "transfer" ? isTransferPeriodItem(p) : !isTransferPeriodItem(p)))
          : []
        setPeriods(filtered)
      }
      if (gradesRes.ok) {
        const fetchedGrades = await gradesRes.json()
        setActiveGrades(fetchedGrades)
      }
    } catch (err) {
      console.error(err)
    } finally { setPLoading(false) }
  }, [yearId, mode])

  useEffect(() => { fetchPeriods() }, [fetchPeriods])

  // ─── Assignments State ───
  const [assignments, setAssignments] = useState<any[]>([])
  const [asLoading, setAsLoading] = useState(false)
  const [asPeriodId, setAsPeriodId] = useState("")
  const [asBatchId, setAsBatchId] = useState("")
  const [asMonthFilter, setAsMonthFilter] = useState("all")
  const [asFilterBatchId, setAsFilterBatchId] = useState("")
  const [asSessionId, setAsSessionId] = useState("")
  const [asSurveyDate, setAsSurveyDate] = useState("")
  const [asSurveyStartTime, setAsSurveyStartTime] = useState("")
  const [asSurveyEndTime, setAsSurveyEndTime] = useState("")
  const [asSurveyTimeNote, setAsSurveyTimeNote] = useState("")
  const [asNotifyingId, setAsNotifyingId] = useState<string | null>(null)
  const [asNotifyingAll, setAsNotifyingAll] = useState(false)

  // ─── Sessions (Phiên / Lịch ca thi) State ───
  const [sessions, setSessions] = useState<any[]>([])
  const [sLoading, setSLoading] = useState(false)
  const [initialUrlHandled, setInitialUrlHandled] = useState(false)

  const fetchSessions = useCallback(async () => {
    if (!yearId) return
    setSLoading(true)
    try {
      const res = await fetch(`/api/input-assessment-sessions?academicYearId=${yearId}&t=${Date.now()}`)
      if (res.ok) {
        const data = await res.json()
        setSessions(Array.isArray(data) ? data : [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setSLoading(false)
    }
  }, [yearId, mode])

  useEffect(() => { fetchSessions() }, [fetchSessions])

  const visibleSessions = useMemo(() => {
    const active = sessions.filter((s: any) => s.status !== "COMPLETED" && s.status !== "CANCELLED" && s.batch?.status !== "COMPLETED")
    if (!currentUser?.role || isAdmin) return active
    if (["GDCS", "GĐ_CS", "GIAO_VU_CS", "GĐCS"].includes(userRole)) {
      const allowedIds = currentUser.campusIds || []
      return active.filter((s: any) => !s.campusId || allowedIds.includes(s.campusId))
    }
    return active
  }, [sessions, currentUser, isAdmin, userRole])

  const asSelSession = useMemo(() => {
    if (!asSessionId) return null
    return sessions.find((s: any) => s.id === asSessionId) || null
  }, [sessions, asSessionId])

  // ─── Student stats state ───
  const [studentStats, setStudentStats] = useState<Record<string, any[]>>({})
  const [statsLoading, setStatsLoading] = useState(false)
  const [expandedGrades, setExpandedGrades] = useState<Record<string, boolean>>({})
  const [rosterGradeFilter, setRosterGradeFilter] = useState<string>("all")
  const [selectedRosterStudentIds, setSelectedRosterStudentIds] = useState<string[]>([])

  useEffect(() => {
    setRosterGradeFilter("all")
    setSelectedRosterStudentIds([])
  }, [asPeriodId, asBatchId, asSessionId, activeK12Track])

  // ─── Filtered Batch Students (cho danh sách phân công và modal học sinh) ───
  const [filterBatchStudents, setFilterBatchStudents] = useState<any[]>([])
  const [filterStudentsLoading, setFilterStudentsLoading] = useState(false)
  const [viewingStudentAssignment, setViewingStudentAssignment] = useState<any | null>(null)

  const fetchStudentStats = useCallback(async () => {
    // Ưu tiên nếu đang chọn Phiên / Lịch ca thi cụ thể
    if (asSessionId) {
      const sess = sessions.find((s: any) => s.id === asSessionId)
      if (sess) {
        const allSessionStudents = (sess.studentSessions || []).map((ss: any) => ss.student).filter(Boolean)
        const heSCount = allSessionStudents.filter((s: any) => getStudentK12Track(s) === "HE_S").length
        setTrackStudentCounts({ heS: heSCount, heI: allSessionStudents.length - heSCount })
        const sessionStudents = isTransferMode
          ? allSessionStudents
          : allSessionStudents.filter((s: any) => getStudentK12Track(s) === activeK12Track)
        const grouped: Record<string, any[]> = {}
        sessionStudents.forEach((s: any) => {
          const g = String(s.grade || "Chưa xác định").replace(/^Khối\s+/i, "").trim() || "Chưa xác định"
          if (!grouped[g]) grouped[g] = []
          grouped[g].push(s)
        })
        setStudentStats(grouped)
        const gradeKeys = Object.keys(grouped)
        if (gradeKeys.length > 0) {
          const autoExp: Record<string, boolean> = {}
          gradeKeys.forEach(k => { autoExp[k] = true })
          setExpandedGrades(autoExp)
        }
        return
      }
    }

    if (!asPeriodId) {
      setStudentStats({})
      setTrackStudentCounts({ heS: 0, heI: 0 })
      return
    }
    const rawPeriod = periods.find((p: any) => p.id === asPeriodId)
    const activeBatchesInPeriod = (rawPeriod?.batches || []).filter((b: any) => b.status === "ACTIVE")
    if ((rawPeriod?.batches?.length || 0) > 0 && activeBatchesInPeriod.length === 0) {
      setStudentStats({})
      setTrackStudentCounts({ heS: 0, heI: 0 })
      return
    }
    setStatsLoading(true)
    try {
      let url = `/api/input-assessment-students?periodId=${asPeriodId}&excludeCompletedBatches=true`
      if (asBatchId) url += `&batchId=${asBatchId}`
      const res = await fetch(url)
      if (res.ok) {
        const rawStudents = await res.json()
        const activeStudents = (Array.isArray(rawStudents) ? rawStudents : []).filter((s: any) => s.batch?.status !== "COMPLETED")
        const heSCount = activeStudents.filter((s: any) => getStudentK12Track(s) === "HE_S").length
        setTrackStudentCounts({ heS: heSCount, heI: activeStudents.length - heSCount })
        const trackStudents = isTransferMode
          ? activeStudents
          : activeStudents.filter((s: any) => getStudentK12Track(s) === activeK12Track)
        const allBatchesPool = periods.flatMap((p: any) => p.batches || [])
        const students = (asMonthFilter && asMonthFilter !== "all" && !asBatchId)
          ? trackStudents.filter((s: any) => getStudentSurveyMonthKey(s, allBatchesPool) === asMonthFilter)
          : trackStudents
        const grouped: Record<string, any[]> = {}
        students.forEach((s: any) => {
          const g = s.grade || "Chưa xác định"
          if (!grouped[g]) grouped[g] = []
          grouped[g].push(s)
        })
        setStudentStats(grouped)
        // Tự động mở bảng thông tin KQHT nếu đợt có từ 1 đến 3 khối để người phân công thấy ngay hồ sơ học sinh
        const gradeKeys = Object.keys(grouped)
        if (gradeKeys.length > 0 && gradeKeys.length <= 3) {
          const autoExp: Record<string, boolean> = {}
          gradeKeys.forEach(k => { autoExp[k] = true })
          setExpandedGrades(autoExp)
        }
      } else {
        setStudentStats({})
        setTrackStudentCounts({ heS: 0, heI: 0 })
      }
    } catch (e) {
      console.error(e)
      setStudentStats({})
      setTrackStudentCounts({ heS: 0, heI: 0 })
    } finally {
      setStatsLoading(false)
    }
  }, [asPeriodId, asBatchId, asSessionId, sessions, activeK12Track, periods, isTransferMode, asMonthFilter])

  useEffect(() => {
    fetchStudentStats()
  }, [fetchStudentStats])

  const fetchFilterBatchStudents = useCallback(async () => {
    if (!asPeriodId) {
      setFilterBatchStudents([])
      return
    }
    setFilterStudentsLoading(true)
    try {
      const activeBatchParam = asFilterBatchId && asFilterBatchId !== "all" 
        ? `&batchId=${asFilterBatchId}` 
        : (asBatchId ? `&batchId=${asBatchId}` : "")
      const res = await fetch(`/api/input-assessment-students?periodId=${asPeriodId}${activeBatchParam}&excludeCompletedBatches=true&t=${Date.now()}`)
      if (res.ok) {
        const data = await res.json()
        setFilterBatchStudents(
          (Array.isArray(data) ? data : []).filter(
            (s: any) => s.batch?.status !== "COMPLETED" && (isTransferMode || getStudentK12Track(s) === activeK12Track)
          )
        )
      } else {
        setFilterBatchStudents([])
      }
    } catch (e) {
      console.error(e)
      setFilterBatchStudents([])
    } finally {
      setFilterStudentsLoading(false)
    }
  }, [asPeriodId, asFilterBatchId, asBatchId, activeK12Track])

  useEffect(() => {
    fetchFilterBatchStudents()
  }, [fetchFilterBatchStudents])

  const getAssignedStudentsForGroup = useCallback((a: any) => {
    if (!filterBatchStudents.length) return []
    const grades = (a.grades || []).map((g: any) => String(g || "").toLowerCase().replace("khối", "").trim())
    const systems = (a.educationSystems || []).map((s: string) => s.toUpperCase())
    const batchScopedStudents = a.batchId
      ? filterBatchStudents.filter((st: any) => st.batchId === a.batchId)
      : filterBatchStudents

    const strictMatched = batchScopedStudents.filter((st: any) => {
      const stG = String(st.grade || "").toLowerCase().replace("khối", "").trim()
      const matchGrade = grades.includes("tất cả") || grades.includes(stG)
      if (!matchGrade) return false
      if (systems.length === 0) return true
      const stSys = (st.surveySystem || st.surveyFormType || "").toUpperCase()
      if (!stSys) return true
      return systems.some((sys: string) => sys === "TẤT CẢ" || stSys.includes(sys) || sys.includes(stSys))
    })

    if (strictMatched.length === 0 && a.batchId && batchScopedStudents.length > 0) {
      return batchScopedStudents
    }
    return strictMatched
  }, [filterBatchStudents])

  const [asDeptId, setAsDeptId] = useState("")
  const [asTeacherId, setAsTeacherId] = useState("")
  const [asSelSubjects, setAsSelSubjects] = useState<string[]>([])
  const [asSelGrades, setAsSelGrades] = useState<string[]>([])
  const [asSelSystems, setAsSelSystems] = useState<string[]>([])
  const [asSubmitting, setAsSubmitting] = useState(false)

  const [showCustomBatch, setShowCustomBatch] = useState(false)
  const [teacherQuickSearch, setTeacherQuickSearch] = useState("")
  const [assignTableSearch, setAssignTableSearch] = useState("")

  // ─── Chỉ reset period nếu kỳ đang chọn không còn trong danh sách (mặc định để trống, không tự chọn sẵn kỳ đầu tiên) ───
  useEffect(() => {
    if (asPeriodId && !visiblePeriods.some(p => p.id === asPeriodId)) {
      setAsPeriodId("")
    }
  }, [visiblePeriods, asPeriodId])

  // ─── Computed (Chỉ lấy Hệ đào tạo Phổ thông K-12, loại bỏ tuyệt đối hệ Mầm non MNS/MNG) ───
  const allYearEduSystems = useMemo(() => {
    const byYear = eduSystems.filter(
      (es: any) => es.academicYearId === yearId && !isPreschoolSystem(es.code, es.name)
    )
    if (byYear.length > 0) return byYear
    return [
      { id: "fallback-hns", code: "HNS", name: "Hệ Hội nhập S" },
      { id: "fallback-hng", code: "HNG", name: "Hệ Hội nhập Global" },
      { id: "fallback-sb", code: "SB", name: "Hệ Song bằng" },
      { id: "fallback-hnc", code: "HNC", name: "Hệ Hội nhập Compass" }
    ]
  }, [eduSystems, yearId])

  const currentEduSystems = useMemo(() => {
    if (isTransferMode || activeK12Track === "HE_I") {
      const intl = allYearEduSystems.filter((es: any) => isIntlSystemCode(es.code))
      const existingCodes = new Set(intl.map((es: any) => String(es.code || "").toUpperCase()))
      const merged = [...intl]
      ;[
        { id: "std-hng", code: "HNG", name: "Hệ Hội nhập Global" },
        { id: "std-sb", code: "SB", name: "Hệ Song bằng" },
        { id: "std-hnc", code: "HNC", name: "Hệ Hội nhập Compass" }
      ].forEach(std => {
        if (!existingCodes.has(std.code)) merged.push(std)
      })
      return merged
    }
    const hns = allYearEduSystems.filter((es: any) => !isIntlSystemCode(es.code))
    return hns.length > 0 ? hns : [{ id: "std-hns", code: "HNS", name: "Hệ Hội nhập S" }]
  }, [allYearEduSystems, activeK12Track, isTransferMode])

  // Khi chuyển Danh sách Hệ S <-> Hệ I, tự động đồng bộ Hệ đào tạo được chọn theo đúng quy trình
  useEffect(() => {
    const allowedCodes = new Set(currentEduSystems.map((es: any) => es.code))
    setAsSelSystems(prev => {
      const kept = prev.filter(c => allowedCodes.has(c))
      if (kept.length > 0) return kept
      return currentEduSystems.map((es: any) => es.code)
    })
  }, [activeK12Track, currentEduSystems])
  const filteredTeachers = useMemo(() => {
    let list = asDeptId ? teachers.filter(t => t.departmentId === asDeptId) : teachers
    if (teacherQuickSearch.trim()) {
      const q = teacherQuickSearch.trim().toLowerCase()
      list = list.filter(t =>
        (t.teacherName || "").toLowerCase().includes(q) ||
        (t.teacherCode || "").toLowerCase().includes(q)
      )
    }
    return list
  }, [teachers, asDeptId, teacherQuickSearch])
  const asSelPeriod = visiblePeriods.find(p => p.id === asPeriodId)

  // Tự động nhận diện Đợt khảo sát mới nhất của Kỳ
  const latestBatch = useMemo(() => {
    if (!asSelPeriod?.batches || asSelPeriod.batches.length === 0) return null
    const sorted = [...asSelPeriod.batches].sort((a: any, b: any) => {
      const dateA = a.startDate ? new Date(a.startDate).getTime() : 0
      const dateB = b.startDate ? new Date(b.startDate).getTime() : 0
      if (dateB !== dateA) return dateB - dateA
      const ca = a.createdAt ? new Date(a.createdAt).getTime() : 0
      const cb = b.createdAt ? new Date(b.createdAt).getTime() : 0
      if (cb !== ca) return cb - ca
      return (b.id || "").localeCompare(a.id || "")
    })
    return sorted[0] || null
  }, [asSelPeriod])

  // Mặc định hiển thị toàn kỳ (không tự động gán 1 đợt lẻ cụ thể trừ khi URL truyền batchId)
  useEffect(() => {
    if (asSessionId) return
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const qBatchId = params.get("batchId")
      if (qBatchId && asSelPeriod?.batches?.some((b: any) => b.id === qBatchId)) {
        setAsBatchId(qBatchId)
        setAsFilterBatchId(qBatchId)
        setShowCustomBatch(false)
        return
      }
    }
    setAsBatchId("")
    setAsFilterBatchId("all")
    setShowCustomBatch(false)
  }, [asPeriodId, asSessionId, asSelPeriod])

  // Chọn Phiên / Lịch ca thi (InputAssessmentSession)
  const handleSelectSession = useCallback((sessionId: string) => {
    if (!sessionId) {
      setAsSessionId("")
      setAsBatchId("")
      setAsFilterBatchId("all")
      return
    }
    const sess = sessions.find((s: any) => s.id === sessionId)
    if (!sess) return
    setAsSessionId(sessionId)

    // Xác định Kỳ khảo sát của phiên (ưu tiên periodId của phiên hoặc kỳ Khảo sát lẻ)
    let targetPeriodId = sess.periodId || ""
    if (!targetPeriodId) {
      const lePeriod = visiblePeriods.find((p: any) =>
        (p.name || "").toLowerCase().includes("khảo sát lẻ") || (p.name || "").toLowerCase().includes("lẻ")
      )
      targetPeriodId = lePeriod?.id || visiblePeriods[0]?.id || ""
    }
    if (targetPeriodId && targetPeriodId !== asPeriodId) {
      setAsPeriodId(targetPeriodId)
    }

    // Xác định Đợt khảo sát liên kết (nếu có)
    const targetPeriodObj = visiblePeriods.find((p: any) => p.id === targetPeriodId)
    let targetBatchId = sess.batchId || ""
    if (!targetBatchId && targetPeriodObj?.batches) {
      const matchedByName = targetPeriodObj.batches.find((b: any) => b.name === sess.name)
      if (matchedByName) targetBatchId = matchedByName.id
    }
    setAsBatchId(targetBatchId)
    setAsFilterBatchId(targetBatchId || "all")

    // Tự động nạp Ngày & Thời gian khảo sát từ Phiên / Lịch ca thi
    if (sess.sessionDate) {
      const dt = new Date(sess.sessionDate)
      if (!Number.isNaN(dt.getTime())) {
        setAsSurveyDate(dt.toISOString().slice(0, 10))
      }
    }
    if (sess.startTime) setAsSurveyStartTime(String(sess.startTime).slice(0, 5))
    if (sess.endTime) setAsSurveyEndTime(String(sess.endTime).slice(0, 5))
    if (sess.room) setAsSurveyTimeNote(`Phòng ${sess.room}`)

    // Tự động chọn Khối & Hệ của học sinh trong phiên
    const sessionStudents = (sess.studentSessions || []).map((ss: any) => ss.student).filter(Boolean)
    if (sessionStudents.length > 0) {
      const sGrades = Array.from(new Set(
        sessionStudents.map((st: any) => String(st.grade || "").replace(/\D/g, "") || String(st.grade || "")).filter(Boolean)
      )) as string[]
      if (sGrades.length > 0) setAsSelGrades(sGrades)

      const sSystems = new Set<string>()
      sessionStudents.forEach((st: any) => {
        const sys = String(st.surveySystem || st.surveyFormType || "").toUpperCase().trim()
        if (sys) {
          currentEduSystems.forEach((es: any) => {
            const code = String(es.code || "").toUpperCase()
            if (sys.includes(code) || code.includes(sys)) sSystems.add(es.code)
          })
        }
      })
      if (sSystems.size > 0) setAsSelSystems(Array.from(sSystems))
    }
  }, [sessions, visiblePeriods, asPeriodId, latestBatch, currentEduSystems])

  // Nhận diện tham số URL (?sessionId=...&periodId=...&batchId=...) khi chuyển từ trang Tạo đợt / Phiên ca thi sang
  useEffect(() => {
    if (initialUrlHandled || typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const qSessionId = params.get("sessionId")
    const qPeriodId = params.get("periodId")
    const qBatchId = params.get("batchId")

    if (qSessionId) {
      if (sessions.length > 0 && visiblePeriods.length > 0) {
        handleSelectSession(qSessionId)
        setInitialUrlHandled(true)
      }
      return
    }
    if (qPeriodId && visiblePeriods.length > 0) {
      setAsPeriodId(qPeriodId)
      if (qBatchId) {
        setAsBatchId(qBatchId)
        setAsFilterBatchId(qBatchId)
      }
      setInitialUrlHandled(true)
      return
    }
    if (sessions.length > 0 || visiblePeriods.length > 0) {
      setInitialUrlHandled(true)
    }
  }, [sessions, visiblePeriods, initialUrlHandled, handleSelectSession])

  const groupedAssignments = useMemo(() => {
    const groups: Record<string, any> = {}
    const completedBatchIds = new Set(
      periods.flatMap((p: any) => p.batches || []).filter((b: any) => b.status === "COMPLETED").map((b: any) => b.id)
    )
    const activeAssignments = assignments.filter(a => {
      if (a.batchId && (completedBatchIds.has(a.batchId) || a.batch?.status === "COMPLETED")) return false
      if (isTransferMode) return true
      const isIntl = isIntlSystemCode(a.educationSystem || "")
      return activeK12Track === "HE_I" ? isIntl : !isIntl
    })
    const targetAssignments = (!asFilterBatchId || asFilterBatchId === "all")
      ? activeAssignments
      : activeAssignments.filter(a => a.batchId === asFilterBatchId)
    targetAssignments.forEach(a => {
      const key = `${a.userId}_${a.batchId || "null"}`
      if (!groups[key]) {
        groups[key] = {
          ...a,
          ids: [a.id],
          subjects: a.subject ? [a.subject.name] : [],
          subjectIds: a.subjectId ? [a.subjectId] : [],
          grades: [a.grade],
          educationSystems: [a.educationSystem],
          surveyDate: a.surveyDate || "",
          surveyStartTime: a.surveyStartTime || "",
          surveyEndTime: a.surveyEndTime || "",
          surveyTimeNote: a.surveyTimeNote || ""
        }
      } else {
        groups[key].ids.push(a.id)
        if (a.subject && !groups[key].subjects.includes(a.subject.name)) groups[key].subjects.push(a.subject.name)
        if (a.subjectId && !groups[key].subjectIds.includes(a.subjectId)) groups[key].subjectIds.push(a.subjectId)
        if (!groups[key].grades.includes(a.grade)) groups[key].grades.push(a.grade)
        if (!groups[key].educationSystems.includes(a.educationSystem)) groups[key].educationSystems.push(a.educationSystem)
        if (!groups[key].surveyDate && a.surveyDate) groups[key].surveyDate = a.surveyDate
        if (!groups[key].surveyStartTime && a.surveyStartTime) groups[key].surveyStartTime = a.surveyStartTime
        if (!groups[key].surveyEndTime && a.surveyEndTime) groups[key].surveyEndTime = a.surveyEndTime
        if (!groups[key].surveyTimeNote && a.surveyTimeNote) groups[key].surveyTimeNote = a.surveyTimeNote
      }
    })
    const values = Object.values(groups)
    if (!assignTableSearch.trim()) return values
    const q = assignTableSearch.trim().toLowerCase()
    return values.filter((g: any) =>
      (g.user?.fullName || "").toLowerCase().includes(q) ||
      (g.subjects || []).some((s: string) => s.toLowerCase().includes(q)) ||
      (g.grades || []).some((gr: string) => String(gr).toLowerCase().includes(q))
    )
  }, [assignments, asFilterBatchId, assignTableSearch, activeK12Track, periods])

  // ─── Fetch Assignments ───
  const fetchAssignments = useCallback(async () => {
    if (!asPeriodId) return
    setAsLoading(true)
    try {
      const r = await fetch(`/api/input-assessment-assignments?periodId=${asPeriodId}`)
      if (r.ok) setAssignments(await r.json())
    } finally { setAsLoading(false) }
  }, [asPeriodId])

  useEffect(() => { fetchAssignments() }, [fetchAssignments])

  // ─── Actions ───
  const [autoSendEmailOnAssign, setAutoSendEmailOnAssign] = useState(false)
  const [emailConfirmState, setEmailConfirmState] = useState<{
    open: boolean
    mode: "SINGLE" | "BULK"
    targetAssignment?: any
  }>({ open: false, mode: "BULK" })

  const submitAssignment = async () => {
    if (!canCreate) return
    if (!asPeriodId || !asTeacherId || !asSelSubjects.length || !asSelGrades.length || !asSelSystems.length) {
      return notify("Vui lòng chọn đầy đủ Kỳ, GV, Môn, Khối và Hệ học", "err")
    }
    if (!asSurveyDate.trim() || !asSurveyStartTime.trim() || !asSurveyEndTime.trim()) {
      return notify("Vui lòng chọn bắt buộc Ngày khảo sát và Thời gian khảo sát (Từ giờ – Đến giờ) trước khi xác nhận phân công", "err")
    }
    if (asSurveyEndTime <= asSurveyStartTime) {
      return notify("Giờ kết thúc (Đến giờ) phải lớn hơn Giờ bắt đầu (Từ giờ)", "err")
    }
    setAsSubmitting(true)
    try {
      const payloads: any[] = []
      asSelSubjects.forEach(subjectId => {
        asSelGrades.forEach(grade => {
          asSelSystems.forEach(systemCode => {
            payloads.push({ teacherId: asTeacherId, subjectId, grade, educationSystem: systemCode })
          })
        })
      })
      const res = await fetch("/api/input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BULK_ASSIGN",
          periodId: asPeriodId,
          batchId: asBatchId || null,
          sessionId: asSessionId || null,
          surveyDate: asSurveyDate || null,
          surveyStartTime: asSurveyStartTime || null,
          surveyEndTime: asSurveyEndTime || null,
          surveyTimeNote: asSurveyTimeNote.trim() || null,
          assignments: payloads
        })
      })
      if (res.ok) {
        const resData = await res.json()
        const finalBatchId = resData.batchId || asBatchId || null
        const finalPeriodId = resData.periodId || asPeriodId
        if (resData.batchId && resData.batchId !== asBatchId) {
          setAsBatchId(resData.batchId)
          setAsFilterBatchId(resData.batchId)
        }
        fetchPeriods()
        fetchSessions()
        fetchAssignments()
        if (fetchFilterBatchStudents) fetchFilterBatchStudents()
        setAsSelSubjects([]); setAsSelGrades([]); setAsSelSystems([])

        // Tự động kích hoạt gửi email thông báo kèm danh sách học sinh ngay lập tức
        if (autoSendEmailOnAssign) {
          try {
            const notifyRes = await fetch("/api/input-assessment-assignments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ 
                action: "NOTIFY_SINGLE", 
                userId: asTeacherId, 
                periodId: finalPeriodId, 
                batchId: finalBatchId 
              })
            })
            if (notifyRes.ok) {
              const nData = await notifyRes.json()
              if (nData.success && nData.sentCount > 0) {
                notify("Đã lưu phân công và gửi email thông báo thành công cho Giáo viên!")
              } else {
                notify(`Đã lưu phân công (Email: ${nData.errors?.[0] || "Chưa gửi được mail"})`, "err")
              }
            } else {
              const errData = await notifyRes.json().catch(() => null)
              notify(`Đã lưu phân công (Chưa gửi được email: ${errData?.error || `HTTP ${notifyRes.status}`})`, "err")
            }
          } catch (e: any) {
            notify(`Đã lưu phân công (Lỗi gửi email: ${e?.message})`, "err")
          }
        } else {
          notify("Đã hoàn tất lưu phân công môn thi cho giáo viên!")
        }
      } else {
        const j = await res.json()
        notify(j.error || "Lỗi phân công", "err")
      }
    } finally { setAsSubmitting(false) }
  }

  const sendTeacherNotification = async (a: any) => {
    if (!canUpdate || !a.userId || !asPeriodId) return
    setAsNotifyingId(a.id)
    try {
      const res = await fetch("/api/input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "NOTIFY_SINGLE", userId: a.userId, periodId: asPeriodId, batchId: a.batchId || null })
      })
      if (res.ok) {
        const result = await res.json()
        if (result.success && result.sentCount > 0) { notify(`Đã gửi email thông báo cho GV ${a.user?.fullName || ""}!`) }
        else { notify(`Gửi email thất bại: ${result.errors?.[0] || "Không gửi được email"}`, "err") }
      } else {
        const errData = await res.json().catch(() => null)
        notify(`Lỗi khi gửi thông báo: ${errData?.error || `HTTP ${res.status}`}`, "err")
      }
    } catch { notify("Có lỗi xảy ra", "err") }
    finally { setAsNotifyingId(null) }
  }

  const sendAllNotifications = async (selectedGroupKeys?: string[]) => {
    if (!canUpdate || groupedAssignments.length === 0) return notify("Không có phân công nào để gửi thông báo", "err")
    const chosenGroups = Array.isArray(selectedGroupKeys) && selectedGroupKeys.length > 0
      ? groupedAssignments.filter((g: any) => selectedGroupKeys.includes(g.id))
      : groupedAssignments
    const selectedAssignmentIds = chosenGroups.flatMap((g: any) => Array.isArray(g.ids) ? g.ids : [])
    if (selectedAssignmentIds.length === 0) return notify("Vui lòng chọn ít nhất 1 giáo viên để gửi email", "err")

    setAsNotifyingAll(true)
    try {
      const res = await fetch("/api/input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NOTIFY_ALL",
          periodId: asPeriodId,
          batchId: asFilterBatchId || null,
          assignmentIds: selectedAssignmentIds,
          confirmAllBatches: true
        })
      })
      if (res.ok) {
        const result = await res.json()
        if (result.success) {
          notify(`Đã gửi thông báo thành công cho ${result.sentCount} lượt giáo viên!`)
          if (result.failedCount > 0) notify(`Gửi thất bại cho ${result.failedCount} lượt giáo viên`, "err")
        } else { notify("Gửi thông báo hàng loạt thất bại", "err") }
      } else {
        const errData = await res.json().catch(() => null)
        notify(`Lỗi kết nối: ${errData?.error || `HTTP ${res.status}`}`, "err")
      }
    } catch { notify("Có lỗi xảy ra", "err") }
    finally { setAsNotifyingAll(false) }
  }

  const openSingleEmailConfirm = (a: any) => {
    if (!canUpdate || !a?.userId || !asPeriodId) return
    setEmailConfirmState({ open: true, mode: "SINGLE", targetAssignment: a })
  }

  const openBulkEmailConfirm = () => {
    if (!canUpdate || groupedAssignments.length === 0) return notify("Không có phân công nào để gửi thông báo", "err")
    setEmailConfirmState({ open: true, mode: "BULK" })
  }

  const deleteAssignment = async (ids: string[]) => {
    if (!canDelete) return
    const res = await fetch(`/api/input-assessment-assignments?ids=${ids.join(",")}`, { method: "DELETE" })
    if (res.ok) { notify("Đã xóa phân công"); fetchAssignments() }
  }

  const openEditAssignment = (a: any) => {
    if (a.periodId) setAsPeriodId(a.periodId)
    if (a.batchId) setAsBatchId(a.batchId); else setAsBatchId("")
    if (a.user?.departmentId) setAsDeptId(a.user.departmentId); else setAsDeptId("")
    setAsTeacherId(a.userId)
    setAsSelSubjects(a.subjectIds || [])
    setAsSelGrades(a.grades || [])
    setAsSelSystems(a.educationSystems)
    setAsSurveyDate(a.surveyDate || "")
    setAsSurveyStartTime(a.surveyStartTime || "")
    setAsSurveyEndTime(a.surveyEndTime || "")
    setAsSurveyTimeNote(a.surveyTimeNote || "")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const [teacherAssignBatchMode, setTeacherAssignBatchMode] = useState<"current" | "all">("current")
  const [regulationConfig, setRegulationConfig] = useState<AdmissionRegulationConfig>(DEFAULT_ADMISSION_REGULATIONS)

  useEffect(() => {
    fetch("/api/assessment-configs?categoryType=QUY_CHE_TS")
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setRegulationConfig(parseAdmissionRegulationConfig(data))
        }
      })
      .catch(() => {})
  }, [])

  const getSystemBadgeStyle = (sys?: string) => {
    const s = (sys || "").toUpperCase()
    if (s.includes("HNS")) return "bg-amber-50 text-amber-700 border-amber-200"
    if (s.includes("HNG")) return "bg-teal-50 text-[#00736E] border-teal-200"
    if (s.includes("SB")) return "bg-emerald-50 text-emerald-700 border-emerald-200"
    if (s.includes("MNS") || s.includes("MNG")) return "bg-teal-50 text-teal-800 border-teal-200"
    return "bg-slate-100 text-slate-700 border-slate-200"
  }

  const loadAssignToForm = (assignList: any[]) => {
    const subjectIds = Array.from(new Set(assignList.map(a => a.subjectId).filter(Boolean)))
    const grades = Array.from(new Set(assignList.map(a => String(a.grade)).filter(Boolean)))
    const systems = Array.from(new Set(assignList.map(a => a.educationSystem).filter(Boolean)))
    
    if (subjectIds.length > 0) setAsSelSubjects(subjectIds)
    if (grades.length > 0) setAsSelGrades(grades)
    if (systems.length > 0) setAsSelSystems(systems)
    notify(`Đã nạp phạm vi phân công (${subjectIds.length} môn, ${grades.length} khối, ${systems.length} hệ) lên form!`)
  }

  const confirmDeleteAssigns = (ids: string[], label: string) => {
    if (!canDelete) return
    setConfirm({
      msg: `Bạn có chắc chắn muốn xóa ${label}? Thao tác này không thể hoàn tác.`,
      fn: async () => {
        await deleteAssignment(ids)
      }
    })
  }

  const totalStudentsInBatch = useMemo(() => {
    return Object.values(studentStats).reduce((acc, list) => acc + list.length, 0)
  }, [studentStats])

  const gradesWithStudents = useMemo(() => {
    return activeGrades.filter(g => (studentStats[g]?.length || 0) > 0)
  }, [activeGrades, studentStats])

  // Tự động đồng bộ Khối & Hệ theo học sinh thực tế của Đợt / Phiên khi chọn Đợt để tránh gán nhầm khối mặc định
  useEffect(() => {
    if (!asBatchId && !asSessionId) return
    if (gradesWithStudents.length === 0) return

    setAsSelGrades(prev => {
      const hasOverlap = prev.some(g => gradesWithStudents.includes(g))
      return hasOverlap ? prev : gradesWithStudents
    })

    const allBatchStudents = Object.values(studentStats).flat()
    if (allBatchStudents.length > 0 && currentEduSystems.length > 0) {
      const matchedSystems = new Set<string>()
      allBatchStudents.forEach((st: any) => {
        const sys = String(st.surveyFormType || st.surveySystem || "").toUpperCase().trim()
        if (sys) {
          currentEduSystems.forEach((es: any) => {
            const code = String(es.code || "").toUpperCase()
            if (sys === code || sys.includes(code) || code.includes(sys)) {
              matchedSystems.add(es.code)
            }
          })
        }
      })
      if (matchedSystems.size > 0) {
        const sysArr = Array.from(matchedSystems)
        setAsSelSystems(prev => {
          const hasSysOverlap = prev.some(s => sysArr.includes(s))
          return hasSysOverlap ? prev : sysArr
        })
      }
    }
  }, [asBatchId, asSessionId, gradesWithStudents, studentStats, currentEduSystems])

  // Đối chiếu Quy chế tuyển sinh: Học sinh nội bộ Chuyển hệ từ Hệ S sang Hệ I luôn áp dụng quy tắc CHUYEN_HE_S_I (EPT + ESL vấn đáp)
  const evaluateStudentRegulation = useCallback((st: any) => {
    if (isTransferMode) {
      return analyzeStudentAcademicAndRegulation(
        { ...st, surveyFormType: "CHUYEN_HE_S_I", surveySystem: "CHUYEN_HE_S_I" },
        regulationConfig
      )
    }
    return analyzeStudentAcademicAndRegulation(st, regulationConfig)
  }, [isTransferMode, regulationConfig])

  // Tự động nạp phạm vi Môn • Khối • Hệ dựa trên Kết quả học tập & Quy chế tuyển sinh của 1 hoặc nhiều học sinh
  const applyRegulationScopeForStudents = (targetStudents: any[], label: string) => {
    if (!targetStudents || targetStudents.length === 0) return
    const allRecSubjectNames = new Set<string>()
    const allGrades = new Set<string>()
    const allSystems = new Set<string>()

    targetStudents.forEach(st => {
      const insight = evaluateStudentRegulation(st)
      insight.recommendedSubjectNames.forEach(n => allRecSubjectNames.add(n))
      if (st.grade) allGrades.add(String(st.grade).replace(/\D/g, "") || String(st.grade))
      const sys = String(insight.resolvedSystemCode || st.surveyFormType || st.surveySystem || "").toUpperCase().trim()
      if (sys) {
        currentEduSystems.forEach((es: any) => {
          const code = String(es.code || "").toUpperCase()
          if (code.startsWith("MN")) return
          if (sys === code || sys.includes(code) || code.includes(sys)) {
            allSystems.add(es.code)
          }
        })
      }
    })

    const matchedSubIds = matchRecommendedSubjectIds(Array.from(allRecSubjectNames), initialSubjects)
    if (matchedSubIds.length > 0) setAsSelSubjects(matchedSubIds)
    if (allGrades.size > 0) setAsSelGrades(Array.from(allGrades))
    if (allSystems.size > 0) {
      setAsSelSystems(Array.from(allSystems))
    } else if (currentEduSystems.length > 0 && asSelSystems.length === 0) {
      const hns = currentEduSystems.find((es: any) => String(es.code).toUpperCase() === "HNS")
      setAsSelSystems([hns ? hns.code : currentEduSystems[0].code])
    }

    notify(`Đã nạp phạm vi theo Quy chế cho ${label}: ${matchedSubIds.length} môn khảo sát, ${allGrades.size} khối, ${allSystems.size || 1} hệ!`)
  }

  const totalCombinations = asSelSubjects.length * asSelGrades.length * asSelSystems.length

  // ─── RENDER ───
  return (
    <div className="space-y-5 font-sans max-w-[1440px] mx-auto pb-16">
      {toast && <Toast msg={toast.msg} type={toast.type} />}
      {confirm && <ConfirmDialog open={true} onClose={() => setConfirm(null)} onConfirm={confirm.fn} message={confirm.msg} />}

      {/* ─── TOP CONTEXT BAR: KỲ KHẢO SÁT, ĐỢT KHẢO SÁT & PHÂN BỔ HỌC SINH THEO KHỐI ─── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#003B3A]/5 via-[#00736E]/5 to-transparent border-b border-slate-200/70 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#00736E] text-white flex items-center justify-center shadow-2xs">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                  {mode === "transfer"
                    ? "Chọn Kỳ, Đợt & Ca khảo sát Chuyển hệ"
                    : "Chọn Kỳ, Đợt & Ca khảo sát Phổ thông K-12"}
                </h2>
                {asPeriodId && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00A19A]/15 text-[#005854] border border-[#00A19A]/25">
                    Tổng: {totalStudentsInBatch} học sinh
                  </span>
                )}
                {asSelSession && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                    <Clock className="w-3 h-3 text-amber-600" />
                    <span>Đang chọn ca: {asSelSession.name}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(() => {
              const curMk = getCurrentMonthYearKey()
              const periodBatches = asSelPeriod?.batches || []
              const monthKeys = sortMonthYearKeysDesc([
                curMk,
                ...periodBatches.map((b: any) => getBatchMonthYearKey(b)),
                ...visibleSessions.map((s: any) => getBatchMonthYearKey(s))
              ])
              return (
                <select
                  value={asMonthFilter}
                  onChange={e => {
                    setAsMonthFilter(e.target.value)
                    setAsBatchId("")
                    setAsSessionId("")
                  }}
                  aria-label="Lọc theo Tháng khảo sát"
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
            {asPeriodId && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch("/api/admin/entrance-progress", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "CONFIRM",
                        targetScope: asBatchId ? "BATCH" : "PERIOD",
                        periodId: asPeriodId,
                        batchId: asBatchId || null,
                        stageNumber: 3,
                        status: "COMPLETED",
                        note: "Giáo vụ xác nhận hoàn thành phân công và công bố nhiệm vụ khảo sát cho giáo viên",
                      }),
                    });
                    const data = await res.json();
                    if (res.ok && data.success) {
                      notify(data.message || "Đã xác nhận hoàn thành phân công (Bước 3) & công bố nhiệm vụ cho Giáo viên!");
                    } else {
                      notify(data.error || "Không thể xác nhận hoàn thành phân công", "err");
                    }
                  } catch (e: any) {
                    notify("Lỗi kết nối khi xác nhận phân công", "err");
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#00736E] to-[#00A19A] hover:opacity-95 rounded-xl shadow-xs transition-all cursor-pointer"
                title="Xác nhận hoàn thành phân công Bước 3 và công bố nhiệm vụ khảo sát cho giáo viên"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Xác nhận hoàn thành phân công (B3)</span>
              </button>
            )}
            <a
              href="/admin/dieu-hanh-khao-sat"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#003B3A] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-all"
            >
              <span>Tiến độ 7 bước</span>
            </a>
            <button
              onClick={() => { fetchPeriods(); fetchSessions(); }}
              disabled={pLoading || sLoading}
              title="Làm mới dữ liệu kỳ khảo sát & phiên ca thi"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005854] bg-teal-50/70 hover:bg-teal-100/80 border border-teal-200/70 rounded-xl transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00736E] ${(pLoading || sLoading) ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* BƯỚC 1: CHUẨN QUY TRÌNH CHẤT LƯỢNG SKY-LINE — CHỌN DANH SÁCH HỆ S / HỆ I (ẨN VỚI HS CHUYỂN HỆ) */}
          {!isTransferMode ? (
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 border-l-4 border-[#003B3A] pl-2.5">
                  <span className="text-xs font-bold text-[#003B3A]">
                    Bước 1. Chọn Danh sách Khảo sát (Chuẩn quy trình chất lượng Sky-Line)
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-500">
                  Chọn Hệ danh sách trước, sau đó chọn Kỳ khảo sát → Đợt khảo sát → Phiên / Lịch ca thi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveK12Track("HE_S")}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    activeK12Track === "HE_S"
                      ? "bg-[#003B3A] text-white border-[#003B3A] shadow-xs"
                      : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A] hover:bg-[#F0FDFA]/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      activeK12Track === "HE_S" ? "bg-white/15 text-[#5EEAD4]" : "bg-[#F0FDFA] text-[#00736E]"
                    }`}>
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate">
                        2. Danh sách Khảo sát Hệ S
                      </div>
                      <div className={`text-[11px] truncate ${activeK12Track === "HE_S" ? "text-teal-100" : "text-slate-500"}`}>
                        Hệ Hội nhập S (HNS) · Độc lập quy chế &amp; môn khảo sát
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                    activeK12Track === "HE_S"
                      ? "bg-[#00A19A] text-white"
                      : "bg-[#F0FDFA] text-[#005854] border border-teal-200"
                  }`}>
                    {trackStudentCounts.heS} HS
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveK12Track("HE_I")}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    activeK12Track === "HE_I"
                      ? "bg-[#003B3A] text-white border-[#003B3A] shadow-xs"
                      : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A] hover:bg-[#F0FDFA]/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      activeK12Track === "HE_I" ? "bg-white/15 text-[#5EEAD4]" : "bg-sky-50 text-sky-700"
                    }`}>
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate">
                        3. Danh sách Khảo sát Hệ I
                      </div>
                      <div className={`text-[11px] truncate ${activeK12Track === "HE_I" ? "text-teal-100" : "text-slate-500"}`}>
                        Hệ Song bằng / Hội nhập Quốc tế (HNG · SB)
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                    activeK12Track === "HE_I"
                      ? "bg-[#00A19A] text-white"
                      : "bg-sky-50 text-sky-800 border border-sky-200"
                  }`}>
                    {trackStudentCounts.heI} HS
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 border-l-4 border-l-amber-600 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-[#003B3A]">
                  Quy chế Tuyển sinh Học sinh nội bộ Chuyển hệ từ Hệ S sang Hệ I
                </div>
                <div className="text-[11px] text-slate-600">
                  Học sinh nội bộ chuyển hệ từ Hệ S sang Hệ I được tự động đối chiếu và nạp danh sách môn khảo sát bắt buộc gồm <strong>EPT</strong> và <strong>ESL (vấn đáp)</strong>.
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-amber-800 border border-amber-200 shrink-0">
                Khảo sát: EPT &amp; ESL (vấn đáp)
              </span>
            </div>
          )}

          {/* BƯỚC 2: CHỌN KỲ KHẢO SÁT ÁP DỤNG → ĐỢT KHẢO SÁT TRONG KỲ → PHIÊN / LỊCH CA THI */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-l-4 border-[#00736E] pl-2.5">
              <span className="text-xs font-bold text-[#003B3A]">
                {isTransferMode
                  ? "Chọn Kỳ khảo sát Chuyển hệ · Đợt khảo sát trong kỳ · Phiên / Lịch ca thi"
                  : "Bước 2. Chọn Kỳ khảo sát áp dụng · Đợt khảo sát trong kỳ · Phiên / Lịch ca thi"}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#F0FDFA] text-[#005854] border border-teal-200">
                {isTransferMode
                  ? "Quy chế Hệ I (HNG • SB • HNC)"
                  : activeK12Track === "HE_I"
                  ? "Đang lọc: Hệ I (HNG • SB)"
                  : "Đang lọc: Hệ S (HNS)"}
              </span>
            </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Chọn Kỳ khảo sát */}
            <div className="lg:col-span-4">
              <Field label="Kỳ khảo sát áp dụng" required>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <select
                    value={asPeriodId}
                    onChange={e => {
                      setAsSessionId("")
                      setAsPeriodId(e.target.value)
                    }}
                    className={inp + " pl-10"}
                  >
                    <option value="">-- Chọn Kỳ khảo sát --</option>
                    {visiblePeriods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </Field>
            </div>

            {/* Đợt khảo sát trong kỳ (mặc định để trống, người dùng chủ động chọn đợt hoặc chọn Toàn kỳ) */}
            <div className="lg:col-span-4">
              <Field label={`Đợt khảo sát trong kỳ${asSelPeriod?.batches?.length ? ` (${asSelPeriod.batches.length} đợt)` : ""}`}>
                {!asPeriodId ? (
                  <div className="h-[42px] px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 flex items-center text-xs text-slate-400">
                    -- Chọn đợt khảo sát --
                  </div>
                ) : (
                  <div className="relative flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                        <Layers className="w-4 h-4" />
                      </div>
                      <select
                        value={asSelSession ? "" : asBatchId}
                        onChange={e => {
                          setAsSessionId("")
                          setAsBatchId(e.target.value)
                          setAsFilterBatchId(e.target.value || "all")
                        }}
                        className={inp + " pl-10 " + (asBatchId && !asSelSession ? "border-[#00736E] bg-teal-50/40 font-semibold text-[#003B3A]" : "")}
                      >
                        <option value="">
                          {asSelSession
                            ? `Đang lọc theo Phiên: ${asSelSession.name}`
                            : "-- Chọn đợt khảo sát --"}
                        </option>
                        {[...(asSelPeriod?.batches || [])]
                          .filter((b: any) => !asMonthFilter || asMonthFilter === "all" || getBatchMonthYearKey(b) === asMonthFilter || b.id === asBatchId)
                          .sort((a: any, b: any) => (Number(b.batchNumber) || 0) - (Number(a.batchNumber) || 0))
                          .map((b: any) => {
                            const bTrackCount = Array.isArray(b.students)
                              ? (isTransferMode ? b.students.length : b.students.filter((st: any) => getStudentK12Track(st) === activeK12Track).length)
                              : (b._count?.students ?? 0)
                            return (
                              <option key={b.id} value={b.id}>
                                [{bTrackCount} HS] {b.name}
                              </option>
                            )
                          })}
                      </select>
                    </div>
                    {asBatchId && !asSelSession && (
                      <button
                        type="button"
                        onClick={() => {
                          setAsBatchId("")
                          setAsFilterBatchId("all")
                        }}
                        title="Xóa chọn đợt khảo sát"
                        className="h-[42px] px-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </Field>
            </div>

            {/* Phiên / Lịch ca thi (InputAssessmentSession) */}
            <div className="lg:col-span-4">
              <Field label={`Phiên / Lịch ca thi (${visibleSessions.length} ca)`}>
                <div className="relative flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                      <Clock className="w-4 h-4" />
                    </div>
                    <select
                      value={asSessionId}
                      onChange={e => handleSelectSession(e.target.value)}
                      className={inp + " pl-10 " + (asSessionId ? "border-[#00736E] bg-teal-50/40 font-bold text-[#003B3A]" : "")}
                    >
                      <option value="">-- Chọn theo Phiên / Lịch ca thi ({visibleSessions.length}) --</option>
                      {visibleSessions.map((s: any) => {
                        const stCount = (s.studentSessions || [])
                          .map((ss: any) => ss.student)
                          .filter((st: any) => st && (isTransferMode || getStudentK12Track(st) === activeK12Track)).length
                        const dStr = s.sessionDate ? new Date(s.sessionDate).toLocaleDateString("vi-VN") : ""
                        const cCode = s.campus?.campusCode || s.campus?.campusName || ""
                        return (
                          <option key={s.id} value={s.id}>
                            {cCode ? `[${cCode}] ` : ""}{s.name}{dStr ? ` (${dStr})` : ""} — {stCount} HS
                          </option>
                        )
                      })}
                    </select>
                  </div>
                  {asSessionId && (
                    <button
                      type="button"
                      onClick={() => handleSelectSession("")}
                      title="Bỏ lọc Phiên ca thi, quay về chọn theo Đợt"
                      className="h-[42px] px-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </Field>
            </div>
          </div>
          </div>

          {/* Thanh chọn nhanh Phiên / Lịch ca thi đang mở (mặc định chỉ hiện phiên có HS) */}
          {visibleSessions.length > 0 && (() => {
            const sessionsWithCounts = visibleSessions.map((s: any) => ({
              s,
              stCount: (s.studentSessions || [])
                .map((ss: any) => ss.student)
                .filter((st: any) => st && (isTransferMode || getStudentK12Track(st) === activeK12Track)).length,
            }))
            const nonEmptySessions = sessionsWithCounts.filter((x) => x.stCount > 0 || asSessionId === x.s.id)
            const emptyCount = sessionsWithCounts.length - nonEmptySessions.length
            const displayedSessions = showEmptySessions || nonEmptySessions.length === 0 ? sessionsWithCounts : nonEmptySessions
            return (
            <div className="p-3 bg-gradient-to-r from-teal-50/60 via-slate-50/80 to-white rounded-xl border border-teal-200/70 space-y-2 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                  <Clock className="w-3.5 h-3.5 text-[#00736E]" />
                  <span>
                    Chọn nhanh Ca khảo sát ({nonEmptySessions.length} ca có HS · {isTransferMode ? "Chuyển hệ" : activeK12Track === "HE_I" ? "Hệ I" : "Hệ S"}):
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {emptyCount > 0 && nonEmptySessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowEmptySessions((prev) => !prev)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-[#00736E] cursor-pointer"
                    >
                      {showEmptySessions ? "Ẩn ca trống (0 HS)" : `Hiện thêm ${emptyCount} ca trống`}
                    </button>
                  )}
                  {asSessionId && (
                    <button
                      type="button"
                      onClick={() => handleSelectSession("")}
                      className="text-[11px] font-bold text-slate-500 hover:text-rose-600 underline cursor-pointer"
                    >
                      Bỏ chọn ca
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {displayedSessions.map(({ s, stCount }) => {
                  const isSel = asSessionId === s.id
                  const dStr = s.sessionDate ? new Date(s.sessionDate).toLocaleDateString("vi-VN") : ""
                  const cCode = s.campus?.campusCode || s.campus?.campusName || ""
                  const exCount = (s.examiners?.length || 0) + (s.batch?.InputAssessmentTeacherAssignment?.length ? 1 : 0)
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSession(isSel ? "" : s.id)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer border text-left ${
                        isSel
                          ? "bg-[#003B3A] border-[#003B3A] text-white font-bold shadow-xs"
                          : stCount > 0
                          ? "bg-white border-teal-300/90 text-slate-800 hover:border-[#00736E] hover:bg-teal-50/50 font-semibold shadow-2xs"
                          : "bg-white/80 border-slate-200 text-slate-600 hover:border-teal-200 hover:bg-white"
                      }`}
                    >
                      {cCode && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                          isSel ? "bg-teal-500/30 text-teal-200" : "bg-teal-50 text-[#00736E]"
                        }`}>
                          {cCode}
                        </span>
                      )}
                      <span className="truncate max-w-[230px]">{s.name}</span>
                      {dStr && (
                        <span className={`text-[10px] ${isSel ? "text-slate-300" : "text-slate-400"}`}>
                          ({dStr})
                        </span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        isSel
                          ? "bg-white/20 text-white"
                          : stCount > 0
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-500"
                      }`}>
                        {stCount} HS
                      </span>
                      {exCount === 0 && stCount > 0 && (
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          isSel ? "bg-amber-400/30 text-amber-200" : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}>
                          Chưa PC
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
            )
          })()}

          {/* Bảng hợp nhất: Hồ sơ Kết quả Học tập & Quy chế Tuyển sinh — Tất cả HS để chọn Phân công */}
          {asPeriodId && (() => {
            const sortedGradeEntries = Object.entries(studentStats).sort(
              ([a], [b]) => (parseInt(a, 10) || 99) - (parseInt(b, 10) || 99)
            )
            const allScopeStudents = sortedGradeEntries.flatMap(([grade, list]) =>
              list.map((st: any) => ({ ...st, _displayGrade: grade }))
            )
            const displayedStudents =
              rosterGradeFilter === "all"
                ? allScopeStudents
                : allScopeStudents.filter(st => String(st._displayGrade) === rosterGradeFilter)

            const visibleIds = displayedStudents.map((st: any) => st.id).filter(Boolean)
            const allVisibleChecked =
              visibleIds.length > 0 && visibleIds.every((id: string) => selectedRosterStudentIds.includes(id))
            const selectedStudentsList = allScopeStudents.filter((st: any) =>
              selectedRosterStudentIds.includes(st.id)
            )

            return (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden tabular-nums">
                {/* Header hợp nhất gọn gàng */}
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="border-l-4 border-[#003B3A] pl-2.5 flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                        Danh sách học sinh đủ điều kiện phân công
                      </h3>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0FDFA] text-[#005854] border border-teal-200">
                        {allScopeStudents.length} HS
                      </span>
                    </div>
                    {statsLoading && <Loader2 className="w-3.5 h-3.5 text-[#00736E] animate-spin" />}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedStudentsList.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            applyRegulationScopeForStudents(
                              selectedStudentsList,
                              `${selectedStudentsList.length} HS đã chọn`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#005854] text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5 text-[#5EEAD4]" />
                          <span>Nạp phạm vi phân công ({selectedStudentsList.length} HS)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedRosterStudentIds([])}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-[#E2E8F0] text-xs font-medium transition-colors cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      </>
                    ) : allScopeStudents.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          applyRegulationScopeForStudents(
                            displayedStudents,
                            rosterGradeFilter === "all"
                              ? `tất cả ${displayedStudents.length} HS`
                              : `Khối ${rosterGradeFilter} (${displayedStudents.length} HS)`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#005854] text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                        title="Tự động nạp danh sách Môn khảo sát, Khối và Hệ theo Quy chế xuống Khung Phạm vi Phân công"
                      >
                        <Zap className="w-3.5 h-3.5 text-[#5EEAD4]" />
                        <span>
                          Nạp phạm vi {rosterGradeFilter === "all" ? `tất cả (${displayedStudents.length} HS)` : `Khối ${rosterGradeFilter} (${displayedStudents.length} HS)`}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const res = exportEligibleStudentsRegulationExcel({
                          students: displayedStudents,
                          customConfig: regulationConfig,
                          campuses,
                          periods
                        })
                        if (res.isSample) {
                          notify(`Chưa có HS thuộc diện miễn môn văn hóa. Đã tải File Mẫu chuẩn (${res.fileName})!`)
                        } else {
                          notify(`Đã xuất ${res.exportedCount} HS đủ ĐK Quy chế (${res.fileName})!`)
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F0FDFA] text-[#005854] border border-[#E2E8F0] text-[11px] font-semibold transition-colors cursor-pointer"
                      title="Xuất danh sách Học sinh đủ điều kiện miễn môn văn hóa theo Quy chế ra Excel"
                    >
                      <Download className="w-3 h-3 text-[#00736E]" />
                      <span>Xuất DS Đủ ĐK</span>
                    </button>
                  </div>
                </div>

                {/* Thanh lọc nhanh theo Khối (1 dòng gọn, không tạo nhiều bảng tách rời) */}
                {sortedGradeEntries.length > 0 && (
                  <div className="px-4 py-2 bg-white border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">Lọc nhanh theo khối:</span>
                      <button
                        type="button"
                        onClick={() => setRosterGradeFilter("all")}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border ${
                          rosterGradeFilter === "all"
                            ? "bg-[#003B3A] text-white border-[#003B3A]"
                            : "bg-[#F8FAFC] text-slate-600 border-[#E2E8F0] hover:border-slate-300"
                        }`}
                      >
                        <span>Tất cả</span>
                        <span className={`px-1 rounded text-[10px] ${rosterGradeFilter === "all" ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-600"}`}>
                          {allScopeStudents.length}
                        </span>
                      </button>
                      {sortedGradeEntries.map(([grade, list]) => {
                        const isActive = rosterGradeFilter === String(grade)
                        return (
                          <button
                            key={grade}
                            type="button"
                            onClick={() => setRosterGradeFilter(isActive ? "all" : String(grade))}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border ${
                              isActive
                                ? "bg-[#00736E] text-white border-[#00736E]"
                                : "bg-white text-slate-700 border-[#E2E8F0] hover:bg-[#F0FDFA] hover:border-teal-200 hover:text-[#005854]"
                            }`}
                          >
                            <span>Khối {grade}</span>
                            <span className={`px-1 rounded text-[10px] ${isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}>
                              {list.length}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Tích chọn 1 hoặc nhiều HS để nạp nhanh phạm vi phân công cho GV
                    </span>
                  </div>
                )}

                {/* Bảng duy nhất hiển thị toàn bộ HS */}
                {displayedStudents.length === 0 ? (
                  <div className="text-xs text-slate-400 font-normal text-center py-8">
                    {statsLoading
                      ? "Đang tải danh sách học sinh..."
                      : isTransferMode
                      ? "Chưa có học sinh Chuyển hệ trong phạm vi đã chọn"
                      : `Chưa có học sinh ${activeK12Track === "HE_I" ? "Hệ I" : "Hệ S"} trong phạm vi đã chọn`}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[380px] overflow-y-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse text-xs tabular-nums">
                      <thead className="bg-[#003B3A] sticky top-0 z-10 border-b border-[#003B3A] text-white">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="px-3 py-2.5 w-10 text-center text-white">
                            <input
                              type="checkbox"
                              checked={allVisibleChecked}
                              onChange={e => {
                                if (e.target.checked) {
                                  setSelectedRosterStudentIds(prev => Array.from(new Set([...prev, ...visibleIds])))
                                } else {
                                  const removeSet = new Set(visibleIds)
                                  setSelectedRosterStudentIds(prev => prev.filter(id => !removeSet.has(id)))
                                }
                              }}
                              className="w-3.5 h-3.5 rounded accent-[#00A19A] cursor-pointer"
                              title="Chọn tất cả học sinh đang hiển thị"
                            />
                          </th>
                          <th className="px-3 py-2.5 min-w-[185px] text-white font-semibold">Học sinh</th>
                          <th className="px-3 py-2.5 min-w-[125px] text-teal-100 font-semibold">Khối &amp; Nguyện vọng</th>
                          <th className="px-3 py-2.5 min-w-[215px] text-teal-100 font-semibold">Học bạ &amp; Điểm đầu vào</th>
                          <th className="px-3 py-2.5 min-w-[270px] text-[#5EEAD4] font-semibold">Môn cần khảo sát (Quy chế)</th>
                          <th className="px-3 py-2.5 text-right w-32 text-white font-semibold">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white">
                        {displayedStudents.map((st: any, sIdx: number) => {
                          const insight = evaluateStudentRegulation(st)
                          const sysCode = isTransferMode || insight.resolvedSystemCode === "CHUYEN_HE_S_I"
                            ? "Chuyển hệ S→I"
                            : (insight.resolvedSystemCode || st.surveyFormType || st.surveySystem || "HNS")
                          const isChecked = selectedRosterStudentIds.includes(st.id)
                          const campusObj = campuses.find((c: any) =>
                            c.id === st.registeredCampus ||
                            c.campusCode === st.registeredCampus ||
                            c.campusName === st.registeredCampus ||
                            c.id === st.admissionCampus ||
                            c.campusCode === st.admissionCampus ||
                            c.campusName === st.admissionCampus
                          )
                          const campusDisplay = campusObj
                            ? (campusObj.campusCode || campusObj.campusName)
                            : (st.admissionCampus && !/^cm[a-z0-9]{15,}$/i.test(st.admissionCampus)
                              ? st.admissionCampus
                              : (st.registeredCampus && !/^cm[a-z0-9]{15,}$/i.test(st.registeredCampus) ? st.registeredCampus : ""))

                          return (
                            <tr
                              key={st.id || sIdx}
                              onClick={() => {
                                if (!st.id) return
                                setSelectedRosterStudentIds(prev =>
                                  prev.includes(st.id) ? prev.filter(id => id !== st.id) : [...prev, st.id]
                                )
                              }}
                              className={`transition-colors align-middle cursor-pointer ${
                                isChecked ? "bg-[#F0FDFA]/80 hover:bg-[#F0FDFA]" : "hover:bg-[#F8FAFC]"
                              }`}
                            >
                              <td className="px-3 py-2.5 text-center" onClick={e => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={e => {
                                    if (!st.id) return
                                    setSelectedRosterStudentIds(prev =>
                                      e.target.checked ? [...prev, st.id] : prev.filter(id => id !== st.id)
                                    )
                                  }}
                                  className="w-3.5 h-3.5 rounded accent-[#00A19A] cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-900">{st.fullName}</div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[#00736E] font-mono text-[10px] font-semibold bg-[#F0FDFA] px-1.5 py-0.2 rounded border border-teal-200/70">
                                    {st.studentCode}
                                  </span>
                                  {campusDisplay && (
                                    <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200/70">
                                      {campusDisplay}
                                    </span>
                                  )}
                                  {st.oldSchoolName && (
                                    <span className="text-[10px] text-slate-400 truncate max-w-[130px]" title={st.oldSchoolName}>
                                      · {st.oldSchoolName}
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#003B3A] text-white">
                                    K{st._displayGrade}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${getSystemBadgeStyle(sysCode)}`}>
                                    {sysCode}
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-slate-500 mt-1">
                                  {insight.intakeTimingLabel}
                                </div>
                              </td>

                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                    insight.hasRecordData
                                      ? "bg-[#F0FDFA] text-[#005854] border-teal-200"
                                      : "bg-slate-50 text-slate-500 border-slate-200"
                                  }`}>
                                    {insight.academicRating || "Chưa nhập KQHT"}
                                  </span>
                                  {insight.scores.length > 0 ? (
                                    insight.scores.slice(0, 3).map((sc, idx) => (
                                      <span
                                        key={idx}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10.5px] text-slate-700"
                                      >
                                        <span className="text-slate-500">{sc.name}:</span>
                                        <strong className="font-bold text-[#003B3A]">{sc.score}</strong>
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-[10.5px] text-slate-400">Chưa có điểm</span>
                                  )}
                                </div>
                              </td>

                              <td className="px-3 py-2.5" title={insight.regulationReason}>
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${insight.regulationBadgeColor}`}>
                                    <ShieldCheck className="w-3 h-3 shrink-0" />
                                    {insight.regulationBadgeLabel}
                                  </span>
                                  {insight.recommendedSubjectNames.map((subName, idx) => {
                                    const isOrient = insight.orientationSubjectNames?.includes(subName)
                                    return (
                                      <span
                                        key={idx}
                                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                          isOrient
                                            ? "bg-teal-50/70 text-[#00736E] border-teal-200"
                                            : "bg-[#00736E]/10 text-[#005854] border-[#00736E]/25"
                                        }`}
                                      >
                                        {subName}
                                        {isOrient ? " (ĐH)" : ""}
                                      </span>
                                    )
                                  })}
                                  {insight.exemptedSubjectNames.map((exName, idx) => (
                                    <span
                                      key={idx}
                                      className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 line-through border border-slate-200 text-[10px]"
                                    >
                                      Miễn: {exName}
                                    </span>
                                  ))}
                                </div>
                              </td>

                              <td className="px-3 py-2.5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => applyRegulationScopeForStudents([st], `HS ${st.fullName}`)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#003B3A] text-[#005854] hover:text-white border border-teal-200 text-[11px] font-semibold transition-colors cursor-pointer"
                                  title="Nạp môn cần khảo sát, khối và hệ của học sinh này xuống Khung Phạm vi Phân công"
                                >
                                  <Zap className="w-3 h-3 shrink-0" />
                                  <span>Chọn phân công</span>
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      </div>

      {/* ─── MAIN 2-COLUMN WORKSPACE: BƯỚC 1 (GIÁO VIÊN) & BƯỚC 2 (PHẠM VI + XÁC NHẬN) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column (5/12): Bước 1 - Chọn Giáo viên & Phân công hiện tại */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B3A] to-[#005854] px-5 py-3.5 flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-[#00A19A] text-white flex items-center justify-center text-xs font-black shadow-2xs">1</span>
              <div>
                <h2 className="font-bold text-white text-sm">Người phụ trách & Hồ sơ GV</h2>
              </div>
            </div>
            <span className="text-[11px] text-teal-100/90 font-medium">
              {filteredTeachers.length} giáo viên
            </span>
          </div>

          <div className="p-5 space-y-4 flex-1 flex flex-col">
            {/* Bộ lọc Tổ chuyên môn & Chọn Giáo viên */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Lọc Tổ chuyên môn">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                    <Users className="w-4 h-4" />
                  </div>
                  <select
                    value={asDeptId}
                    onChange={e => {
                      setAsDeptId(e.target.value)
                      setTeacherQuickSearch("")
                    }}
                    className={inp + " pl-10"}
                  >
                    <option value="">Tất cả Tổ chuyên môn</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </Field>

              <Field label="Giáo viên phụ trách" required>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#00736E]">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <select value={asTeacherId} onChange={e => setAsTeacherId(e.target.value)} className={inp + " pl-10"}>
                    <option value="">-- Chọn Giáo viên --</option>
                    {filteredTeachers.map(t => <option key={t.userId} value={t.userId}>{t.teacherName}</option>)}
                  </select>
                </div>
              </Field>
            </div>

            {/* Ô tìm nhanh & Danh sách chip chọn nhanh Giáo viên trong Tổ */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teacherQuickSearch}
                  onChange={e => setTeacherQuickSearch(e.target.value)}
                  placeholder="Gõ tên hoặc mã GV để lọc nhanh..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200/80 text-xs text-slate-700 outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/15 transition-all"
                />
                {teacherQuickSearch && (
                  <button
                    type="button"
                    onClick={() => setTeacherQuickSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {(asDeptId || teacherQuickSearch.trim()) && filteredTeachers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 bg-slate-50/80 rounded-xl border border-slate-200/60 custom-scrollbar">
                  {filteredTeachers.map(t => {
                    const isSelected = asTeacherId === t.userId
                    return (
                      <button
                        key={t.userId}
                        type="button"
                        onClick={() => setAsTeacherId(t.userId)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-[#00736E] border-[#00736E] text-white font-bold shadow-2xs"
                            : "bg-white border-slate-200/80 text-slate-700 hover:border-teal-300 hover:bg-teal-50/40 font-medium"
                        }`}
                      >
                        <span>{t.teacherName}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Thông tin ngắn gọn GV đang chọn (không hiển thị lược sử phân công cũ gây rối) */}
            {!asTeacherId ? (
              <div className="flex-1 flex flex-col items-center justify-center p-5 bg-slate-50/60 border border-dashed border-slate-200 rounded-xl text-center">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-100 text-[#00736E] flex items-center justify-center mb-2">
                  <UserCheck className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">Chưa chọn Giáo viên phụ trách</p>
                <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                  Chọn Tổ chuyên môn và Giáo viên ở trên để gán phạm vi khảo sát ở khung bên phải.
                </p>
              </div>
            ) : (() => {
              const currentTeacher = teachers.find(t => t.userId === asTeacherId)
              return (
                <div className="p-4 bg-[#F0FDFA]/60 border border-[#CCFBF1] rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#003B3A] text-white flex items-center justify-center text-xs font-bold shadow-2xs shrink-0">
                      {getInitials(currentTeacher?.teacherName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#003B3A] truncate">
                        {currentTeacher?.teacherName || "Giáo viên"}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {[
                          currentTeacher?.departmentRel?.name,
                          currentTeacher?.campus?.campusCode || currentTeacher?.campus?.campusName,
                          currentTeacher?.email || currentTeacher?.user?.email,
                        ].filter(Boolean).join(" · ") || "Sẵn sàng nhận phân công khảo sát"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAsTeacherId("")}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 bg-white border border-slate-200 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer shrink-0"
                    title="Bỏ chọn giáo viên"
                  >
                    Đổi GV
                  </button>
                </div>
              )
            })()}
          </div>
        </div>

        {/* Right Column (7/12): Bước 2 - Phạm vi Phân công & Xác nhận */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#005854] to-[#00736E] px-5 py-3.5 flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-white text-[#003B3A] flex items-center justify-center text-xs font-black shadow-2xs">2</span>
              <h2 className="font-bold text-white text-sm">Phạm vi Phân công & Xác nhận</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-xs text-white font-semibold">
                {asSelSubjects.length} môn • {asSelGrades.length} khối • {asSelSystems.length} hệ
              </span>
              {(asSelSubjects.length > 0 || asSelGrades.length > 0 || asSelSystems.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setAsSelSubjects([])
                    setAsSelGrades([])
                    setAsSelSystems([])
                  }}
                  title="Đặt lại lựa chọn phạm vi"
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/25 text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="p-5 space-y-5 flex-1 flex flex-col justify-between">
            <div className="space-y-5">
              {/* 1. Môn khảo sát */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#003B3A] flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#00736E]" />
                    <span>Môn khảo sát</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setAsSelSubjects(asSelSubjects.length === initialSubjects.length ? [] : initialSubjects.map(s => s.id))}
                    className="text-xs font-bold text-[#00736E] hover:text-[#003B3A] hover:underline cursor-pointer"
                  >
                    {asSelSubjects.length === initialSubjects.length ? "Bỏ chọn tất cả" : "Chọn tất cả môn"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {initialSubjects.map(sub => {
                    const isSel = asSelSubjects.includes(sub.id)
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setAsSelSubjects(p => p.includes(sub.id) ? p.filter(x => x !== sub.id) : [...p, sub.id])}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs transition-all cursor-pointer border ${
                          isSel
                            ? "bg-[#00736E] border-[#00736E] text-white font-bold shadow-xs"
                            : "bg-white border-slate-200/90 text-slate-700 hover:border-teal-300 hover:bg-teal-50/40 font-medium"
                        }`}
                      >
                        {isSel && <Check className="w-3.5 h-3.5 text-teal-200 shrink-0" />}
                        <span>{sub.name}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 2. Khối đăng ký & Hệ học */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-1">
                {/* Grades (7/12) */}
                <div className="sm:col-span-7 p-4 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#003B3A] flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#00736E]" />
                      <span>Khối lớp</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-2.5">
                      {gradesWithStudents.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAsSelGrades(gradesWithStudents)}
                          className="text-[11px] font-bold text-[#00A19A] hover:text-[#005854] hover:underline cursor-pointer"
                        >
                          Khối có HS ({gradesWithStudents.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAsSelGrades(asSelGrades.length === activeGrades.length ? [] : activeGrades)}
                        className="text-xs font-bold text-[#00736E] hover:underline cursor-pointer"
                      >
                        {asSelGrades.length === activeGrades.length ? "Bỏ chọn" : "Chọn hết"}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {activeGrades.map(g => {
                      const isSel = asSelGrades.includes(g)
                      const count = studentStats[g]?.length || 0
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setAsSelGrades(p => p.includes(g) ? p.filter(x => x !== g) : [...p, g])}
                          className={`relative py-2 px-1.5 rounded-xl text-xs transition-all cursor-pointer border flex flex-col items-center justify-center gap-0.5 ${
                            isSel
                              ? "bg-[#00736E] border-[#00736E] text-white font-bold shadow-xs"
                              : count > 0
                              ? "bg-white border-teal-200/90 text-slate-800 hover:border-[#00736E] font-semibold"
                              : "bg-white/70 border-slate-200/70 text-slate-400 hover:border-slate-300 font-normal"
                          }`}
                        >
                          <span>Khối {g}</span>
                          {asPeriodId && (
                            <span className={`text-[10px] leading-none font-semibold ${
                              isSel ? "text-teal-100" : count > 0 ? "text-[#00736E]" : "text-slate-300"
                            }`}>
                              {count} HS
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Systems (5/12) */}
                <div className="sm:col-span-5 p-4 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wider text-[#003B3A] flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-[#00736E]" />
                        <span>Hệ đào tạo</span>
                        <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setAsSelSystems(asSelSystems.length === currentEduSystems.length ? [] : currentEduSystems.map((es: any) => es.code))}
                        className="text-xs font-bold text-[#00736E] hover:underline cursor-pointer"
                      >
                        {asSelSystems.length === currentEduSystems.length ? "Bỏ chọn" : "Chọn hết"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {currentEduSystems.map((es: any) => {
                        const isSel = asSelSystems.includes(es.code)
                        return (
                          <button
                            key={es.code}
                            type="button"
                            onClick={() => setAsSelSystems(p => p.includes(es.code) ? p.filter(x => x !== es.code) : [...p, es.code])}
                            className={`py-2.5 px-3 rounded-xl text-xs transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                              isSel
                                ? "bg-[#003B3A] border-[#003B3A] text-white font-bold shadow-xs"
                                : "bg-white border-slate-200/90 text-slate-700 hover:border-teal-300 hover:bg-teal-50/40 font-semibold"
                            }`}
                          >
                            {isSel && <Check className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />}
                            <span>{es.code}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Tóm tắt nhanh tổ hợp */}
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Tổ hợp tạo mới:</span>
                    <strong className="text-[#005854] font-bold">{totalCombinations} bản ghi</strong>
                  </div>
                </div>
              </div>

              {/* 3. Thời gian khảo sát & Ngày tháng năm (Bắt buộc) */}
              <div className={`p-4 rounded-xl border space-y-3 tabular-nums transition-colors ${!asSurveyDate || !asSurveyStartTime || !asSurveyEndTime ? "bg-[#FFFBEB]/60 border-amber-300/80" : "bg-[#F8FAFC] border-[#E2E8F0]"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#00736E]" />
                    <span>Thời gian khảo sát &amp; Ngày thực hiện <span className="text-rose-500">*</span></span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAsSurveyStartTime("08:00")
                        setAsSurveyEndTime("11:30")
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 hover:border-[#00736E] hover:text-[#003B3A] transition-colors cursor-pointer"
                    >
                      Sáng (08:00 – 11:30)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAsSurveyStartTime("13:00")
                        setAsSurveyEndTime("17:00")
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 hover:border-[#00736E] hover:text-[#003B3A] transition-colors cursor-pointer"
                    >
                      Chiều (13:00 – 17:00)
                    </button>
                    {(asSurveyDate || asSurveyStartTime || asSurveyEndTime || asSurveyTimeNote) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAsSurveyDate("")
                          setAsSurveyStartTime("")
                          setAsSurveyEndTime("")
                          setAsSurveyTimeNote("")
                        }}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Xóa lịch
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ngày khảo sát (Ngày/Tháng/Năm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={asSurveyDate}
                      onChange={e => setAsSurveyDate(e.target.value)}
                      className="w-full bg-white border border-slate-200/90 rounded-xl px-3 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Từ giờ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={asSurveyStartTime}
                      onChange={e => setAsSurveyStartTime(e.target.value)}
                      className="w-full bg-white border border-slate-200/90 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Đến giờ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="time"
                      required
                      value={asSurveyEndTime}
                      onChange={e => setAsSurveyEndTime(e.target.value)}
                      className="w-full bg-white border border-slate-200/90 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Phòng / Ghi chú ca
                    </label>
                    <input
                      type="text"
                      value={asSurveyTimeNote}
                      onChange={e => setAsSurveyTimeNote(e.target.value)}
                      placeholder="VD: Phòng 201 · Ca sáng..."
                      className="w-full bg-white border border-slate-200/90 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#00736E] focus:ring-2 focus:ring-teal-500/20 placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Integrated Action Footer inside Right Card */}
            <div className="pt-4 mt-2 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-600 hover:text-slate-900 transition-colors">
                <input 
                  type="checkbox" 
                  checked={autoSendEmailOnAssign} 
                  onChange={e => setAutoSendEmailOnAssign(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 focus:ring-teal-500 cursor-pointer accent-[#00736E]"
                />
                <Mail className="w-3.5 h-3.5 text-[#00736E] shrink-0" />
                <span>Tự động gửi email kèm DS học sinh sau khi lưu</span>
              </label>

              <button
                type="button"
                onClick={submitAssignment}
                disabled={asSubmitting || !canCreate}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-gradient-to-r from-[#003B3A] via-[#005854] to-[#00736E] hover:from-[#005854] hover:to-[#00A19A] active:scale-[0.99] text-white rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md shadow-teal-900/10 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {asSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>Xác nhận Phân công {totalCombinations > 0 ? `(${totalCombinations})` : ""}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── BẢNG TỔNG HỢP DANH SÁCH ĐÃ PHÂN CÔNG ─── */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        {/* Header Frame */}
        <div className="bg-gradient-to-r from-[#003B3A]/5 via-[#00736E]/5 to-transparent border-b border-slate-200/70 px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00736E] text-white flex items-center justify-center shadow-2xs">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#003B3A]">Danh sách Giáo viên Đã Phân công</h3>
                {asPeriodId && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00A19A]/15 text-[#005854] border border-[#00A19A]/25">
                    {groupedAssignments.length} giáo viên
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 font-normal">Quản lý phạm vi chấm khảo sát, xem danh sách học sinh phụ trách và gửi thông báo</p>
            </div>
          </div>

          {asPeriodId && (
            <div className="flex flex-wrap items-center gap-2.5">
              {!hideAssignmentHistory && (
                <>
                  {/* Tìm nhanh trong bảng phân công */}
                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={assignTableSearch}
                      onChange={e => setAssignTableSearch(e.target.value)}
                      placeholder="Tìm GV, môn học, khối..."
                      className="w-full bg-white border border-slate-200/80 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-700 outline-none focus:border-[#00736E] transition-colors shadow-2xs"
                    />
                    {assignTableSearch && (
                      <button
                        type="button"
                        onClick={() => setAssignTableSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-[#00736E]" />
                    <span className="text-xs text-slate-600 font-semibold">Đợt:</span>
                    <select
                      value={asFilterBatchId || "all"}
                      onChange={e => setAsFilterBatchId(e.target.value)}
                      className="bg-white border border-slate-200/80 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#00736E] transition-colors shadow-2xs cursor-pointer min-w-[160px]"
                    >
                      <option value="all">-- Tất cả các đợt của kỳ --</option>
                      {asSelPeriod?.batches?.map((b: any) => (
                        <option key={b.id} value={b.id}>
                          {b.name} {b.id === latestBatch?.id ? "(Mới nhất)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => setHideAssignmentHistory((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#003B3A] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#00736E]" />
                <span>{hideAssignmentHistory ? "Hiện danh sách đã phân công" : "Thu gọn lịch sử"}</span>
              </button>

              {(asFilterBatchId || groupedAssignments.length > 0) && (
                <button
                  type="button"
                  onClick={openBulkEmailConfirm}
                  disabled={asNotifyingAll || groupedAssignments.length === 0 || !canUpdate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#00736E] hover:bg-[#005854] active:scale-[0.99] text-white text-xs font-bold rounded-xl transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
                  title="Kiểm tra danh sách và xác nhận gửi email thông báo phân công"
                >
                  {asNotifyingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Gửi email hàng loạt</span>
                </button>
              )}
            </div>
          )}
        </div>

        {hideAssignmentHistory ? null : !asPeriodId ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center mb-3">
              <Calendar className="w-6 h-6 text-[#00736E]" />
            </div>
            <p className="font-bold text-slate-700 text-sm">Vui lòng chọn Kỳ khảo sát</p>
            <p className="text-xs text-slate-400 mt-1 font-normal">Chọn một kỳ khảo sát ở phía trên để hiển thị danh sách phân công</p>
          </div>
        ) : asLoading ? (
          <Spin />
        ) : groupedAssignments.length === 0 ? (
          <Empty icon={UserPlus} text="Chưa có phân công nào phù hợp" sub="Sử dụng khung Phân công bên trên để giao nhiệm vụ cho giáo viên" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="bg-[#003B3A] text-white border-b border-[#003B3A] text-[11px] font-semibold">
                  <th className="px-4 py-3 font-bold text-[11px] w-12 text-center">#</th>
                  <th className="px-4 py-3 font-bold text-[11px]">Giáo viên phụ trách</th>
                  <th className="px-4 py-3 font-bold text-[11px]">Môn khảo sát</th>
                  <th className="px-4 py-3 font-bold text-[11px]">Khối lớp</th>
                  <th className="px-4 py-3 font-semibold text-[11px] text-teal-100">Hệ đào tạo</th>
                  <th className="px-4 py-3 font-semibold text-[11px] text-[#5EEAD4]">Thời gian khảo sát</th>
                  <th className="px-4 py-3 font-semibold text-[11px] text-teal-100 text-center">Học sinh</th>
                  <th className="px-4 py-3 font-bold text-[11px] text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {groupedAssignments.map((a, idx) => {
                  const assignedStudents = getAssignedStudentsForGroup(a)
                  const isCurrentSelectedTeacher = asTeacherId === a.userId
                  return (
                    <tr
                      key={a.id}
                      className={`transition-colors ${
                        isCurrentSelectedTeacher ? "bg-teal-50/40 hover:bg-teal-50/70" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="px-4 py-3 text-slate-400 text-center font-semibold">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200/70 text-[#005854] flex items-center justify-center text-xs font-bold shrink-0">
                            {getInitials(a.user?.fullName)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800">{a.user?.fullName}</p>
                            <p className="text-[11px] text-slate-400 font-normal mt-0.5">{a.batch?.name || "Tất cả đợt"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {a.subjects.map((sub: string) => (
                            <span key={sub} className="px-2.5 py-0.5 bg-teal-50 border border-teal-200/70 text-[#005854] rounded-lg text-[11px] font-semibold">
                              {sub}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {a.grades.map((g: string) => (
                            <span key={g} className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200/60 px-2 py-0.5 rounded-md">
                              Khối {g}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {a.educationSystems.map((sys: string) => (
                            <span key={sys} className={`text-[10px] font-bold uppercase border px-2 py-0.5 rounded-md ${getSystemBadgeStyle(sys)}`}>
                              {sys}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {a.surveyDate || a.surveyStartTime || a.surveyEndTime || a.surveyTimeNote ? (
                          <div className="space-y-0.5 text-[11px]">
                            {a.surveyDate && (
                              <div className="font-semibold text-[#003B3A] flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#00736E] shrink-0" />
                                <span>{formatSurveyDateVi(a.surveyDate)}</span>
                              </div>
                            )}
                            {(a.surveyStartTime || a.surveyEndTime) && (
                              <div className="font-medium text-[#00736E] flex items-center gap-1">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {a.surveyStartTime && a.surveyEndTime
                                    ? `${a.surveyStartTime} – ${a.surveyEndTime}`
                                    : a.surveyStartTime || a.surveyEndTime}
                                </span>
                              </div>
                            )}
                            {a.surveyTimeNote && (
                              <div className="text-[10.5px] text-slate-500">{a.surveyTimeNote}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Chưa xếp lịch</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button 
                          type="button"
                          onClick={() => setViewingStudentAssignment(a)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-50 hover:bg-[#00736E] text-[#005854] hover:text-white border border-teal-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          title="Xem danh sách học sinh theo đợt & Gửi mail"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{assignedStudents.length} HS</span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <a 
                            href={`/teacher/input-assessments?periodId=${asPeriodId}&batchId=${a.batchId || ""}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="p-1.5 text-slate-400 hover:text-[#00736E] hover:bg-teal-50 rounded-lg transition-colors" 
                            title="Mở giao diện chấm khảo sát của đợt này"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setViewingStudentAssignment(a)}
                            disabled={asNotifyingId === a.id || !canUpdate}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                            title="Xem danh sách học sinh & Gửi email thông báo"
                          >
                            {asNotifyingId === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditAssignment(a)}
                            disabled={!canUpdate}
                            className="p-1.5 text-slate-400 hover:text-[#00736E] hover:bg-teal-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                            title="Nạp lên form để chỉnh sửa"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirm({ msg: `Xóa phân công của GV ${a.user?.fullName}?`, fn: () => deleteAssignment(a.ids) })}
                            disabled={!canDelete}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                            title="Xóa phân công"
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

      {/* Modal Xem Danh Sách Học Sinh & Gửi Mail Phân Công */}
      {viewingStudentAssignment && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setViewingStudentAssignment(null)} />
          <div className="relative bg-white rounded-2xl border border-slate-200/80 shadow-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between bg-gradient-to-r from-[#003B3A] to-[#005854] text-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 text-white flex items-center justify-center flex-shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-white">
                      Danh sách Học sinh phụ trách — {viewingStudentAssignment.user?.fullName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00A19A] text-white">
                      {getAssignedStudentsForGroup(viewingStudentAssignment).length} HS
                    </span>
                  </div>
                  <p className="text-xs text-teal-100/90 font-normal mt-0.5">
                    Đợt: <span className="text-white font-semibold">{viewingStudentAssignment.batch?.name || "Tất cả đợt"}</span> • 
                    {(viewingStudentAssignment.surveyDate || viewingStudentAssignment.surveyStartTime) && (
                      <>
                        Lịch: <span className="text-[#5EEAD4] font-semibold tabular-nums">
                          {[
                            formatSurveyDateVi(viewingStudentAssignment.surveyDate),
                            viewingStudentAssignment.surveyStartTime && viewingStudentAssignment.surveyEndTime
                              ? `${viewingStudentAssignment.surveyStartTime}–${viewingStudentAssignment.surveyEndTime}`
                              : viewingStudentAssignment.surveyStartTime || viewingStudentAssignment.surveyEndTime,
                            viewingStudentAssignment.surveyTimeNote
                          ].filter(Boolean).join(" • ")}
                        </span> •{" "}
                      </>
                    )}
                    Môn: <span className="text-teal-200 font-semibold">{viewingStudentAssignment.subjects.join(", ")}</span> • 
                    Khối: <span className="text-white font-semibold">{viewingStudentAssignment.grades.join(", ")}</span> • 
                    Hệ: <span className="text-white font-semibold">{viewingStudentAssignment.educationSystems.join(", ")}</span>
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setViewingStudentAssignment(null)}
                className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Action Bar */}
            <div className="px-6 py-3 bg-teal-50/50 border-b border-teal-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00736E]" />
                Bấm <strong>Nhập kết quả</strong> để mở trực tiếp form chấm của học sinh, hoặc mở toàn bộ đợt khảo sát.
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={`/teacher/input-assessments?periodId=${asPeriodId}&batchId=${viewingStudentAssignment.batchId || ""}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#00736E]" />
                  <span>Dẫn tới Đợt</span>
                </a>
                <button
                  type="button"
                  onClick={() => openSingleEmailConfirm(viewingStudentAssignment)}
                  disabled={asNotifyingId === viewingStudentAssignment.id || !canUpdate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#00736E] hover:bg-[#005854] text-white text-xs font-bold transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
                >
                  {asNotifyingId === viewingStudentAssignment.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Gửi Email kèm DS</span>
                </button>
              </div>
            </div>

            {/* Modal Table Content */}
            <div className="p-5 overflow-y-auto flex-1">
              {getAssignedStudentsForGroup(viewingStudentAssignment).length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <Users className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                  <p className="font-bold text-slate-600 text-sm">Chưa có học sinh nào</p>
                  <p className="text-xs text-slate-400 mt-1">Không tìm thấy học sinh thuộc khối/hệ được phân công trong đợt này.</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                    <tr className="border-b border-[#003B3A] text-white text-[11px] font-semibold">
                      <th className="px-3.5 py-2.5 font-bold text-[11px] w-10 text-center">#</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px] w-24">Mã HS</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px]">Họ và tên</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px] text-center w-24">Khối • Hệ</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px]">Kết quả Học tập & Điểm trường cũ</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px]">Đối chiếu Quy chế</th>
                      <th className="px-3.5 py-2.5 font-bold text-[11px] text-right w-36">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {getAssignedStudentsForGroup(viewingStudentAssignment).map((st: any, sIdx: number) => {
                      const sysCode = st.surveySystem || st.surveyFormType || "Tiêu chuẩn"
                      const insight = analyzeStudentAcademicAndRegulation(st, regulationConfig)
                      const directLink = `/teacher/input-assessments?periodId=${asPeriodId}&batchId=${viewingStudentAssignment.batchId || ""}&grade=${encodeURIComponent(st.grade || "")}&studentCode=${encodeURIComponent(st.studentCode)}&studentId=${st.id}&autoOpen=true`
                      return (
                        <tr key={st.id || sIdx} className="hover:bg-teal-50/30 transition-colors align-top">
                          <td className="px-3.5 py-2.5 text-center text-slate-400 font-normal">{sIdx + 1}</td>
                          <td className="px-3.5 py-2.5 font-mono text-[#00736E] font-bold">{st.studentCode}</td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-bold text-slate-800">{st.fullName}</div>
                            {st.oldSchoolName && (
                              <div className="text-[10px] text-slate-400 truncate max-w-[160px]" title={st.oldSchoolName}>
                                {st.oldSchoolName}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <div className="text-slate-700 font-semibold">Khối {st.grade || "—"}</div>
                            <span className="mt-0.5 inline-block px-2 py-0.2 rounded-md bg-teal-50 text-[#005854] border border-teal-200/70 text-[10px] font-bold">
                              {sysCode}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1 mb-1">
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {insight.programLabel}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-teal-50 text-[#005854] border border-teal-200/60 text-[10px] font-bold">
                                {insight.academicRating}
                              </span>
                            </div>
                            {insight.scores.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {insight.scores.map((sc, i) => (
                                  <span key={i} className="px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[10px] text-slate-700">
                                    {sc.name}: <strong>{sc.score}</strong>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${insight.regulationBadgeColor}`}>
                              {insight.regulationBadgeLabel}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <a
                              href={directLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 hover:bg-[#00736E] text-[#005854] hover:text-white border border-teal-200/80 rounded-lg text-xs font-bold transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Nhập kết quả</span>
                            </a>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-slate-50/80 border-t border-slate-200/70 flex items-center justify-end">
              <button 
                type="button"
                onClick={() => setViewingStudentAssignment(null)}
                className="px-4 py-1.5 bg-white border border-slate-200/80 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Modal Cảnh báo & Xác nhận Gửi Email Phân công K-12 */}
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
        loading={asNotifyingAll || Boolean(asNotifyingId)}
        mode={emailConfirmState.mode}
        periodName={asSelPeriod?.name || "Kỳ khảo sát"}
        senderSummary={senderLabel}
        subjectPreview={`${subjectPrefix} Thông báo Phân công Khảo sát Học sinh Phổ thông`}
        ccHint={
          currentUser?.email
            ? `ktdbcl@skylineschool.edu.vn, Giáo vụ cơ sở & ${currentUser.email}`
            : "ktdbcl@skylineschool.edu.vn & Giáo vụ cơ sở"
        }
        batchLabel={
          emailConfirmState.mode === "SINGLE"
            ? emailConfirmState.targetAssignment?.batch?.name || "Tất cả đợt"
            : asFilterBatchId && asFilterBatchId !== "all"
            ? asSelPeriod?.batches?.find((b: any) => b.id === asFilterBatchId)?.name || "Đợt đã chọn"
            : "Tất cả các đợt của kỳ (Toàn kỳ)"
        }
        isAllBatches={
          emailConfirmState.mode === "BULK" &&
          (!asFilterBatchId || asFilterBatchId === "all")
        }
        recipients={(() => {
          const sourceList =
            emailConfirmState.mode === "SINGLE"
              ? emailConfirmState.targetAssignment
                ? [emailConfirmState.targetAssignment]
                : []
              : groupedAssignments
          return sourceList.map((a: any): EmailConfirmRecipient => ({
            key: a.id,
            teacherName: a.user?.fullName || "Giáo viên",
            teacherEmail: a.user?.email || "",
            batchName: a.batch?.name || "Tất cả đợt",
            scopeLabel: `${(a.subjects || []).join(", ")} • Khối ${(a.grades || []).join(", ")} (${(a.educationSystems || []).join(", ")})`,
            studentCount: getAssignedStudentsForGroup(a).length,
          }))
        })()}
        onConfirm={async (selectedKeys) => {
          if (emailConfirmState.mode === "SINGLE" && emailConfirmState.targetAssignment) {
            await sendTeacherNotification(emailConfirmState.targetAssignment)
          } else {
            await sendAllNotifications(selectedKeys)
          }
          setEmailConfirmState({ open: false, mode: "BULK" })
        }}
      />
        )
      })()}
    </div>
  )
}
