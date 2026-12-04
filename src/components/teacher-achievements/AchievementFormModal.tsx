"use client"

import React, { useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import {
  AlertCircle,
  Award,
  Building2,
  CheckCircle2,
  Loader2,
  Search,
  Send,
  Save,
  Sparkles,
  Trophy,
  X,
} from "lucide-react"
import {
  COACHING_ROLE_OPTIONS,
  SKY_LINE_LEVELS,
  SKY_LINE_SCOPES,
  SKY_LINE_TYPES,
  SO_NGANH_LEVELS,
  SO_NGANH_TYPES,
  type CoachingRole,
  type CompetencyCatalogItem,
  type StudentAchievementSourceOption,
  type TeacherAchievementAccessScope,
  type TeacherAchievementGroup,
  type TeacherAchievementItem,
  type TeacherAssignmentCandidate,
} from "@/lib/teacher-achievements/types"
import { normalizeViSearch } from "@/lib/teacher-achievements/utils"

export interface AchievementFormMetadata {
  scope: TeacherAchievementAccessScope
  academicYears: Array<{ id: string; name: string; status: string }>
  campuses: Array<{ id: string; campusCode: string; campusName: string }>
  departments: Array<{ id: string; code: string; name: string }>
  teachers: Array<{
    id: string
    teacherCode: string
    teacherName: string
    campusId: string
    departmentId: string | null
  }>
  competencies: CompetencyCatalogItem[]
}

interface AchievementFormModalProps {
  open: boolean
  onClose: () => void
  onSaved: (item: TeacherAchievementItem) => void
  metadata: AchievementFormMetadata
  defaultAcademicYearId: string
  defaultGroupType?: TeacherAchievementGroup
  defaultTeacherId?: string
  editingItem?: TeacherAchievementItem | null
}

export function AchievementFormModal({
  open,
  onClose,
  onSaved,
  metadata,
  defaultAcademicYearId,
  defaultGroupType = "SO_NGANH",
  defaultTeacherId,
  editingItem,
}: AchievementFormModalProps) {
  const isEdit = Boolean(editingItem)
  const isTeacherOnly = metadata.scope.roleTier === "TEACHER"

  const [groupType, setGroupType] = useState<TeacherAchievementGroup>(
    editingItem?.groupType || defaultGroupType
  )
  const [teacherId, setTeacherId] = useState<string>(
    editingItem?.teacherId ||
      defaultTeacherId ||
      (isTeacherOnly ? metadata.scope.actorTeacherId || "" : "")
  )
  const [filterDeptId, setFilterDeptId] = useState<string>("ALL")
  const [teacherQuery, setTeacherQuery] = useState<string>("")
  const [academicYearId, setAcademicYearId] = useState<string>(
    editingItem?.academicYearId || defaultAcademicYearId || metadata.academicYears[0]?.id || ""
  )
  const [campusId, setCampusId] = useState<string>(editingItem?.campusId || "")
  const [departmentId, setDepartmentId] = useState<string>(editingItem?.departmentId || "")

  // Assignment candidates lookup
  const [candidates, setCandidates] = useState<TeacherAssignmentCandidate[]>([])
  const [requiresAssignmentPick, setRequiresAssignmentPick] = useState(false)
  const [loadingAssignments, setLoadingAssignments] = useState(false)

  // Group A & B fields
  const [achievementType, setAchievementType] = useState<string>(
    editingItem?.achievementType ||
      (defaultGroupType === "SKY_LINE" ? SKY_LINE_TYPES[0].code : SO_NGANH_TYPES[0].code)
  )
  const [title, setTitle] = useState<string>(editingItem?.title || "")
  const [recognitionLevel, setRecognitionLevel] = useState<string>(
    editingItem?.recognitionLevel || ""
  )
  const [organizingUnit, setOrganizingUnit] = useState<string>(editingItem?.organizingUnit || "")
  const [recognizingUnit, setRecognizingUnit] = useState<string>(editingItem?.recognizingUnit || "")
  const [recordedDate, setRecordedDate] = useState<string>(
    editingItem?.recordedDate || new Date().toISOString().slice(0, 10)
  )
  const [decisionNumber, setDecisionNumber] = useState<string>(editingItem?.decisionNumber || "")
  const [applicationScope, setApplicationScope] = useState<string>(
    editingItem?.applicationScope || SKY_LINE_SCOPES[2]
  )
  const [linkedCoachingAchievementId, setLinkedCoachingAchievementId] = useState<string>(
    editingItem?.linkedCoachingAchievementId || ""
  )

  // Group C (BOI_DUONG) fields
  const [sourceStudentAchievementId, setSourceStudentAchievementId] = useState<string>(
    editingItem?.sourceStudentAchievementId || ""
  )
  const [coachingRole, setCoachingRole] = useState<CoachingRole>(
    editingItem?.coachingRole || "PHU_TRACH_CHINH"
  )
  const [studentResultSearch, setStudentResultSearch] = useState("")
  const [studentResults, setStudentResults] = useState<StudentAchievementSourceOption[]>([])
  const [loadingStudentResults, setLoadingStudentResults] = useState(false)

  // Competency & evidence fields
  const [primaryCompetencyCode, setPrimaryCompetencyCode] = useState<string>(
    editingItem?.primaryCompetencyCode || ""
  )
  const [workSummary, setWorkSummary] = useState<string>(editingItem?.workSummary || "")
  const [resultSummary, setResultSummary] = useState<string>(editingItem?.resultSummary || "")
  const [evidenceUrl, setEvidenceUrl] = useState<string>(editingItem?.evidenceUrl || "")

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Reset form when opened/changed
  useEffect(() => {
    if (!open) return
    setFormError(null)
    setTeacherQuery("")
    if (editingItem) {
      setGroupType(editingItem.groupType)
      setTeacherId(editingItem.teacherId)
      setFilterDeptId(editingItem.departmentId || "ALL")
      setAcademicYearId(editingItem.academicYearId)
      setCampusId(editingItem.campusId)
      setDepartmentId(editingItem.departmentId || "")
      setAchievementType(editingItem.achievementType)
      setTitle(editingItem.title)
      setRecognitionLevel(editingItem.recognitionLevel || "")
      setOrganizingUnit(editingItem.organizingUnit || "")
      setRecognizingUnit(editingItem.recognizingUnit || "")
      setRecordedDate(editingItem.recordedDate || "")
      setDecisionNumber(editingItem.decisionNumber || "")
      setApplicationScope(editingItem.applicationScope || SKY_LINE_SCOPES[2])
      setLinkedCoachingAchievementId(editingItem.linkedCoachingAchievementId || "")
      setSourceStudentAchievementId(editingItem.sourceStudentAchievementId || "")
      setCoachingRole(editingItem.coachingRole || "PHU_TRACH_CHINH")
      setPrimaryCompetencyCode(editingItem.primaryCompetencyCode || "")
      setWorkSummary(editingItem.workSummary || "")
      setResultSummary(editingItem.resultSummary || "")
      setEvidenceUrl(editingItem.evidenceUrl || "")
    } else {
      setGroupType(defaultGroupType)
      const initTid = defaultTeacherId || (isTeacherOnly ? metadata.scope.actorTeacherId || "" : "")
      setTeacherId(initTid)
      const matchedT = metadata.teachers.find((t) => t.id === initTid)
      setFilterDeptId(matchedT?.departmentId || "ALL")
      setAcademicYearId(defaultAcademicYearId || metadata.academicYears[0]?.id || "")
      setCampusId("")
      setDepartmentId("")
      setAchievementType(
        defaultGroupType === "SKY_LINE" ? SKY_LINE_TYPES[0].code : SO_NGANH_TYPES[0].code
      )
      setTitle("")
      setRecognitionLevel(defaultGroupType === "SKY_LINE" ? SKY_LINE_LEVELS[1] : SO_NGANH_LEVELS[1])
      setOrganizingUnit("")
      setRecognizingUnit("")
      setRecordedDate(new Date().toISOString().slice(0, 10))
      setDecisionNumber("")
      setApplicationScope(SKY_LINE_SCOPES[2])
      setLinkedCoachingAchievementId("")
      setSourceStudentAchievementId("")
      setCoachingRole("PHU_TRACH_CHINH")
      setPrimaryCompetencyCode("")
      setWorkSummary("")
      setResultSummary("")
      setEvidenceUrl("")
    }
  }, [open, editingItem, defaultGroupType, defaultTeacherId, defaultAcademicYearId, isTeacherOnly, metadata])

  // Lookup teacher assignments when teacherId or academicYearId changes
  useEffect(() => {
    if (!open || !teacherId || !academicYearId) {
      setCandidates([])
      setRequiresAssignmentPick(false)
      return
    }
    let cancelled = false
    setLoadingAssignments(true)
    fetch(
      `/api/teacher-achievements/teacher-assignments?teacherId=${encodeURIComponent(
        teacherId
      )}&academicYearId=${encodeURIComponent(academicYearId)}&recordedDate=${encodeURIComponent(
        recordedDate || ""
      )}`
    )
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return
        const cands: TeacherAssignmentCandidate[] = json?.candidates || []
        setCandidates(cands)
        setRequiresAssignmentPick(Boolean(json?.requiresSelection))
        if (!editingItem && cands.length === 1) {
          setCampusId(cands[0].campusId)
          setDepartmentId(cands[0].departmentId || "")
        } else if (!editingItem && cands.length > 1) {
          // Force explicit pick
          setCampusId("")
          setDepartmentId("")
        }
      })
      .catch(() => {
        if (!cancelled) setCandidates([])
      })
      .finally(() => {
        if (!cancelled) setLoadingAssignments(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, teacherId, academicYearId, recordedDate, editingItem])

  // Lookup confirmed Student Achievement results for Group C (or optional link in Group A)
  useEffect(() => {
    if (!open || !academicYearId || (groupType !== "BOI_DUONG" && groupType !== "SO_NGANH")) return
    let cancelled = false
    setLoadingStudentResults(true)
    const qs = new URLSearchParams({ academicYearId, limit: "150" })
    if (studentResultSearch.trim()) qs.set("search", studentResultSearch.trim())

    fetch(`/api/teacher-achievements/student-results?${qs.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setStudentResults(json?.items || [])
      })
      .catch(() => {
        if (!cancelled) setStudentResults([])
      })
      .finally(() => {
        if (!cancelled) setLoadingStudentResults(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, groupType, academicYearId, studentResultSearch])

  const selectedStudentResult = useMemo(
    () => studentResults.find((s) => s.id === sourceStudentAchievementId) || null,
    [studentResults, sourceStudentAchievementId]
  )

  const campusCodeMap = useMemo(
    () => new Map(metadata.campuses.map((c) => [c.id, c.campusCode])),
    [metadata.campuses]
  )

  const filteredTeachers = useMemo(() => {
    const q = normalizeViSearch(teacherQuery)
    return metadata.teachers.filter((t) => {
      if (filterDeptId !== "ALL" && t.departmentId !== filterDeptId) return false
      if (q) {
        const hay = normalizeViSearch(`${t.teacherCode} ${t.teacherName}`)
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [metadata.teachers, filterDeptId, teacherQuery])

  // Auto-select default type & level when switching group tabs on create
  const handleGroupChange = (next: TeacherAchievementGroup) => {
    if (isEdit) return
    setGroupType(next)
    setFormError(null)
    if (next === "SO_NGANH") {
      setAchievementType(SO_NGANH_TYPES[0].code)
      setRecognitionLevel(SO_NGANH_LEVELS[1])
    } else if (next === "SKY_LINE") {
      setAchievementType(SKY_LINE_TYPES[0].code)
      setRecognitionLevel(SKY_LINE_LEVELS[1])
    } else {
      setAchievementType("BOI_DUONG_HS")
    }
  }

  const handleSubmit = async (submitImmediately: boolean) => {
    setFormError(null)
    if (!teacherId) {
      setFormError("Vui lòng chọn giáo viên.")
      return
    }
    if (!academicYearId) {
      setFormError("Vui lòng chọn năm học.")
      return
    }
    if (requiresAssignmentPick && !campusId) {
      setFormError("Giáo viên có nhiều phân công cơ sở/tổ phù hợp. Vui lòng chọn đúng phân công.")
      return
    }
    if (submitImmediately && !primaryCompetencyCode) {
      setFormError("Vui lòng chọn một Năng lực chính trước khi gửi xác nhận.")
      return
    }

    setSubmitting(true)
    try {
      const payload: Record<string, any> = {
        groupType,
        teacherId,
        academicYearId,
        campusId: campusId || undefined,
        departmentId: departmentId || null,
        achievementType,
        title,
        recognitionLevel,
        organizingUnit: groupType === "SO_NGANH" ? organizingUnit : null,
        recognizingUnit,
        recordedDate,
        decisionNumber: groupType === "SO_NGANH" ? decisionNumber : null,
        applicationScope: groupType === "SKY_LINE" ? applicationScope : null,
        workSummary,
        resultSummary,
        primaryCompetencyCode: primaryCompetencyCode || null,
        linkedCoachingAchievementId:
          groupType === "SO_NGANH" ? linkedCoachingAchievementId || null : null,
        evidenceUrl: evidenceUrl.trim() || null,
        sourceStudentAchievementId:
          groupType === "BOI_DUONG" ? sourceStudentAchievementId : null,
        coachingRole: groupType === "BOI_DUONG" ? coachingRole : null,
        submitImmediately,
      }

      const url = isEdit
        ? `/api/teacher-achievements/${encodeURIComponent(editingItem!.id)}`
        : `/api/teacher-achievements`
      const method = isEdit ? "PATCH" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể lưu bản ghi thành tích.")
      }

      let savedItem: TeacherAchievementItem = json.item
      // If editing a draft and user clicked "Lưu & gửi xác nhận", trigger SUBMIT transition
      if (isEdit && submitImmediately && savedItem.status === "DRAFT") {
        const subRes = await fetch(
          `/api/teacher-achievements/${encodeURIComponent(savedItem.id)}/status`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "SUBMIT" }),
          }
        )
        const subJson = await subRes.json()
        if (!subRes.ok) {
          throw new Error(subJson?.error || "Đã lưu nhưng chưa thể gửi xác nhận.")
        }
        savedItem = subJson.item
      }

      toast.success(
        submitImmediately
          ? "Đã lưu và gửi xác nhận thành tích."
          : isEdit
            ? "Đã cập nhật bản ghi thành tích."
            : "Đã lưu bản nháp thành tích."
      )
      onSaved(savedItem)
      onClose()
    } catch (err: any) {
      setFormError(err?.message || "Đã xảy ra lỗi khi lưu dữ liệu.")
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="achievement-form-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
          <div>
            <h2 id="achievement-form-title" className="text-base font-bold text-[#003B3A]">
              {isEdit ? `Chỉnh sửa thành tích (${editingItem?.recordCode})` : "Thêm kết quả, thành tích giáo viên"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Các trường có dấu <span className="text-rose-600 font-semibold">*</span> là bắt buộc.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Group Selector */}
          <div>
            <label className="block font-semibold text-[#003B3A] mb-2">
              Nhóm thành tích <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: "SO_NGANH" as const,
                  label: "Thành tích Sở, ngành",
                  desc: "Khen thưởng, danh hiệu, hội thi, sáng kiến",
                  icon: Award,
                },
                {
                  id: "SKY_LINE" as const,
                  label: "Thành tích Sky-Line",
                  desc: "Vinh danh, học liệu, cải tiến, AI & công nghệ",
                  icon: Sparkles,
                },
                {
                  id: "BOI_DUONG" as const,
                  label: "Bồi dưỡng học sinh",
                  desc: "Liên kết kết quả từ Kỳ thi & Thành tích HS",
                  icon: Trophy,
                },
              ].map((g) => {
                const Icon = g.icon
                const active = groupType === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={isEdit}
                    onClick={() => handleGroupChange(g.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      active
                        ? "border-[#003B3A] bg-[#F0FDFA] ring-1 ring-[#003B3A]"
                        : "border-[#E2E8F0] bg-white hover:border-slate-300"
                    } ${isEdit ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-[#003B3A]">
                      <Icon className="w-4 h-4 text-[#00736E] shrink-0" />
                      <span>{g.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">{g.desc}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          {/* Academic Year, Department & Teacher Picker */}
          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ach-year" className="block font-semibold text-slate-700 mb-1">
                  Năm học <span className="text-rose-600">*</span>
                </label>
                <select
                  id="ach-year"
                  value={academicYearId}
                  disabled={isEdit}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E] disabled:bg-slate-50"
                >
                  {metadata.academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.status === "ACTIVE" ? "(Hiện hành)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ach-dept-filter" className="block font-semibold text-slate-700 mb-1">
                  Tổ chuyên môn
                </label>
                <select
                  id="ach-dept-filter"
                  value={filterDeptId}
                  disabled={isEdit || isTeacherOnly}
                  onChange={(e) => {
                    const nextDept = e.target.value
                    setFilterDeptId(nextDept)
                    if (teacherId && nextDept !== "ALL") {
                      const cur = metadata.teachers.find((t) => t.id === teacherId)
                      if (cur && cur.departmentId !== nextDept) {
                        setTeacherId("")
                      }
                    }
                  }}
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E] disabled:bg-slate-50"
                >
                  <option value="ALL">
                    Tất cả tổ chuyên môn ({metadata.teachers.length} GV)
                  </option>
                  {metadata.departments.map((d) => {
                    const cnt = metadata.teachers.filter((t) => t.departmentId === d.id).length
                    return (
                      <option key={d.id} value={d.id}>
                        {d.name} ({cnt} GV)
                      </option>
                    )
                  })}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ach-teacher-search" className="block font-semibold text-slate-700 mb-1">
                  Tìm nhanh giáo viên
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="ach-teacher-search"
                    type="text"
                    disabled={isEdit || isTeacherOnly}
                    value={teacherQuery}
                    onChange={(e) => setTeacherQuery(e.target.value)}
                    placeholder="Nhập tên hoặc mã GV để lọc..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E] disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ach-teacher" className="block font-semibold text-slate-700 mb-1">
                  Giáo viên <span className="text-rose-600">*</span>
                </label>
                <select
                  id="ach-teacher"
                  value={teacherId}
                  disabled={isEdit || isTeacherOnly}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E] disabled:bg-slate-50"
                >
                  <option value="">
                    -- Chọn giáo viên ({filteredTeachers.length} GV) --
                  </option>
                  {teacherId &&
                    !filteredTeachers.some((t) => t.id === teacherId) &&
                    (() => {
                      const cur = metadata.teachers.find((t) => t.id === teacherId)
                      return cur ? (
                        <option key={cur.id} value={cur.id}>
                          {cur.teacherName} — {cur.teacherCode}
                          {campusCodeMap.get(cur.campusId)
                            ? ` (${campusCodeMap.get(cur.campusId)})`
                            : ""}
                        </option>
                      ) : null
                    })()}
                  {filteredTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.teacherName} — {t.teacherCode}
                      {campusCodeMap.get(t.campusId) ? ` (${campusCodeMap.get(t.campusId)})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Assignment Resolution at Recorded Date */}
          {teacherId && academicYearId && (
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[#003B3A]">
                  <Building2 className="w-3.5 h-3.5 text-[#00736E]" />
                  <span>Phân công cơ sở / tổ chuyên môn tại thời điểm ghi nhận</span>
                </div>
                {loadingAssignments && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00736E]" />}
              </div>

              {requiresAssignmentPick ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                    Giáo viên có nhiều phân công phù hợp trong năm học này. Vui lòng chọn đúng cơ sở và tổ chuyên môn ghi nhận thành tích:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {candidates.map((c, idx) => {
                      const selected =
                        campusId === c.campusId && (departmentId || "") === (c.departmentId || "")
                      return (
                        <button
                          key={`${c.campusId}_${c.departmentId || idx}`}
                          type="button"
                          onClick={() => {
                            setCampusId(c.campusId)
                            setDepartmentId(c.departmentId || "")
                          }}
                          className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                            selected
                              ? "border-[#003B3A] bg-[#F0FDFA] text-[#003B3A] font-semibold"
                              : "border-[#E2E8F0] bg-white text-slate-700 hover:border-slate-300"
                          }`}
                        >
                          <div>{c.label}</div>
                          <div className="text-[10.5px] text-slate-500">
                            {c.campusCode}
                            {c.departmentCode ? ` • ${c.departmentCode}` : ""}
                            {c.isPrimary ? " • Phân công chính" : ""}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : candidates.length === 1 ? (
                <div className="flex items-center gap-2 text-xs text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Tự động xác định: <strong>{candidates[0].label}</strong> ({candidates[0].campusCode}
                    {candidates[0].departmentCode ? ` · ${candidates[0].departmentCode}` : ""})
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Cơ sở</label>
                    <select
                      value={campusId}
                      onChange={(e) => setCampusId(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                    >
                      <option value="">-- Chọn cơ sở --</option>
                      {metadata.campuses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.campusCode} — {c.campusName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Tổ chuyên môn</label>
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                    >
                      <option value="">-- Không thuộc tổ cụ thể --</option>
                      {metadata.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* GROUP A: SO_NGANH */}
          {groupType === "SO_NGANH" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sn-type" className="block font-semibold text-slate-700 mb-1">
                    Loại thành tích <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="sn-type"
                    value={achievementType}
                    onChange={(e) => setAchievementType(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  >
                    {SO_NGANH_TYPES.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sn-level" className="block font-semibold text-slate-700 mb-1">
                    Cấp công nhận <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="sn-level"
                    value={recognitionLevel}
                    onChange={(e) => setRecognitionLevel(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  >
                    <option value="">-- Chọn cấp công nhận --</option>
                    {SO_NGANH_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sn-title" className="block font-semibold text-slate-700 mb-1">
                  Tên thành tích / Danh hiệu / Sáng kiến <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sn-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Giáo viên dạy giỏi cấp Thành phố, Chiến sĩ thi đua cơ sở..."
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00736E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sn-org" className="block font-semibold text-slate-700 mb-1">
                    Đơn vị tổ chức (nếu có)
                  </label>
                  <input
                    id="sn-org"
                    type="text"
                    value={organizingUnit}
                    onChange={(e) => setOrganizingUnit(e.target.value)}
                    placeholder="VD: Sở GD&ĐT Đà Nẵng (có thể khác đơn vị công nhận)"
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="sn-rec" className="block font-semibold text-slate-700 mb-1">
                    Đơn vị công nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="sn-rec"
                    type="text"
                    value={recognizingUnit}
                    onChange={(e) => setRecognizingUnit(e.target.value)}
                    placeholder="VD: UBND Thành phố Đà Nẵng / Sở GD&ĐT..."
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sn-date" className="block font-semibold text-slate-700 mb-1">
                    Ngày công nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="sn-date"
                    type="date"
                    value={recordedDate}
                    onChange={(e) => setRecordedDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sn-qd" className="block font-semibold text-slate-700 mb-1">
                    Số quyết định (nếu có)
                  </label>
                  <input
                    id="sn-qd"
                    type="text"
                    value={decisionNumber}
                    onChange={(e) => setDecisionNumber(e.target.value)}
                    placeholder="VD: 045/QĐ-SGDĐT"
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white tabular-nums"
                  />
                </div>
              </div>

              {studentResults.length > 0 && (
                <div>
                  <label htmlFor="sn-linked" className="block font-semibold text-slate-700 mb-1">
                    Liên kết kết quả bồi dưỡng học sinh liên quan (tùy chọn)
                  </label>
                  <select
                    id="sn-linked"
                    value={linkedCoachingAchievementId}
                    onChange={(e) => setLinkedCoachingAchievementId(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs"
                  >
                    <option value="">-- Không liên kết kết quả bồi dưỡng --</option>
                    {studentResults.slice(0, 60).map((sr) => (
                      <option key={sr.id} value={sr.id}>
                        {sr.examName} — {sr.awardDisplayLabel} ({sr.studentOrTeam})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* GROUP B: SKY_LINE */}
          {groupType === "SKY_LINE" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sl-type" className="block font-semibold text-slate-700 mb-1">
                    Loại thành tích Sky-Line <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="sl-type"
                    value={achievementType}
                    onChange={(e) => setAchievementType(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  >
                    {SKY_LINE_TYPES.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sl-level" className="block font-semibold text-slate-700 mb-1">
                    Cấp ghi nhận <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="sl-level"
                    value={recognitionLevel}
                    onChange={(e) => setRecognitionLevel(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  >
                    <option value="">-- Chọn cấp ghi nhận --</option>
                    {SKY_LINE_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sl-title" className="block font-semibold text-slate-700 mb-1">
                  Tên thành tích / Chuyên đề / Cải tiến <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sl-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Xây dựng ngân hàng câu hỏi trắc nghiệm Toán 9, Ứng dụng AI tạo rubric..."
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="sl-unit" className="block font-semibold text-slate-700 mb-1">
                    Đơn vị xác nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="sl-unit"
                    type="text"
                    list="skyline-units-datalist"
                    value={recognizingUnit}
                    onChange={(e) => setRecognizingUnit(e.target.value)}
                    placeholder="VD: Ban KT&ĐBCL / CS1..."
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  />
                  <datalist id="skyline-units-datalist">
                    <option value="Ban Khảo thí & Đảm bảo chất lượng" />
                    <option value="Ban Điều hành Chuyên môn" />
                    {metadata.campuses.map((c) => (
                      <option key={c.id} value={c.campusName} />
                    ))}
                    {metadata.departments.map((d) => (
                      <option key={d.id} value={d.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="sl-date" className="block font-semibold text-slate-700 mb-1">
                    Ngày ghi nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="sl-date"
                    type="date"
                    value={recordedDate}
                    onChange={(e) => setRecordedDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sl-scope" className="block font-semibold text-slate-700 mb-1">
                    Phạm vi áp dụng <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="sl-scope"
                    value={applicationScope}
                    onChange={(e) => setApplicationScope(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
                  >
                    {SKY_LINE_SCOPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* GROUP C: BOI_DUONG */}
          {groupType === "BOI_DUONG" && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#F0FDFA]/70 border border-[#CCFBF1] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="bd-source" className="font-semibold text-[#003B3A]">
                    Kết quả kỳ thi nguồn (từ Kỳ thi & Thành tích học sinh) <span className="text-rose-600">*</span>
                  </label>
                  {loadingStudentResults && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00736E]" />}
                </div>

                {!isEdit && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentResultSearch}
                      onChange={(e) => setStudentResultSearch(e.target.value)}
                      placeholder="Tìm theo mã kết quả, tên kỳ thi, tên học sinh hoặc GV bồi dưỡng..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                    />
                  </div>
                )}

                <select
                  id="bd-source"
                  value={sourceStudentAchievementId}
                  disabled={isEdit}
                  onChange={(e) => setSourceStudentAchievementId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs disabled:bg-slate-50"
                >
                  <option value="">
                    {studentResults.length === 0
                      ? "-- Chưa có kết quả kỳ thi học sinh trong năm học này --"
                      : `-- Chọn kết quả kỳ thi (${studentResults.length} kết quả) --`}
                  </option>
                  {studentResults.map((sr) => (
                    <option key={sr.id} value={sr.id}>
                      [{sr.examName}] {sr.awardDisplayLabel} — {sr.studentOrTeam}
                      {sr.linkedCoachesCount > 0 ? ` (${sr.linkedCoachesCount} GV đã gắn)` : ""}
                    </option>
                  ))}
                </select>

                {selectedStudentResult && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white p-3 rounded-xl border border-[#E2E8F0]">
                    <div>
                      <span className="text-slate-500">Kỳ thi:</span>{" "}
                      <strong className="text-slate-900">{selectedStudentResult.examName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Cấp / Vòng thi:</span>{" "}
                      <strong className="text-slate-900">
                        {selectedStudentResult.examRoundName || selectedStudentResult.examCategoryName || "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Học sinh / Đội thi:</span>{" "}
                      <strong className="text-slate-900">{selectedStudentResult.studentOrTeam}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Giải thưởng:</span>{" "}
                      <strong className="text-[#00736E]">{selectedStudentResult.awardDisplayLabel}</strong>
                    </div>
                    {selectedStudentResult.primaryTeacherName && (
                      <div className="sm:col-span-2 text-slate-600">
                        GV ghi nhận ở Thành tích HS:{" "}
                        <strong className="text-slate-900">
                          {selectedStudentResult.primaryTeacherCode
                            ? `${selectedStudentResult.primaryTeacherCode} — `
                            : ""}
                          {selectedStudentResult.primaryTeacherName}
                        </strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="bd-role" className="block font-semibold text-slate-700 mb-1">
                  Vai trò bồi dưỡng của giáo viên <span className="text-rose-600">*</span>
                </label>
                <div className="flex flex-wrap gap-3">
                  {COACHING_ROLE_OPTIONS.map((opt) => (
                    <label
                      key={opt.code}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border cursor-pointer transition-colors ${
                        coachingRole === opt.code
                          ? "border-[#003B3A] bg-[#F0FDFA] text-[#003B3A] font-semibold"
                          : "border-[#E2E8F0] bg-white text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="coachingRole"
                        value={opt.code}
                        checked={coachingRole === opt.code}
                        onChange={() => setCoachingRole(opt.code)}
                        className="accent-[#003B3A]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Competency & Evidence */}
          <div className="pt-2 border-t border-[#E2E8F0] space-y-4">
            <div>
              <label htmlFor="ach-comp" className="block font-semibold text-slate-700 mb-1">
                Năng lực chính đối chiếu <span className="text-rose-600">* (bắt buộc khi gửi xác nhận)</span>
              </label>
              <select
                id="ach-comp"
                value={primaryCompetencyCode}
                onChange={(e) => setPrimaryCompetencyCode(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
              >
                <option value="">-- Chọn năng lực chính --</option>
                {metadata.competencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Thành tích được dùng để tham chiếu năng lực trong hồ sơ giáo viên, không tự động quy đổi thành mức năng lực, xếp hạng hoặc KPI.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ach-work" className="block font-semibold text-slate-700 mb-1">
                  {groupType === "BOI_DUONG"
                    ? "Nội dung đóng góp bồi dưỡng"
                    : "Phần việc thực tế đã triển khai"}
                </label>
                <textarea
                  id="ach-work"
                  rows={3}
                  value={workSummary}
                  onChange={(e) => setWorkSummary(e.target.value)}
                  placeholder="Mô tả rõ vai trò, nội dung đóng góp thực tế của giáo viên..."
                  className="w-full p-2.5 rounded-xl border border-[#E2E8F0] bg-white resize-y"
                />
              </div>
              <div>
                <label htmlFor="ach-result" className="block font-semibold text-slate-700 mb-1">
                  Kết quả triển khai / Đối chiếu năng lực
                </label>
                <textarea
                  id="ach-result"
                  rows={3}
                  value={resultSummary}
                  onChange={(e) => setResultSummary(e.target.value)}
                  placeholder="Kết quả đạt được, tác động đến học sinh, tổ chuyên môn hoặc hệ thống..."
                  className="w-full p-2.5 rounded-xl border border-[#E2E8F0] bg-white resize-y"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ach-evidence" className="block font-semibold text-slate-700 mb-1">
                Đường dẫn minh chứng (tùy chọn)
              </label>
              <input
                id="ach-evidence"
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://... (link quyết định, giấy khen, học liệu trên Drive/OneDrive)"
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#003B3A] bg-white text-[#003B3A] hover:bg-[#F0FDFA] text-xs font-semibold disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isEdit ? "Lưu thay đổi" : "Lưu nháp"}</span>
          </button>
          {(!isEdit || editingItem?.status === "DRAFT") && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Lưu & gửi xác nhận</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
