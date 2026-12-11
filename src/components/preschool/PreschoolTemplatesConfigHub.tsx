"use client"
import { confirmDialog } from "@/lib/confirmDialog";

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Brain,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Eye,
  FileText,
  Layers,
  Loader2,
  Mail,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import {
  DEFAULT_PRESCHOOL_LETTER_TEMPLATES,
  PRESCHOOL_FORM_REGISTRY,
  PRESCHOOL_SYSTEM_OPTIONS,
  PreschoolSystemType,
  getEvaluationFormsBySystem,
  renderPreschoolLetterTemplate,
  suggestPreschoolForm,
} from "@/lib/preschool-workflow"
import { PreschoolFormPreviewModal } from "./PreschoolFormPreviewModal"

interface PreschoolTemplatesConfigHubProps {
  campuses: any[]
  grades: string[]
}

const DEFAULT_GRADES = [
  "12 đến 18 tháng",
  "18 đến 24 tháng",
  "24 đến 36 tháng",
  "3 đến 4 tuổi",
  "4 đến 5 tuổi",
  "5 đến 6 tuổi",
]

const LETTER_VARIABLES = [
  { key: "{{fullName}}", label: "Họ tên bé" },
  { key: "{{studentCode}}", label: "Mã hồ sơ" },
  { key: "{{grade}}", label: "Nhóm tuổi / Khối" },
  { key: "{{surveySystem}}", label: "Hệ đào tạo (Hệ S / Hệ Global)" },
  { key: "{{campusName}}", label: "Tên cơ sở" },
  { key: "{{academicYear}}", label: "Năm học" },
  { key: "{{directorName}}", label: "Giám đốc Điều hành" },
]

