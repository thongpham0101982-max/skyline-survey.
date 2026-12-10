"use client"

import React, { useEffect, useState } from "react"
import {
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Stethoscope,
  ClipboardCheck,
  Brain,
  CalendarPlus,
  Send,
  FileText,
  Archive,
  History,
  Printer,
  ArrowRight,
  Lock,
  PenTool,
  ShieldCheck,
} from "lucide-react"
import {
  EVALUATION_FORM_CODES,
  PRESCHOOL_FORM_REGISTRY,
  PRESCHOOL_WORKFLOW_STATUS_META,
  PreschoolWorkflowStatus,
  addBusinessDays,
  isPreschoolHeightCriterion,
  isPreschoolPhysicalCriterion,
  isPreschoolWeightCriterion,
  parsePreschoolPhysicalNote,
} from "@/lib/preschool-workflow"
import { getProbationAgeGroup } from "@/lib/preschool"
import { PreschoolPrintableDocument } from "./PreschoolPrintableDocument"

interface Props {
  studentId: string | null
  initialTab?: DrawerTab
  singleTabOnly?: boolean
  onClose: () => void
  onUpdated: () => void
  staffUsers: Array<{ id: string; fullName: string; email: string; role: string }>
}

type DrawerTab = "intake" | "health" | "evaluation" | "trial" | "psychology" | "review" | "letters" | "history"

