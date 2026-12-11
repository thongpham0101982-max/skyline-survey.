"use client"
import { notify } from "@/lib/notify";

import { useState, useEffect } from "react"
import { getSurveyFormAgeGroup, getProbationAgeGroup } from "@/lib/preschool"
import {
  isPreschoolHeightCriterion,
  isPreschoolPhysicalCriterion,
  isPreschoolWeightCriterion,
  normalizePreschoolSystem,
  parsePreschoolPhysicalNote,
} from "@/lib/preschool-workflow"
import { Baby, X, CheckCircle, CheckCircle2, AlertCircle, Save, Sparkles, Heart, ClipboardList } from "lucide-react"

const isPreschoolCampusMatch = (effCampus: string | null | undefined, cCode: string | null | undefined, cName: string | null | undefined): boolean => {
  if (!effCampus) return false;
  const normEff = effCampus.toUpperCase();
  const normCode = (cCode || "").toUpperCase();
  const normName = (cName || "").toUpperCase();
  if (normEff === normCode || normEff === normName) return true;
  if (normEff.includes("CS1") || normEff.includes("RIVERSIDE")) {
    return normCode.includes("CS1") || normCode.includes("RIVERSIDE") || normName.includes("CS1") || normName.includes("RIVERSIDE");
  }
  if (normEff.includes("CS2") || normEff.includes("CENTRAL")) {
    return normCode.includes("CS2") || normCode.includes("CENTRAL") || normName.includes("CS2") || normName.includes("CENTRAL");
  }
  if (normEff.includes("CS3") || normEff.includes("GLOBAL")) {
    return normCode.includes("CS3") || normCode.includes("GLOBAL") || normName.includes("CS3") || normName.includes("GLOBAL");
  }
  if (normEff.includes("CS4") || normEff.includes("HILL")) {
    return normCode.includes("CS4") || normCode.includes("HILL") || normName.includes("CS4") || normName.includes("HILL");
  }
  if (normEff.includes("CS5") || normEff.includes("BEACH")) {
    return normCode.includes("CS5") || normCode.includes("BEACH") || normName.includes("CS5") || normName.includes("BEACH");
  }
  return false;
};

interface PreschoolEvaluationFormProps {
  student: any
  user: any
  onSave: (studentId: string, scores: any, comments: any) => Promise<void>
  onClose: () => void
  isLocked?: boolean
}