export function PreschoolTemplatesConfigHub({ campuses, grades }: PreschoolTemplatesConfigHubProps) {
  const gradeList = grades?.length ? grades : DEFAULT_GRADES

  const [activeSubTab, setActiveSubTab] = useState<"input_forms" | "psychology_probation" | "letters" | "systems">("input_forms")
  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null)
  const notify = (msg: string, type: "ok" | "err" = "ok") => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  // ─── Preview Modal State ───
  const [previewState, setPreviewState] = useState<{
    open: boolean
    formCode: string
    surveySystem?: string
    ageGroup?: string
  }>({ open: false, formCode: "" })

  // ─── Tab 1: Phiếu Khảo sát Đầu vào (Hệ S & Hệ Global) ───
  const [selectedSystem, setSelectedSystem] = useState<PreschoolSystemType>("HE_S")
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<string>(gradeList[1] || "18 đến 24 tháng")
  const [devAreas, setDevAreas] = useState<any[]>([])
  const [devLoading, setDevLoading] = useState(false)
  const [initingStandard, setInitingStandard] = useState(false)

  // ─── Tab 2: Mẫu Tâm lý & Học thử ───
  const [psyMode, setPsyMode] = useState<"PSYCHOLOGY" | "PROBATION">("PSYCHOLOGY")
  const [probAgeGroup, setProbAgeGroup] = useState<string>(gradeList[1] || "18 đến 24 tháng")
  const [psyAreas, setPsyAreas] = useState<any[]>([])
  const [psyLoading, setPsyLoading] = useState(false)

  // ─── Modal Add/Edit Criteria & Area ───
  const [critModal, setCritModal] = useState<{
    open: boolean
    mode: "CREATE" | "EDIT"
    areaId: string
    id?: string
    code: string
    name: string
    ageGroup: string
    surveySystem: string
    formCode: string
  } | null>(null)
  const [areaModal, setAreaModal] = useState<{
    open: boolean
    type: "INPUT" | "PROBATION" | "PSYCHOLOGY"
    code: string
    name: string
    description: string
    color: string
  } | null>(null)
  const [savingModal, setSavingModal] = useState(false)

  // ─── Tab 3: Thư chúc mừng, Thư cảm ơn & Kết quả khảo sát ───
  const [letterCode, setLetterCode] = useState<"BM.KTĐBCL.17" | "BM.KTĐBCL.04" | "KQ_KHAO_SAT">("BM.KTĐBCL.17")
  const [letterSystem, setLetterSystem] = useState<"ALL" | "HE_S" | "HE_GLOBAL">("ALL")
  const [letterCampus, setLetterCampus] = useState<string>("ALL")
  const [letterTitle, setLetterTitle] = useState<string>("")
  const [letterSubtitle, setLetterSubtitle] = useState<string>("")
  const [letterBody, setLetterBody] = useState<string>("")
  const [letterFooter, setLetterFooter] = useState<string>("")
  const [letterDirector, setLetterDirector] = useState<string>("")
  const [letterLoading, setLetterLoading] = useState(false)
  const [letterSaving, setLetterSaving] = useState(false)
  const [letterIsCustom, setLetterIsCustom] = useState(false)

  // ─── Tab 4: Danh mục Hệ & Cấu hình chung ───
  const [configs, setConfigs] = useState<any[]>([])
  const [cfgLoading, setCfgLoading] = useState(false)
  const [cfgModal, setCfgModal] = useState<{ open: boolean; id?: string; categoryType: string; code: string; name: string } | null>(null)

  const activeFormCode = useMemo(() => {
    return suggestPreschoolForm({
      grade: selectedAgeGroup,
      surveySystem: selectedSystem === "HE_GLOBAL" ? "Hệ Global" : "Hệ S",
    }).suggestedFormCode
  }, [selectedAgeGroup, selectedSystem])

  const activeFormDef = PRESCHOOL_FORM_REGISTRY[activeFormCode]

  // Fetch Tab 1 criteria
  const fetchInputAreas = useCallback(async () => {
    setDevLoading(true)
    try {
      const params = new URLSearchParams({
        type: "INPUT",
        ageGroup: selectedAgeGroup,
        surveySystem: selectedSystem,
      })
      const res = await fetch(`/api/preschool-dev-areas?${params.toString()}`)
      if (res.ok) setDevAreas(await res.json())
    } finally {
      setDevLoading(false)
    }
  }, [selectedAgeGroup, selectedSystem])

  useEffect(() => {
    if (activeSubTab === "input_forms") fetchInputAreas()
  }, [activeSubTab, fetchInputAreas])

  // Fetch Tab 2 criteria (Psychology / Probation)
  const fetchPsyOrProbAreas = useCallback(async () => {
    setPsyLoading(true)
    try {
      const params = new URLSearchParams({ type: psyMode })
      if (psyMode === "PROBATION") params.set("ageGroup", probAgeGroup)
      const res = await fetch(`/api/preschool-dev-areas?${params.toString()}`)
      if (res.ok) setPsyAreas(await res.json())
    } finally {
      setPsyLoading(false)
    }
  }, [psyMode, probAgeGroup])

  useEffect(() => {
    if (activeSubTab === "psychology_probation") fetchPsyOrProbAreas()
  }, [activeSubTab, fetchPsyOrProbAreas])

  // Fetch Tab 3 letter template
  const fetchLetterTemplate = useCallback(async () => {
    setLetterLoading(true)
    try {
      const params = new URLSearchParams({
        code: letterCode,
        surveySystem: letterSystem,
        campusCode: letterCampus,
      })
      const res = await fetch(`/api/preschool-form-templates?${params.toString()}`)
      const def = DEFAULT_PRESCHOOL_LETTER_TEMPLATES[letterCode]
      if (res.ok) {
        const data = await res.json()
        const exact = (data.customRecords || []).find(
          (r: any) =>
            r.code === letterCode &&
            (r.surveySystem || "ALL") === letterSystem &&
            (r.campusCode || "ALL") === letterCampus
        )
        const merged = exact || data.templates?.[0]
        setLetterTitle(merged?.title || def.title)
        setLetterSubtitle(merged?.subtitle || def.subtitle)
        setLetterBody(merged?.bodyTemplate || def.bodyTemplate)
        setLetterFooter(merged?.footerTemplate || def.footerTemplate)
        setLetterDirector(merged?.directorName || "")
        setLetterIsCustom(Boolean(exact))
      } else {
        setLetterTitle(def.title)
        setLetterSubtitle(def.subtitle)
        setLetterBody(def.bodyTemplate)
        setLetterFooter(def.footerTemplate)
        setLetterDirector("")
        setLetterIsCustom(false)
      }
    } finally {
      setLetterLoading(false)
    }
  }, [letterCode, letterSystem, letterCampus])

  useEffect(() => {
    if (activeSubTab === "letters") fetchLetterTemplate()
  }, [activeSubTab, fetchLetterTemplate])

  // Fetch Tab 4 configs
  const fetchConfigs = useCallback(async () => {
    setCfgLoading(true)
    try {
      const res = await fetch("/api/preschool-assessment-configs")
      if (res.ok) setConfigs(await res.json())
    } finally {
      setCfgLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeSubTab === "systems") fetchConfigs()
  }, [activeSubTab, fetchConfigs])

  // Handlers
  const handleSyncAllBySystem = async () => {
    setInitingStandard(true)
    try {
      const res = await fetch("/api/preschool-dev-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SYNC_ALL_FORMS_BY_SYSTEM" }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Không thể đồng bộ mẫu phiếu")
      notify(`Đã đồng bộ toàn bộ mẫu phiếu theo đúng 2 hệ (bổ sung ${data.syncedCriteria || 0} tiêu chí chuẩn Global & Tâm lý)`)
      fetchInputAreas()
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setInitingStandard(false)
    }
  }

  const handleInitStandardCriteria = async (formCode: string, type: "INPUT" | "PSYCHOLOGY", ageGroup?: string) => {
    setInitingStandard(true)
    try {
      const res = await fetch("/api/preschool-dev-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "INIT_STANDARD_CRITERIA", formCode, type, ageGroup }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Không thể khởi tạo tiêu chí chuẩn")
      notify(`Đã bổ sung ${data.createdCriteria || 0} tiêu chí chuẩn cho mẫu ${formCode}`)
      if (type === "PSYCHOLOGY") fetchPsyOrProbAreas()
      else fetchInputAreas()
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setInitingStandard(false)
    }
  }

  const handleSaveCriteria = async () => {
    if (!critModal) return
    if (!critModal.code.trim() || !critModal.name.trim()) {
      return notify("Vui lòng nhập đầy đủ Mã và Tên tiêu chí", "err")
    }
    setSavingModal(true)
    try {
      const isEdit = critModal.mode === "EDIT"
      const res = await fetch("/api/preschool-dev-areas", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                action: "UPDATE_CRITERIA",
                id: critModal.id,
                name: critModal.name.trim(),
                ageGroup: critModal.ageGroup,
                surveySystem: critModal.surveySystem,
                formCode: critModal.formCode || null,
              }
            : {
                action: "CREATE_CRITERIA",
                areaId: critModal.areaId,
                code: critModal.code.trim(),
                name: critModal.name.trim(),
                ageGroup: critModal.ageGroup,
                surveySystem: critModal.surveySystem,
                formCode: critModal.formCode || null,
              }
        ),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Lỗi lưu tiêu chí")
      notify(isEdit ? "Đã cập nhật tiêu chí" : "Đã thêm tiêu chí mới")
      setCritModal(null)
      if (activeSubTab === "input_forms") fetchInputAreas()
      else fetchPsyOrProbAreas()
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setSavingModal(false)
    }
  }

  const handleDeleteCriteria = async (id: string, name: string) => {
    if (!(await confirmDialog(`Xóa tiêu chí "${name}"?`))) return
    const res = await fetch(`/api/preschool-dev-areas?type=criteria&id=${id}`, { method: "DELETE" })
    if (res.ok) {
      notify("Đã xóa tiêu chí")
      if (activeSubTab === "input_forms") fetchInputAreas()
      else fetchPsyOrProbAreas()
    } else {
      notify("Không thể xóa tiêu chí", "err")
    }
  }

  const handleSaveArea = async () => {
    if (!areaModal || !areaModal.code.trim() || !areaModal.name.trim()) {
      return notify("Vui lòng nhập Mã và Tên lĩnh vực", "err")
    }
    setSavingModal(true)
    try {
      const res = await fetch("/api/preschool-dev-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_AREA",
          type: areaModal.type,
          code: areaModal.code.trim(),
          name: areaModal.name.trim(),
          description: areaModal.description.trim(),
          color: areaModal.color,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Lỗi tạo lĩnh vực")
      notify("Đã thêm lĩnh vực mới")
      setAreaModal(null)
      if (activeSubTab === "input_forms") fetchInputAreas()
      else fetchPsyOrProbAreas()
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setSavingModal(false)
    }
  }

  const handleSaveLetterTemplate = async () => {
    if (!letterTitle.trim()) return notify("Vui lòng nhập tiêu đề văn bản", "err")
    setLetterSaving(true)
    try {
      const category =
        letterCode === "BM.KTĐBCL.17"
          ? "LETTER_CONGRATS"
          : letterCode === "BM.KTĐBCL.04"
            ? "LETTER_THANK_YOU_RESULT"
            : "RESULT_SUMMARY"
      const res = await fetch("/api/preschool-form-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: letterCode,
          category,
          surveySystem: letterSystem,
          campusCode: letterCampus,
          title: letterTitle.trim(),
          subtitle: letterSubtitle.trim(),
          bodyTemplate: letterBody,
          footerTemplate: letterFooter.trim(),
          directorName: letterDirector.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Không thể lưu mẫu văn bản")
      notify("Đã lưu cấu hình mẫu văn bản vào hệ thống")
      setLetterIsCustom(true)
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setLetterSaving(false)
    }
  }

  const handleRestoreLetterDefault = async () => {
    const def = DEFAULT_PRESCHOOL_LETTER_TEMPLATES[letterCode]
    setLetterTitle(def.title)
    setLetterSubtitle(def.subtitle)
    setLetterBody(def.bodyTemplate)
    setLetterFooter(def.footerTemplate)
    setLetterDirector("")
    if (letterIsCustom) {
      await fetch(
        `/api/preschool-form-templates?code=${encodeURIComponent(letterCode)}&surveySystem=${letterSystem}&campusCode=${letterCampus}`,
        { method: "DELETE" }
      )
      setLetterIsCustom(false)
    }
    notify("Đã khôi phục nội dung mẫu chuẩn Sky-Line")
  }

  const handleSaveConfig = async () => {
    if (!cfgModal || !cfgModal.code.trim() || !cfgModal.name.trim()) {
      return notify("Vui lòng nhập Mã và Tên mục cấu hình", "err")
    }
    setSavingModal(true)
    try {
      const res = await fetch("/api/preschool-assessment-configs", {
        method: cfgModal.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          cfgModal.id
            ? { id: cfgModal.id, code: cfgModal.code.trim(), name: cfgModal.name.trim() }
            : { categoryType: cfgModal.categoryType || "SYSTEM", code: cfgModal.code.trim(), name: cfgModal.name.trim() }
        ),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Lỗi lưu danh mục")
      notify(cfgModal.id ? "Đã cập nhật danh mục" : "Đã thêm danh mục mới")
      setCfgModal(null)
      fetchConfigs()
    } catch (e: any) {
      notify(e.message, "err")
    } finally {
      setSavingModal(false)
    }
  }

  const handleDeleteConfig = async (id: string, name: string) => {
    if (!(await confirmDialog(`Xóa mục "${name}"?`))) return
    const res = await fetch(`/api/preschool-assessment-configs?id=${id}`, { method: "DELETE" })
    if (res.ok) {
      notify("Đã xóa mục cấu hình")
      fetchConfigs()
    }
  }

  // Stage mapping info for selected age group
  const stageMapping = useMemo(() => {
    switch (selectedAgeGroup) {
      case "12 đến 18 tháng":
        return { gd1: "Nhà trẻ 12-18 tháng", gd2: "Nhà trẻ 12-18 tháng" }
      case "18 đến 24 tháng":
        return { gd1: "Nhà trẻ 18-24 tháng & Nhà trẻ 24-36 tháng", gd2: "Nhà trẻ 18-24 tháng" }
      case "24 đến 36 tháng":
        return { gd1: "Mẫu giáo bé", gd2: "Nhà trẻ 24-36 tháng" }
      case "3 đến 4 tuổi":
        return { gd1: "Mẫu giáo nhỡ", gd2: "Mẫu giáo bé" }
      case "4 đến 5 tuổi":
        return { gd1: "Mẫu giáo lớn", gd2: "Mẫu giáo nhỡ" }
      case "5 đến 6 tuổi":
        return { gd1: "Không áp dụng", gd2: "Mẫu giáo lớn" }
      default:
        return { gd1: "—", gd2: "—" }
    }
  }, [selectedAgeGroup])

  const liveLetterPreviewText = useMemo(() => {
    const campusLabel =
      letterCampus === "ALL"
        ? "Trường Mầm non Sky-Line"
        : campuses.find((c) => c.campusCode === letterCampus)?.campusName || letterCampus
    return renderPreschoolLetterTemplate(letterBody, {
      fullName: "Nguyễn Minh Khang (Mẫu)",
      studentCode: "MN260001",
      grade: "Mẫu giáo Bé (3–4 tuổi)",
      surveySystem: letterSystem === "HE_GLOBAL" ? "Hệ Global" : letterSystem === "HE_S" ? "Hệ S" : "Hệ S / Hệ Global",
      campusName: campusLabel,
      academicYear: "2026 - 2027",
      directorName: letterDirector || "Giám đốc Điều hành Cơ sở",
    })
  }, [letterBody, letterCampus, letterSystem, letterDirector, campuses])

  const totalInputCriteria = useMemo(
    () => devAreas.reduce((sum, a) => sum + (a.criteria?.length || 0), 0),
    [devAreas]
  )

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[80] px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.type === "err"
              ? "bg-rose-50 text-rose-800 border-rose-200"
              : "bg-[#003B3A] text-white border-[#00A19A]"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-[#5EEAD4] shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Sub-tab Navigation (Sky-Line Academic Ledger) */}
      <div className="bg-white border border-[#E2E8F0] shadow-2xs rounded-2xl p-1.5">
        <div className="flex flex-wrap gap-1">
          {[
            { id: "input_forms", label: "Phiếu Khảo sát Đầu vào (Hệ S & Global)", icon: ClipboardList },
            { id: "psychology_probation", label: "Mẫu Khảo sát Tâm lý & Học thử", icon: Brain },
            { id: "letters", label: "Thư chúc mừng, Thư cảm ơn & Kết quả KS", icon: Mail },
            { id: "systems", label: "Danh mục Hệ & Cấu hình chung", icon: Settings },
          ].map((t) => {
            const active = activeSubTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A]"
                }`}
              >
                <t.icon className={`w-4 h-4 ${active ? "text-[#5EEAD4]" : "text-slate-400"}`} />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ═══════════════════ TAB 1: PHIẾU KHẢO SÁT ĐẦU VÀO (HỆ S & HỆ GLOBAL) ═══════════════════ */}
      {activeSubTab === "input_forms" && (
        <div className="space-y-4">
          {/* Control Strip: Hệ đào tạo + Nhóm tuổi + Actions */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* System Segmented Switcher */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500">Hệ đào tạo Mầm non:</span>
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-[#E2E8F0]">
                  {PRESCHOOL_SYSTEM_OPTIONS.map((sys) => {
                    const isSel = selectedSystem === sys.code
                    return (
                      <button
                        key={sys.code}
                        type="button"
                        onClick={() => {
                          setSelectedSystem(sys.code)
                          const validForms = getEvaluationFormsBySystem(sys.code)
                          if (validForms.length > 0 && !validForms.some((f) => f.ageGroupLabel === selectedAgeGroup)) {
                            setSelectedAgeGroup(validForms[0].ageGroupLabel)
                          }
                        }}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          isSel
                            ? sys.code === "HE_GLOBAL"
                              ? "bg-[#00A19A] text-white shadow-2xs"
                              : "bg-[#003B3A] text-white shadow-2xs"
                            : "text-slate-600 hover:text-[#003B3A]"
                        }`}
                      >
                        {sys.name}
                      </button>
                    )
                  })}
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] text-xs font-semibold tabular-nums">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{activeFormCode}</span>
                  <span className="text-slate-400">·</span>
                  <span>{activeFormDef?.shortTitle}</span>
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewState({
                      open: true,
                      formCode: activeFormCode,
                      surveySystem: selectedSystem,
                      ageGroup: selectedAgeGroup,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#003B3A] border border-[#99F6E4] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#008B85]" />
                  <span>Xem trước mẫu phiếu A4</span>
                </button>
                <button
                  type="button"
                  disabled={initingStandard}
                  onClick={handleSyncAllBySystem}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F0FDFA] text-[#003B3A] border border-[#00A19A]/50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  title="Đồng bộ chuẩn hóa danh mục 2 hệ (Hệ S & Hệ Global), bổ sung tiêu chí Tiếng Anh Global (BM.08, 06, 07) và Tâm lý (BM.09)"
                >
                  {initingStandard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#00A19A]" />}
                  <span>Đồng bộ mẫu theo đúng Hệ</span>
                </button>
                <button
                  type="button"
                  disabled={initingStandard}
                  onClick={() => handleInitStandardCriteria(activeFormCode, "INPUT", selectedAgeGroup)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#003B3A] border border-[#CBD5E1] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  title="Tự động bổ sung các tiêu chí chuẩn từ khung BM.KTĐBCL (không ghi đè tiêu chí đã có)"
                >
                  <span>Nạp tiêu chí ({activeFormCode.replace("BM.KTĐBCL.", "BM.")})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAreaModal({
                      open: true,
                      type: "INPUT",
                      code: "",
                      name: "",
                      description: "",
                      color: "#00A19A",
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Thêm lĩnh vực</span>
                </button>
              </div>
            </div>

            {/* Danh sách 6 mẫu phiếu chuẩn theo Hệ đang chọn (BM.05, 10, 11 dùng chung Hệ S & Global) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-[#F1F5F9]">
              {getEvaluationFormsBySystem(selectedSystem).map((formDef) => {
                const isSel = selectedAgeGroup === formDef.ageGroupLabel
                const isGlobalSpecific = formDef.system === "HE_GLOBAL"
                const isShared = formDef.system === "ALL"
                return (
                  <button
                    key={formDef.code}
                    type="button"
                    onClick={() => setSelectedAgeGroup(formDef.ageGroupLabel)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer tabular-nums flex flex-col justify-between gap-1 ${
                      isSel
                        ? selectedSystem === "HE_GLOBAL"
                          ? "bg-[#00A19A] text-white border-[#00A19A] shadow-2xs"
                          : "bg-[#003B3A] text-white border-[#003B3A] shadow-2xs"
                        : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A] hover:bg-[#F0FDFA]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isSel ? "bg-white/20 text-white" : "bg-slate-100 text-[#00736E]"}`}>
                        {formDef.code.replace("BM.KTĐBCL.", "BM.")}
                      </span>
                      <span className={`text-[10px] font-medium ${isSel ? "text-teal-100" : "text-slate-400"}`}>
                        {isShared ? "Hệ S & Global" : isGlobalSpecific ? "Hệ Global" : "Hệ S"}
                      </span>
                    </div>
                    <div className={`text-xs font-bold leading-snug ${isSel ? "text-white" : "text-[#003B3A]"}`}>
                      {formDef.ageGroupLabel}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Form Title & Phase Mapping Ledger Strip */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-6 space-y-1">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#00736E]" />
                  <span className="text-xs font-bold text-[#003B3A]">
                    {activeFormDef?.title || `Phiếu khảo sát đầu vào — ${selectedAgeGroup}`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Hiện có <strong className="text-[#003B3A] tabular-nums">{totalInputCriteria}</strong> tiêu chí đang áp dụng cho nhóm{" "}
                  <strong>{selectedAgeGroup}</strong> ({selectedSystem === "HE_GLOBAL" ? "Hệ Global" : "Hệ S"}).
                </p>
              </div>
              <div className="lg:col-span-3 rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-[#00736E]">Giai đoạn 1</span>
                  <span className="tabular-nums">01/06 – 31/12</span>
                </div>
                <div className="font-semibold text-slate-700 mt-0.5 truncate" title={stageMapping.gd1}>
                  {stageMapping.gd1}
                </div>
              </div>
              <div className="lg:col-span-3 rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-[#003B3A]">Giai đoạn 2</span>
                  <span className="tabular-nums">01/01 – 31/05</span>
                </div>
                <div className="font-semibold text-slate-700 mt-0.5 truncate" title={stageMapping.gd2}>
                  {stageMapping.gd2}
                </div>
              </div>
            </div>
          </div>

          {/* Areas & Criteria Ledger Tables */}
          {devLoading ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#00A19A]" />
              <span>Đang tải danh sách lĩnh vực &amp; tiêu chí...</span>
            </div>
          ) : devAreas.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#CBD5E1] p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">Chưa có lĩnh vực đánh giá nào trong CSDL</p>
              <p className="text-xs text-slate-500">
                Bấm nút <strong>Bổ sung tiêu chí chuẩn</strong> phía trên để khởi tạo nhanh khung tiêu chí cho mẫu {activeFormCode}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {devAreas
                .filter((area) => {
                  const empty = (area.criteria?.length || 0) === 0
                  if (!empty) return true
                  if (selectedSystem === "HE_S" && ["TINH_CAM_XH_GLOBAL", "THAM_MY_GLOBAL", "TIENG_ANH_GLOBAL"].includes(area.code)) {
                    return false
                  }
                  if (selectedSystem === "HE_GLOBAL" && area.code === "TINH_CAM_XH_TM") {
                    return false
                  }
                  return true
                })
                .map((area) => (
                <div key={area.id} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: area.color || "#00A19A" }}
                      />
                      <div>
                        <h3 className="text-sm font-bold text-[#003B3A]">{area.name}</h3>
                        {area.description && <p className="text-[11px] text-slate-500">{area.description}</p>}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[11px] font-semibold text-slate-600 tabular-nums">
                        {area.criteria?.length || 0} tiêu chí
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCritModal({
                          open: true,
                          mode: "CREATE",
                          areaId: area.id,
                          code: `${area.code.slice(0, 4)}_${selectedSystem === "HE_GLOBAL" ? "GL_" : ""}${(area.criteria?.length || 0) + 1}`,
                          name: "",
                          ageGroup: selectedAgeGroup,
                          surveySystem: selectedSystem,
                          formCode: activeFormCode,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#00736E] border border-[#99F6E4] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm tiêu chí</span>
                    </button>
                  </div>

                  {!area.criteria || area.criteria.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-400">
                      Chưa có tiêu chí cho nhóm {selectedAgeGroup} ({selectedSystem === "HE_GLOBAL" ? "Hệ Global" : "Hệ S"}).
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                          <tr className="text-[11px] font-semibold whitespace-nowrap">
                            <th className="py-2.5 px-3 text-teal-100 w-12 text-center">STT</th>
                            <th className="py-2.5 px-3 text-teal-100 w-36">Mã tiêu chí</th>
                            <th className="py-2.5 px-3 text-white">Tên tiêu chí đánh giá</th>
                            <th className="py-2.5 px-3 text-[#5EEAD4] w-32 text-center">Áp dụng hệ</th>
                            <th className="py-2.5 px-3 text-white w-24 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                          {area.criteria.map((crit: any, idx: number) => {
                            const sysTag =
                              crit.surveySystem === "HE_GLOBAL"
                                ? { label: "Hệ Global", cls: "bg-[#F0FDFA] text-[#00736E] border-[#99F6E4]" }
                                : crit.surveySystem === "HE_S"
                                  ? { label: "Hệ S", cls: "bg-slate-100 text-[#003B3A] border-slate-200" }
                                  : { label: "Dùng chung", cls: "bg-slate-50 text-slate-600 border-slate-200" }
                            return (
                              <tr key={crit.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3 text-center text-slate-500">{idx + 1}</td>
                                <td className="py-2.5 px-3 font-mono font-semibold text-[#00736E]">{crit.code}</td>
                                <td className="py-2.5 px-3 font-medium text-slate-800">{crit.name}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${sysTag.cls}`}>
                                    {sysTag.label}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCritModal({
                                          open: true,
                                          mode: "EDIT",
                                          areaId: area.id,
                                          id: crit.id,
                                          code: crit.code,
                                          name: crit.name,
                                          ageGroup: crit.ageGroup,
                                          surveySystem: crit.surveySystem || "ALL",
                                          formCode: crit.formCode || activeFormCode,
                                        })
                                      }
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#00736E] hover:bg-[#F0FDFA] cursor-pointer"
                                      title="Chỉnh sửa"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCriteria(crit.id, crit.name)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      title="Xóa"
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
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════ TAB 2: MẪU KHẢO SÁT TÂM LÝ & HỌC THỬ ═══════════════════ */}
      {activeSubTab === "psychology_probation" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setPsyMode("PSYCHOLOGY")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    psyMode === "PSYCHOLOGY" ? "bg-[#003B3A] text-white" : "text-slate-600 hover:text-[#003B3A]"
                  }`}
                >
                  Mẫu Khảo sát Tâm lý (BM.KTĐBCL.09)
                </button>
                <button
                  type="button"
                  onClick={() => setPsyMode("PROBATION")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    psyMode === "PROBATION" ? "bg-[#00736E] text-white" : "text-slate-600 hover:text-[#003B3A]"
                  }`}
                >
                  Tiêu chí Học thử / Trải nghiệm
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {psyMode === "PSYCHOLOGY" && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewState({ open: true, formCode: "BM.KTĐBCL.09", surveySystem: "ALL" })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#003B3A] border border-[#99F6E4] text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#008B85]" />
                    <span>Xem trước phiếu Tâm lý (A4)</span>
                  </button>
                  <button
                    type="button"
                    disabled={initingStandard}
                    onClick={() => handleInitStandardCriteria("BM.KTĐBCL.09", "PSYCHOLOGY", "Mầm non (Tất cả độ tuổi)")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#003B3A] border border-[#CBD5E1] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {initingStandard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#00A19A]" />}
                    <span>Bổ sung khung chuẩn BM.09</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  setAreaModal({
                    open: true,
                    type: psyMode,
                    code: "",
                    name: "",
                    description: "",
                    color: "#00736E",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Thêm lĩnh vực</span>
              </button>
            </div>

            {psyMode === "PROBATION" && (
              <div className="w-full flex flex-wrap gap-1.5 pt-2 border-t border-[#F1F5F9]">
                {gradeList.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setProbAgeGroup(g)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      probAgeGroup === g
                        ? "bg-[#003B3A] text-white border-[#003B3A]"
                        : "bg-white text-slate-600 border-[#E2E8F0] hover:border-[#00A19A]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          {psyLoading ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#00A19A]" />
              <span>Đang tải dữ liệu...</span>
            </div>
          ) : psyAreas.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#CBD5E1] p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                {psyMode === "PSYCHOLOGY"
                  ? "Chưa tùy biến tiêu chí Tâm lý trong CSDL (đang dùng khung chuẩn BM.KTĐBCL.09)"
                  : `Chưa có tiêu chí học thử cho nhóm ${probAgeGroup}`}
              </p>
              {psyMode === "PSYCHOLOGY" && (
                <p className="text-xs text-slate-500">
                  Bấm <strong>Bổ sung khung chuẩn BM.09</strong> phía trên để nạp khung 5 lĩnh vực sàng lọc tâm lý vào CSDL và tùy chỉnh tự do.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {psyAreas.map((area) => (
                <div key={area.id} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: area.color || "#00736E" }} />
                      <h3 className="text-sm font-bold text-[#003B3A]">{area.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCritModal({
                          open: true,
                          mode: "CREATE",
                          areaId: area.id,
                          code: `${area.code.slice(0, 6)}_${(area.criteria?.length || 0) + 1}`,
                          name: "",
                          ageGroup: psyMode === "PSYCHOLOGY" ? "Mầm non (Tất cả độ tuổi)" : probAgeGroup,
                          surveySystem: "ALL",
                          formCode: psyMode === "PSYCHOLOGY" ? "BM.KTĐBCL.09" : "",
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#00736E] border border-[#99F6E4] text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm tiêu chí</span>
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="py-2.5 px-3 text-teal-100 w-12 text-center">STT</th>
                          <th className="py-2.5 px-3 text-teal-100 w-36">Mã</th>
                          <th className="py-2.5 px-3 text-white">Nội dung tiêu chí</th>
                          <th className="py-2.5 px-3 text-white w-24 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                        {(area.criteria || []).map((crit: any, idx: number) => (
                          <tr key={crit.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-2.5 px-3 text-center text-slate-500">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#00736E]">{crit.code}</td>
                            <td className="py-2.5 px-3 text-slate-800">{crit.name}</td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCritModal({
                                      open: true,
                                      mode: "EDIT",
                                      areaId: area.id,
                                      id: crit.id,
                                      code: crit.code,
                                      name: crit.name,
                                      ageGroup: crit.ageGroup,
                                      surveySystem: crit.surveySystem || "ALL",
                                      formCode: crit.formCode || "",
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#00736E] hover:bg-[#F0FDFA] cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCriteria(crit.id, crit.name)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════ TAB 3: THƯ CHÚC MỪNG, THƯ CẢM ƠN & KẾT QUẢ KHẢO SÁT ═══════════════════ */}
      {activeSubTab === "letters" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Editor */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A]">Cấu hình mẫu văn bản &amp; thư trả kết quả</h3>
                <p className="text-[11px] text-slate-500">Lưu tập trung trong CSDL — đồng bộ toàn hệ thống khi xuất PDF/Email</p>
              </div>
              {letterIsCustom && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                  Đã tùy biến
                </span>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Loại mẫu văn bản</label>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    { code: "BM.KTĐBCL.17", label: "Thư chúc mừng (BM.KTĐBCL.17)" },
                    { code: "BM.KTĐBCL.04", label: "Thư cảm ơn & Kết quả khảo sát (BM.KTĐBCL.04)" },
                    { code: "KQ_KHAO_SAT", label: "Phiếu tổng hợp Kết quả khảo sát" },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLetterCode(item.code as any)}
                      className={`text-left px-3 py-2 rounded-xl border font-semibold transition-colors cursor-pointer ${
                        letterCode === item.code
                          ? "bg-[#003B3A] text-white border-[#003B3A]"
                          : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Hệ áp dụng</label>
                  <select
                    value={letterSystem}
                    onChange={(e) => setLetterSystem(e.target.value as any)}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#00A19A]"
                  >
                    <option value="ALL">Dùng chung (Hệ S &amp; Global)</option>
                    <option value="HE_S">Riêng Hệ S</option>
                    <option value="HE_GLOBAL">Riêng Hệ Global</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Cơ sở áp dụng</label>
                  <select
                    value={letterCampus}
                    onChange={(e) => setLetterCampus(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#00A19A]"
                  >
                    <option value="ALL">Tất cả cơ sở</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.campusCode || c.id}>
                        {c.campusName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Tiêu đề văn bản</label>
                <input
                  value={letterTitle}
                  onChange={(e) => setLetterTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#00A19A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Nội dung mẫu</label>
                <textarea
                  value={letterBody}
                  onChange={(e) => setLetterBody(e.target.value)}
                  rows={8}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs leading-relaxed outline-none focus:border-[#00A19A]"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {LETTER_VARIABLES.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => setLetterBody((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${v.key}`)}
                      className="px-2 py-0.5 rounded-md bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#00736E] border border-[#99F6E4] text-[10px] font-semibold cursor-pointer"
                      title={`Chèn ${v.label}`}
                    >
                      + {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Chức danh ký duyệt</label>
                  <input
                    value={letterFooter}
                    onChange={(e) => setLetterFooter(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#00A19A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Họ tên Giám đốc Cơ sở</label>
                  <input
                    value={letterDirector}
                    onChange={(e) => setLetterDirector(e.target.value)}
                    placeholder="Tự động theo cơ sở nếu để trống"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#00A19A]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={handleRestoreLetterDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục mặc định</span>
                </button>
                <button
                  type="button"
                  disabled={letterSaving || letterLoading}
                  onClick={handleSaveLetterTemplate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {letterSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[#5EEAD4]" />}
                  <span>Lưu cấu hình mẫu</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Live A4 Preview */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="bg-[#003B3A] text-white px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Eye className="w-4 h-4 text-[#5EEAD4]" />
                <span>Xem trước trực tiếp bản in A4 ({letterCode})</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewState({ open: true, formCode: letterCode, surveySystem: letterSystem })}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Mở rộng &amp; In thử</span>
              </button>
            </div>
            <div className="p-6 bg-slate-50">
              {letterLoading ? (
                <div className="py-16 flex items-center justify-center text-xs text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                  <span>Đang tải mẫu...</span>
                </div>
              ) : (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-7 shadow-xs space-y-4 text-xs text-slate-700">
                  <div className="flex justify-between items-start border-b-2 border-[#003B3A] pb-3">
                    <div>
                      <div className="font-bold text-[#003B3A] text-sm">HỆ THỐNG GIÁO DỤC SKY-LINE</div>
                      <div className="text-[11px] text-slate-500">{letterSubtitle}</div>
                    </div>
                    <div className="text-right text-[11px] text-slate-500 tabular-nums">
                      <div className="font-bold text-[#003B3A]">{letterCode}</div>
                      <div>{letterSystem === "HE_GLOBAL" ? "Hệ Global" : letterSystem === "HE_S" ? "Hệ S" : "Hệ S / Global"}</div>
                    </div>
                  </div>
                  <h2 className="text-center text-base font-bold text-[#003B3A]">{letterTitle}</h2>
                  <div className="whitespace-pre-line leading-relaxed text-[12.5px]">{liveLetterPreviewText}</div>
                  {(letterCode === "BM.KTĐBCL.04" || letterCode === "KQ_KHAO_SAT") && (
                    <div className="rounded-xl border border-[#E2E8F0] overflow-hidden">
                      <div className="bg-[#003B3A] text-white px-3 py-1.5 text-[11px] font-semibold">
                        Bảng tổng hợp kết quả khảo sát đầu vào (Hiển thị tự động từ điểm chấm thực tế của trẻ)
                      </div>
                      <div className="p-3 bg-[#F8FAFC] text-[11px] text-slate-500">
                        Bao gồm các lĩnh vực: Thể chất (Y tế B4A), Nhận thức, Ngôn ngữ, Tình cảm – KNXH &amp; Thẩm mỹ, Phản xạ Tiếng Anh (nếu Hệ Global), và Nhận xét chuyên môn của GV/Nhóm trưởng.
                      </div>
                    </div>
                  )}
                  <div className="pt-5 flex justify-end text-center">
                    <div className="w-1/2">
                      <div className="font-semibold text-[#003B3A]">{letterFooter}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">(Ký và ghi rõ họ tên)</div>
                      <div className="mt-8 font-bold text-slate-800">{letterDirector || "Giám đốc Điều hành Cơ sở"}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ TAB 4: DANH MỤC HỆ & CẤU HÌNH CHUNG ═══════════════════ */}
      {activeSubTab === "systems" && (
        <div className="space-y-4">
          {/* Official 2 Systems Overview */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#00736E]" />
                  <span>Hệ đào tạo chính thức bậc Mầm non (2 hệ chuẩn)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Toàn bộ biểu mẫu khảo sát đầu vào Mầm non được chuẩn hóa theo 2 hệ: <strong>Hệ S</strong> và <strong>Hệ Global</strong>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PRESCHOOL_SYSTEM_OPTIONS.map((sys) => (
                <div key={sys.code} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${sys.badgeClass}`}>
                      {sys.name}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">{sys.code}</span>
                  </div>
                  <p className="text-xs text-slate-600">{sys.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Legacy/Extra PreschoolAssessmentConfig table */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#003B3A]">Danh mục cấu hình bổ sung</h3>
              <button
                type="button"
                onClick={() => setCfgModal({ open: true, categoryType: "SYSTEM", code: "", name: "" })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Thêm mục</span>
              </button>
            </div>
            {cfgLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">Đang tải...</div>
            ) : configs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Chưa có danh mục cấu hình bổ sung</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-2.5 px-3 text-teal-100 w-12 text-center">STT</th>
                      <th className="py-2.5 px-3 text-teal-100">Phân loại</th>
                      <th className="py-2.5 px-3 text-teal-100">Mã</th>
                      <th className="py-2.5 px-3 text-white">Tên hiển thị</th>
                      <th className="py-2.5 px-3 text-white w-24 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {configs.map((c, idx) => (
                      <tr key={c.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 text-center text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-3 text-slate-600">{c.categoryType}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#00736E]">{c.code}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{c.name}</td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => setCfgModal({ open: true, id: c.id, categoryType: c.categoryType, code: c.code, name: c.name })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#00736E] hover:bg-[#F0FDFA] cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteConfig(c.id, c.name)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Modal Add/Edit Criteria ─── */}
      {critModal?.open && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#003B3A] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold">{critModal.mode === "EDIT" ? "Chỉnh sửa tiêu chí" : "Thêm tiêu chí đánh giá"}</h3>
              <button type="button" onClick={() => setCritModal(null)} className="text-teal-100 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Mã tiêu chí</label>
                  <input
                    value={critModal.code}
                    disabled={critModal.mode === "EDIT"}
                    onChange={(e) => setCritModal({ ...critModal, code: e.target.value })}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#003B3A] mb-1">Áp dụng hệ</label>
                  <select
                    value={critModal.surveySystem}
                    onChange={(e) => setCritModal({ ...critModal, surveySystem: e.target.value })}
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2"
                  >
                    <option value="ALL">Dùng chung (Hệ S &amp; Global)</option>
                    <option value="HE_S">Chỉ Hệ S</option>
                    <option value="HE_GLOBAL">Chỉ Hệ Global</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Nội dung tiêu chí</label>
                <textarea
                  rows={3}
                  value={critModal.name}
                  onChange={(e) => setCritModal({ ...critModal, name: e.target.value })}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCritModal(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-slate-600 font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingModal}
                  onClick={handleSaveCriteria}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingModal ? "Đang lưu..." : "Lưu tiêu chí"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal Add Area ─── */}
      {areaModal?.open && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#003B3A] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold">Thêm lĩnh vực đánh giá</h3>
              <button type="button" onClick={() => setAreaModal(null)} className="text-teal-100 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Mã lĩnh vực</label>
                <input
                  value={areaModal.code}
                  onChange={(e) => setAreaModal({ ...areaModal, code: e.target.value })}
                  placeholder="VD: TIENG_ANH_GLOBAL"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Tên lĩnh vực</label>
                <input
                  value={areaModal.name}
                  onChange={(e) => setAreaModal({ ...areaModal, name: e.target.value })}
                  placeholder="VD: Tiếp xúc & Phản xạ Tiếng Anh (Hệ Global)"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Mô tả ngắn</label>
                <input
                  value={areaModal.description}
                  onChange={(e) => setAreaModal({ ...areaModal, description: e.target.value })}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAreaModal(null)} className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-slate-600 font-semibold cursor-pointer">
                  Hủy
                </button>
                <button type="button" disabled={savingModal} onClick={handleSaveArea} className="px-4 py-2 rounded-xl bg-[#003B3A] text-white font-semibold cursor-pointer disabled:opacity-50">
                  {savingModal ? "Đang lưu..." : "Tạo lĩnh vực"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal Add/Edit Config ─── */}
      {cfgModal?.open && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#003B3A] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold">{cfgModal.id ? "Sửa mục cấu hình" : "Thêm mục cấu hình"}</h3>
              <button type="button" onClick={() => setCfgModal(null)} className="text-teal-100 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Mã</label>
                <input
                  value={cfgModal.code}
                  onChange={(e) => setCfgModal({ ...cfgModal, code: e.target.value })}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#003B3A] mb-1">Tên hiển thị</label>
                <input
                  value={cfgModal.name}
                  onChange={(e) => setCfgModal({ ...cfgModal, name: e.target.value })}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCfgModal(null)} className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-slate-600 font-semibold cursor-pointer">
                  Hủy
                </button>
                <button type="button" disabled={savingModal} onClick={handleSaveConfig} className="px-4 py-2 rounded-xl bg-[#003B3A] text-white font-semibold cursor-pointer disabled:opacity-50">
                  {savingModal ? "Đang lưu..." : "Lưu"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── A4 Form Preview Modal ─── */}
      <PreschoolFormPreviewModal
        open={previewState.open}
        onClose={() => setPreviewState({ open: false, formCode: "" })}
        formCode={previewState.formCode}
        surveySystem={previewState.surveySystem}
        ageGroupOverride={previewState.ageGroup}
      />
    </div>
  )
}