export function PreschoolDossierDrawer({ studentId, initialTab, singleTabOnly = false, onClose, onUpdated, staffUsers }: Props) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dossier, setDossier] = useState<any>(null)
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<DrawerTab>("intake")
  const [printDoc, setPrintDoc] = useState<"LETTER_17" | "LETTER_04" | "EVALUATION_FORM" | "PSYCHOLOGY_09" | null>(null)

  // Local form states
  const [intakeMode, setIntakeMode] = useState<"KHAO_SAT_MOI" | "HOC_TRAI_NGHIEM">("KHAO_SAT_MOI")
  const [assignedTeacherId, setAssignedTeacherId] = useState("")
  const [assignedMedicalId, setAssignedMedicalId] = useState("")
  const [assignedPsychologistId, setAssignedPsychologistId] = useState("")

  // B4A Health
  const [heightCm, setHeightCm] = useState("")
  const [weightKg, setWeightKg] = useState("")
  const [physicalStatus, setPhysicalStatus] = useState("BINH_THUONG")
  const [physicalNote, setPhysicalNote] = useState("")

  // B5 / B4B / B8 Evaluation
  const [selectedFormCode, setSelectedFormCode] = useState("")
  const [criteriaRatings, setCriteriaRatings] = useState<Record<string, { result: string; note: string }>>({})
  const [generalComment, setGeneralComment] = useState("")
  const [experienceObservation, setExperienceObservation] = useState("")

  // B5/B4B Integrated Phiếu đánh giá phát triển
  const [devScoresMap, setDevScoresMap] = useState<Record<string, { result: string; note: string }>>({})
  const [devProfComment, setDevProfComment] = useState("")
  const [devPsyComment, setDevPsyComment] = useState("")
  const [devImportantNote, setDevImportantNote] = useState("")

  // B6 Trial (Phân công học trải nghiệm, Kết quả học trải nghiệm & Sàng lọc tâm lý)
  const [trialClass, setTrialClass] = useState("")
  const [trialTeacher, setTrialTeacher] = useState("")
  const [trialPeriod, setTrialPeriod] = useState("")
  const [trialResult, setTrialResult] = useState("")
  const [trialComment, setTrialComment] = useState("")
  const [trialBghStatus, setTrialBghStatus] = useState("")
  const [trialBghComment, setTrialBghComment] = useState("")
  const [trialPsyScreening, setTrialPsyScreening] = useState(false)
  const [trialPsyId, setTrialPsyId] = useState("")
  const [trialPsyNote, setTrialPsyNote] = useState("")
  const [trialCriteriaMap, setTrialCriteriaMap] = useState<Record<string, { trialResult: string; evaluator: string; psyFlag: boolean }>>({})
  const [trialFilterMode, setTrialFilterMode] = useState<"ALL" | "UNSCORED" | "ATTENTION">("ALL")
  const [trialAreaFilter, setTrialAreaFilter] = useState<string>("ALL")
  const [probationCriteriaList, setProbationCriteriaList] = useState<Array<{ code: string; area: string; name: string }>>([])

  // B7A Psychology (BM.KTĐBCL.09)
  const [psyRatings, setPsyRatings] = useState<Record<string, { result: string; note: string }>>({})
  const [psyConclusion, setPsyConclusion] = useState("")
  const [msTeamsReported, setMsTeamsReported] = useState(false)
  const [msTeamsReportNote, setMsTeamsReportNote] = useState("")

  // B7B Follow-up scheduling (>= 2 business days)
  const [followUpDate, setFollowUpDate] = useState(() => addBusinessDays(new Date(), 2).toISOString().slice(0, 16))
  const [followUpNote, setFollowUpNote] = useState("")

  // B6/B9A Review & B10 Approval
  const [reviewDecision, setReviewDecision] = useState("DE_XUAT_DAT")
  const [reviewComment, setReviewComment] = useState("")
  const [gdcsComment, setGdcsComment] = useState("")
  const [approvalEmailTo, setApprovalEmailTo] = useState("")
  const [approvalEmailName, setApprovalEmailName] = useState("Giám đốc Điều hành Cơ sở")
  const [emailPreview, setEmailPreview] = useState<{ open: boolean; to: string; subject: string; html: string }>({
    open: false,
    to: "",
    subject: "",
    html: "",
  })

  // B11–B13
  const [parentConsultNote, setParentConsultNote] = useState("")
  const [deliveryNote, setDeliveryNote] = useState("")
  const [archiveNote, setArchiveNote] = useState("")

  const fetchDossier = async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/preschool-workflow/${id}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Không thể tải hồ sơ.")
      setDossier(data)
      const latest = data.activeRound || data.rounds?.[data.rounds.length - 1] || null
      setSelectedRoundId(latest?.id || null)
      hydrateRoundFields(data.student, latest, data.suggestion, data.legacyDevSummary)
    } catch (err: any) {
      setError(err?.message || "Lỗi tải dữ liệu.")
    } finally {
      setLoading(false)
    }
  }

  const hydrateRoundFields = (student: any, round: any, suggestion: any, legacyDev?: any) => {
    setIntakeMode(student?.intakeMode === "HOC_TRAI_NGHIEM" ? "HOC_TRAI_NGHIEM" : "KHAO_SAT_MOI")
    setAssignedTeacherId(round?.assignedTeacherId || "")
    setAssignedMedicalId(round?.assignedMedicalId || "")
    setAssignedPsychologistId(round?.assignedPsychologistId || "")

    const effHeight = round?.heightCm != null ? round.heightCm : legacyDev?.heightCm ?? null
    const effWeight = round?.weightKg != null ? round.weightKg : legacyDev?.weightKg ?? null
    setHeightCm(effHeight != null ? String(effHeight) : "")
    setWeightKg(effWeight != null ? String(effWeight) : "")
    setPhysicalStatus(round?.physicalStatus && round.physicalStatus !== "DA_KIEM_TRA_AN_CHI_TIET" ? round.physicalStatus : "BINH_THUONG")
    setPhysicalNote(round?.physicalNote || "")

    const fCode = round?.formCode || suggestion?.suggestedFormCode || "BM.KTĐBCL.01"
    setSelectedFormCode(fCode)
    setGeneralComment(round?.generalComment || "")
    setExperienceObservation(round?.experienceObservation || "")

    // Hydrate integrated Phiếu đánh giá phát triển (B5/B4B)
    const nextDevMap: Record<string, { result: string; note: string }> = {}
    const devRows: any[] =
      Array.isArray(legacyDev?.availableCriteria) && legacyDev.availableCriteria.length > 0
        ? legacyDev.availableCriteria
        : Array.isArray(legacyDev?.scores)
          ? legacyDev.scores
          : []
    for (const row of devRows) {
      const cid = row.criteriaId || row.id
      if (!cid) continue
      nextDevMap[cid] = { result: row.result || "", note: row.note || "" }
    }
    setDevScoresMap(nextDevMap)
    setDevProfComment(student?.devProfessionalComment || round?.generalComment || "")
    setDevPsyComment(student?.devPsychologyComment || "")
    setDevImportantNote(student?.devImportantNote || "")

    const parsedCrit: Record<string, { result: string; note: string }> = {}
    try {
      if (round?.criteriaPayloadJson) {
        const p = JSON.parse(round.criteriaPayloadJson)
        for (const c of p.criteria || []) {
          parsedCrit[c.code] = { result: c.result || "", note: c.note || "" }
        }
      }
    } catch {}
    setCriteriaRatings(parsedCrit)

    const parsedPsy: Record<string, { result: string; note: string }> = {}
    let psyConc = ""
    try {
      if (round?.psychologyPayloadJson) {
        const p = JSON.parse(round.psychologyPayloadJson)
        for (const c of p.criteria || []) {
          parsedPsy[c.code] = { result: c.result || "", note: c.note || "" }
        }
        psyConc = p.conclusionNote || ""
      }
    } catch {}
    setPsyRatings(parsedPsy)
    setPsyConclusion(psyConc || student?.trialPsychologyFeedback || student?.trialPsychologyConclusion || student?.devPsychologyComment || "")
    setMsTeamsReported(Boolean(round?.msTeamsReported))
    setMsTeamsReportNote(round?.msTeamsReportNote || "")

    const fallbackReviewDecision =
      round?.reviewDecision ||
      (student?.bghApprovalStatus === "DE_XUAT_DAT" ||
      student?.bghApprovalStatus === "DAT" ||
      student?.bghApprovalStatus === "DAT_MIEN_HOC_THU"
        ? "DE_XUAT_DAT"
        : student?.bghApprovalStatus === "DE_XUAT_CHUA_DAT" ||
            student?.bghApprovalStatus === "KHONG_DAT" ||
            student?.bghApprovalStatus === "CHUA_DAT"
          ? "DE_XUAT_CHUA_DAT"
          : student?.bghApprovalStatus === "HEN_TRAI_NGHIEM" || student?.bghApprovalStatus === "DAT_HOC_THU"
            ? "HEN_TRAI_NGHIEM_BO_SUNG"
            : "DE_XUAT_DAT")

    setReviewDecision(fallbackReviewDecision)
    setReviewComment(round?.reviewComment || student?.bghApprovalComment || "")
    setGdcsComment(round?.gdcsComment || student?.gdcsApprovalComment || "")
    setParentConsultNote(student?.parentConsultationNote || "")
    setDeliveryNote(student?.resultDeliveryNote || "")
    setArchiveNote(student?.archiveNote || "")

    // Hydrate B6 Trial & Psychology Screening
    setTrialClass(student?.probationaryClass || "")
    setTrialTeacher(student?.probationaryTeacher || "")
    setTrialPeriod(student?.probationaryPeriod || "")
    setTrialResult(student?.probationaryResult || "")
    setTrialComment(student?.probationaryComment || "")
    setTrialBghStatus(student?.probationaryBghStatus || "")
    setTrialBghComment(student?.probationaryBghComment || "")
    setTrialPsyScreening(Boolean(Number(student?.trialPsychologyScreening || 0)))
    setTrialPsyId(student?.trialPsychologistId || round?.assignedPsychologistId || "")
    setTrialPsyNote(student?.trialPsychologyFeedback || "")
    const parsedTrialMap: Record<string, { trialResult: string; evaluator: string; psyFlag: boolean }> = {}
    try {
      if (student?.trialPsychologyCriteriaJson) {
        const raw = JSON.parse(student.trialPsychologyCriteriaJson)
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
          for (const [k, v] of Object.entries(raw as Record<string, any>)) {
            if (typeof v === "boolean") {
              parsedTrialMap[k] = { trialResult: "", evaluator: student?.probationaryTeacher || "", psyFlag: v }
            } else if (v && typeof v === "object") {
              parsedTrialMap[k] = {
                trialResult: String(v.trialResult || ""),
                evaluator: String(v.evaluator || student?.probationaryTeacher || ""),
                psyFlag: Boolean(v.psyFlag),
              }
            }
          }
        }
      }
    } catch {}
    setTrialCriteriaMap(parsedTrialMap)
  }

  useEffect(() => {
    if (studentId) {
      setNotice(null)
      setActiveTab(initialTab || "intake")
      fetchDossier(studentId)
    }
  }, [studentId, initialTab])

  // Đồng bộ Tiêu chí Học thử / Trải nghiệm (PROBATION) từ Cấu hình Khảo sát Mầm non theo đúng nhóm tuổi của trẻ
  useEffect(() => {
    const grade = dossier?.student?.grade
    if (!studentId || !grade) {
      setProbationCriteriaList([])
      return
    }
    const probAge = getProbationAgeGroup(grade)
    let cancelled = false
    fetch(`/api/preschool-dev-areas?type=PROBATION&ageGroup=${encodeURIComponent(probAge)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((areas: any[]) => {
        if (cancelled || !Array.isArray(areas)) return
        const flat: Array<{ code: string; area: string; name: string }> = []
        for (const a of areas) {
          for (const c of a.criteria || []) {
            flat.push({
              code: c.code || c.id,
              area: a.name || "Đánh giá học trải nghiệm",
              name: c.name || "—",
            })
          }
        }
        setProbationCriteriaList(flat)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [studentId, dossier?.student?.grade])

  if (!studentId) return null

  const student = dossier?.student
  const rounds: any[] = dossier?.rounds || []
  const viewingRound = rounds.find((r) => r.id === selectedRoundId) || dossier?.activeRound || null
  const isViewingLatest = !viewingRound || viewingRound.id === dossier?.activeRound?.id
  const perms = dossier?.viewerPermissions || {}
  const gate = dossier?.preApprovalGate || { ready: false, missing: [] }
  const suggestion = dossier?.suggestion
  const wfStatus = (student?.workflowStatus || "DA_HEN") as PreschoolWorkflowStatus
  const statusMeta = PRESCHOOL_WORKFLOW_STATUS_META[wfStatus] || PRESCHOOL_WORKFLOW_STATUS_META.DA_HEN

  const runAction = async (payload: Record<string, any>, successMsg: string) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/preschool-workflow/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, roundId: viewingRound?.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        const detail = Array.isArray(data.missing) ? ` ${data.missing.join(" ")}` : ""
        throw new Error((data.error || "Thao tác thất bại.") + detail)
      }
      setNotice(successMsg)
      await fetchDossier(studentId)
      onUpdated()
    } catch (err: any) {
      setError(err?.message || "Lỗi cập nhật.")
    } finally {
      setSaving(false)
    }
  }

  // Compute the single primary CTA appropriate for current workflowStatus
  const getPrimaryCta = (): { label: string; onClick: () => void; disabled?: boolean } | null => {
    if (!student || !isViewingLatest) return null
    if (wfStatus === "DA_HEN" && perms.canConfirmIntake) {
      return {
        label: "B3: Xác nhận đón trẻ & Bắt đầu",
        onClick: () => runAction({ action: "CONFIRM_INTAKE", intakeMode }, "Đã xác nhận đón trẻ và chuyển sang Đang đánh giá."),
      }
    }
    if (wfStatus === "DANG_DANH_GIA") {
      if (viewingRound?.roundType === "KHAO_SAT_MOI" && !viewingRound?.medicalCheckedAt && perms.canEditHealth) {
        return { label: "Mở bước B4A: Y tế kiểm tra thể chất", onClick: () => setActiveTab("health") }
      }
      if (!viewingRound?.teacherSubmittedAt && perms.canEditEvaluation) {
        return { label: "Mở bước B5/B4B: Nhập đánh giá / quan sát", onClick: () => setActiveTab("evaluation") }
      }
      if (perms.canReviewB6B9A) {
        return { label: "Mở bước B6/B9A: Nhóm trưởng MN rà soát", onClick: () => setActiveTab("review") }
      }
    }
    if (wfStatus === "CHO_PHONG_VAN_TAM_LY") {
      return { label: "Mở bước B7A: Phiếu tâm lý BM.KTĐBCL.09", onClick: () => setActiveTab("psychology") }
    }
    if (wfStatus === "CHO_TRAI_NGHIEM") {
      return { label: "Mở bước B8: Ghi quan sát trải nghiệm", onClick: () => setActiveTab("evaluation") }
    }
    if (wfStatus === "CHO_DUYET" && perms.canApproveB10) {
      return { label: "Mở bước B10: Phê duyệt Đạt / Chưa đạt", onClick: () => setActiveTab("review"), disabled: !gate.ready }
    }
    if (wfStatus === "DA_DUYET") {
      return { label: "Mở bước B11–B12: Xuất thư & Trả kết quả", onClick: () => setActiveTab("letters") }
    }
    if (wfStatus === "DA_TRA_KET_QUA" && perms.canArchive) {
      return {
        label: "B13: Hoàn tất lưu hồ sơ",
        onClick: () => runAction({ action: "ARCHIVE_RECORD", note: archiveNote }, "Đã hoàn tất lưu hồ sơ (B13)."),
      }
    }
    return null
  }

  const primaryCta = getPrimaryCta()
  const activeFormDef = PRESCHOOL_FORM_REGISTRY[selectedFormCode] || PRESCHOOL_FORM_REGISTRY["BM.KTĐBCL.01"]
  const psyFormDef = PRESCHOOL_FORM_REGISTRY["BM.KTĐBCL.09"]

  const staffDir = dossier?.staffDirectory || null
  const legacyDev = dossier?.legacyDevSummary || null

  const allDirectoryUsers: Array<{ id: string; fullName: string; email: string; role: string; departmentName?: string; homeroomClasses?: string[] }> = staffDir
    ? [
        ...(staffDir.homeroomTeachers || []),
        ...(staffDir.medicalStaff || []),
        ...(staffDir.psychologyStaff || []),
        ...(staffDir.otherStaff || []),
      ]
    : staffUsers

  const formatStaffOptionLabel = (u: any) => {
    const extras: string[] = []
    if (Array.isArray(u.homeroomClasses) && u.homeroomClasses.length > 0) {
      extras.push(`GVCN ${u.homeroomClasses.join(", ")}`)
    }
    if (u.departmentName) {
      extras.push(u.departmentName)
    } else if (u.role) {
      extras.push(u.role)
    }
    return extras.length > 0 ? `${u.fullName} (${extras.join(" · ")})` : u.fullName
  }

  // Tính toán nhân sự hiệu lực & trạng thái hoàn thành / đang đợi của từng bước
  const effectiveTeacherName =
    viewingRound?.assignedTeacherName ||
    viewingRound?.teacherUserName ||
    (legacyDev?.assignedTeachersFromBatch?.length ? legacyDev.assignedTeachersFromBatch.join(", ") : "") ||
    "Chưa phân công"

  const effectiveMedicalName =
    viewingRound?.assignedMedicalName ||
    viewingRound?.medicalUserName ||
    (legacyDev?.assignedMedicalFromBatch?.length ? legacyDev.assignedMedicalFromBatch.join(", ") : "") ||
    "Chưa phân công"

  const hasHealthResult = Boolean(
    viewingRound?.medicalCheckedAt ||
      (viewingRound?.heightCm > 0 && viewingRound?.weightKg > 0) ||
      (legacyDev?.heightCm > 0 && legacyDev?.weightKg > 0)
  )
  const hasEvalResult = Boolean(
    viewingRound?.teacherSubmittedAt ||
      (legacyDev?.totalScored || 0) > 0 ||
      Object.values(criteriaRatings).some((c) => Boolean(c.result))
  )
  const hasPsyResult = Boolean(viewingRound?.psychologySubmittedAt)
  const hasReviewDone = Boolean(student?.finalApprovedOutcome || student?.gdcsApprovalStatus)
  const hasLettersDone = Boolean(student?.archivedAt || student?.resultDeliveredAt)

  type StepStatus = "done" | "waiting" | "optional" | "pending"
  const stepStatusMap: Record<DrawerTab, { status: StepStatus; label: string }> = {
    intake:
      wfStatus !== "DA_HEN" || viewingRound?.intakeConfirmedAt
        ? { status: "done", label: "Đã hoàn thành" }
        : { status: "waiting", label: "Đang đợi đón trẻ" },
    health:
      viewingRound?.roundType === "HOC_TRAI_NGHIEM"
        ? { status: "optional", label: "Không bắt buộc" }
        : hasHealthResult
          ? { status: "done", label: "Đã hoàn thành" }
          : { status: "waiting", label: "Đang đợi Y tế" },
    evaluation: hasEvalResult
      ? { status: "done", label: "Đã hoàn thành" }
      : { status: "waiting", label: "Đang đợi GV đánh giá" },
    trial:
      student?.probationaryBghStatus || student?.probationaryResult
        ? { status: "done", label: "Đã có KQ học trải nghiệm" }
        : student?.probationaryTeacher || student?.probationaryClass || String(student?.bghApprovalStatus || "").includes("HOC_THU")
          ? { status: "waiting", label: "Đang học trải nghiệm" }
          : { status: "optional", label: "Khi học trải nghiệm" },
    psychology: hasPsyResult
      ? { status: "done", label: "Đã hoàn thành" }
      : wfStatus === "CHO_PHONG_VAN_TAM_LY"
        ? { status: "waiting", label: "Đang đợi Tâm lý" }
        : { status: "optional", label: "Khi cần" },
    review: hasReviewDone
      ? { status: "done", label: "Đã hoàn thành" }
      : wfStatus === "CHO_DUYET" || student?.bghApprovalStatus || hasEvalResult
        ? { status: "waiting", label: "Đang đợi duyệt" }
        : { status: "pending", label: "Chờ bước trước" },
    letters: hasLettersDone
      ? { status: "done", label: "Đã hoàn thành" }
      : wfStatus === "DA_DUYET" || wfStatus === "DA_TRA_KET_QUA"
        ? { status: "waiting", label: "Đang đợi trả KQ" }
        : { status: "pending", label: "Chờ bước trước" },
    history: { status: "optional", label: "" },
  }

  const tabs: Array<{ id: DrawerTab; label: string; icon: any }> = [
    { id: "intake", label: "1. Tiếp nhận", icon: ClipboardCheck },
    { id: "health", label: "2. Y tế", icon: Stethoscope },
    { id: "evaluation", label: "3. Đánh giá phát triển", icon: FileText },
    { id: "trial", label: "4. Học trải nghiệm", icon: CalendarPlus },
    { id: "psychology", label: "5. Tâm lý", icon: Brain },
    { id: "review", label: "6. Phê duyệt", icon: CheckCircle2 },
    { id: "letters", label: "7. Thư & Lưu hồ sơ", icon: Archive },
    { id: "history", label: "Lịch sử", icon: History },
  ]

  const completedStepLabels = tabs
    .filter((t) => t.id !== "history" && stepStatusMap[t.id].status === "done")
    .map((t) => t.label.split(" ")[0])
  const waitingStepLabels = tabs
    .filter((t) => t.id !== "history" && stepStatusMap[t.id].status === "waiting")
    .map((t) => t.label)

  const stepSignatures: Record<string, any> = dossier?.stepSignatures || {}

  const renderStepSignBox = (stepCode: string, stepLabel: string, subtitle: string) => {
    const sig = stepSignatures[stepCode]
    return (
      <div
        className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
          sig
            ? "border-emerald-200 bg-emerald-50/50"
            : "border-[#E2E8F0] bg-[#F8FAFC]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                sig ? "bg-emerald-600 text-white" : "bg-[#003B3A] text-[#5EEAD4]"
              }`}
            >
              {sig ? <ShieldCheck className="w-4 h-4" /> : <PenTool className="w-4 h-4" />}
            </div>
            <div>
              <div className="font-bold text-[#003B3A] flex flex-wrap items-center gap-2">
                <span>Xác nhận hoàn thành &amp; Ký số — {stepLabel}</span>
                {sig ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    ✓ Đã ký số
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    ● Chưa ký xác nhận
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
            </div>
          </div>

          {isViewingLatest && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                runAction(
                  {
                    action: "SIGN_AND_COMPLETE_STEP",
                    stepCode,
                    stepLabel,
                  },
                  `Đã xác nhận hoàn thành & ký số thành công cho ${stepLabel}.`
                )
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                sig
                  ? "bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                  : "bg-[#003B3A] hover:bg-[#005854] text-white shadow-2xs"
              }`}
            >
              <PenTool className={`w-3.5 h-3.5 ${sig ? "text-emerald-600" : "text-[#5EEAD4]"}`} />
              <span>{sig ? "Ký xác nhận lại" : "Xác nhận hoàn thành & Ký số"}</span>
            </button>
          )}
        </div>

        {sig && (
          <div className="rounded-xl bg-white border border-emerald-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] tabular-nums">
            <div className="space-y-0.5">
              <div className="text-slate-700">
                Người ký: <strong className="text-[#003B3A]">{sig.signerName}</strong>
                {sig.signerRole ? <span className="text-slate-500"> ({sig.signerRole})</span> : null}
              </div>
              <div className="text-slate-500">
                Thời gian ký:{" "}
                <strong className="text-slate-700">
                  {sig.signedAt ? new Date(sig.signedAt).toLocaleString("vi-VN") : "—"}
                </strong>
                {sig.signatureHash ? (
                  <>
                    {" · "}Mã xác thực:{" "}
                    <code className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/70">
                      {sig.signatureHash}
                    </code>
                  </>
                ) : null}
              </div>
            </div>
            {sig.signatureImageUrl && (
              <img
                src={sig.signatureImageUrl}
                alt={`Chữ ký số ${sig.signerName}`}
                className="h-10 max-w-[140px] object-contain border border-slate-200 rounded-lg bg-white px-2 py-0.5"
              />
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs">
        <div className="bg-[#F8FAFC] w-full max-w-4xl h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#003B3A] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#5EEAD4] font-medium">
                <span>Hồ sơ Khảo sát Mầm non 2026</span>
                <span>·</span>
                <span className="tabular-nums">{student?.studentCode || "..."}</span>
                {student && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}>
                    {statusMeta.label}
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold mt-0.5">
                {student?.fullName || "Đang tải hồ sơ..."}
                {student?.finalApprovedOutcome && (
                  <span
                    className={`ml-2.5 text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                      student.finalApprovedOutcome === "DAT"
                        ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                        : "bg-rose-500/20 text-rose-200 border border-rose-400/40"
                    }`}
                  >
                    Kết quả: {student.finalApprovedOutcome === "DAT" ? "Đạt" : "Chưa đạt"}
                  </span>
                )}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {primaryCta && (
                <button
                  type="button"
                  disabled={saving || primaryCta.disabled}
                  onClick={primaryCta.onClick}
                  className="px-3.5 py-2 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {primaryCta.label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-teal-100 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Round Timeline Strip (ẩn khi mở chế độ chỉ xem 1 tab riêng B6/B7) */}
          {!singleTabOnly && rounds.length > 0 && (
            <div className="bg-white border-b border-[#E2E8F0] px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-xs font-semibold text-slate-500 shrink-0">Lịch sử các lần:</span>
              {rounds.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoundId(r.id)
                    hydrateRoundFields(student, r, suggestion)
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors shrink-0 tabular-nums cursor-pointer ${
                    viewingRound?.id === r.id
                      ? "bg-[#003B3A] text-white border-[#003B3A]"
                      : "bg-slate-50 text-slate-700 border-[#E2E8F0] hover:bg-slate-100"
                  }`}
                >
                  Lần {r.roundNumber} · {r.roundType}
                  {r.formCode ? ` (${r.formCode})` : ""}
                </button>
              ))}
            </div>
          )}

          {/* Navigation Tabs (chỉ hiển thị đúng 1 tab khi singleTabOnly=true) */}
          {singleTabOnly ? (
            <div className="bg-white border-b border-[#E2E8F0] px-6 py-2.5 flex items-center justify-between gap-2">
              {(() => {
                const curTab = tabs.find((t) => t.id === activeTab)
                const Icon = curTab?.icon
                return (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#003B3A]">
                    {Icon && <Icon className="w-4 h-4 text-[#00A19A]" />}
                    <span>{curTab?.label || activeTab}</span>
                  </div>
                )
              })()}
            </div>
          ) : (
            <div className="bg-white border-b border-[#E2E8F0] px-4 flex items-center gap-1 overflow-x-auto">
              {tabs.map((t) => {
                const Icon = t.icon
                const active = activeTab === t.id
                const st = stepStatusMap[t.id]
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "border-[#003B3A] text-[#003B3A]"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                    {t.id !== "history" && st.status === "done" && (
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold" title="Đã hoàn thành">
                        ✓
                      </span>
                    )}
                    {t.id !== "history" && st.status === "waiting" && (
                      <span className="inline-block w-2 h-2 rounded-full bg-amber-500" title={st.label} />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Workflow Progress Summary Strip */}
          {!singleTabOnly && !loading && student && (
            <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-6 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Đã hoàn thành ({completedStepLabels.length}):{" "}
                <strong className="text-slate-800">{completedStepLabels.length > 0 ? completedStepLabels.join(", ") : "Chưa có"}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Đang đợi ({waitingStepLabels.length}):{" "}
                <strong className="text-slate-800">{waitingStepLabels.length > 0 ? waitingStepLabels.join(" · ") : "Không còn bước chờ"}</strong>
              </span>
            </div>
          )}

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {loading && (
              <div className="flex items-center justify-center py-16 text-slate-500 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                Đang tải chi tiết hồ sơ...
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 font-medium">
                {notice}
              </div>
            )}

            {!loading && student && !isViewingLatest && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                Bạn đang xem lại dữ liệu lịch sử <strong>Lần {viewingRound?.roundNumber}</strong>. Chọn lần mới nhất để thao tác tiếp quy trình.
              </div>
            )}

            {/* TAB 1: B1–B3 INTAKE & ASSIGNMENT */}
            {!loading && student && activeTab === "intake" && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 grid grid-cols-2 md:grid-cols-3 gap-4 text-xs tabular-nums">
                  <div><span className="text-slate-500 block">Họ tên trẻ</span><strong className="text-slate-900">{student.fullName}</strong></div>
                  <div><span className="text-slate-500 block">Ngày sinh</span><strong>{student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString("vi-VN") : "—"}</strong></div>
                  <div><span className="text-slate-500 block">Cơ sở</span><strong>{student.registeredCampus || student.admissionCampus || "—"}</strong></div>
                  <div><span className="text-slate-500 block">Nhóm tuổi / Lớp</span><strong>{student.grade || "—"}</strong></div>
                  <div><span className="text-slate-500 block">Hệ đăng ký</span><strong>{student.surveySystem || "Hệ S"}</strong></div>
                  <div><span className="text-slate-500 block">Lịch hẹn</span><strong>{viewingRound?.scheduledAt ? new Date(viewingRound.scheduledAt).toLocaleString("vi-VN") : "—"}</strong></div>
                </div>

                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[#003B3A]">B3: Xác nhận đón trẻ & Hình thức thực hiện</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {(["KHAO_SAT_MOI", "HOC_TRAI_NGHIEM"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setIntakeMode(m)}
                        className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                          intakeMode === m
                            ? "border-[#003B3A] bg-[#F0FDFA] text-[#003B3A]"
                            : "border-[#E2E8F0] bg-white text-slate-600"
                        }`}
                      >
                        <div className="font-bold">{m === "KHAO_SAT_MOI" ? "Khảo sát mới (B4A–B6)" : "Học trải nghiệm (B4B)"}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {m === "KHAO_SAT_MOI"
                            ? "Y tế kiểm tra thể chất + GV đánh giá phiếu BM.KTĐBCL"
                            : "Trẻ vào lớp học trải nghiệm, GV ghi nhận quan sát → B9A"}
                        </div>
                      </button>
                    ))}
                  </div>
                  {perms.canConfirmIntake && isViewingLatest && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => runAction({ action: "CONFIRM_INTAKE", intakeMode }, "Đã xác nhận hình thức đón trẻ.")}
                      className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white text-xs font-semibold cursor-pointer"
                    >
                      Xác nhận đón trẻ ({intakeMode === "KHAO_SAT_MOI" ? "Khảo sát mới" : "Học trải nghiệm"})
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#003B3A]">Phân công nhân sự thực hiện</h3>
                    <span className="text-[11px] text-slate-500">
                      Ưu tiên nhóm đúng Tổ chuyên môn · Tổ Tâm lý chỉ chọn khi cần
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        GV đánh giá / Quan sát
                        <span className="ml-1 text-[10px] font-medium text-[#00736E]">(GVCN / Tổ Mầm non)</span>
                      </label>
                      <select
                        value={assignedTeacherId}
                        onChange={(e) => setAssignedTeacherId(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2 bg-white"
                      >
                        <option value="">Chưa phân công</option>
                        {staffDir ? (
                          <>
                            {staffDir.homeroomTeachers?.length > 0 && (
                              <optgroup label="GVCN lớp / Giáo viên Mầm non">
                                {staffDir.homeroomTeachers.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                            {staffDir.otherStaff?.length > 0 && (
                              <optgroup label="Nhân sự khác">
                                {staffDir.otherStaff.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        ) : (
                          staffUsers.map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                          ))
                        )}
                      </select>
                      {!assignedTeacherId && legacyDev?.assignedTeachersFromBatch?.length > 0 && (
                        <p className="text-[10px] text-[#00736E] mt-1">
                          Đang theo phân công đợt: <strong>{legacyDev.assignedTeachersFromBatch.join(", ")}</strong>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Y tế (B4A)
                        <span className="ml-1 text-[10px] font-medium text-[#00736E]">(Tổ Y tế)</span>
                      </label>
                      <select
                        value={assignedMedicalId}
                        onChange={(e) => setAssignedMedicalId(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2 bg-white"
                      >
                        <option value="">Chưa phân công</option>
                        {staffDir ? (
                          <>
                            {staffDir.medicalStaff?.length > 0 && (
                              <optgroup label="Tổ Y tế học đường">
                                {staffDir.medicalStaff.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                            {staffDir.otherStaff?.length > 0 && (
                              <optgroup label="Nhân sự khác">
                                {staffDir.otherStaff.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        ) : (
                          staffUsers.map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                          ))
                        )}
                      </select>
                      {!assignedMedicalId && legacyDev?.assignedMedicalFromBatch?.length > 0 && (
                        <p className="text-[10px] text-[#00736E] mt-1">
                          Đang theo phân công đợt: <strong>{legacyDev.assignedMedicalFromBatch.join(", ")}</strong>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tâm lý (B7A)
                        <span className="ml-1 text-[10px] font-medium text-amber-700">(Tổ Tâm lý · Khi cần)</span>
                      </label>
                      <select
                        value={assignedPsychologistId}
                        onChange={(e) => setAssignedPsychologistId(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2 bg-white"
                      >
                        <option value="">Không yêu cầu / Khi cần mới chọn</option>
                        {staffDir ? (
                          <>
                            {staffDir.psychologyStaff?.length > 0 && (
                              <optgroup label="Tổ Tâm lý học đường">
                                {staffDir.psychologyStaff.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                            {staffDir.otherStaff?.length > 0 && (
                              <optgroup label="Nhân sự khác">
                                {staffDir.otherStaff.map((u: any) => (
                                  <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        ) : (
                          staffUsers.map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                  {perms.canAssignStaff && isViewingLatest && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        const t = allDirectoryUsers.find((u) => u.id === assignedTeacherId)
                        const m = allDirectoryUsers.find((u) => u.id === assignedMedicalId)
                        const p = allDirectoryUsers.find((u) => u.id === assignedPsychologistId)
                        runAction(
                          {
                            action: "ASSIGN_STAFF",
                            assignedTeacherId: t?.id || null,
                            assignedTeacherName: t?.fullName || null,
                            assignedMedicalId: m?.id || null,
                            assignedMedicalName: m?.fullName || null,
                            assignedPsychologistId: p?.id || null,
                            assignedPsychologistName: p?.fullName || null,
                          },
                          "Đã cập nhật phân công nhân sự."
                        )
                      }}
                      className="px-4 py-2 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-semibold cursor-pointer"
                    >
                      Lưu phân công
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: B4A HEALTH */}
            {!loading && student && activeTab === "health" && (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#003B3A]">B4A: Y tế kiểm tra thể chất (Chiều cao · Cân nặng · Sức khỏe)</h3>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      hasHealthResult
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {hasHealthResult ? "✓ Đã hoàn thành" : "● Đang đợi Tổ Y tế"}
                  </span>
                </div>

                {/* Thẻ trạng thái nhân sự & kết quả B4A */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs tabular-nums">
                  <div>
                    <span className="text-[11px] text-slate-500 block">NV Tổ Y tế phân công</span>
                    <strong className="text-[#003B3A]">{effectiveMedicalName}</strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Trạng thái thực hiện</span>
                    <strong className={hasHealthResult ? "text-emerald-700" : "text-amber-700"}>
                      {viewingRound?.medicalCheckedAt
                        ? `Đã đo (${new Date(viewingRound.medicalCheckedAt).toLocaleString("vi-VN")})`
                        : hasHealthResult
                          ? "Đã ghi nhận chỉ số"
                          : "Chưa đo chiều cao / cân nặng"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Kết quả thể chất</span>
                    <strong className="text-slate-800">
                      {Number(heightCm) > 0 && Number(weightKg) > 0
                        ? `${heightCm} cm · ${weightKg} kg (BMI ${(Number(weightKg) / Math.pow(Number(heightCm) / 100, 2)).toFixed(1)})`
                        : "Chưa có dữ liệu"}
                    </strong>
                  </div>
                </div>

                {!perms.canViewHealth ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-slate-400" />
                    Chi tiết sức khỏe trẻ được giới hạn chỉ hiển thị cho bộ phận Y tế và nhân sự được phân công xử lý hồ sơ.
                  </div>
                ) : (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Chiều cao (cm) *</label>
                        <input
                          type="number"
                          step="0.1"
                          value={heightCm}
                          onChange={(e) => setHeightCm(e.target.value)}
                          placeholder="102.5"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Cân nặng (kg) *</label>
                        <input
                          type="number"
                          step="0.1"
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          placeholder="16.2"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Chỉ số BMI (tự động)</label>
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-bold text-[#003B3A]">
                          {Number(heightCm) > 0 && Number(weightKg) > 0
                            ? (Number(weightKg) / Math.pow(Number(heightCm) / 100, 2)).toFixed(1)
                            : "—"}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Kết quả kiểm tra thể chất</label>
                      <select
                        value={physicalStatus}
                        onChange={(e) => setPhysicalStatus(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                      >
                        <option value="BINH_THUONG">Bình thường, đủ sức khỏe tham gia khảo sát</option>
                        <option value="CAN_THEO_DOI">Cần theo dõi thêm về thể chất / dinh dưỡng</option>
                        <option value="LUU_Y_DAC_BIET">Có lưu ý y tế đặc biệt (dị ứng / bệnh nền)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ghi chú Y tế</label>
                      <textarea
                        rows={3}
                        value={physicalNote}
                        onChange={(e) => setPhysicalNote(e.target.value)}
                        placeholder="Ghi chú sức khỏe, dị ứng, lưu ý ăn uống / vận động..."
                        className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                      />
                    </div>

                    {perms.canEditHealth && isViewingLatest && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          runAction(
                            { action: "SAVE_HEALTH_CHECK", heightCm, weightKg, physicalStatus, physicalNote },
                            "Đã lưu kết quả kiểm tra thể chất (B4A)."
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer"
                      >
                        Lưu kết quả Y tế (B4A)
                      </button>
                    )}

                    <div className="pt-2">
                      {renderStepSignBox(
                        "B4A",
                        "B4A: Y tế kiểm tra thể chất",
                        "Nhân viên Y tế phụ trách xác nhận hoàn thành đo thể chất & ký số hồ sơ."
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: B5 / B4B / B8 EVALUATION */}
            {!loading && student && activeTab === "evaluation" && (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      {viewingRound?.roundType === "KHAO_SAT_MOI"
                        ? "B5: Giáo viên đánh giá theo biểu mẫu BM.KTĐBCL"
                        : viewingRound?.roundType === "HOC_TRAI_NGHIEM"
                          ? "B4B: Giáo viên ghi nhận quan sát Học trải nghiệm tại lớp"
                          : "B8: Ghi nhận kết quả quan sát buổi Trải nghiệm kết hợp tâm lý"}
                    </h3>
                    {viewingRound?.formCode && (
                      <p className="text-slate-500 mt-0.5">
                        Mẫu đang áp dụng: <strong>{viewingRound.formCode}</strong> (v{viewingRound.formVersion || "2026.1"})
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        hasEvalResult
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {hasEvalResult ? "✓ Đã hoàn thành" : "● Đang đợi GV đánh giá"}
                    </span>
                    {viewingRound?.roundType === "KHAO_SAT_MOI" && (
                      <button
                        type="button"
                        onClick={() => setPrintDoc("EVALUATION_FORM")}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Mở / In đúng mẫu đã dùng
                      </button>
                    )}
                  </div>
                </div>

                {/* Thẻ trạng thái nhân sự, tiến độ & kết quả B5/B4B */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs tabular-nums">
                  <div>
                    <span className="text-[11px] text-slate-500 block">GV phân công đánh giá</span>
                    <strong className="text-[#003B3A]">{effectiveTeacherName}</strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Trạng thái bước B5/B4B</span>
                    <strong className={hasEvalResult ? "text-emerald-700" : "text-amber-700"}>
                      {viewingRound?.teacherSubmittedAt
                        ? `Đã nộp (${new Date(viewingRound.teacherSubmittedAt).toLocaleString("vi-VN")})`
                        : (legacyDev?.totalScored || 0) > 0
                          ? `Đã chấm ${legacyDev.totalScored} tiêu chí trên Phiếu đánh giá`
                          : "Chưa nhập kết quả đánh giá"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Kết quả tóm tắt</span>
                    {(legacyDev?.totalScored || 0) > 0 ? (
                      <strong className="text-slate-800">
                        {legacyDev.datCount}/{legacyDev.totalScored} Đạt ({legacyDev.pctDat}%)
                        {legacyDev.khongDatCount > 0 ? ` · ${legacyDev.khongDatCount} Không đạt` : ""}
                      </strong>
                    ) : (
                      <strong className="text-slate-500">Chưa có kết quả</strong>
                    )}
                  </div>
                </div>

                {/* Phiếu đánh giá phát triển tích hợp trực tiếp vào B5/B4B */}
                {(() => {
                  const devCriteriaRows: any[] =
                    Array.isArray(legacyDev?.availableCriteria) && legacyDev.availableCriteria.length > 0
                      ? legacyDev.availableCriteria
                      : Array.isArray(legacyDev?.scores) && legacyDev.scores.length > 0
                        ? legacyDev.scores
                        : []

                  if (devCriteriaRows.length > 0) {
                    const nonPhysicalRows = devCriteriaRows.filter((r) => !isPreschoolPhysicalCriterion(r))
                    const physicalRowsCount = devCriteriaRows.length - nonPhysicalRows.length
                    const liveDat = nonPhysicalRows.filter((r) => (devScoresMap[r.criteriaId || r.id]?.result || "") === "DAT").length
                    const liveKhongDat = nonPhysicalRows.filter((r) => (devScoresMap[r.criteriaId || r.id]?.result || "") === "KHONG_DAT").length
                    const liveChuaTh = nonPhysicalRows.filter((r) => (devScoresMap[r.criteriaId || r.id]?.result || "") === "CHUA_THE_HIEN").length
                    const liveScored = liveDat + liveKhongDat + liveChuaTh
                    const livePct = liveScored > 0 ? Math.round((liveDat / liveScored) * 100) : 0
                    const effHeightDisplay = heightCm || viewingRound?.heightCm || legacyDev?.heightCm || ""
                    const effWeightDisplay = weightKg || viewingRound?.weightKg || legacyDev?.weightKg || ""

                    return (
                      <div className="space-y-4">
                        {/* Bảng kết quả khảo sát phát triển (chỉ đọc, không cho sửa) */}
                        <div className="rounded-xl border border-teal-200/80 bg-[#F0FDFA]/40 p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#003B3A]">
                              Kết quả Phiếu đánh giá phát triển ({nonPhysicalRows.length} tiêu chí{physicalRowsCount > 0 ? ` · ${physicalRowsCount} chỉ số thể chất` : ""})
                            </span>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                              <span className="font-semibold text-emerald-700">
                                {liveDat}/{nonPhysicalRows.length} Đạt ({livePct}%)
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-rose-700 font-medium">{liveKhongDat} Không đạt</span>
                              <span className="text-slate-300">·</span>
                              <span className="text-amber-700 font-medium">{liveChuaTh} Chưa thể hiện</span>
                            </div>
                          </div>
                          <div className="max-h-[360px] overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white">
                            <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                              <thead className="bg-[#003B3A] text-white sticky top-0 z-10">
                                <tr>
                                  <th className="py-2.5 px-2.5 text-teal-100 font-semibold">Lĩnh vực</th>
                                  <th className="py-2.5 px-2.5 text-white font-semibold">Tiêu chí</th>
                                  <th className="py-2.5 px-2.5 text-[#5EEAD4] font-semibold w-[124px]">Kết quả</th>
                                  <th className="py-2.5 px-2.5 text-teal-100 font-semibold w-[180px]">Ghi chú</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E2E8F0]">
                                {devCriteriaRows.map((sc: any) => {
                                  const cid = sc.criteriaId || sc.id
                                  const resVal = sc.result || devScoresMap[cid]?.result || ""
                                  const noteVal = sc.note || devScoresMap[cid]?.note || ""
                                  const isHeight = isPreschoolHeightCriterion(sc)
                                  const isWeight = isPreschoolWeightCriterion(sc)
                                  const isPhysical = isHeight || isWeight
                                  const parsedPhysical = isPhysical ? parsePreschoolPhysicalNote(noteVal) : null
                                  const fallbackMeasure =
                                    isHeight && effHeightDisplay
                                      ? `${effHeightDisplay} cm`
                                      : isWeight && effWeightDisplay
                                        ? `${effWeightDisplay} kg`
                                        : ""
                                  const measureDisplay = parsedPhysical ? parsedPhysical.measureText || fallbackMeasure : ""

                                  return (
                                    <tr key={cid} className="hover:bg-[#F8FAFC]">
                                      <td className="py-2 px-2.5 text-slate-600 align-middle">{sc.areaName || "—"}</td>
                                      <td className="py-2 px-2.5 text-slate-800 align-middle">{sc.criteriaName}</td>
                                      <td className="py-2 px-2.5 align-middle whitespace-nowrap">
                                        {isPhysical ? (
                                          measureDisplay ? (
                                            <span className="inline-flex px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 font-semibold">
                                              {measureDisplay}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400">Chưa đo</span>
                                          )
                                        ) : (
                                          <span
                                            className={
                                              resVal === "DAT"
                                                ? "font-semibold text-emerald-700"
                                                : resVal === "KHONG_DAT"
                                                  ? "font-semibold text-rose-700"
                                                  : resVal === "CHUA_THE_HIEN"
                                                    ? "font-semibold text-amber-700"
                                                    : "text-slate-400"
                                            }
                                          >
                                            {resVal === "DAT"
                                              ? "Đạt"
                                              : resVal === "KHONG_DAT"
                                                ? "Không đạt"
                                                : resVal === "CHUA_THE_HIEN"
                                                  ? "Chưa thể hiện"
                                                  : "Chưa đánh giá"}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2 px-2.5 text-slate-500 align-middle">
                                        {isPhysical
                                          ? parsedPhysical?.observationNote || "—"
                                          : noteVal
                                            ? String(noteVal).replace(/\|/g, " — ")
                                            : "—"}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Nhận xét chuyên môn, tâm lý & lưu ý quan trọng (chỉ đọc) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                            <span className="block text-[11px] font-bold text-[#003B3A]">
                              Nhận xét chuyên môn (Phát triển của trẻ)
                            </span>
                            <p className="text-slate-700 leading-relaxed">
                              {student.devProfessionalComment || generalComment || (
                                <span className="text-slate-400 italic">Chưa có nhận xét chuyên môn.</span>
                              )}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                            <span className="block text-[11px] font-bold text-[#003B3A]">
                              Nhận xét tâm lý, cảm xúc của trẻ
                            </span>
                            <p className="text-slate-700 leading-relaxed">
                              {student.devPsychologyComment || (
                                <span className="text-slate-400 italic">Chưa có nhận xét tâm lý, cảm xúc.</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs space-y-1">
                          <span className="block text-[11px] font-bold text-amber-900">
                            Lưu ý quan trọng (Dị ứng, sức khỏe, thói quen...)
                          </span>
                          <p className="text-amber-950/80 leading-relaxed">
                            {student.devImportantNote || (
                              <span className="text-amber-800/60 italic">Chưa ghi nhận lưu ý đặc biệt.</span>
                            )}
                          </p>
                        </div>

                        {/* Trạng thái: Cần phỏng vấn tâm lý (Có / Không) */}
                        {(() => {
                          const needPsy = Boolean(
                            hasPsyResult ||
                              Number(student.trialPsychologyScreening || 0) === 1 ||
                              student.trialPsychologistName ||
                              student.trialPsychologyStatus ||
                              viewingRound?.psychologyRequired ||
                              viewingRound?.assignedPsychologistName
                          )
                          return (
                            <div
                              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                                needPsy
                                  ? "border-amber-200 bg-amber-50/70"
                                  : "border-emerald-200/80 bg-emerald-50/50"
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[#003B3A]">Cần phỏng vấn tâm lý (B7A):</span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                    needPsy
                                      ? "bg-amber-100 text-amber-900 border-amber-300"
                                      : "bg-emerald-100 text-emerald-800 border-emerald-300"
                                  }`}
                                >
                                  {needPsy ? "Có" : "Không"}
                                </span>
                                {needPsy && (student.trialPsychologistName || viewingRound?.assignedPsychologistName) && (
                                  <span className="text-slate-700">
                                    · GV Tâm lý:{" "}
                                    <strong>{student.trialPsychologistName || viewingRound?.assignedPsychologistName}</strong>
                                  </span>
                                )}
                              </div>
                              {needPsy && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("psychology")}
                                  className="text-[11px] font-semibold text-[#00736E] hover:underline cursor-pointer"
                                >
                                  Xem chi tiết B7 Tâm lý →
                                </button>
                              )}
                            </div>
                          )
                        })()}

                        {/* B6 / B9A: Nhóm trưởng Mầm non rà soát & định tuyến (Bước 1 — chỉ đọc, đồng bộ từ Phiếu đánh giá phát triển) */}
                        {(() => {
                          const b6Map: Record<string, string> = {
                            DE_XUAT_DAT: "Đề xuất Đạt → B10",
                            DE_XUAT_CHUA_DAT: "Đề xuất Chưa đạt → B10",
                            HEN_TRAI_NGHIEM_BO_SUNG: "Hẹn trải nghiệm (B7B)",
                            HEN_TRAI_NGHIEM: "Hẹn trải nghiệm (B7B)",
                            DAT: "Đề xuất Đạt → B10",
                            DAT_MIEN_HOC_THU: "Đề xuất Đạt → B10",
                            KHONG_DAT: "Đề xuất Chưa đạt → B10",
                            CAN_TAM_LY: "Cần PV tâm lý (B7A)",
                          }
                          const effB6 = viewingRound?.reviewDecision || student.bghApprovalStatus || ""
                          const b6Done = Boolean(viewingRound?.reviewedAt || effB6)
                          const b6Reviewer = viewingRound?.reviewedByName || student.bghApprovalUser || ""
                          const b6Time = viewingRound?.reviewedAt || student.bghApprovalDate || null
                          const b6Note = viewingRound?.reviewComment || student.bghApprovalComment || ""
                          const isB7B = effB6 === "HEN_TRAI_NGHIEM_BO_SUNG" || effB6 === "HEN_TRAI_NGHIEM" || effB6 === "DAT_HOC_THU"

                          return (
                            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5 border-l-4 border-l-[#003B3A]">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-full bg-[#003B3A] text-white text-[10px] font-bold">
                                    Bước 1
                                  </span>
                                  <h4 className="text-xs font-bold text-[#003B3A]">
                                    B6 / B9A: Nhóm trưởng Mầm non rà soát &amp; định tuyến
                                  </h4>
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                    b6Done
                                      ? effB6 === "DE_XUAT_CHUA_DAT" || effB6 === "KHONG_DAT"
                                        ? "bg-rose-50 text-rose-700 border-rose-200"
                                        : isB7B
                                          ? "bg-teal-50 text-[#00736E] border-teal-200"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-amber-50 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  {b6Done ? b6Map[effB6] || effB6 : "Chưa rà soát"}
                                </span>
                              </div>

                              {b6Done ? (
                                <div className="space-y-2 text-xs tabular-nums">
                                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-600">
                                    <span>
                                      Kết quả định tuyến:{" "}
                                      <strong className="text-[#003B3A]">{b6Map[effB6] || effB6}</strong>
                                    </span>
                                    {b6Reviewer && (
                                      <span>
                                        Người rà soát: <strong className="text-slate-800">{b6Reviewer}</strong>
                                      </span>
                                    )}
                                    {b6Time && (
                                      <span>
                                        Thời gian: <strong className="text-slate-800">{new Date(b6Time).toLocaleString("vi-VN")}</strong>
                                      </span>
                                    )}
                                  </div>

                                  {isB7B && (student.probationaryClass || student.probationaryTeacher || student.probationaryPeriod) && (
                                    <div className="rounded-xl border border-teal-200 bg-[#F0FDFA] px-3 py-2 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[#005854]">
                                      {student.probationaryClass && (
                                        <span>Lớp trải nghiệm: <strong>{student.probationaryClass}</strong></span>
                                      )}
                                      {student.probationaryTeacher && (
                                        <span>GV phụ trách: <strong>{student.probationaryTeacher}</strong></span>
                                      )}
                                      {student.probationaryPeriod && (
                                        <span>Thời gian hẹn: <strong>{student.probationaryPeriod}</strong></span>
                                      )}
                                    </div>
                                  )}

                                  {b6Note && (
                                    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-slate-700">
                                      <span className="font-semibold text-slate-500">Ý kiến rà soát: </span>
                                      {b6Note}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500">
                                  Chưa có kết quả rà soát Bước 1. Kết quả sẽ tự động cập nhật khi Nhóm trưởng / BGH Mầm non xét duyệt trên <strong>Phiếu đánh giá phát triển</strong> (hoặc qua Email duyệt).
                                </p>
                              )}
                            </div>
                          )
                        })()}
                      </div>
                    )
                  }

                  return viewingRound?.roundType === "KHAO_SAT_MOI" ? (
                    <>
                      {/* Form Selection & Age Boundary Confirmation */}
                      <div
                        className={`rounded-xl border p-3.5 space-y-2 ${
                          viewingRound.isAgeBoundary && !viewingRound.formConfirmedAt
                            ? "bg-amber-50 border-amber-300 text-amber-900"
                            : "bg-[#F0FDFA] border-teal-200 text-[#005854]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold flex items-center gap-1.5">
                            {viewingRound.isAgeBoundary && !viewingRound.formConfirmedAt && (
                              <AlertTriangle className="w-4 h-4 text-amber-600" />
                            )}
                            <span>
                              Gợi ý: {viewingRound.suggestedFormCode || suggestion?.suggestedFormCode} ·{" "}
                              {viewingRound.formConfirmedAt ? `Đã xác nhận (${viewingRound.formConfirmedBy})` : "Chưa xác nhận mẫu"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={selectedFormCode}
                              onChange={(e) => setSelectedFormCode(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                            >
                              <optgroup label="Mầm non Hệ S (6 mẫu)">
                                {EVALUATION_FORM_CODES.filter((c) => PRESCHOOL_FORM_REGISTRY[c].system === "HE_S").map((code) => (
                                  <option key={code} value={code}>
                                    {code} — {PRESCHOOL_FORM_REGISTRY[code].shortTitle}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="Mầm non Hệ Global (3 mẫu)">
                                {EVALUATION_FORM_CODES.filter((c) => PRESCHOOL_FORM_REGISTRY[c].system === "HE_GLOBAL").map((code) => (
                                  <option key={code} value={code}>
                                    {code} — {PRESCHOOL_FORM_REGISTRY[code].shortTitle}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                            {isViewingLatest && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  runAction(
                                    { action: "CONFIRM_FORM", formCode: selectedFormCode },
                                    `Đã xác nhận sử dụng mẫu ${selectedFormCode}.`
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-[#003B3A] text-white font-semibold cursor-pointer"
                              >
                                Xác nhận mẫu
                              </button>
                            )}
                          </div>
                        </div>
                        {viewingRound.ageBoundaryReason && (
                          <p className="text-[11px]">{viewingRound.ageBoundaryReason}</p>
                        )}
                      </div>

                      {/* Criteria Table — Gom nhóm theo Lĩnh vực & Chọn nhanh 1 chạm */}
                      {(() => {
                        const groupedEval: Array<{ area: string; items: typeof activeFormDef.defaultCriteria }> = []
                        const areaIdx = new Map<string, number>()
                        for (const c of activeFormDef.defaultCriteria) {
                          const idx = areaIdx.get(c.area)
                          if (idx !== undefined) groupedEval[idx].items.push(c)
                          else {
                            areaIdx.set(c.area, groupedEval.length)
                            groupedEval.push({ area: c.area, items: [c] })
                          }
                        }
                        const totalEval = activeFormDef.defaultCriteria.length
                        const scoredEval = activeFormDef.defaultCriteria.filter((c) => Boolean(criteriaRatings[c.code]?.result)).length
                        const unscoredEval = Math.max(0, totalEval - scoredEval)
                        return (
                          <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs">
                            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-[#003B3A]">
                                  Phiếu tiêu chí phát triển ({activeFormDef.code})
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold">
                                  {scoredEval}/{totalEval} đã chấm
                                </span>
                              </div>
                              {unscoredEval > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCriteriaRatings((prev) => {
                                      const next = { ...prev }
                                      for (const c of activeFormDef.defaultCriteria) {
                                        if (!next[c.code]?.result) {
                                          const passOpt = c.options.find((o) => o.label.toLowerCase() === "đạt") || c.options[0]
                                          if (passOpt) {
                                            next[c.code] = { result: passOpt.label, note: next[c.code]?.note || "" }
                                          }
                                        }
                                      }
                                      return next
                                    })
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#003B3A] border border-[#99F6E4] text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#008B85]" />
                                  <span>Đạt nhanh ({unscoredEval} chưa chấm)</span>
                                </button>
                              )}
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs tabular-nums">
                                <thead className="bg-[#003B3A] text-white text-[11px] font-semibold">
                                  <tr>
                                    <th className="py-2.5 px-3 text-white">Tiêu chí đánh giá</th>
                                    <th className="py-2.5 px-3 text-[#5EEAD4] whitespace-nowrap">Đánh giá (1 chạm)</th>
                                    <th className="py-2.5 px-3 text-teal-100 w-44">Ghi chú</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                                  {groupedEval.map((grp) => {
                                    const passCount = grp.items.filter((c) => (criteriaRatings[c.code]?.result || "").toLowerCase() === "đạt").length
                                    return (
                                      <React.Fragment key={grp.area}>
                                        <tr className="bg-[#F0FDFA]/90 border-y border-[#CCFBF1]">
                                          <td colSpan={3} className="py-2 px-3">
                                            <div className="flex items-center justify-between gap-2">
                                              <div className="flex items-center gap-2">
                                                <span className="w-1.5 h-3.5 rounded-full bg-[#008B85]" />
                                                <span className="text-xs font-bold text-[#003B3A]">{grp.area}</span>
                                                <span className="px-1.5 py-0.2 rounded bg-white border border-[#CCFBF1] text-[10px] font-bold text-[#00736E]">
                                                  {passCount}/{grp.items.length} Đạt
                                                </span>
                                              </div>
                                              {passCount < grp.items.length && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setCriteriaRatings((prev) => {
                                                      const next = { ...prev }
                                                      for (const c of grp.items) {
                                                        const passOpt = c.options.find((o) => o.label.toLowerCase() === "đạt") || c.options[0]
                                                        if (passOpt) {
                                                          next[c.code] = { result: passOpt.label, note: next[c.code]?.note || "" }
                                                        }
                                                      }
                                                      return next
                                                    })
                                                  }}
                                                  className="text-[11px] font-semibold text-[#00736E] hover:text-[#003B3A] hover:underline cursor-pointer"
                                                >
                                                  ✓ Đạt cả lĩnh vực
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                        {grp.items.map((c) => {
                                          const cur = criteriaRatings[c.code] || { result: "", note: "" }
                                          return (
                                            <tr key={c.code} className="hover:bg-[#F8FAFC] transition-colors">
                                              <td className="py-2.5 px-3 text-slate-800 align-middle font-medium leading-snug">{c.name}</td>
                                              <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                                <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 gap-0.5">
                                                  {c.options.map((o) => {
                                                    const isSel = cur.result === o.label
                                                    const lower = o.label.toLowerCase()
                                                    const activeCls = lower === "đạt"
                                                      ? "bg-emerald-600 text-white shadow-2xs"
                                                      : lower.includes("không đạt") || lower.includes("chưa đạt")
                                                        ? "bg-rose-600 text-white shadow-2xs"
                                                        : "bg-amber-500 text-white shadow-2xs"
                                                    return (
                                                      <button
                                                        key={o.key}
                                                        type="button"
                                                        onClick={() =>
                                                          setCriteriaRatings((prev) => ({
                                                            ...prev,
                                                            [c.code]: { ...cur, result: isSel ? "" : o.label },
                                                          }))
                                                        }
                                                        className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                                          isSel ? activeCls : "text-slate-600 hover:bg-white hover:text-[#003B3A]"
                                                        }`}
                                                      >
                                                        {o.label === "Chưa thể hiện" ? "Chưa TH" : o.label}
                                                      </button>
                                                    )
                                                  })}
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3 align-middle">
                                                <input
                                                  type="text"
                                                  value={cur.note}
                                                  onChange={(e) =>
                                                    setCriteriaRatings((prev) => ({
                                                      ...prev,
                                                      [c.code]: { ...cur, note: e.target.value },
                                                    }))
                                                  }
                                                  placeholder="Nhận xét..."
                                                  className="w-full rounded-lg border border-[#E2E8F0] px-2 py-1 text-xs focus:border-[#00A19A] outline-none"
                                                />
                                              </td>
                                            </tr>
                                          )
                                        })}
                                      </React.Fragment>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )
                      })()}

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nhận xét tổng hợp của Giáo viên</label>
                        <textarea
                          rows={3}
                          value={generalComment}
                          onChange={(e) => setGeneralComment(e.target.value)}
                          placeholder="Điểm nổi bật, khả năng thích nghi, lưu ý cần hỗ trợ..."
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>

                      {perms.canEditEvaluation && isViewingLatest && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            const criteriaList = activeFormDef.defaultCriteria.map((c) => ({
                              code: c.code,
                              area: c.area,
                              name: c.name,
                              result: criteriaRatings[c.code]?.result || "",
                              note: criteriaRatings[c.code]?.note || "",
                            }))
                            runAction(
                              {
                                action: "SAVE_EVALUATION",
                                formCode: selectedFormCode,
                                criteria: criteriaList,
                                generalComment,
                                experienceObservation,
                              },
                              "Đã lưu kết quả đánh giá / quan sát."
                            )
                          }}
                          className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer"
                        >
                          Lưu kết quả đánh giá
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nội dung quan sát tại lớp ({viewingRound?.roundType === "HOC_TRAI_NGHIEM" ? "B4B" : "B8"}) *
                        </label>
                        <textarea
                          rows={5}
                          value={experienceObservation}
                          onChange={(e) => setExperienceObservation(e.target.value)}
                          placeholder="Ghi nhận chi tiết thái độ, tương tác với cô và bạn, khả năng tham gia hoạt động, ăn ngủ và phản hồi của trẻ trong buổi trải nghiệm..."
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nhận xét bổ sung</label>
                        <textarea
                          rows={2}
                          value={generalComment}
                          onChange={(e) => setGeneralComment(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>
                      {perms.canEditEvaluation && isViewingLatest && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            runAction(
                              {
                                action: "SAVE_EVALUATION",
                                formCode: selectedFormCode,
                                criteria: [],
                                generalComment,
                                experienceObservation,
                              },
                              "Đã lưu kết quả quan sát trải nghiệm."
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer"
                        >
                          Lưu kết quả quan sát
                        </button>
                      )}
                    </div>
                  )
                })()}

                <div className="pt-2">
                  {renderStepSignBox(
                    "B5_B4B",
                    "B5/B4B: Giáo viên đánh giá phát triển",
                    "Giáo viên được phân công khảo sát xác nhận hoàn thành đánh giá phát triển & ký số."
                  )}
                </div>
              </div>
            )}

            {/* TAB 3B: B6 PHÂN CÔNG HỌC TRẢI NGHIỆM, KẾT QUẢ HỌC TRẢI NGHIỆM & SÀNG LỌC TÂM LÝ */}
            {!loading && student && activeTab === "trial" && (() => {
              const legacyScoreByCode = new Map<string, string>()
              if (legacyDev?.scores?.length) {
                for (const sc of legacyDev.scores) {
                  const lbl = sc.result === "DAT" ? "Đạt" : sc.result === "KHONG_DAT" ? "Không đạt" : "Chưa thể hiện"
                  if (sc.criteriaCode) legacyScoreByCode.set(sc.criteriaCode, lbl)
                }
              }

              const trialCriteriaRows: Array<{ key: string; area: string; name: string; initialResult: string }> =
                probationCriteriaList.length > 0
                  ? probationCriteriaList.map((c) => ({
                      key: c.code,
                      area: c.area,
                      name: c.name,
                      initialResult: legacyScoreByCode.get(c.code) || criteriaRatings[c.code]?.result || "—",
                    }))
                  : legacyDev && legacyDev.scores?.length > 0
                    ? legacyDev.scores
                        .filter((sc: any) => !isPreschoolPhysicalCriterion(sc))
                        .map((sc: any) => ({
                          key: sc.criteriaCode || sc.id || sc.criteriaName,
                          area: sc.areaName || "Đánh giá phát triển",
                          name: sc.criteriaName || "—",
                          initialResult:
                            sc.result === "DAT" ? "Đạt" : sc.result === "KHONG_DAT" ? "Không đạt" : "Chưa thể hiện",
                        }))
                    : activeFormDef.defaultCriteria
                        .filter((c) => !isPreschoolPhysicalCriterion(c))
                        .map((c) => ({
                          key: c.code,
                          area: c.area,
                          name: c.name,
                          initialResult: criteriaRatings[c.code]?.result || "—",
                        }))

              const selectedPsyUser = allDirectoryUsers.find((u) => u.id === trialPsyId)
              const psyStatus = String(student.trialPsychologyStatus || "").toUpperCase()
              const psyStatusBadge =
                psyStatus === "COMPLETED" || psyStatus === "EVALUATED"
                  ? { label: "✓ GV Tâm lý đã hoàn tất đánh giá", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
                  : psyStatus === "CONFIRMED"
                    ? { label: "✓ GV Tâm lý đã xác nhận tiếp nhận", cls: "bg-teal-50 text-[#00736E] border-teal-200" }
                    : student.trialPsychologyEmailSentAt
                      ? { label: "● Đã gửi email — Chờ GV Tâm lý xác nhận", cls: "bg-amber-50 text-amber-800 border-amber-200" }
                      : null

              const isB7AActive = Boolean(
                trialPsyScreening ||
                  Number(student.trialPsychologyScreening || 0) === 1 ||
                  student.trialPsychologistName ||
                  viewingRound?.psychologyRequired ||
                  hasPsyResult
              )
              const isB7BActive = Boolean(
                student.bghApprovalStatus === "HEN_TRAI_NGHIEM" ||
                  student.bghApprovalStatus === "DAT_HOC_THU" ||
                  viewingRound?.reviewDecision === "HEN_TRAI_NGHIEM_BO_SUNG" ||
                  trialClass ||
                  trialTeacher ||
                  trialPeriod
              )
              const trialDatCount = trialCriteriaRows.filter((r) => trialCriteriaMap[r.key]?.trialResult === "DAT").length
              const trialChuaDatCount = trialCriteriaRows.filter((r) => trialCriteriaMap[r.key]?.trialResult === "CHUA_DAT").length
              const trialChuaThCount = trialCriteriaRows.filter((r) => trialCriteriaMap[r.key]?.trialResult === "CHUA_THE_HIEN").length
              const trialScoredCount = trialDatCount + trialChuaDatCount + trialChuaThCount
              const trialFlaggedCount = trialCriteriaRows.filter((r) => trialCriteriaMap[r.key]?.psyFlag).length
              const trialProgressPct = trialCriteriaRows.length > 0 ? Math.round((trialScoredCount / trialCriteriaRows.length) * 100) : 0
              const trialUnscoredCount = Math.max(0, trialCriteriaRows.length - trialScoredCount)
              const trialAttentionCount = trialCriteriaRows.filter(
                (r) =>
                  r.initialResult !== "Đạt" ||
                  trialCriteriaMap[r.key]?.psyFlag ||
                  (trialCriteriaMap[r.key]?.trialResult && trialCriteriaMap[r.key]?.trialResult !== "DAT")
              ).length

              // Group criteria by Lĩnh vực (Domain) preserving original order
              const trialAreaSummaryMap = new Map<
                string,
                { area: string; total: number; dat: number; chuaDat: number; chuaTh: number; flagged: number }
              >()
              for (const r of trialCriteriaRows) {
                const cur = trialAreaSummaryMap.get(r.area) || {
                  area: r.area,
                  total: 0,
                  dat: 0,
                  chuaDat: 0,
                  chuaTh: 0,
                  flagged: 0,
                }
                cur.total += 1
                const tr = trialCriteriaMap[r.key]?.trialResult
                if (tr === "DAT") cur.dat += 1
                else if (tr === "CHUA_DAT") cur.chuaDat += 1
                else if (tr === "CHUA_THE_HIEN") cur.chuaTh += 1
                if (trialCriteriaMap[r.key]?.psyFlag) cur.flagged += 1
                trialAreaSummaryMap.set(r.area, cur)
              }
              const trialAreaSummaries = Array.from(trialAreaSummaryMap.values())

              const visibleTrialRows = trialCriteriaRows.filter((r) => {
                if (trialAreaFilter !== "ALL" && r.area !== trialAreaFilter) return false
                if (trialFilterMode === "UNSCORED") {
                  return !trialCriteriaMap[r.key]?.trialResult
                }
                if (trialFilterMode === "ATTENTION") {
                  return (
                    r.initialResult !== "Đạt" ||
                    trialCriteriaMap[r.key]?.psyFlag ||
                    (trialCriteriaMap[r.key]?.trialResult && trialCriteriaMap[r.key]?.trialResult !== "DAT")
                  )
                }
                return true
              })

              const groupedVisibleTrialRows: Array<{
                area: string
                rows: Array<{ key: string; area: string; name: string; initialResult: string; globalIdx: number }>
              }> = []
              const groupIdxMap = new Map<string, number>()
              visibleTrialRows.forEach((r) => {
                const globalIdx = trialCriteriaRows.findIndex((x) => x.key === r.key) + 1
                const existingIdx = groupIdxMap.get(r.area)
                if (existingIdx !== undefined) {
                  groupedVisibleTrialRows[existingIdx].rows.push({ ...r, globalIdx })
                } else {
                  groupIdxMap.set(r.area, groupedVisibleTrialRows.length)
                  groupedVisibleTrialRows.push({ area: r.area, rows: [{ ...r, globalIdx }] })
                }
              })

              const handleQuickMarkUnscoredDat = () => {
                setTrialCriteriaMap((prev) => {
                  const next = { ...prev }
                  for (const r of trialCriteriaRows) {
                    const existing = next[r.key]
                    if (!existing?.trialResult) {
                      next[r.key] = {
                        trialResult: "DAT",
                        evaluator: existing?.evaluator || trialTeacher || "",
                        psyFlag: Boolean(existing?.psyFlag),
                      }
                    }
                  }
                  return next
                })
              }

              const handleQuickMarkAreaDat = (areaName: string) => {
                setTrialCriteriaMap((prev) => {
                  const next = { ...prev }
                  for (const r of trialCriteriaRows) {
                    if (r.area === areaName) {
                      const existing = next[r.key]
                      next[r.key] = {
                        trialResult: "DAT",
                        evaluator: existing?.evaluator || trialTeacher || "",
                        psyFlag: Boolean(existing?.psyFlag),
                      }
                    }
                  }
                  return next
                })
              }

              const psyConclusionMap: Record<string, { label: string; cls: string }> = {
                BINH_THUONG: { label: "Phát triển tâm lý bình thường", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
                CAN_THEO_DOI: { label: "Cần theo dõi thêm", cls: "bg-amber-50 text-amber-800 border-amber-200" },
                CAN_CAN_THIEP: { label: "Cần hỗ trợ / can thiệp chuyên sâu", cls: "bg-rose-50 text-rose-700 border-rose-200" },
              }
              const psyConcKey = String(student.trialPsychologyConclusion || "").toUpperCase()
              const psyConcInfo = psyConclusionMap[psyConcKey] || null

              const saveTrial = (sendEmailFlag: boolean) => {
                const flaggedNames = trialCriteriaRows
                  .filter((r) => trialCriteriaMap[r.key]?.psyFlag)
                  .map((r) => r.name)
                runAction(
                  {
                    action: "SAVE_TRIAL_WORKFLOW",
                    probationaryClass: trialClass,
                    probationaryTeacher: trialTeacher,
                    probationaryPeriod: trialPeriod,
                    probationaryResult: trialResult,
                    probationaryComment: trialComment,
                    probationaryBghStatus: trialBghStatus,
                    probationaryBghComment: trialBghComment,
                    trialPsychologyScreening: trialPsyScreening,
                    trialPsychologistId: trialPsyScreening ? (selectedPsyUser?.id || trialPsyId || null) : null,
                    trialPsychologistName: trialPsyScreening ? (selectedPsyUser?.fullName || student.trialPsychologistName || null) : null,
                    trialPsychologistEmail: trialPsyScreening ? (selectedPsyUser?.email || student.trialPsychologistEmail || null) : null,
                    trialCriteriaPayload: trialCriteriaMap,
                    flaggedCriteriaNames: flaggedNames,
                    psychologyNote: trialPsyNote,
                    sendPsychologyEmail: sendEmailFlag,
                  },
                  sendEmailFlag
                    ? "Đã lưu B6 Học trải nghiệm và gửi email yêu cầu xác nhận tới GV Tâm lý."
                    : "Đã lưu phân công & kết quả học trải nghiệm (B6)."
                )
              }

              return (
                <div className="space-y-4 text-xs">
                  {/* 0. Tổng quan trực quan nhánh B7B (Học trải nghiệm kết hợp quan sát tâm lý) & B7A (Tâm lý) */}
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3 border-l-4 border-l-[#003B3A] tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#003B3A] text-white text-[11px] font-bold">
                          {isB7BActive && isB7AActive
                            ? "B7B · Trải nghiệm kết hợp quan sát tâm lý (≥ 2 ngày làm việc)"
                            : isB7BActive
                              ? "B6 / B7B · Học trải nghiệm tại lớp"
                              : isB7AActive
                                ? "B7A · Cần phỏng vấn tâm lý"
                                : "B6 · Chưa phát sinh Học trải nghiệm / Tâm lý"}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 font-medium">
                        Tiến độ đánh giá: <strong className="text-[#003B3A]">{trialScoredCount}/{trialCriteriaRows.length} tiêu chí ({trialProgressPct}%)</strong>
                      </span>
                    </div>

                    {/* 2 thẻ song song: Hoạt động trải nghiệm & Kết quả khảo sát tâm lý */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Thẻ trái: Hoạt động trải nghiệm */}
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#003B3A]">1. Đánh giá hoạt động trải nghiệm</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              trialResult === "DAT" || student.probationaryBghStatus === "DAT"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : trialResult === "CHUA_DAT"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : isB7BActive
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {student.probationaryBghStatus === "DAT"
                              ? "✓ BGH duyệt Đạt"
                              : trialResult === "DAT"
                                ? "✓ GV đánh giá Đạt"
                                : trialResult === "CHUA_DAT"
                                  ? "✕ Chưa đạt"
                                  : isB7BActive
                                    ? "● Đang thực hiện"
                                    : "Không KS"}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#00A19A] transition-all duration-300"
                            style={{ width: `${trialProgressPct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>Lớp: <strong className="text-slate-800">{trialClass || "—"}</strong></span>
                          <span>GV: <strong className="text-slate-800">{trialTeacher || "—"}</strong></span>
                          {trialPeriod && <span>Lịch hẹn: <strong className="text-[#00736E]">{trialPeriod}</strong></span>}
                        </div>
                      </div>

                      {/* Thẻ phải: Kết quả khảo sát tâm lý (B7A / B7B) */}
                      <div className={`rounded-xl border p-3 space-y-2 ${isB7AActive ? "border-amber-200 bg-amber-50/40" : "border-[#E2E8F0] bg-[#F8FAFC]"}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#003B3A]">2. Kết quả khảo sát tâm lý (B7A)</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              psyStatus === "COMPLETED" || psyStatus === "EVALUATED" || hasPsyResult
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : psyStatus === "CONFIRMED"
                                  ? "bg-teal-50 text-[#00736E] border-teal-200"
                                  : isB7AActive
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {psyStatus === "COMPLETED" || psyStatus === "EVALUATED" || hasPsyResult
                              ? "✓ Đã có kết quả"
                              : psyStatus === "CONFIRMED"
                                ? "✓ GV TL đã xác nhận"
                                : isB7AActive
                                  ? "● Chờ GV Tâm lý"
                                  : "Không KS"}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            GV Tâm lý:{" "}
                            <strong className="text-slate-800">
                              {student.trialPsychologistName || selectedPsyUser?.fullName || viewingRound?.assignedPsychologistName || "—"}
                            </strong>
                          </span>
                          {isB7AActive && (
                            <button
                              type="button"
                              onClick={() => setActiveTab("psychology")}
                              className="text-[11px] font-semibold text-[#00736E] hover:underline cursor-pointer"
                            >
                              Cập nhật phiếu B7 Tâm lý →
                            </button>
                          )}
                        </div>
                        {psyConcInfo ? (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${psyConcInfo.cls}`}>
                            Kết luận: {psyConcInfo.label}
                          </span>
                        ) : student.trialPsychologyFeedback || psyConclusion ? (
                          <p className="text-[11px] text-slate-700 line-clamp-2">
                            “{student.trialPsychologyFeedback || psyConclusion}”
                          </p>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic">
                            {isB7AActive ? "Chưa có kết quả đánh giá từ GV Tâm lý." : "Không yêu cầu đánh giá tâm lý."}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1. Phân công học trải nghiệm */}
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#003B3A]">B6: Phân công học trải nghiệm &amp; Kết quả học trải nghiệm</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Ghi nhận phân công lớp/GV học trải nghiệm, đánh giá lại theo mẫu phiếu và sàng lọc tâm lý (khi cần).
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          student.probationaryBghStatus === "DAT" || student.probationaryResult === "DAT"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : trialTeacher || trialClass
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {student.probationaryBghStatus === "DAT"
                          ? "✓ BGH đã duyệt Đạt sau học trải nghiệm"
                          : trialResult === "DAT"
                            ? "GV học trải nghiệm: Đạt"
                            : trialTeacher || trialClass
                              ? "● Đang học trải nghiệm"
                              : "Chưa phân công học trải nghiệm"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Lớp học trải nghiệm</label>
                        <input
                          type="text"
                          value={trialClass}
                          onChange={(e) => setTrialClass(e.target.value)}
                          placeholder="VD: ROOTS - C1, SEEDS - A2..."
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">GV đánh giá học trải nghiệm</label>
                        <input
                          type="text"
                          list="preschool-trial-teachers-list"
                          value={trialTeacher}
                          onChange={(e) => setTrialTeacher(e.target.value)}
                          placeholder="Chọn hoặc nhập tên GV..."
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                        />
                        <datalist id="preschool-trial-teachers-list">
                          {(staffDir?.homeroomTeachers || allDirectoryUsers).map((u: any) => (
                            <option key={u.id} value={u.fullName} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Thời gian học trải nghiệm</label>
                        <input
                          type="text"
                          value={trialPeriod}
                          onChange={(e) => setTrialPeriod(e.target.value)}
                          placeholder="VD: 01/12/2026 - 05/12/2026"
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                        />
                      </div>
                    </div>

                    {/* Khối Sàng lọc tâm lý */}
                    <div className={`rounded-xl border p-4 space-y-3 ${trialPsyScreening ? "bg-amber-50/60 border-amber-200" : "bg-[#F8FAFC] border-[#E2E8F0]"}`}>
                      <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={trialPsyScreening}
                          onChange={(e) => setTrialPsyScreening(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#003B3A] cursor-pointer"
                        />
                        <span className="font-bold text-[#003B3A]">
                          Sàng lọc tâm lý (trẻ có dấu hiệu / vấn đề tâm lý cần GV Tâm lý đánh giá)
                        </span>
                      </label>

                      {trialPsyScreening && (
                        <div className="space-y-3 pt-2 border-t border-amber-200/70">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Chọn GV Tâm lý đánh giá <span className="text-rose-600">*</span>
                              </label>
                              <select
                                value={trialPsyId}
                                onChange={(e) => setTrialPsyId(e.target.value)}
                                className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2 bg-white"
                              >
                                <option value="">-- Chọn chuyên viên Tổ Tâm lý --</option>
                                {staffDir?.psychologyStaff?.length > 0 && (
                                  <optgroup label="Tổ Tâm lý học đường">
                                    {staffDir.psychologyStaff.map((u: any) => (
                                      <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                    ))}
                                  </optgroup>
                                )}
                                {staffDir?.otherStaff?.length > 0 && (
                                  <optgroup label="Nhân sự khác">
                                    {staffDir.otherStaff.map((u: any) => (
                                      <option key={u.id} value={u.id}>{formatStaffOptionLabel(u)}</option>
                                    ))}
                                  </optgroup>
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Ghi chú gửi GV Tâm lý</label>
                              <input
                                type="text"
                                value={trialPsyNote}
                                onChange={(e) => setTrialPsyNote(e.target.value)}
                                placeholder="Mô tả dấu hiệu cần sàng lọc tâm lý..."
                                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {psyStatusBadge && (
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${psyStatusBadge.cls}`}>
                                  {psyStatusBadge.label}
                                </span>
                              )}
                              {student.trialPsychologyConfirmedAt && (
                                <span className="text-[11px] text-slate-500 tabular-nums">
                                  Xác nhận lúc: {new Date(student.trialPsychologyConfirmedAt).toLocaleString("vi-VN")}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={saving || !trialPsyId}
                              onClick={() => saveTrial(true)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5 text-[#5EEAD4]" />
                              Lưu &amp; Gửi email cho GV Tâm lý
                            </button>
                          </div>

                          {(student.trialPsychologyConclusion || student.trialPsychologyFeedback) && (
                            <div className="rounded-xl border border-teal-200 bg-white p-3 space-y-1">
                              <div className="font-bold text-[#003B3A]">Phản hồi từ GV Tâm lý ({student.trialPsychologistName || "Tổ Tâm lý"}):</div>
                              {student.trialPsychologyConclusion && (
                                <div className="text-slate-700"><strong>Kết luận:</strong> {student.trialPsychologyConclusion}</div>
                              )}
                              {student.trialPsychologyFeedback && (
                                <div className="text-slate-600"><strong>Nhận xét:</strong> {student.trialPsychologyFeedback}</div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. Phiếu đánh giá phát triển kèm cột Học trải nghiệm — Sky-Line Academic Ledger */}
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                    {/* Header + Progress Bar + Quick Actions */}
                    <div className="p-4 border-b border-[#E2E8F0] space-y-3 bg-[#F8FAFC]/60">
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-[#003B3A] border-l-4 border-[#003B3A] pl-2.5">
                              Phiếu theo dõi đánh giá hoạt động trải nghiệm
                            </h4>
                            <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold tabular-nums">
                              {trialScoredCount}/{trialCriteriaRows.length} đã đánh giá ({trialProgressPct}%)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-[11px] tabular-nums">
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              {trialDatCount} Đạt
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                              <span className="w-2 h-2 rounded-full bg-rose-500" />
                              {trialChuaDatCount} Chưa đạt
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <span className="w-2 h-2 rounded-full bg-amber-500" />
                              {trialChuaThCount} Chưa thể hiện
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                              <span className="w-2 h-2 rounded-full bg-slate-300" />
                              {trialUnscoredCount} Chưa chấm
                            </span>
                            {trialFlaggedCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold border border-amber-200">
                                {trialFlaggedCount} gắn cờ Tâm lý
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {trialUnscoredCount > 0 && (
                            <button
                              type="button"
                              onClick={handleQuickMarkUnscoredDat}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#003B3A] border border-[#99F6E4] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              title="Đánh dấu Đạt cho tất cả các tiêu chí chưa chấm"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#008B85]" />
                              <span>Đạt nhanh ({trialUnscoredCount} chưa chấm)</span>
                            </button>
                          )}
                          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-0.5 text-[11px] font-semibold tabular-nums">
                            <button
                              type="button"
                              onClick={() => setTrialFilterMode("ALL")}
                              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                trialFilterMode === "ALL" ? "bg-[#003B3A] text-white" : "text-slate-600 hover:text-[#003B3A]"
                              }`}
                            >
                              Tất cả ({trialCriteriaRows.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrialFilterMode("UNSCORED")}
                              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                trialFilterMode === "UNSCORED" ? "bg-[#008B85] text-white" : "text-slate-600 hover:text-[#003B3A]"
                              }`}
                            >
                              Chưa chấm ({trialUnscoredCount})
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrialFilterMode("ATTENTION")}
                              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                trialFilterMode === "ATTENTION" ? "bg-amber-600 text-white" : "text-slate-600 hover:text-amber-700"
                              }`}
                            >
                              Cần chú ý ({trialAttentionCount})
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Segmented Visual Progress Bar */}
                      {trialCriteriaRows.length > 0 && (
                        <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                          {trialDatCount > 0 && (
                            <div
                              className="h-full bg-emerald-500 transition-all duration-300"
                              style={{ width: `${(trialDatCount / trialCriteriaRows.length) * 100}%` }}
                              title={`Đạt: ${trialDatCount}`}
                            />
                          )}
                          {trialChuaThCount > 0 && (
                            <div
                              className="h-full bg-amber-400 transition-all duration-300"
                              style={{ width: `${(trialChuaThCount / trialCriteriaRows.length) * 100}%` }}
                              title={`Chưa thể hiện: ${trialChuaThCount}`}
                            />
                          )}
                          {trialChuaDatCount > 0 && (
                            <div
                              className="h-full bg-rose-500 transition-all duration-300"
                              style={{ width: `${(trialChuaDatCount / trialCriteriaRows.length) * 100}%` }}
                              title={`Chưa đạt: ${trialChuaDatCount}`}
                            />
                          )}
                        </div>
                      )}

                      {/* Domain Overview Pills (Bao quát nhanh từng Lĩnh vực) */}
                      {trialAreaSummaries.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 tabular-nums">
                          <button
                            type="button"
                            onClick={() => setTrialAreaFilter("ALL")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                              trialAreaFilter === "ALL"
                                ? "bg-[#003B3A] text-white border-[#003B3A]"
                                : "bg-white text-slate-600 border-[#E2E8F0] hover:border-[#00A19A] hover:text-[#003B3A]"
                            }`}
                          >
                            Tất cả lĩnh vực ({trialAreaSummaries.length})
                          </button>
                          {trialAreaSummaries.map((a) => {
                            const isSelected = trialAreaFilter === a.area
                            const allDone = a.dat + a.chuaDat + a.chuaTh === a.total
                            const allDat = a.dat === a.total && a.total > 0
                            return (
                              <button
                                key={a.area}
                                type="button"
                                onClick={() => setTrialAreaFilter(isSelected ? "ALL" : a.area)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                                    : allDat
                                      ? "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:border-emerald-400"
                                      : a.chuaDat > 0 || a.flagged > 0
                                        ? "bg-amber-50/70 text-amber-900 border-amber-200 hover:border-amber-400"
                                        : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                                }`}
                              >
                                <span className="truncate max-w-[180px]">{a.area}</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                                    isSelected
                                      ? "bg-white/15 text-white"
                                      : allDone
                                        ? "bg-white text-emerald-700"
                                        : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {a.dat}/{a.total}
                                </span>
                                {a.flagged > 0 && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                                    title={`${a.flagged} tiêu chí gắn cờ Tâm lý`}
                                  />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Grouped Academic Ledger Table (No cramped inner scrollbox) */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs tabular-nums">
                        <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                          <tr>
                            <th className="py-2.5 px-3 text-teal-100 text-[11px] font-semibold w-10 text-center">#</th>
                            <th className="py-2.5 px-3 text-white text-[11px] font-semibold">Tiêu chí theo dõi</th>
                            <th className="py-2.5 px-3 text-teal-100 text-[11px] font-semibold whitespace-nowrap text-center w-24">
                              KQ Đầu vào
                            </th>
                            <th className="py-2.5 px-3 text-[#5EEAD4] text-[11px] font-semibold whitespace-nowrap text-right w-[290px]">
                              Đánh giá Học trải nghiệm &amp; Tâm lý
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] bg-white">
                          {groupedVisibleTrialRows.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-8 px-4 text-center text-xs text-slate-500">
                                Không có tiêu chí nào khớp bộ lọc hiện tại.
                              </td>
                            </tr>
                          ) : (
                            groupedVisibleTrialRows.map((group) => {
                              const areaStats = trialAreaSummaryMap.get(group.area)
                              const areaDat = areaStats?.dat || 0
                              const areaTotal = areaStats?.total || group.rows.length
                              return (
                                <React.Fragment key={group.area}>
                                  {/* Domain Section Header Row */}
                                  <tr className="bg-[#F0FDFA]/90 border-y border-[#CCFBF1]">
                                    <td colSpan={4} className="py-2 px-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <span className="w-1.5 h-4 rounded-full bg-[#008B85]" />
                                          <span className="text-xs font-bold text-[#003B3A]">{group.area}</span>
                                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#CCFBF1] text-[10px] font-bold text-[#00736E]">
                                            {areaDat}/{areaTotal} Đạt
                                          </span>
                                        </div>
                                        {areaDat < areaTotal && (
                                          <button
                                            type="button"
                                            onClick={() => handleQuickMarkAreaDat(group.area)}
                                            className="text-[11px] font-semibold text-[#00736E] hover:text-[#003B3A] hover:underline cursor-pointer"
                                          >
                                            ✓ Đạt cả lĩnh vực
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>

                                  {/* Criteria Rows */}
                                  {group.rows.map((row) => {
                                    const entry = trialCriteriaMap[row.key] || {
                                      trialResult: "",
                                      evaluator: trialTeacher || "",
                                      psyFlag: false,
                                    }
                                    const toggleResult = (val: "DAT" | "CHUA_DAT" | "CHUA_THE_HIEN") => {
                                      setTrialCriteriaMap((prev) => ({
                                        ...prev,
                                        [row.key]: {
                                          ...entry,
                                          trialResult: entry.trialResult === val ? "" : val,
                                        },
                                      }))
                                    }
                                    return (
                                      <tr
                                        key={row.key}
                                        className={`transition-colors align-middle ${
                                          entry.psyFlag
                                            ? "bg-amber-50/50 hover:bg-amber-50/80"
                                            : entry.trialResult === "DAT"
                                              ? "bg-emerald-50/15 hover:bg-[#F8FAFC]"
                                              : entry.trialResult === "CHUA_DAT"
                                                ? "bg-rose-50/25 hover:bg-rose-50/40"
                                                : "hover:bg-[#F8FAFC]"
                                        }`}
                                      >
                                        <td className="py-2.5 px-3 text-center text-[11px] font-semibold text-slate-400">
                                          {row.globalIdx}
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-800 leading-snug font-medium">
                                          {row.name}
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                          {row.initialResult === "—" ? (
                                            <span className="text-slate-300">—</span>
                                          ) : (
                                            <span
                                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                                row.initialResult === "Đạt"
                                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                  : row.initialResult === "Không đạt"
                                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                                    : "bg-amber-50 text-amber-700 border-amber-200"
                                              }`}
                                            >
                                              {row.initialResult}
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3">
                                          <div className="flex items-center justify-end gap-1.5 flex-wrap sm:flex-nowrap">
                                            {/* 1-Click Segmented Evaluation Pills */}
                                            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 gap-0.5">
                                              <button
                                                type="button"
                                                onClick={() => toggleResult("DAT")}
                                                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                  entry.trialResult === "DAT"
                                                    ? "bg-emerald-600 text-white shadow-2xs"
                                                    : "text-slate-600 hover:bg-white hover:text-emerald-700"
                                                }`}
                                              >
                                                Đạt
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => toggleResult("CHUA_DAT")}
                                                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                  entry.trialResult === "CHUA_DAT"
                                                    ? "bg-rose-600 text-white shadow-2xs"
                                                    : "text-slate-600 hover:bg-white hover:text-rose-700"
                                                }`}
                                              >
                                                Chưa đạt
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => toggleResult("CHUA_THE_HIEN")}
                                                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                  entry.trialResult === "CHUA_THE_HIEN"
                                                    ? "bg-amber-500 text-white shadow-2xs"
                                                    : "text-slate-600 hover:bg-white hover:text-amber-700"
                                                }`}
                                                title="Chưa thể hiện"
                                              >
                                                Chưa TH
                                              </button>
                                            </div>

                                            {/* Compact 1-Click Psychology Screening Flag */}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nextFlag = !entry.psyFlag
                                                setTrialCriteriaMap((prev) => ({
                                                  ...prev,
                                                  [row.key]: { ...entry, psyFlag: nextFlag },
                                                }))
                                                if (nextFlag && !trialPsyScreening) setTrialPsyScreening(true)
                                              }}
                                              title="Gắn cờ cần Sàng lọc tâm lý cho tiêu chí này"
                                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                entry.psyFlag
                                                  ? "bg-amber-600 text-white border-amber-600 shadow-2xs"
                                                  : "bg-white text-slate-500 border-[#E2E8F0] hover:border-amber-300 hover:text-amber-700"
                                              }`}
                                            >
                                              <AlertTriangle className="w-3 h-3" />
                                              <span>Tâm lý</span>
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    )
                                  })}
                                </React.Fragment>
                              )
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 3. Kết quả đánh giá học trải nghiệm & BGH duyệt KQ học trải nghiệm */}
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                    <h4 className="text-sm font-bold text-[#003B3A]">Kết quả học trải nghiệm &amp; BGH Mầm non duyệt kết quả học trải nghiệm</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Kết quả GV đánh giá học trải nghiệm</label>
                        <select
                          value={trialResult}
                          onChange={(e) => setTrialResult(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                        >
                          <option value="">Chưa đánh giá</option>
                          <option value="DAT">Đạt</option>
                          <option value="CHUA_DAT">Chưa đạt</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">BGH Mầm non duyệt kết quả học trải nghiệm</label>
                        <select
                          value={trialBghStatus}
                          onChange={(e) => setTrialBghStatus(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 bg-white"
                        >
                          <option value="">Chưa duyệt</option>
                          <option value="DAT">Đạt (chuyển GĐCS xét duyệt)</option>
                          <option value="KHONG_DAT">Không đạt</option>
                          <option value="Y_KIEN_KHAC">Ý kiến khác</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nhận xét kết quả học trải nghiệm</label>
                      <textarea
                        rows={2}
                        value={trialComment}
                        onChange={(e) => setTrialComment(e.target.value)}
                        placeholder="Ghi nhận khả năng hòa nhập, vận động, ngôn ngữ, tâm lý trong thời gian học trải nghiệm..."
                        className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveTrial(false)}
                        className="px-4 py-2 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Lưu phân công &amp; Kết quả học trải nghiệm (B6)
                      </button>
                      {trialPsyScreening && trialPsyId && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => saveTrial(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5 text-[#5EEAD4]" />
                          Lưu &amp; Gửi email GV Tâm lý
                        </button>
                      )}
                    </div>

                    <div className="pt-2">
                      {renderStepSignBox(
                        "B6_TRIAL",
                        "B6: Đánh giá Học trải nghiệm",
                        "Giáo viên phụ trách học trải nghiệm xác nhận hoàn thành phiếu đánh giá & ký số."
                      )}
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* TAB 4: B7 TÂM LÝ — KẾT QUẢ KHẢO SÁT TÂM LÝ TỪ GV TÂM LÝ */}
            {!loading && student && activeTab === "psychology" && (
              <div className="space-y-4 text-xs">
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#003B3A]">B7: Kết quả khảo sát tâm lý (BM.KTĐBCL.09)</h3>
                      <p className="text-slate-500 mt-0.5">Cập nhật kết quả khảo sát, phỏng vấn và khuyến nghị từ GV Tâm lý.</p>
                    </div>
                    {perms.canViewPsychology && (
                      <button
                        type="button"
                        onClick={() => setPrintDoc("PSYCHOLOGY_09")}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        In BM.KTĐBCL.09
                      </button>
                    )}
                  </div>

                  {/* Thông tin GV Tâm lý & trạng thái phản hồi */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs tabular-nums">
                    <div>
                      <span className="text-[11px] text-slate-500 block">GV Tâm lý phân công</span>
                      <strong className="text-[#003B3A]">
                        {student.trialPsychologistName || viewingRound?.assignedPsychologistName || "Chưa phân công"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Trạng thái khảo sát tâm lý</span>
                      <strong
                        className={
                          hasPsyResult || student.trialPsychologyStatus === "COMPLETED"
                            ? "text-emerald-700"
                            : student.trialPsychologyStatus === "CONFIRMED"
                              ? "text-[#00736E]"
                              : student.trialPsychologyEmailSentAt || Number(student.trialPsychologyScreening || 0) === 1
                                ? "text-amber-700"
                                : "text-slate-500"
                        }
                      >
                        {hasPsyResult || student.trialPsychologyStatus === "COMPLETED"
                          ? `Đã hoàn thành${viewingRound?.psychologistSubmittedAt ? ` (${new Date(viewingRound.psychologistSubmittedAt).toLocaleString("vi-VN")})` : ""}`
                          : student.trialPsychologyStatus === "CONFIRMED"
                            ? `GV Tâm lý đã xác nhận${student.trialPsychologyConfirmedAt ? ` (${new Date(student.trialPsychologyConfirmedAt).toLocaleString("vi-VN")})` : ""}`
                            : student.trialPsychologyEmailSentAt
                              ? `Đã gửi email chờ xác nhận (${new Date(student.trialPsychologyEmailSentAt).toLocaleString("vi-VN")})`
                              : Number(student.trialPsychologyScreening || 0) === 1
                                ? "Đã đánh dấu cần sàng lọc tâm lý"
                                : "Không phát sinh"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Người cập nhật kết quả</span>
                      <strong className="text-slate-800">
                        {viewingRound?.psychologistSubmittedBy || student.trialPsychologistName || "—"}
                      </strong>
                    </div>
                  </div>

                  {student.trialPsychologyFeedback && (
                    <div className="rounded-xl border border-teal-200 bg-[#F0FDFA] p-3.5 text-xs space-y-1">
                      <span className="font-bold text-[#003B3A] block">Phản hồi / Nhận xét từ GV Tâm lý</span>
                      <p className="text-slate-700 leading-relaxed">{student.trialPsychologyFeedback}</p>
                    </div>
                  )}

                  {!perms.canViewPsychology ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-600 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-slate-400" />
                      Chi tiết phiếu sàng lọc tâm lý BM.KTĐBCL.09 được bảo mật, chỉ hiển thị cho nhân sự tâm lý và cấp quản lý được giao.
                    </div>
                  ) : (
                    <>
                      <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-[#003B3A] text-white text-[11px] font-semibold">
                            <tr>
                              <th className="py-2.5 px-3 text-teal-100">Hạng mục</th>
                              <th className="py-2.5 px-3 text-white">Nội dung quan sát / phỏng vấn</th>
                              <th className="py-2.5 px-3 text-[#5EEAD4]">Đánh giá</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] bg-white">
                            {psyFormDef.defaultCriteria.map((c) => {
                              const cur = psyRatings[c.code] || { result: "", note: "" }
                              return (
                                <tr key={c.code}>
                                  <td className="py-2.5 px-3 font-medium text-slate-600">{c.area}</td>
                                  <td className="py-2.5 px-3 text-slate-800">{c.name}</td>
                                  <td className="py-2.5 px-3">
                                    <select
                                      value={cur.result}
                                      onChange={(e) =>
                                        setPsyRatings((prev) => ({
                                          ...prev,
                                          [c.code]: { ...cur, result: e.target.value },
                                        }))
                                      }
                                      className="rounded-lg border border-[#E2E8F0] px-2 py-1 bg-white"
                                    >
                                      <option value="">-- Chọn --</option>
                                      {c.options.map((o) => (
                                        <option key={o.key} value={o.label}>{o.label}</option>
                                      ))}
                                    </select>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Kết luận & khuyến nghị từ GV Tâm lý</label>
                        <textarea
                          rows={3}
                          value={psyConclusion}
                          onChange={(e) => setPsyConclusion(e.target.value)}
                          placeholder="Ghi nhận kết quả khảo sát tâm lý và khuyến nghị từ GV Tâm lý..."
                          className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                        />
                      </div>

                      {perms.canEditPsychology && isViewingLatest && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            const criteriaList = psyFormDef.defaultCriteria.map((c) => ({
                              code: c.code,
                              area: c.area,
                              name: c.name,
                              result: psyRatings[c.code]?.result || "",
                              note: psyRatings[c.code]?.note || "",
                            }))
                            runAction(
                              {
                                action: "SAVE_PSYCHOLOGY",
                                criteria: criteriaList,
                                conclusionNote: psyConclusion,
                              },
                              "Đã cập nhật kết quả khảo sát tâm lý từ GV Tâm lý."
                            )
                          }}
                          className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer"
                        >
                          Cập nhật kết quả khảo sát tâm lý
                        </button>
                      )}

                      <div className="pt-2">
                        {renderStepSignBox(
                          "B7_PSYCHOLOGY",
                          "B7: Khảo sát tâm lý (BM.KTĐBCL.09)",
                          "Giáo viên Tâm lý phụ trách xác nhận hoàn thành phỏng vấn/đánh giá & ký số."
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: B6 / B9A REVIEW & B10 APPROVAL */}
            {!loading && student && activeTab === "review" && (() => {
              const hasTrialInfo = Boolean(
                student.probationaryClass ||
                  student.probationaryTeacher ||
                  student.probationaryPeriod ||
                  student.probationaryResult ||
                  student.probationaryBghStatus ||
                  student.probationaryComment
              )
              const hasPsyNeeded = Boolean(
                hasPsyResult ||
                  Number(student.trialPsychologyScreening || 0) === 1 ||
                  student.trialPsychologyStatus ||
                  student.trialPsychologistName ||
                  viewingRound?.psychologyRequired ||
                  viewingRound?.assignedPsychologistName ||
                  psyConclusion
              )
              const psyStatusLabel =
                hasPsyResult || student.trialPsychologyStatus === "COMPLETED"
                  ? "Đã hoàn thành"
                  : student.trialPsychologyStatus === "CONFIRMED"
                    ? "GV Tâm lý đã xác nhận"
                    : hasPsyNeeded
                      ? "Đang chờ đánh giá"
                      : "Không yêu cầu"
              const psyStatusClass =
                hasPsyResult || student.trialPsychologyStatus === "COMPLETED"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : student.trialPsychologyStatus === "CONFIRMED"
                    ? "bg-teal-50 text-[#00736E] border-teal-200"
                    : hasPsyNeeded
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"

              const b6DecisionLabels: Record<string, string> = {
                DE_XUAT_DAT: "Đề xuất Đạt → Trình B10",
                DE_XUAT_CHUA_DAT: "Đề xuất Chưa đạt → B10",
                CAN_TAM_LY: "Cần PV tâm lý (B7A)",
                HEN_TRAI_NGHIEM_BO_SUNG: "Hẹn trải nghiệm (B7B)",
                HEN_TRAI_NGHIEM: "Hẹn trải nghiệm (B7B)",
                DAT: "Đề xuất Đạt → Trình B10",
                DAT_MIEN_HOC_THU: "Đề xuất Đạt → Trình B10",
                KHONG_DAT: "Đề xuất Chưa đạt → B10",
              }
              const effectiveB6Decision = viewingRound?.reviewDecision || student.bghApprovalStatus || ""
              const b6ReviewDone = Boolean(viewingRound?.reviewedAt || effectiveB6Decision)
              const b6ReviewerName = viewingRound?.reviewedByName || student.bghApprovalUser || ""
              const b6ReviewedAt = viewingRound?.reviewedAt || student.bghApprovalDate || null
              const b10Outcome = student.finalApprovedOutcome || viewingRound?.gdcsDecision || ""
              const b10Done = Boolean(b10Outcome)
              const b10ApproverName = viewingRound?.gdcsUserName || student.gdcsApprovalUser || ""
              const b10ApprovedAt = viewingRound?.gdcsApprovedAt || student.gdcsApprovalDate || null
              const autoSkipToGdcs = !hasTrialInfo && !hasPsyNeeded && effectiveB6Decision !== "CAN_TAM_LY" && effectiveB6Decision !== "HEN_TRAI_NGHIEM_BO_SUNG" && effectiveB6Decision !== "HEN_TRAI_NGHIEM"
              const approvalAuditLogs = (dossier?.auditLogs || []).filter((l: any) =>
                ["SUBMIT_EVALUATION", "REVIEW_B6_B9A", "ASSIGN_TRIAL", "BGH_TRIAL_APPROVE", "APPROVE_B10", "SEND_APPROVAL_EMAIL"].includes(
                  String(l.action || "").toUpperCase()
                )
              )

              return (
              <div className="space-y-4 text-xs">
                {/* Tổng quan kết quả B5/B4B · Học trải nghiệm · B7 Tâm lý */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3 border-l-4 border-l-[#003B3A]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      Tổng quan kết quả trước khi phê duyệt
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("health")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer tabular-nums ${
                        hasHealthResult
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                          : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                      }`}
                    >
                      B4A Y tế:{" "}
                      {hasHealthResult
                        ? `${heightCm || viewingRound?.heightCm || legacyDev?.heightCm || "—"} cm · ${weightKg || viewingRound?.weightKg || legacyDev?.weightKg || "—"} kg`
                        : "Chưa ghi nhận"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
                    {/* Card 1: B5/B4B Đánh giá phát triển */}
                    <div
                      onClick={() => setActiveTab("evaluation")}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#00A19A] p-3 space-y-1.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-[#003B3A]">B5/B4B · Đánh giá</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            hasEvalResult
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {hasEvalResult ? "Đã đánh giá" : "Chưa đánh giá"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Mẫu: <strong className="text-slate-800">{viewingRound?.formCode || selectedFormCode}</strong>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        GV: <strong className="text-slate-800">{effectiveTeacherName}</strong>
                      </div>
                      {(legacyDev?.totalScored || 0) > 0 ? (
                        <div className="pt-1 flex flex-wrap gap-1.5 text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 font-semibold">
                            {legacyDev.datCount}/{legacyDev.totalScored} Đạt ({legacyDev.pctDat}%)
                          </span>
                          {legacyDev.chuaTheHienCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-800 font-medium">
                              {legacyDev.chuaTheHienCount} Chưa thể hiện
                            </span>
                          )}
                          {legacyDev.khongDatCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-800 font-semibold">
                              {legacyDev.khongDatCount} Không đạt
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 italic">Chưa có điểm tiêu chí B5</div>
                      )}
                      {(student.devProfessionalComment || generalComment || experienceObservation) && (
                        <p className="text-[11px] text-slate-600 line-clamp-2 pt-1 border-t border-slate-200/70">
                          “{student.devProfessionalComment || generalComment || experienceObservation}”
                        </p>
                      )}
                    </div>

                    {/* Card 2: B6 Học trải nghiệm */}
                    <div
                      onClick={() => setActiveTab("trial")}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#00A19A] p-3 space-y-1.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-[#003B3A]">Học trải nghiệm</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            student.probationaryResult === "Đạt" || student.probationaryResult === "DAT"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : student.probationaryResult === "Chưa đạt" || student.probationaryResult === "KHONG_DAT" || student.probationaryResult === "CHUA_DAT"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : hasTrialInfo
                                  ? "bg-teal-50 text-[#00736E] border-teal-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {student.probationaryResult
                            ? student.probationaryResult
                            : hasTrialInfo
                              ? "Đã phân công"
                              : "Không phát sinh"}
                        </span>
                      </div>
                      {hasTrialInfo ? (
                        <>
                          <div className="text-[11px] text-slate-600 truncate">
                            Lớp: <strong className="text-slate-800">{student.probationaryClass || "—"}</strong>
                            {student.probationaryPeriod ? ` · ${student.probationaryPeriod}` : ""}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            GV phụ trách: <strong className="text-slate-800">{student.probationaryTeacher || "—"}</strong>
                          </div>
                          {student.probationaryBghStatus && (
                            <div className="text-[11px] text-slate-600">
                              BGH duyệt KQ: <strong className="text-[#00736E]">{student.probationaryBghStatus}</strong>
                            </div>
                          )}
                          {(student.probationaryComment || student.probationaryBghComment) && (
                            <p className="text-[11px] text-slate-600 line-clamp-2 pt-1 border-t border-slate-200/70">
                              “{student.probationaryComment || student.probationaryBghComment}”
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="text-[11px] text-slate-500 pt-1">
                          Chưa có phân công hoặc kết quả học trải nghiệm.
                        </div>
                      )}
                    </div>

                    {/* Card 3: B7 Tâm lý */}
                    <div
                      onClick={() => setActiveTab("psychology")}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#00A19A] p-3 space-y-1.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-[#003B3A]">B7 · Tâm lý</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${psyStatusClass}`}>
                          {psyStatusLabel}
                        </span>
                      </div>
                      {hasPsyNeeded ? (
                        <>
                          <div className="text-[11px] text-slate-600 truncate">
                            GV Tâm lý:{" "}
                            <strong className="text-slate-800">
                              {student.trialPsychologistName || viewingRound?.assignedPsychologistName || "Chưa phân công"}
                            </strong>
                          </div>
                          {student.trialPsychologyConfirmedAt && (
                            <div className="text-[11px] text-emerald-700 font-medium">
                              Đã xác nhận ({new Date(student.trialPsychologyConfirmedAt).toLocaleDateString("vi-VN")})
                            </div>
                          )}
                          {(student.trialPsychologyFeedback || psyConclusion || student.devPsychComment) ? (
                            <p className="text-[11px] text-slate-600 line-clamp-2 pt-1 border-t border-slate-200/70">
                              “{student.trialPsychologyFeedback || psyConclusion || student.devPsychComment}”
                            </p>
                          ) : (
                            <div className="text-[11px] text-slate-500 italic">Chưa có kết luận từ GV Tâm lý</div>
                          )}
                        </>
                      ) : (
                        <div className="text-[11px] text-slate-500 pt-1">
                          Không phát sinh yêu cầu phỏng vấn tâm lý (BM.KTĐBCL.09).
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pre-Approval Gate Checklist */}
                <div
                  className={`rounded-2xl border p-4 space-y-2 ${
                    gate.ready
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="font-bold flex items-center gap-2">
                    {gate.ready ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    {gate.ready
                      ? autoSkipToGdcs
                        ? "Không phát sinh Học trải nghiệm & Tâm lý — Hồ sơ tự động bỏ qua và chuyển thẳng sang Bước 2 (GĐCS phê duyệt B10)."
                        : "Hồ sơ đã đủ điều kiện bắt buộc của nhánh hiện tại để trình duyệt GĐCS (B10)."
                      : "Chưa mở phê duyệt B10 — còn thiếu nội dung bắt buộc:"}
                  </div>
                  {!gate.ready && gate.missing.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1">
                      {gate.missing.map((m: string, i: number) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  )}
                  {!gate.ready && autoSkipToGdcs && (
                    <div className="text-[11px] text-[#00736E] bg-white/80 border border-teal-200 rounded-lg px-2.5 py-1.5 font-medium">
                      Lưu ý: Hồ sơ không có Học trải nghiệm &amp; Tâm lý — sau khi Nhóm trưởng Mầm non xác nhận <strong>Bước 1 (Đề xuất Đạt / Chưa đạt)</strong>, hệ thống sẽ tự động bỏ qua B6 Học trải nghiệm &amp; B7 Tâm lý để mở ngay <strong>Bước 2 (GĐCS phê duyệt B10)</strong>.
                    </div>
                  )}
                  {Array.isArray(gate.warnings) && gate.warnings.length > 0 && (
                    <div className="text-[11px] text-amber-800 bg-amber-100/60 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                      {gate.warnings.join(" ")}
                    </div>
                  )}
                </div>

                {/* Bước 1 — Tổng hợp tự động từ NT Mầm non / BGH, B6 Học trải nghiệm & B7 Khảo sát tâm lý */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#003B3A] text-white text-[11px] font-bold">
                        Bước 1
                      </span>
                      <h3 className="text-sm font-bold text-[#003B3A]">
                        B6 / B9A: Kết quả rà soát &amp; định tuyến (NT Mầm non / BGH · Học trải nghiệm · Tâm lý)
                      </h3>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        b6ReviewDone
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {b6ReviewDone
                        ? `Đã định tuyến: ${b6DecisionLabels[effectiveB6Decision] || effectiveB6Decision}`
                        : "Chờ hoàn tất Bước 1"}
                    </span>
                  </div>

                  {/* 3 mục đồng bộ tự động từ NT Mầm non / BGH, B6 Học trải nghiệm, B7 Khảo sát tâm lý */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] tabular-nums">
                    {/* 1. NT Mầm non / BGH */}
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#003B3A]">NT Mầm non / BGH</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            b6ReviewDone
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {b6ReviewDone ? "✓ Hoàn thành" : "● Đợi"}
                        </span>
                      </div>
                      <div className="text-slate-700 font-semibold">
                        {b6ReviewDone ? b6DecisionLabels[effectiveB6Decision] || effectiveB6Decision : "Chưa rà soát"}
                      </div>
                      {b6ReviewerName && (
                        <div className="text-slate-500">
                          Duyệt: <strong className="text-slate-700">{b6ReviewerName}</strong>
                          {b6ReviewedAt ? ` · ${new Date(b6ReviewedAt).toLocaleDateString("vi-VN")}` : ""}
                        </div>
                      )}
                      {(viewingRound?.reviewComment || student.bghApprovalComment) && (
                        <div className="text-slate-600 line-clamp-2 pt-1 border-t border-slate-200/70">
                          “{viewingRound?.reviewComment || student.bghApprovalComment}”
                        </div>
                      )}
                    </div>

                    {/* 2. B6 Học trải nghiệm */}
                    <div
                      onClick={() => setActiveTab("trial")}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#00A19A] p-3 space-y-1 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#003B3A]">B6 Học trải nghiệm</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            !hasTrialInfo
                              ? "bg-slate-100 text-slate-600 border-slate-200"
                              : student.probationaryBghStatus
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {!hasTrialInfo ? "Không KS" : student.probationaryBghStatus ? "✓ Hoàn thành" : "● Đợi"}
                        </span>
                      </div>
                      {hasTrialInfo ? (
                        <>
                          {student.probationaryResult && (
                            <div className="text-slate-700">
                              GV ĐG: <strong className={student.probationaryResult === "DAT" ? "text-emerald-700" : "text-rose-700"}>{student.probationaryResult === "DAT" ? "Đạt" : "Chưa đạt"}</strong>
                            </div>
                          )}
                          <div className="text-slate-700">
                            BGH duyệt:{" "}
                            <strong className={student.probationaryBghStatus === "DAT" ? "text-emerald-700" : student.probationaryBghStatus === "KHONG_DAT" ? "text-rose-700" : "text-slate-500"}>
                              {student.probationaryBghStatus === "DAT"
                                ? "Đạt"
                                : student.probationaryBghStatus === "KHONG_DAT"
                                  ? "Không đạt"
                                  : student.probationaryBghStatus === "Y_KIEN_KHAC"
                                    ? "Ý kiến khác"
                                    : "Chờ BGH MN duyệt"}
                            </strong>
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-500">Không phát sinh học trải nghiệm</div>
                      )}
                    </div>

                    {/* 3. B7 Khảo sát tâm lý */}
                    <div
                      onClick={() => setActiveTab("psychology")}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#00A19A] p-3 space-y-1 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#003B3A]">B7 Khảo sát tâm lý</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${psyStatusClass}`}>
                          {!hasPsyNeeded ? "Không KS" : psyStatusLabel}
                        </span>
                      </div>
                      {hasPsyNeeded ? (
                        <>
                          <div className="text-slate-700 truncate">
                            GV phụ trách: <strong>{student.trialPsychologistName || viewingRound?.assignedPsychologistName || "Chưa phân công"}</strong>
                          </div>
                          <div className="text-slate-600 line-clamp-2">
                            {student.trialPsychologyConclusion === "BINH_THUONG"
                              ? "KQ: Phát triển tâm lý bình thường"
                              : student.trialPsychologyConclusion === "CAN_THEO_DOI"
                                ? "KQ: Cần theo dõi thêm"
                                : student.trialPsychologyConclusion === "CAN_CAN_THIEP"
                                  ? "KQ: Cần hỗ trợ / can thiệp"
                                  : student.trialPsychologyFeedback || psyConclusion || "Chưa có kết luận"}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-500">Không phát sinh khảo sát tâm lý</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bước 2 — B10 GĐCS Approval + 1-Tap Email Approval */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#00A19A] text-white text-[11px] font-bold">
                        Bước 2
                      </span>
                      <h3 className="text-sm font-bold text-[#003B3A]">
                        B10: Giám đốc Điều hành Cơ sở phê duyệt
                      </h3>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        b10Done
                          ? b10Outcome === "DAT"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                          : gate.ready
                            ? "bg-teal-50 text-[#00736E] border-teal-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {b10Done
                        ? `Đã phê duyệt: ${b10Outcome === "DAT" ? "Đạt" : "Chưa đạt"}`
                        : gate.ready
                          ? "Sẵn sàng phê duyệt Bước 2"
                          : "Chờ hoàn tất điều kiện Bước 1"}
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={gdcsComment}
                    onChange={(e) => setGdcsComment(e.target.value)}
                    placeholder="Ý kiến phê duyệt của Giám đốc Điều hành Cơ sở (nếu có)..."
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                  {perms.canApproveB10 && isViewingLatest && (
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={saving || !gate.ready}
                        onClick={() =>
                          runAction(
                            { action: "APPROVE_B10", decision: "DAT", comment: gdcsComment },
                            "Đã phê duyệt Đạt (B10). Tiến độ tự động chuyển sang Đã duyệt."
                          )
                        }
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Phê duyệt Đạt
                      </button>
                      <button
                        type="button"
                        disabled={saving || !gate.ready}
                        onClick={() =>
                          runAction(
                            { action: "APPROVE_B10", decision: "CHUA_DAT", comment: gdcsComment },
                            "Đã phê duyệt Chưa đạt (B10). Tiến độ tự động chuyển sang Đã duyệt."
                          )
                        }
                        className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Phê duyệt Chưa đạt
                      </button>
                    </div>
                  )}

                  {/* Send 1-Tap Email Approval */}
                  <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
                    <div className="font-semibold text-[#003B3A] flex items-center gap-1.5">
                      <Send className="w-3.5 h-3.5 text-[#00A19A]" />
                      Gửi Email phê duyệt chạm 1 lần tới GĐCS (tự động cập nhật trạng thái)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input
                        type="email"
                        value={approvalEmailTo}
                        onChange={(e) => setApprovalEmailTo(e.target.value)}
                        placeholder="email-gdcs@skylineschool.edu.vn"
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2"
                      />
                      <input
                        type="text"
                        value={approvalEmailName}
                        onChange={(e) => setApprovalEmailName(e.target.value)}
                        placeholder="Họ tên GĐCS"
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={saving || !gate.ready || !approvalEmailTo.trim()}
                          onClick={async () => {
                            setSaving(true)
                            setError(null)
                            try {
                              const res = await fetch(`/api/preschool-workflow/${studentId}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "SEND_APPROVAL_EMAIL",
                                  roundId: viewingRound?.id,
                                  recipientEmail: approvalEmailTo.trim(),
                                  recipientName: approvalEmailName.trim(),
                                  previewOnly: true,
                                }),
                              })
                              const data = await res.json()
                              if (!res.ok) throw new Error(data.error || "Không thể tạo bản xem trước.")
                              setEmailPreview({
                                open: true,
                                to: data.to || approvalEmailTo.trim(),
                                subject: data.subject || "",
                                html: data.html || "",
                              })
                            } catch (err: any) {
                              setError(err?.message || "Lỗi xem trước email.")
                            } finally {
                              setSaving(false)
                            }
                          }}
                          className="flex-1 px-3 py-2 rounded-xl border border-[#003B3A] text-[#003B3A] hover:bg-[#F0FDFA] font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Xem trước Email
                        </button>
                      </div>
                    </div>

                    {emailPreview.open && (
                      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden space-y-3 p-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#003B3A]">
                            Xem trước Email gửi tới: {emailPreview.to}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEmailPreview((p) => ({ ...p, open: false }))}
                            className="text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Đóng xem trước
                          </button>
                        </div>
                        <input
                          type="text"
                          value={emailPreview.subject}
                          onChange={(e) => setEmailPreview((p) => ({ ...p, subject: e.target.value }))}
                          className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs"
                        />
                        <iframe
                          title="Xem trước Email duyệt B10"
                          srcDoc={emailPreview.html}
                          className="w-full h-[380px] rounded-xl border border-[#E2E8F0] bg-white"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEmailPreview((p) => ({ ...p, open: false }))}
                            className="px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-600 font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={async () => {
                              await runAction(
                                {
                                  action: "SEND_APPROVAL_EMAIL",
                                  recipientEmail: emailPreview.to,
                                  recipientName: approvalEmailName.trim(),
                                  customSubject: emailPreview.subject,
                                },
                                `Đã gửi email phê duyệt chạm tới ${emailPreview.to}.`
                              )
                              setEmailPreview((p) => ({ ...p, open: false }))
                            }}
                            className="px-4 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold cursor-pointer"
                          >
                            Xác nhận gửi Email
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {(b10ApproverName || b10ApprovedAt) && (
                    <div className="text-[11px] text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                      {b10ApproverName && (
                        <span>Người phê duyệt B10: <strong className="text-[#003B3A]">{b10ApproverName}</strong></span>
                      )}
                      {b10ApprovedAt && (
                        <span>Thời gian: <strong className="text-slate-800">{new Date(b10ApprovedAt).toLocaleString("vi-VN")}</strong></span>
                      )}
                    </div>
                  )}
                </div>

                {/* Nhật ký đánh giá & phê duyệt */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#003B3A]">Nhật ký đánh giá & phê duyệt</h4>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {approvalAuditLogs.length} ghi nhận
                    </span>
                  </div>
                  {approvalAuditLogs.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic">Chưa có nhật ký phê duyệt nào.</div>
                  ) : (
                    <div className="divide-y divide-[#F1F5F9] text-[11px] tabular-nums">
                      {approvalAuditLogs.map((log: any) => (
                        <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[#003B3A]">
                              {log.actorName || "Cán bộ SSM"}{" "}
                              <span className="font-normal text-slate-500">
                                ({log.action === "SUBMIT_EVALUATION"
                                  ? "GV đánh giá B5/B4B"
                                  : log.action === "REVIEW_B6_B9A"
                                    ? "Nhóm trưởng / BGH Mầm non (Bước 1)"
                                    : log.action === "APPROVE_B10"
                                      ? "GĐCS phê duyệt (Bước 2)"
                                      : log.action === "SEND_APPROVAL_EMAIL"
                                        ? "Gửi email trình duyệt B10"
                                        : log.action === "ASSIGN_TRIAL"
                                          ? "Phân lớp học trải nghiệm"
                                          : "BGH duyệt học trải nghiệm"})
                              </span>
                            </div>
                            {log.detailText && <div className="text-slate-600">{log.detailText}</div>}
                          </div>
                          {log.createdAt && (
                            <span className="text-slate-400 whitespace-nowrap shrink-0">
                              {new Date(log.createdAt).toLocaleString("vi-VN")}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Xác nhận hoàn thành & Ký số cho Bước 1 (B6/B9A) & Bước 2 (B10) */}
                <div className="space-y-3">
                  {renderStepSignBox(
                    "B6_B9A_REVIEW",
                    "B6 / B9A: Nhóm trưởng Mầm non / BGH rà soát",
                    "Nhóm trưởng chuyên môn / BGH Mầm non xác nhận hoàn thành Bước 1 & ký số."
                  )}
                  {renderStepSignBox(
                    "B10_APPROVAL",
                    "B10: Giám đốc Điều hành Cơ sở phê duyệt",
                    "Giám đốc Cơ sở xác nhận hoàn thành phê duyệt kết quả Bước 2 (B10) & ký số."
                  )}
                </div>
              </div>
              )
            })()}

            {/* TAB 6: B11–B13 LETTERS, DELIVERY & ARCHIVE */}
            {!loading && student && activeTab === "letters" && (
              <div className="space-y-4 text-xs">
                {!student.finalApprovedOutcome ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900 font-medium">
                    Hồ sơ chưa có quyết định phê duyệt B10 của Giám đốc Điều hành Cơ sở. Bước xuất thư và trả kết quả sẽ mở sau khi phê duyệt.
                  </div>
                ) : (
                  <>
                    {/* B11A: Đạt -> BM.KTĐBCL.17 */}
                    {student.finalApprovedOutcome === "DAT" && (
                      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                        <h3 className="text-sm font-bold text-emerald-700">B11A: Xuất Thư chúc mừng (BM.KTĐBCL.17)</h3>
                        <p className="text-slate-600">
                          Hồ sơ đã được phê duyệt <strong>Đạt</strong>. Xuất Thư chúc mừng đúng phiên bản và bàn giao Tư vấn trả kết quả cho phụ huynh.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={async () => {
                              await runAction({ action: "ISSUE_LETTER" }, "Đã ghi nhận xuất Thư chúc mừng BM.KTĐBCL.17.")
                              setPrintDoc("LETTER_17")
                            }}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Xuất & In BM.KTĐBCL.17
                          </button>
                        </div>
                      </div>
                    )}

                    {/* B11B: Chưa đạt -> Trao đổi PH -> BM.KTĐBCL.04 */}
                    {student.finalApprovedOutcome === "CHUA_DAT" && (
                      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                        <h3 className="text-sm font-bold text-rose-700">B11B: Ghi nhận trao đổi Phụ huynh & Xuất Thư cảm ơn (BM.KTĐBCL.04)</h3>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Nội dung trao đổi với phụ huynh (bắt buộc trước khi xuất BM.KTĐBCL.04) *
                          </label>
                          <textarea
                            rows={3}
                            value={parentConsultNote}
                            onChange={(e) => setParentConsultNote(e.target.value)}
                            placeholder="Ghi nhận thời điểm trao đổi, nội dung tư vấn đồng hành và phản hồi của phụ huynh..."
                            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={saving || !parentConsultNote.trim()}
                            onClick={() =>
                              runAction(
                                { action: "RECORD_PARENT_CONSULTATION", note: parentConsultNote },
                                "Đã ghi nhận nội dung trao đổi với phụ huynh."
                              )
                            }
                            className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            Lưu nội dung trao đổi PH
                          </button>
                          <button
                            type="button"
                            disabled={saving || !student.parentConsultationNote}
                            onClick={async () => {
                              await runAction({ action: "ISSUE_LETTER" }, "Đã ghi nhận xuất Thư cảm ơn BM.KTĐBCL.04.")
                              setPrintDoc("LETTER_04")
                            }}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Xuất & In BM.KTĐBCL.04
                          </button>
                        </div>
                      </div>
                    )}

                    {/* B12: Tư vấn xác nhận trả kết quả */}
                    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[#003B3A]">B12: Tư vấn xác nhận đã trả kết quả cho phụ huynh</h3>
                      {student.resultDeliveredAt ? (
                        <div className="text-emerald-700 font-semibold">
                          Đã trả kết quả lúc {new Date(student.resultDeliveredAt).toLocaleString("vi-VN")} bởi {student.resultDeliveredBy}.
                        </div>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={deliveryNote}
                            onChange={(e) => setDeliveryNote(e.target.value)}
                            placeholder="Kênh trả kết quả (trực tiếp / email / Zalo) & ghi chú..."
                            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                          />
                          {perms.canConfirmDelivery && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                runAction(
                                  { action: "CONFIRM_DELIVERY", note: deliveryNote },
                                  "Đã xác nhận trả kết quả cho phụ huynh (B12)."
                                )
                              }
                              className="px-4 py-2 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white font-semibold cursor-pointer"
                            >
                              Xác nhận đã trả kết quả (B12)
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* B13: Giáo vụ / Khảo thí hoàn tất lưu hồ sơ */}
                    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[#003B3A]">B13: Giáo vụ / Khảo thí hoàn tất lưu hồ sơ</h3>
                      {student.archivedAt ? (
                        <div className="text-[#003B3A] font-semibold">
                          Đã lưu hồ sơ lúc {new Date(student.archivedAt).toLocaleString("vi-VN")} bởi {student.archivedBy}.
                        </div>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={archiveNote}
                            onChange={(e) => setArchiveNote(e.target.value)}
                            placeholder="Mã lưu trữ / vị trí hồ sơ giấy & điện tử..."
                            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                          />
                          {perms.canArchive && (
                            <button
                              type="button"
                              disabled={saving || wfStatus !== "DA_TRA_KET_QUA"}
                              onClick={() =>
                                runAction(
                                  { action: "ARCHIVE_RECORD", note: archiveNote },
                                  "Đã hoàn tất lưu hồ sơ (B13)."
                                )
                              }
                              className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white font-semibold disabled:opacity-40 cursor-pointer"
                            >
                              Hoàn tất lưu hồ sơ (B13)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 7: AUDIT HISTORY */}
            {!loading && student && activeTab === "history" && (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#003B3A]">Lược sử phân công, cập nhật phiếu, chuyển bước &amp; phê duyệt</h3>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {(dossier?.auditLogs || []).length} sự kiện
                  </span>
                </div>
                {(dossier?.auditLogs || []).length === 0 ? (
                  <p className="text-slate-500">Chưa có nhật ký tác động.</p>
                ) : (
                  <div className="space-y-2.5">
                    {dossier.auditLogs.map((log: any) => {
                      const ACTION_LABELS: Record<string, string> = {
                        CREATE_INTAKE: "B1–B2: Tiếp nhận hồ sơ khảo sát",
                        CONFIRM_INTAKE: "B3: Xác nhận đón trẻ & hình thức khảo sát",
                        ASSIGN_STAFF: "Phân công nhân sự thực hiện",
                        SAVE_HEALTH_CHECK: "B4A: Y tế kiểm tra thể chất",
                        CONFIRM_FORM: "Xác nhận biểu mẫu BM.KTĐBCL",
                        SUBMIT_EVALUATION: "B5/B4B: Giáo viên đánh giá phát triển",
                        SAVE_PSYCHOLOGY: "B7A: Đánh giá tâm lý (BM.KTĐBCL.09)",
                        SCHEDULE_FOLLOW_UP: "B7B: Hẹn lịch trải nghiệm / khảo sát lại",
                        REVIEW_B6_B9A: "B6/B9A: BGH Mầm non rà soát & xét duyệt",
                        ASSIGN_TRIAL: "Phân lớp & GV học trải nghiệm",
                        BGH_TRIAL_APPROVE: "BGH Mầm non duyệt kết quả học trải nghiệm",
                        APPROVE_B10: "B10: Giám đốc Cơ sở phê duyệt",
                        SEND_APPROVAL_EMAIL: "Gửi email yêu cầu phê duyệt",
                        DELIVER_RESULT: "B12: Trả kết quả cho Phụ huynh",
                        ARCHIVE_RECORD: "B13: Hoàn tất lưu hồ sơ",
                        SIGN_AND_COMPLETE_STEP: "Xác nhận hoàn thành & Ký số bước khảo sát",
                      }
                      const actionTitle = ACTION_LABELS[log.action] || log.action
                      let detailSummary = log.detailText || ""
                      if (!detailSummary && log.detailJson) {
                        try {
                          const d = JSON.parse(log.detailJson)
                          const pairs: string[] = []
                          if (d.assignedTeacherName) pairs.push(`GV: ${d.assignedTeacherName}`)
                          if (d.assignedMedicalName) pairs.push(`Y tế: ${d.assignedMedicalName}`)
                          if (d.assignedPsychologistName) pairs.push(`Tâm lý: ${d.assignedPsychologistName}`)
                          if (d.heightCm && d.weightKg) pairs.push(`${d.heightCm} cm · ${d.weightKg} kg${d.bmi ? ` (BMI ${d.bmi})` : ""}`)
                          if (d.formCode) pairs.push(`Mẫu: ${d.formCode}`)
                          if (d.decision || d.outcome) pairs.push(`Quyết định: ${d.decision || d.outcome}`)
                          if (d.note || d.comment) pairs.push(`Ghi chú: ${d.note || d.comment}`)
                          detailSummary = pairs.join(" · ")
                        } catch {}
                      }
                      return (
                        <div key={log.id} className="rounded-xl border border-[#E2E8F0] p-3.5 bg-[#F8FAFC] flex flex-wrap justify-between gap-2">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="font-bold text-[#003B3A] flex flex-wrap items-center gap-1.5">
                              <span>{actionTitle}</span>
                              {log.fromStatus || log.toStatus ? (
                                <span className="font-medium text-[11px] text-[#00736E] bg-[#F0FDFA] border border-[#CCFBF1] px-2 py-0.5 rounded-md">
                                  {log.fromStatus || "Khởi tạo"} → {log.toStatus || "—"}
                                </span>
                              ) : null}
                            </div>
                            {detailSummary && (
                              <div className="text-slate-700 leading-relaxed">{detailSummary}</div>
                            )}
                            <div className="text-[11px] text-slate-500">
                              Thực hiện: <strong className="text-slate-700">{log.actorName || "Hệ thống"}</strong> ({log.actorRole || "SYSTEM"}) · Nguồn:{" "}
                              <strong>{log.source === "EMAIL_ONE_TAP" ? "Email 1 chạm" : "Cổng SSM"}</strong>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums shrink-0">
                            {log.createdAt ? new Date(log.createdAt).toLocaleString("vi-VN") : "—"}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <PreschoolPrintableDocument
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        docType={printDoc || "LETTER_17"}
        student={student}
        round={viewingRound}
        legacyDevSummary={dossier?.legacyDevSummary}
      />
    </>
  )
}