export default function PreschoolEvaluationForm({
  student,
  user,
  onSave,
  onClose,
  isLocked = false
}: PreschoolEvaluationFormProps) {
  const [devAreas, setDevAreas] = useState<any[]>([])
  const [studentScores, setStudentScores] = useState<Record<string, { result: string; note: string }>>({})
  const [devLoading, setDevLoading] = useState(true)
  const [savingEval, setSavingEval] = useState(false)
  const [historyList, setHistoryList] = useState<any[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)
  const [campuses, setCampuses] = useState<any[]>([])

  // Comments & Results states
  const [devProfComment, setDevProfComment] = useState(student.devProfessionalComment || "")
  const [devPsyComment, setDevPsyComment] = useState(student.devPsychologyComment || "")
  const [devNote, setDevNote] = useState(student.devImportantNote || "")
  const [devResult, setDevResult] = useState(student.devAssessmentResult || "")

  // Urgent Psychology Screening (B7A) referral state
  const [needPsyImmediate, setNeedPsyImmediate] = useState(Boolean(student.trialPsychologyScreening))
  const [psyTeachers, setPsyTeachers] = useState<any[]>([])
  const [selectedPsyTeacherId, setSelectedPsyTeacherId] = useState(student.trialPsychologistId || "")

  useEffect(() => {
    let active = true
    fetch("/api/preschool-dev-scores?psychologists=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.psychologists)) {
          setPsyTeachers(data.psychologists)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Trial Assessment States
  const [probPeriod, setProbPeriod] = useState(student.probationaryPeriod || "")
  const [probClass, setProbClass] = useState(student.probationaryClass || "")
  const [probTeacher, setProbTeacher] = useState(student.probationaryTeacher || "")
  const [probResult, setProbResult] = useState(student.probationaryResult || "")
  const [probComment, setProbComment] = useState(student.probationaryComment || "")

  // BGH Trial Approval States
  const [probBghStatus, setProbBghStatus] = useState(student.probationaryBghStatus || "")
  const [probBghComment, setProbBghComment] = useState(student.probationaryBghComment || "")
  const [probBghUser, setProbBghUser] = useState(student.probationaryBghUser || "")
  const [probBghDate, setProbBghDate] = useState(student.probationaryBghDate || "")
  const [probBghLog, setProbBghLog] = useState(student.probationaryBghLog || "")

  // Approvals (from BGH & GDCS) - strictly read only
  const bghApprovalStatus = student.bghApprovalStatus || ""
  const bghApprovalComment = student.bghApprovalComment || ""
  const gdcsApprovalStatus = student.gdcsApprovalStatus || ""
  const gdcsApprovalComment = student.gdcsApprovalComment || ""

  // If approved by both BGH and GDCS, the whole form is locked for editing
  const isApprovedStatus = (s: any) => s === "DAT" || s === "DAT_MIEN_HOC_THU" || s === "DAT_HOC_THU";
  const isAssessmentLocked = isLocked || !!(
    student.isPreschoolProbation
      ? (student.probationaryBghStatus && student.probationaryBghStatus !== "")
      : (student.bghApprovalStatus || student.gdcsApprovalStatus)
  );

    useEffect(() => {
    async function loadData() {
      setDevLoading(true)
      try {
        let ageGroup = "";
        if (student.isPreschoolProbation) {
          if (student.probationaryScoreText) {
            try {
              const parsed = JSON.parse(student.probationaryScoreText);
              setStudentScores(parsed);
            } catch (errParse) {
              console.error("Error parsing probationaryScoreText:", errParse);
            }
          }
          ageGroup = student.grade || "Mầm non";
        } else {
          const scoresRes = await fetch(`/api/preschool-dev-scores?studentId=${student.id}`)
          let scoredList = []
          if (scoresRes.ok) {
            scoredList = await scoresRes.json()
            const scoreMap: Record<string, { result: string; note: string }> = {}
            for (const sc of scoredList) {
              scoreMap[sc.criteriaId] = { result: sc.result, note: sc.note || "" }
            }
            setStudentScores(scoreMap)
            if (scoredList.length > 0 && scoredList[0].criteria?.ageGroup) {
              ageGroup = scoredList[0].criteria.ageGroup
            }
          }
        }

        if (!ageGroup) {
          const surveyDate = new Date()
          ageGroup = student.isPreschoolProbation 
            ? getProbationAgeGroup(student.grade)
            : getSurveyFormAgeGroup(student.grade, surveyDate)
        }
        
        const typeParam = student.isPreschoolProbation ? "PROBATION" : "INPUT";
        const normSys = normalizePreschoolSystem(student.surveySystem || student.surveyFormType || "Hệ S");
        const areasRes = await fetch(
          `/api/preschool-dev-areas?type=${typeParam}&ageGroup=${encodeURIComponent(ageGroup)}&surveySystem=${encodeURIComponent(normSys)}`
        )
        if (areasRes.ok) {
          setDevAreas(await areasRes.json())
        }
      } catch (e) {
        console.error("Error loading evaluation data:", e)
      } finally {
        setDevLoading(false)
      }
    }
    async function loadHistory() {
      if (!student?.studentCode) return
      setLoadingHistory(true)
      try {
        const histRes = await fetch(`/api/teacher-assessments?action=getPreschoolRetestHistory&studentCode=${encodeURIComponent(student.studentCode)}`)
        if (histRes.ok) {
          setHistoryList(await histRes.json())
        }
      } catch (err) {
        console.error("Error fetching student preschool history:", err)
      } finally {
        setLoadingHistory(false)
      }
    }
    loadData()
    loadHistory()
    setProbPeriod(student.probationaryPeriod || "")
    setProbClass(student.probationaryClass || "")
    setProbTeacher(student.probationaryTeacher || "")
    setProbResult(student.probationaryResult || "")
    setProbComment(student.probationaryComment || "")
    setProbBghStatus(student.probationaryBghStatus || "")
    setProbBghComment(student.probationaryBghComment || "")
    setProbBghUser(student.probationaryBghUser || "")
    setProbBghDate(student.probationaryBghDate || "")
    setProbBghLog(student.probationaryBghLog || "")
  }, [student])

  useEffect(() => {
    async function fetchCampuses() {
      try {
        const res = await fetch("/api/teacher-assessments?action=getCampuses")
        if (res.ok) {
          setCampuses(await res.json())
        }
      } catch (e) {
        console.error("Error fetching campuses:", e)
      }
    }
    fetchCampuses()
  }, [])

  const calculateBMI = () => {
    let height = 0
    let weight = 0
    for (const area of devAreas) {
      for (const crit of area.criteria) {
        const critWithArea = { ...crit, areaCode: area.code, areaName: area.name }
        if (isPreschoolHeightCriterion(critWithArea)) {
          const score = studentScores[crit.id]
          const { numericValue } = parsePreschoolPhysicalNote(score?.note)
          if (numericValue != null) height = numericValue
        }
        if (isPreschoolWeightCriterion(critWithArea)) {
          const score = studentScores[crit.id]
          const { numericValue } = parsePreschoolPhysicalNote(score?.note)
          if (numericValue != null) weight = numericValue
        }
      }
    }
    if (height > 0 && weight > 0) {
      const heightInMeters = height / 100
      return weight / (heightInMeters * heightInMeters)
    }
    return null
  }

  const getBMIClassification = (bmi: number) => {
    if (bmi < 13.5) return { label: "Gầy (Thiếu cân)", color: "text-amber-600 bg-amber-50 border-amber-100", dot: "bg-amber-400" }
    if (bmi <= 17.0) return { label: "Bình thường", color: "text-emerald-600 bg-emerald-50 border-emerald-100", dot: "bg-emerald-400" }
    if (bmi <= 18.5) return { label: "Thừa cân", color: "text-amber-700 bg-amber-50 border-amber-200", dot: "bg-amber-500" }
    return { label: "Béo phì", color: "text-rose-600 bg-rose-50 border-rose-100", dot: "bg-rose-400" }
  }

  const handleSave = async (withSign = false) => {
    setSavingEval(true)
    try {
      if (student.isPreschoolProbation) {
        await onSave(student.id, studentScores, {
          probationaryResult: probResult,
          probationaryComment: probComment,
          probationaryPeriod: probPeriod,
          probationaryClass: probClass,
          probationaryTeacher: probTeacher,
          probationaryBghStatus: probBghStatus,
          probationaryBghComment: probBghComment
        })
      } else {
        const scoresPayload = Object.entries(studentScores).map(([criteriaId, val]) => ({
          criteriaId,
          result: val.result,
          note: val.note
        }))
        const selectedPsy = psyTeachers.find((t: any) => (t.userId || t.id) === selectedPsyTeacherId)
        await onSave(student.id, scoresPayload, {
          devProfessionalComment: devProfComment,
          devPsychologyComment: devPsyComment,
          devImportantNote: devNote,
          devAssessmentResult: devResult,
          needPsychologyImmediate: needPsyImmediate,
          psychologistUserId: needPsyImmediate ? (selectedPsy?.userId || selectedPsyTeacherId || null) : null,
          psychologistName: needPsyImmediate ? (selectedPsy?.fullName || null) : null,
          psychologistEmail: needPsyImmediate ? (selectedPsy?.email || null) : null,
        })
      }
      if (withSign && student?.id) {
        await fetch(`/api/preschool-workflow/${student.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SIGN_AND_COMPLETE_STEP",
            stepCode: student.isPreschoolProbation ? "B6_TRIAL" : "B5_B4B",
            stepLabel: student.isPreschoolProbation
              ? "B6: Giáo viên đánh giá Học trải nghiệm"
              : "B5/B4B: Giáo viên đánh giá phát triển",
          }),
        }).catch(() => {})
      }
    } catch (e) {
      console.error(e)
      notify("Lỗi khi lưu kết quả đánh giá")
    } finally {
      setSavingEval(false)
    }
  }

  const radioOpts = [
    {
      key: "CHUA_THE_HIEN",
      label: "Chưa thể hiện",
      color: "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 peer-checked:bg-slate-600 peer-checked:text-white peer-checked:border-slate-600"
    },
    {
      key: "DAT",
      label: "Đạt",
      color: "bg-emerald-50/50 text-emerald-800 border-emerald-200 hover:bg-emerald-50 peer-checked:bg-[#059669] peer-checked:text-white peer-checked:border-[#059669]"
    },
    {
      key: "KHONG_DAT",
      label: "Không đạt",
      color: "bg-rose-50/50 text-rose-800 border-rose-200 hover:bg-rose-50 peer-checked:bg-[#E11D48] peer-checked:text-white peer-checked:border-[#E11D48]"
    }
  ]

  const probRadioOpts = [
    {
      key: "CHUA_THE_HIEN",
      label: "Chưa thể hiện",
      color: "bg-amber-50/50 text-amber-800 border-amber-200 hover:bg-amber-50 peer-checked:bg-[#D97706] peer-checked:text-white peer-checked:border-[#D97706]"
    },
    {
      key: "BAT_DAU_THE_HIEN",
      label: "Bắt đầu thể hiện",
      color: "bg-teal-50/50 text-[#00736E] border-teal-200 hover:bg-teal-50 peer-checked:bg-[#00A19A] peer-checked:text-white peer-checked:border-[#00A19A]"
    },
    {
      key: "THE_HIEN_TOT",
      label: "Thể hiện tốt",
      color: "bg-emerald-50/50 text-emerald-800 border-emerald-200 hover:bg-emerald-50 peer-checked:bg-[#059669] peer-checked:text-white peer-checked:border-[#059669]"
    }
  ]

  const getAreaTheme = (area: any, areaIndex: number) => {
    const code = String(area?.code || "").toUpperCase()
    const name = String(area?.name || "").toLowerCase()
    if (code.includes("THE_CHAT") || name.includes("thể chất")) {
      return {
        headerBg: "bg-gradient-to-r from-[#00736E] to-[#00A19A]",
        border: "border-[#99F6E4]",
        numBadge: "bg-[#F0FDFA] text-[#00736E] border-[#99F6E4]",
        pill: "bg-white/20 text-white border-white/25",
      }
    }
    if (code.includes("NHAN_THUC") || name.includes("nhận thức")) {
      return {
        headerBg: "bg-gradient-to-r from-[#B45309] to-[#D97706]",
        border: "border-amber-200",
        numBadge: "bg-amber-50 text-amber-800 border-amber-200",
        pill: "bg-white/20 text-white border-white/25",
      }
    }
    if (code.includes("NGON_NGU") || name.includes("ngôn ngữ")) {
      return {
        headerBg: "bg-gradient-to-r from-[#047857] to-[#059669]",
        border: "border-emerald-200",
        numBadge: "bg-emerald-50 text-emerald-800 border-emerald-200",
        pill: "bg-white/20 text-white border-white/25",
      }
    }
    if (code.includes("TINH_CAM") || code.includes("XA_HOI") || name.includes("tình cảm") || name.includes("xã hội") || name.includes("giao tiếp")) {
      return {
        headerBg: "bg-gradient-to-r from-[#BE123C] to-[#E11D48]",
        border: "border-rose-200",
        numBadge: "bg-rose-50 text-rose-800 border-rose-200",
        pill: "bg-white/20 text-white border-white/25",
      }
    }
    const fallbacks = [
      {
        headerBg: "bg-gradient-to-r from-[#003B3A] to-[#005854]",
        border: "border-teal-200",
        numBadge: "bg-[#F0FDFA] text-[#003B3A] border-[#99F6E4]",
        pill: "bg-white/20 text-[#5EEAD4] border-white/20",
      },
      {
        headerBg: "bg-gradient-to-r from-[#00736E] to-[#00A19A]",
        border: "border-[#99F6E4]",
        numBadge: "bg-[#F0FDFA] text-[#00736E] border-[#99F6E4]",
        pill: "bg-white/20 text-white border-white/25",
      },
      {
        headerBg: "bg-gradient-to-r from-[#B45309] to-[#D97706]",
        border: "border-amber-200",
        numBadge: "bg-amber-50 text-amber-800 border-amber-200",
        pill: "bg-white/20 text-white border-white/25",
      },
    ]
    return fallbacks[areaIndex % fallbacks.length]
  }

  const overallResultOpts = [
    { value: "", label: "Chưa đánh giá" },
    { value: "DAT", label: "Đạt" },
    { value: "KHONG_DAT", label: "Không đạt" },
    { value: "HOC_THU", label: "Học thử" }
  ]

  const Spin = () => (
    <div className="flex items-center justify-center py-16">
      <div className="relative">
        <div className="w-12 h-12 rounded-full border-4 border-pink-100 border-t-pink-500 animate-spin"></div>
        <Baby className="w-5 h-5 text-pink-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>
    </div>
  )

  // Live stats for header progress (exclude physical height/weight measurements from pass/fail counts)
  const allCriteriaList = devAreas.flatMap((a: any) =>
    (a.criteria || []).map((c: any) => ({ ...c, areaCode: a.code, areaName: a.name }))
  )
  const nonPhysicalCriteriaList = allCriteriaList.filter((c: any) => !isPreschoolPhysicalCriterion(c))
  const scoredCriteriaCount = nonPhysicalCriteriaList.filter((c: any) => {
    const s = studentScores[c.id]
    if (!s) return false
    return Boolean((s.result && s.result !== "CHUA_THE_HIEN") || (s.note && s.note.trim()))
  }).length
  const passedCriteriaCount = nonPhysicalCriteriaList.filter((c: any) => {
    const r = studentScores[c.id]?.result
    return r === "DAT" || r === "THE_HIEN_TOT"
  }).length
  const totalCriteriaCount = nonPhysicalCriteriaList.length
  const progressPct = totalCriteriaCount > 0 ? Math.round((scoredCriteriaCount / totalCriteriaCount) * 100) : 0

  return (
    <div className="flex flex-col h-full min-h-screen bg-[#F8FAFC] text-xs font-semibold tabular-nums">
      {/* Executive Colorful Header — Sky-Line Deep Pine to Brand Teal */}
      <div className="sticky top-0 z-50 bg-gradient-to-r from-[#003B3A] via-[#005854] to-[#008B85] text-white border-b border-[#003B3A] px-4 sm:px-6 py-3.5 flex flex-wrap justify-between items-center gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-xl flex items-center justify-center shrink-0">
            <Baby className="w-5 h-5 text-[#5EEAD4]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                {student.isPreschoolProbation
                  ? "Phiếu Đánh Giá Học Trải Nghiệm Mầm Non"
                  : "Phiếu Đánh Giá Phát Triển Mầm Non"}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#5EEAD4] text-[#003B3A]">
                {student.isPreschoolProbation ? "B6 · Học trải nghiệm" : "B5/B4B · BM.KTĐBCL"}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px] text-teal-100">
              <span>
                Học sinh: <strong className="text-white">{student.fullName}</strong>
              </span>
              <span className="text-teal-200/60">•</span>
              <span>
                Mã: <strong className="text-[#5EEAD4]">{student.studentCode}</strong>
              </span>
              {student.grade && (
                <>
                  <span className="text-teal-200/60">•</span>
                  <span className="px-1.5 py-0.2 rounded bg-white/15 text-white font-semibold">{student.grade}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {totalCriteriaCount > 0 && (
            <div className="hidden md:flex items-center gap-3 bg-white/10 border border-white/20 rounded-xl px-3 py-1.5">
              <div className="flex flex-col gap-1 min-w-[110px]">
                <div className="flex items-center justify-between text-[10.5px] text-teal-100">
                  <span>Tiến độ chấm</span>
                  <strong className="text-white">{progressPct}%</strong>
                </div>
                <div className="w-full h-1.5 bg-black/25 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#5EEAD4] rounded-full transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
              <div className="h-6 w-px bg-white/20" />
              <div className="text-[11px] text-teal-100">
                <strong className="text-[#5EEAD4]">{passedCriteriaCount}</strong>/{totalCriteriaCount} Đạt
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-[#E11D48] text-white border border-white/25 font-semibold transition-colors flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <X className="w-4 h-4" /> Đóng lại
          </button>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6 pb-24 items-start">
        {/* Left column: Assessment Form */}
        <div className="lg:col-span-2 space-y-5">
          {isAssessmentLocked && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-3 shadow-xs text-xs font-semibold">
              <CheckCircle className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-emerald-900">Phiếu đánh giá ở trạng thái khóa (Chỉ đọc)</p>
                <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                  Đã có phê duyệt từ Ban Giám Hiệu / GĐCS hoặc đợt khảo sát đã đóng.
                </p>
              </div>
            </div>
          )}

          {devLoading ? (
            <Spin />
          ) : devAreas.length === 0 ? (
            <div className="text-center py-12 text-slate-400 font-bold text-sm bg-white rounded-2xl border border-dashed border-[#E2E8F0]">
              Chưa cấu hình tiêu chí nào cho nhóm tuổi: {student.grade}
            </div>
          ) : (
            <div className="space-y-5">
              {devAreas.map((area, areaIdx) => {
                const theme = getAreaTheme(area, areaIdx)
                const areaCriteria = area.criteria || []
                const areaNonPhysical = areaCriteria.filter(
                  (c: any) => !isPreschoolPhysicalCriterion({ ...c, areaCode: area.code, areaName: area.name })
                )
                const areaPassed = areaNonPhysical.filter((c: any) => {
                  const r = studentScores[c.id]?.result
                  return r === "DAT" || r === "THE_HIEN_TOT"
                }).length

                return (
                <div key={area.id} className={`bg-white rounded-2xl border ${theme.border} shadow-xs overflow-hidden transition-shadow hover:shadow-md`}>
                  {/* Colorful Area Title Bar */}
                  <div className={`${theme.headerBg} px-5 py-3 flex items-center justify-between gap-3 text-white`}>
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-white/20 border border-white/25 text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {areaIdx + 1}
                      </span>
                      <h4 className="font-bold text-white text-sm tracking-tight">{area.name}</h4>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Live BMI display in physical section */}
                      {(area.code === "THE_CHAT" || area.name?.toLowerCase().includes("thể chất")) && (() => {
                        const bmiVal = calculateBMI()
                        const bmiClass = bmiVal ? getBMIClassification(bmiVal) : null
                        if (!bmiVal || !bmiClass) return null
                        return (
                          <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold bg-white shadow-2xs ${bmiClass.color}`}>
                            <div className={`w-2 h-2 rounded-full ${bmiClass.dot}`} />
                            <span>BMI: {bmiVal.toFixed(1)} ({bmiClass.label})</span>
                          </div>
                        )
                      })()}

                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${theme.pill}`}>
                        {areaPassed}/{areaNonPhysical.length} Đạt
                      </span>
                    </div>
                  </div>

                  {/* Criteria list inside area */}
                  <div className="divide-y divide-[#F1F5F9] px-5 py-2">
                    {areaCriteria.map((crit: any, idx: number) => {
                      const critWithArea = { ...crit, areaCode: area.code, areaName: area.name }
                      const isHeight = isPreschoolHeightCriterion(critWithArea)
                      const isWeight = isPreschoolWeightCriterion(critWithArea)
                      const isPhysical = isHeight || isWeight
                      const unit = isHeight ? "cm" : "kg"

                      // Parse note with pipe separator: "110 cm|obs text"
                      const rawNote = studentScores[crit.id]?.note || ""
                      const pipeIdx = rawNote.indexOf("|")
                      const rawMeasure = pipeIdx >= 0 ? rawNote.substring(0, pipeIdx) : rawNote
                      const rawObs = pipeIdx >= 0 ? rawNote.substring(pipeIdx + 1) : ""
                      const parsedNum = parseFloat(rawMeasure.replace(/[^\d.]/g, ""))
                      const numStr = (isPhysical && !isNaN(parsedNum) && parsedNum > 0) ? String(parsedNum) : ""

                      const updatePhysical = (newNum: string, newObs: string) => {
                        let combined = ""
                        if (newNum && newObs) combined = `${newNum} ${unit}|${newObs}`
                        else if (newNum) combined = `${newNum} ${unit}`
                        else if (newObs) combined = `|${newObs}`
                        setStudentScores(prev => ({
                          ...prev,
                          [crit.id]: { result: newNum ? "DAT" : (prev[crit.id]?.result || "CHUA_THE_HIEN"), note: combined }
                        }))
                      }

                      return (
                        <div key={crit.id} className="py-4 space-y-3">
                          <div className="flex items-start gap-2.5">
                            <span className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md border text-[11px] font-bold shrink-0 mt-0.5 ${theme.numBadge}`}>
                              #{idx + 1}
                            </span>
                            <p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                              {crit.name}
                            </p>
                          </div>

                          {isPhysical ? (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pl-0 sm:pl-8">
                              {/* Physical Measurement Value */}
                              <div className="flex items-center bg-white border-2 border-[#00A19A]/40 rounded-xl overflow-hidden focus-within:border-[#00A19A] focus-within:ring-2 focus-within:ring-[#00A19A]/20 transition-all shadow-2xs w-fit">
                                <input
                                  type="number"
                                  step={isHeight ? "1" : "0.1"}
                                  min="0"
                                  max={isHeight ? "250" : "150"}
                                  value={numStr}
                                  onChange={e => updatePhysical(e.target.value, rawObs)}
                                  placeholder={isHeight ? "0" : "0.0"}
                                  disabled={isAssessmentLocked}
                                  className="w-24 text-lg font-extrabold text-[#003B3A] outline-none bg-transparent text-center px-3 py-2 disabled:text-slate-400 disabled:cursor-not-allowed"
                                />
                                <div className="px-3 py-2.5 bg-[#F0FDFA] border-l border-[#99F6E4] text-xs font-bold text-[#00736E] select-none min-w-[48px] text-center">
                                  {unit}
                                </div>
                              </div>

                              {/* Physical Observation Note */}
                              <div className="flex-1">
                                <input
                                  type="text"
                                  value={rawObs}
                                  onChange={e => updatePhysical(numStr, e.target.value)}
                                  placeholder={isAssessmentLocked ? "Không có ghi chú" : "Nhập ghi chú quan sát..."}
                                  disabled={isAssessmentLocked}
                                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:border-[#00A19A] focus:bg-white focus:ring-2 focus:ring-[#00A19A]/15 text-xs font-medium text-slate-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2.5 pl-0 sm:pl-8">
                              {/* Assessment Radios */}
                              <div className="flex flex-wrap gap-2">
                                {(student.isPreschoolProbation ? probRadioOpts : radioOpts).map((opt) => {
                                  const isChecked = student.isPreschoolProbation 
                                    ? studentScores[crit.id]?.result === opt.key 
                                    : (studentScores[crit.id]?.result || "CHUA_THE_HIEN") === opt.key;
                                  return (
                                    <label
                                      key={opt.key}
                                      className={`relative flex items-center ${isAssessmentLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                                    >
                                      <input
                                        type="radio"
                                        name={`crit-opts-${crit.id}`}
                                        checked={isChecked}
                                        onChange={() => {
                                          if (isAssessmentLocked) return
                                          setStudentScores(prev => ({
                                            ...prev,
                                            [crit.id]: { result: opt.key, note: prev[crit.id]?.note || "" }
                                          }))
                                        }}
                                        disabled={isAssessmentLocked}
                                        className="sr-only peer"
                                      />
                                      <div className={`px-3.5 py-2 border rounded-xl text-xs font-bold transition-all peer-checked:shadow-xs ${opt.color}`}>
                                        {opt.label}
                                      </div>
                                    </label>
                                  )
                                })}
                              </div>

                              {/* Observation Note */}
                              <input
                                type="text"
                                value={studentScores[crit.id]?.note || ""}
                                onChange={e => {
                                  if (isAssessmentLocked) return
                                  setStudentScores(prev => ({
                                    ...prev,
                                    [crit.id]: { result: prev[crit.id]?.result || "CHUA_THE_HIEN", note: e.target.value }
                                  }))
                                }}
                                placeholder={isAssessmentLocked ? "Không có ghi chú" : "Ghi chú quan sát..."}
                                disabled={isAssessmentLocked}
                                className="w-full px-3.5 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:border-[#00A19A] focus:bg-white focus:ring-2 focus:ring-[#00A19A]/15 text-xs font-medium text-slate-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right column: Summaries, Comments, Approvals */}
        <div className="space-y-5 lg:sticky lg:top-20">
          {/* General comments section */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-[#003B3A] text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#5EEAD4] shrink-0" />
              <h3 className="text-sm font-bold text-white">
                {student.isPreschoolProbation ? "Nhận xét & kết quả học thử" : "Nhận xét & đánh giá chung"}
              </h3>
            </div>
            <div className="p-5 space-y-4">

            {student.isPreschoolProbation ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-slate-500">
                    Thời gian học thử
                  </label>
                  <input
                    type="text"
                    value={probPeriod}
                    onChange={e => setProbPeriod(e.target.value)}
                    placeholder="Ví dụ: 20/05/2026 ~ 03/06/2026"
                    disabled={isAssessmentLocked}
                    className="w-full p-3 outline-none focus:border-pink-400 focus:bg-white text-sm font-medium text-slate-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-slate-500">
                    Lớp học thử
                  </label>
                  <input
                    type="text"
                    value={probClass}
                    onChange={e => setProbClass(e.target.value)}
                    placeholder="Ví dụ: Jerry 1"
                    disabled={isAssessmentLocked}
                    className="w-full p-3 outline-none focus:border-pink-400 focus:bg-white text-sm font-medium text-slate-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-slate-500">
                    Giáo viên học thử
                  </label>
                  <input
                    type="text"
                    value={probTeacher}
                    onChange={e => setProbTeacher(e.target.value)}
                    placeholder="Ví dụ: Cô Mai, Cô Hằng"
                    disabled={isAssessmentLocked}
                    className="w-full p-3 outline-none focus:border-pink-400 focus:bg-white text-sm font-medium text-slate-700 transition-all disabled:opacity-70 disabled:cursor-not-allowed text-xs font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-slate-500">
                    Kết quả học thử
                  </label>
                  <select
                    value={probResult}
                    onChange={e => setProbResult(e.target.value)}
                    disabled={isAssessmentLocked}
                    className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-pink-400 focus:ring-4 focus:ring-pink-400/10 text-sm font-medium text-slate-700 transition-all shadow-sm disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <option value="">-- Chưa kết luận --</option>
                    <option value="DAT">ĐẠT</option>
                    <option value="CHUA_DAT">CHƯA ĐẠT</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-slate-500">
                    Ý kiến / Ghi chú thêm
                  </label>
                  <textarea
                    value={probComment}
                    onChange={e => setProbComment(e.target.value)}
                    placeholder="Nhập ý kiến đánh giá chung, lý do đạt/chưa đạt hoặc hướng phát triển..."
                    disabled={isAssessmentLocked}
                    rows={4}
                    className="w-full p-3 outline-none focus:border-pink-400 focus:bg-white text-sm font-medium text-slate-700 transition-all resize-none disabled:opacity-70 disabled:cursor-not-allowed text-xs font-semibold"
                  />
                </div>

                {/* BGH MN Trial Approval Section */}
                {(() => {
                  const userRole = (user?.role || "").toUpperCase();
                  const isSystemAdmin = userRole === "ADMIN";
                  const isBGHUser = ["KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "KHAO_THI", "ĐBCL", "DBCL"].includes(userRole) || userRole === "BGH MN" || userRole === "BGH_MN";
                  const userCampuses = campuses.filter((c: any) => user?.campusIds?.includes(c.id));
                  const hasCampusMatch = !user?.campusIds || user.campusIds.length === 0 || userCampuses.some((c: any) => 
                    isPreschoolCampusMatch(student?.admissionCampus, c.campusCode, c.campusName)
                  );
                  const canApproveBGH = (isSystemAdmin || isBGHUser) && hasCampusMatch;

                  return (
                    <div className="pt-4 border-t border-slate-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                            <span className="w-2 h-2 animate-pulse text-xs font-semibold" />
                            PHÊ DUYỆT CỦA BGH MẦM NON
                          </h4>
                          <p className="text-[10px] font-semibold text-slate-400 mt-0.5">Trạng thái phê duyệt kết quả học thử của BGH</p>
                        </div>
                        <div className="flex gap-2">
                          {[
                            { status: "DAT", label: "ĐẠT", color: "bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100/50", activeColor: "bg-emerald-500 text-white border-emerald-500 shadow-none" },
                            { status: "KHONG_DAT", label: "KHÔNG ĐẠT", color: "bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100/50", activeColor: "bg-rose-500 text-white border-rose-500 shadow-none" },
                            { status: "Y_KIEN_KHAC", label: "Ý KIẾN KHÁC", color: "bg-amber-50 text-amber-600 border-amber-100 hover:bg-amber-100/50", activeColor: "bg-amber-500 text-white border-amber-500 shadow-none" }
                          ].map(opt => (
                            <button
                              key={opt.status}
                              type="button"
                              disabled={!canApproveBGH || isAssessmentLocked}
                              onClick={() => setProbBghStatus(probBghStatus === opt.status ? "" : opt.status)}
                              className={`px-3 py-1.5 rounded-none border text-xs font-black transition-all ${
                                probBghStatus === opt.status 
                                  ? opt.activeColor 
                                  : `bg-white ${opt.color} border-slate-300`
                              } ${(!canApproveBGH || isAssessmentLocked) ? 'opacity-50 cursor-not-allowed' : ' active:scale-[0.98]'}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-black text-slate-400 mb-1.5">Ý kiến phê duyệt của BGH</label>
                        <textarea
                          value={probBghComment}
                          onChange={e => setProbBghComment(e.target.value)}
                          placeholder={canApproveBGH ? "Nhập ý kiến phê duyệt của Ban Giám Hiệu..." : "Chưa có ý kiến phê duyệt của BGH"}
                          disabled={!canApproveBGH || isAssessmentLocked}
                          rows={2}
                          className="w-full text-sm font-medium outline-none focus:ring-2 focus:ring-teal-300 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed text-xs font-semibold"
                        />
                      </div>

                      {probBghUser && (
                        <div className="text-[10px] text-slate-505 font-semibold bg-slate-100/50 p-2.5 border border-slate-200">
                          <div className="flex items-center gap-1">👤 Người duyệt: <span className="font-bold text-slate-700">{probBghUser}</span></div>
                          {probBghDate && (
                            <div className="flex items-center gap-1">📅 Thời gian: <span className="font-bold text-slate-700">{new Date(probBghDate).toLocaleString("vi-VN")}</span></div>
                          )}
                        </div>
                      )}

                      {/* Audit Logs / Nhật ký phê duyệt */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-black text-slate-450">Nhật ký phê duyệt</label>
                        {(() => {
                          let logs = [];
                          if (probBghLog) {
                            try { logs = JSON.parse(probBghLog); } catch (e) {}
                          }
                          if (logs.length === 0) {
                            return <p className="text-[11px] text-slate-400 font-semibold italic">Chưa có nhật ký ghi nhận.</p>;
                          }
                          return (
                            <div className="space-y-2 max-h-40 overflow-y-auto border border-slate-200 p-3 bg-white divide-y divide-slate-100">
                              {logs.map((log: any, idx: number) => (
                                <div key={idx} className="pt-2 first:pt-0 text-[11px] text-slate-650 leading-relaxed font-semibold">
                                  <div className="flex justify-between items-center text-slate-400">
                                    <span>👤 <strong className="text-slate-700">{log.user}</strong></span>
                                    <span>{log.date ? new Date(log.date).toLocaleString("vi-VN") : ""}</span>
                                  </div>
                                  <div className="mt-1 flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider ${
                                      log.status === "DAT" ? "bg-emerald-50 text-emerald-700 border border-emerald-250" : log.status === "KHONG_DAT" ? "bg-rose-50 text-rose-700 border border-rose-250" : "bg-amber-50 text-amber-700 border border-amber-250"
                                    }`}>
                                      {log.status === "DAT" ? "ĐẠT" : log.status === "KHONG_DAT" ? "KHÔNG ĐẠT" : "Ý KIẾN KHÁC"}
                                    </span>
                                    {log.comment && <span className="text-slate-500 italic">"{log.comment}"</span>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                    <span className="w-2 h-2 rounded-full bg-[#00A19A]" />
                    <span>Đánh giá chuyên môn</span>
                  </label>
                  <textarea
                    value={devProfComment}
                    onChange={e => setDevProfComment(e.target.value)}
                    placeholder={isAssessmentLocked ? "Chưa có nhận xét" : "Nhận xét về sự phát triển chuyên môn của trẻ..."}
                    disabled={isAssessmentLocked}
                    className="w-full p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:border-[#00A19A] focus:bg-white focus:ring-2 focus:ring-[#00A19A]/15 text-xs font-medium text-slate-700 transition-all h-24 resize-none disabled:opacity-70 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                    <span>Nhận xét tâm lý</span>
                  </label>
                  <textarea
                    value={devPsyComment}
                    onChange={e => setDevPsyComment(e.target.value)}
                    placeholder={isAssessmentLocked ? "Chưa có nhận xét" : "Nhận xét về trạng thái tâm lý, cảm xúc của trẻ..."}
                    disabled={isAssessmentLocked}
                    className="w-full p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:border-[#D97706] focus:bg-white focus:ring-2 focus:ring-amber-500/15 text-xs font-medium text-slate-700 transition-all h-24 resize-none disabled:opacity-70 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Đề nghị Khảo sát Tâm lý ngay lập tức (B7A) — Gửi email ngay tới GV Tâm lý & Tổ trưởng Tổ Tâm lý */}
                <div className={`rounded-2xl border p-3.5 space-y-2.5 transition-all ${needPsyImmediate ? "bg-amber-50/80 border-amber-300" : "bg-[#F8FAFC] border-[#E2E8F0]"}`}>
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={needPsyImmediate}
                      disabled={isAssessmentLocked}
                      onChange={(e) => setNeedPsyImmediate(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded accent-[#D97706] cursor-pointer shrink-0"
                    />
                    <div className="space-y-0.5">
                      <span className="block text-xs font-bold text-[#003B3A]">
                        Đề nghị Khảo sát Tâm lý ngay (B7A)
                      </span>
                      <span className="block text-[11px] font-medium text-slate-600 leading-snug">
                        Tích chọn khi cần khảo sát tâm lý trẻ ngay lập tức — Hệ thống tự động gửi email khẩn cho <strong>GV Tâm lý</strong> &amp; <strong>Tổ trưởng Tổ Tâm lý</strong> khi bấm Lưu.
                      </span>
                    </div>
                  </label>

                  {needPsyImmediate && (
                    <div className="pt-2 border-t border-amber-200/80 space-y-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                          Chọn GV Tâm lý (Tổ TLHN) — luôn đồng gửi Tổ trưởng Tổ Tâm lý
                        </label>
                        <select
                          value={selectedPsyTeacherId}
                          onChange={(e) => setSelectedPsyTeacherId(e.target.value)}
                          disabled={isAssessmentLocked}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                        >
                          <option value="">-- Gửi trực tiếp Tổ trưởng Tổ Tâm lý điều phối ngay --</option>
                          {psyTeachers.map((t: any) => (
                            <option key={t.id} value={t.userId || t.id}>
                              {t.fullName}{t.isHead ? " (Tổ trưởng Tổ Tâm lý)" : ""}{t.email ? ` — ${t.email}` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      {student.trialPsychologyEmailSentAt && (
                        <p className="text-[11px] font-semibold text-amber-800">
                          ✓ Đã gửi email khẩn lúc {new Date(student.trialPsychologyEmailSentAt).toLocaleString("vi-VN")} (bấm Lưu sẽ gửi lại cập nhật mới nhất).
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                    <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
                    <span>Lưu ý đặc biệt</span>
                  </label>
                  <textarea
                    value={devNote}
                    onChange={e => setDevNote(e.target.value)}
                    placeholder={isAssessmentLocked ? "Không có lưu ý đặc biệt" : "Những điểm cần lưu ý đặc biệt..."}
                    disabled={isAssessmentLocked}
                    className="w-full p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:border-[#E11D48] focus:bg-white focus:ring-2 focus:ring-rose-500/15 text-xs font-medium text-slate-700 transition-all h-20 resize-none disabled:opacity-70 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="space-y-2 pt-1 border-t border-[#F1F5F9]">
                  <label className="block text-xs font-bold text-[#003B3A]">
                    Kết quả khảo sát chung
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      {
                        value: "DAT",
                        label: "Đạt",
                        active: "bg-[#059669] text-white border-[#059669] shadow-xs",
                        idle: "bg-emerald-50/60 text-emerald-800 border-emerald-200 hover:bg-emerald-50",
                      },
                      {
                        value: "HOC_THU",
                        label: "Học thử",
                        active: "bg-[#D97706] text-white border-[#D97706] shadow-xs",
                        idle: "bg-amber-50/60 text-amber-900 border-amber-200 hover:bg-amber-50",
                      },
                      {
                        value: "KHONG_DAT",
                        label: "Không đạt",
                        active: "bg-[#E11D48] text-white border-[#E11D48] shadow-xs",
                        idle: "bg-rose-50/60 text-rose-800 border-rose-200 hover:bg-rose-50",
                      },
                    ].map((opt) => {
                      const isSelected = devResult === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isAssessmentLocked}
                          onClick={() => setDevResult(isSelected ? "" : opt.value)}
                          className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            isSelected ? opt.active : opt.idle
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                  {!devResult && (
                    <p className="text-[11px] text-slate-400">Đang ở trạng thái: Chưa chọn kết quả chung</p>
                  )}
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Lược sử đánh giá mầm non block */}
          {(() => {
            const pastAssessments = historyList.filter((h: any) => h.id !== student.id);
            if (pastAssessments.length === 0) return null;
            return (
              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 space-y-4">
                <h3 className="text-[12px] font-black text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                  <ClipboardList className="w-4 h-4 text-teal-700" /> Lược sử đánh giá mầm non
                  <span className="text-[10px] font-bold text-teal-800 ml-auto text-xs font-semibold">{pastAssessments.length} đợt</span>
                </h3>
                {loadingHistory ? (
                  <div className="text-xs text-slate-500 py-2">Đang tải lược sử...</div>
                ) : (
                  <div className="space-y-3">
                    {pastAssessments.map((histRec: any) => {
                      const isExpanded = expandedHistoryId === histRec.id;
                      return (
                        <div key={histRec.id} className="overflow-hidden shadow-xs text-xs font-semibold">
                          <div 
                            onClick={() => setExpandedHistoryId(isExpanded ? null : histRec.id)}
                            className="flex flex-col p-4 cursor-pointer gap-2 hover:bg-slate-50/40 transition-all text-xs font-semibold"
                          >
                            <div className="flex items-start justify-between">
                              <h4 className="font-bold text-slate-800 text-xs">{histRec.period?.name || "Kỳ khảo sát"}</h4>
                              <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                                histRec.devAssessmentResult === "DAT" ? "bg-emerald-50 text-emerald-700 border border-emerald-250" :
                                histRec.devAssessmentResult === "KHONG_DAT" ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-[#48BFE3]"
                              }`}>
                                {histRec.devAssessmentResult === "DAT" ? "Đạt" : histRec.devAssessmentResult === "KHONG_DAT" ? "Không Đạt" : histRec.devAssessmentResult === "HOC_THU" ? "Học thử" : "Chưa đánh giá"}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500">
                              Đợt: <span className="font-semibold">{histRec.batch?.name || "Khảo sát lẻ"}</span> | 
                              Ngày: <span className="font-semibold">{histRec.createdAt ? new Date(histRec.createdAt).toLocaleDateString("vi-VN") : "—"}</span>
                            </p>
                          </div>

                          {isExpanded && (
                            <div className="p-4 space-y-3 text-xs text-xs font-semibold">
                              {histRec.devProfessionalComment && (
                                <div>
                                  <span className="font-bold text-slate-600 block">Đánh giá chuyên môn:</span>
                                  <p className="text-slate-700 mt-0.5 italic">"{histRec.devProfessionalComment}"</p>
                                </div>
                              )}
                              {histRec.devPsychologyComment && (
                                <div>
                                  <span className="font-bold text-slate-600 block">Đánh giá tâm lý:</span>
                                  <p className="text-slate-700 mt-0.5 italic">"{histRec.devPsychologyComment}"</p>
                                </div>
                              )}
                              {histRec.devImportantNote && (
                                <div>
                                  <span className="font-bold text-slate-600 block">Lưu ý quan trọng:</span>
                                  <p className="text-slate-700 mt-0.5 italic">"{histRec.devImportantNote}"</p>
                                </div>
                              )}
                              {histRec.scores && histRec.scores.length > 0 && (
                                <div className="pt-2 border-t border-slate-200">
                                  <span className="font-bold text-slate-600 block mb-1">Kết quả tiêu chí chi tiết:</span>
                                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                                    <div className="text-emerald-800 p-2 text-xs font-semibold">
                                      ✓ Đạt: <span className="font-bold">{histRec.scores.filter((s: any) => s.result === "DAT").length}</span>
                                    </div>
                                    <div className="text-rose-800 p-2 text-xs font-semibold">
                                      ✗ Không đạt: <span className="font-bold">{histRec.scores.filter((s: any) => s.result === "KHONG_DAT").length}</span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Floating Save Action Bar at the bottom */}
      {!isAssessmentLocked && (
        <div className="fixed bottom-0 left-0 right-0 z-[60] bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-6 py-3.5 flex flex-wrap justify-between items-center gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
          <div className="hidden sm:block text-xs font-medium text-slate-500">
            Bấm <strong>Lưu nháp</strong> hoặc <strong>Xác nhận hoàn thành &amp; Ký số</strong> để đồng bộ kết quả về Hồ sơ Mầm non.
          </div>
          <div className="flex flex-wrap gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-600 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={savingEval}
              className="px-4 py-2.5 bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#00A19A] text-[#003B3A] font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-[#008B85]" />
              Lưu nháp
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={savingEval}
              className="px-6 py-2.5 bg-[#003B3A] hover:bg-[#005854] text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {savingEval ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
              )}
              {student.isPreschoolProbation
                ? "Xác nhận hoàn thành & Ký số (B6)"
                : "Xác nhận hoàn thành & Ký số (B5/B4B)"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
