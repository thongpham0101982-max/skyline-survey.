"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Copy,
  GripVertical,
  ListOrdered,
  Loader2,
  Save,
  Search,
  Settings2,
  Tag,
  X,
  AlertCircle,
} from "lucide-react"
import {
  ClassSubjectConfigRowDTO,
  ClassSubjectTeacherOption,
  getClassSubjectConfigAction,
  saveClassSubjectConfigAction,
  saveClassSubjectOrderAction,
} from "./subject-config-actions"
import {
  GRADE_ENTRY_TYPE_OPTIONS,
  GradeEntryType,
  STUDY_TERMS_OPTIONS,
  StudyTermsType,
} from "@/lib/class-subject-config-db"

interface ClassSubjectConfigModalProps {
  classId: string
  className: string
  onClose: () => void
  onSaved?: (classId: string, studiedCount: number) => void
}

function CompactTeacherSelect({
  teachers,
  value,
  disabled,
  campusId,
  onChange,
}: {
  teachers: ClassSubjectTeacherOption[]
  value: string
  disabled?: boolean
  campusId?: string
  onChange: (val: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [open])

  const selectedTeacher = useMemo(
    () => teachers.find((t) => t.id === value),
    [teachers, value]
  )

  const filteredTeachers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...teachers].sort((a, b) => {
      const aSame = campusId && a.campusId === campusId ? 0 : 1
      const bSame = campusId && b.campusId === campusId ? 0 : 1
      if (aSame !== bSame) return aSame - bSame
      return a.teacherName.localeCompare(b.teacherName, "vi")
    })
    if (!q) return sorted.slice(0, 80)
    return sorted
      .filter(
        (t) =>
          t.teacherName.toLowerCase().includes(q) ||
          (t.teacherCode || "").toLowerCase().includes(q)
      )
      .slice(0, 80)
  }, [teachers, query, campusId])

  return (
    <div ref={containerRef} className="relative min-w-[165px]">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return
          setOpen((prev) => !prev)
          setQuery("")
        }}
        className={`w-full flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
          disabled
            ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
            : "bg-white border-slate-200 hover:border-[#00A19A] text-slate-700 cursor-pointer"
        }`}
        title={selectedTeacher ? `${selectedTeacher.teacherName} (${selectedTeacher.teacherCode})` : "Chưa phân công"}
      >
        <span className={`truncate ${selectedTeacher ? "font-medium text-slate-800" : "text-slate-400"}`}>
          {selectedTeacher ? selectedTeacher.teacherName : "-- Chọn GV --"}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 top-full mt-1 z-50 w-60 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
          <div className="p-1.5 border-b border-slate-100 bg-slate-50">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên hoặc mã GV..."
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-[#00A19A]"
            />
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
            <button
              type="button"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
              className={`w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 ${
                !value ? "bg-[#F0FDFA] text-[#003B3A] font-semibold" : "text-slate-500"
              }`}
            >
              -- Chưa phân công --
            </button>
            {filteredTeachers.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-slate-400">Không tìm thấy giáo viên</div>
            ) : (
              filteredTeachers.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onChange(t.id)
                    setOpen(false)
                  }}
                  className={`w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    t.id === value ? "bg-[#F0FDFA] text-[#003B3A] font-semibold" : "text-slate-700"
                  }`}
                >
                  <span className="truncate">{t.teacherName}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{t.teacherCode}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function getGradeEntryTypeBadgeClass(type: GradeEntryType) {
  switch (type) {
    case "SONG_NGU":
      return "border-teal-300 bg-teal-50 text-[#00736E]"
    case "NOI_BO":
      return "border-amber-300 bg-amber-50 text-amber-800"
    default:
      return "border-slate-200 bg-white text-slate-700"
  }
}

export function ClassSubjectConfigModal({
  classId,
  className,
  onClose,
  onSaved,
}: ClassSubjectConfigModalProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const [classInfo, setClassInfo] = useState<{
    id: string
    className: string
    classCode: string
    grade: string
    level: string
    educationSystem: string
    campusId: string
    campusName: string
    academicYearId: string
    academicYearName: string
    siblingClassCount: number
  } | null>(null)
  const [rows, setRows] = useState<ClassSubjectConfigRowDTO[]>([])
  const [teachers, setTeachers] = useState<ClassSubjectTeacherOption[]>([])

  const [applyToGrade, setApplyToGrade] = useState(false)
  const [nameConfigMode, setNameConfigMode] = useState(false)
  const [searchText, setSearchText] = useState("")
  const [studiedFilter, setStudiedFilter] = useState<"ALL" | "STUDIED" | "UNSTUDIED">("ALL")
  const [entryTypeFilter, setEntryTypeFilter] = useState<"ALL" | GradeEntryType>("ALL")
  const [draggedSubjectId, setDraggedSubjectId] = useState<string | null>(null)
  const [dragOverInfo, setDragOverInfo] = useState<{ subjectId: string; position: "above" | "below" } | null>(null)
  const [orderDirty, setOrderDirty] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getClassSubjectConfigAction(classId).then((res) => {
      if (!active) return
      if (!res.success || !res.rows || !res.classInfo) {
        setError(res.error || "Không thể tải cấu hình môn học của lớp")
      } else {
        setClassInfo(res.classInfo)
        setRows(res.rows)
        setTeachers(res.teachers || [])
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [classId])

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr))
    }, 3500)
  }

  const updateRow = <K extends keyof ClassSubjectConfigRowDTO>(
    subjectId: string,
    field: K,
    value: ClassSubjectConfigRowDTO[K]
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.subjectId !== subjectId) return row
        const updated = { ...row, [field]: value }
        if (field === "isStudied" && value === false) {
          updated.isSpecialized = false
        }
        return updated
      })
    )
  }

  const moveRow = (subjectId: string, direction: "UP" | "DOWN") => {
    setRows((prev) => {
      const idx = prev.findIndex((r) => r.subjectId === subjectId)
      if (idx < 0) return prev
      const targetIdx = direction === "UP" ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      next.splice(targetIdx, 0, moved)
      return next.map((item, i) => ({ ...item, sortOrder: i + 1 }))
    })
    setOrderDirty(true)
  }

  const reorderRowByDrop = (sourceSubjectId: string, targetSubjectId: string, position: "above" | "below") => {
    if (!sourceSubjectId || !targetSubjectId || sourceSubjectId === targetSubjectId) return
    setRows((prev) => {
      const fromIdx = prev.findIndex((r) => r.subjectId === sourceSubjectId)
      const targetIdx = prev.findIndex((r) => r.subjectId === targetSubjectId)
      if (fromIdx < 0 || targetIdx < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIdx, 1)
      const adjustedTargetIdx = next.findIndex((r) => r.subjectId === targetSubjectId)
      const insertIdx = position === "above" ? adjustedTargetIdx : adjustedTargetIdx + 1
      next.splice(insertIdx, 0, moved)
      return next.map((item, i) => ({ ...item, sortOrder: i + 1 }))
    })
    setOrderDirty(true)
  }

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return rows.filter((row) => {
      if (studiedFilter === "STUDIED" && !row.isStudied) return false
      if (studiedFilter === "UNSTUDIED" && row.isStudied) return false
      if (entryTypeFilter !== "ALL" && row.gradeEntryType !== entryTypeFilter) return false
      if (q) {
        const hay = `${row.subjectName} ${row.subjectCode} ${row.moetCode} ${row.customSubjectName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, searchText, studiedFilter, entryTypeFilter])

  const studiedCount = useMemo(() => rows.filter((r) => r.isStudied).length, [rows])
  const allVisibleStudied = filteredRows.length > 0 && filteredRows.every((r) => r.isStudied)

  const handleToggleAllVisibleStudied = (checked: boolean) => {
    const visibleIds = new Set(filteredRows.map((r) => r.subjectId))
    setRows((prev) =>
      prev.map((r) =>
        visibleIds.has(r.subjectId)
          ? { ...r, isStudied: checked, isSpecialized: checked ? r.isSpecialized : false }
          : r
      )
    )
  }

  const handleGroupStudiedFirst = () => {
    setRows((prev) => {
      const sorted = [...prev].sort((a, b) => {
        if (a.isStudied !== b.isStudied) return a.isStudied ? -1 : 1
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
        return a.subjectName.localeCompare(b.subjectName, "vi")
      })
      return sorted.map((r, idx) => ({ ...r, sortOrder: idx + 1 }))
    })
    setOrderDirty(true)
  }

  const handleSaveOrder = async () => {
    setSavingOrder(true)
    setError(null)
    const sorted = [...rows].sort((a, b) => {
      if (a.isStudied !== b.isStudied) return a.isStudied ? -1 : 1
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
      return a.subjectName.localeCompare(b.subjectName, "vi")
    })
    const reindexed = sorted.map((r, idx) => ({ ...r, sortOrder: idx + 1 }))
    setRows(reindexed)

    const res = await saveClassSubjectOrderAction({
      classId,
      orders: reindexed.map((r) => ({
        subjectId: r.subjectId,
        sortOrder: r.sortOrder,
        gradeEntryType: r.gradeEntryType,
        moetCode: r.moetCode,
      })),
      applyToGrade,
    })

    setSavingOrder(false)
    if (!res.success) {
      setError(res.error || "Không thể lưu thứ tự môn học")
    } else {
      setOrderDirty(false)
      showToast(
        applyToGrade && (res.updatedClassesCount || 1) > 1
          ? `Đã lưu thứ tự môn học cho ${res.updatedClassesCount} lớp khối ${classInfo?.grade}.`
          : "Đã lưu thứ tự môn học thành công."
      )
    }
  }

  const handleSaveAll = async () => {
    setSaving(true)
    setError(null)

    const res = await saveClassSubjectConfigAction({
      classId,
      rows: rows.map((r) => ({
        subjectId: r.subjectId,
        sortOrder: r.sortOrder,
        moetCode: r.moetCode,
        isStudied: r.isStudied,
        isSpecialized: r.isSpecialized,
        customSubjectName: r.customSubjectName,
        studyTerms: r.studyTerms,
        weightSem1: r.weightSem1,
        weightSem2: r.weightSem2,
        weightFullYear: r.weightFullYear,
        teacherSem1Id: r.teacherSem1Id || null,
        teacherSem2Id: r.teacherSem2Id || null,
        gradeEntryType: r.gradeEntryType,
      })),
      applyToGrade,
    })

    setSaving(false)
    if (!res.success) {
      setError(res.error || "Không thể cập nhật cấu hình môn học")
    } else {
      setOrderDirty(false)
      onSaved?.(classId, res.studiedCount ?? studiedCount)
      showToast(
        applyToGrade && (res.updatedClassesCount || 1) > 1
          ? `Đã cập nhật cấu hình môn học cho ${res.updatedClassesCount} lớp khối ${classInfo?.grade} (${res.studiedCount ?? studiedCount} môn học).`
          : `Đã cập nhật cấu hình môn học lớp ${classInfo?.className || className} (${res.studiedCount ?? studiedCount} môn học).`
      )
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-2 sm:p-4">
      <div className="bg-[#F8FAFC] rounded-2xl shadow-2xl border border-[#E2E8F0] w-full max-w-[96vw] xl:max-w-[1440px] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Masthead Header */}
        <div className="bg-white border-b border-[#E2E8F0] border-l-4 border-l-[#003B3A] px-5 py-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#003B3A] text-white flex items-center justify-center shrink-0">
              <Settings2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#003B3A] truncate">
                Cấu hình môn học lớp: {classInfo?.className || className}
              </h2>
              {classInfo && (
                <p className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                  {classInfo.campusName}
                  {classInfo.level ? ` · ${classInfo.level}` : ""}
                  {classInfo.grade ? ` · Khối ${classInfo.grade}` : ""}
                  {classInfo.educationSystem ? ` · Hệ ${classInfo.educationSystem}` : ""}
                  {classInfo.academicYearName ? ` · Năm học ${classInfo.academicYearName}` : ""}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar (Matching Reference Screenshot) */}
        <div className="bg-white border-b border-[#E2E8F0] px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={applyToGrade}
              disabled={!classInfo?.grade}
              onChange={(e) => setApplyToGrade(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#E11D48] focus:ring-[#E11D48]"
            />
            <span className="text-xs sm:text-sm font-bold text-[#E11D48]">
              Áp dụng cấu hình này cho tất cả các lớp thuộc khối {classInfo?.grade || "..."}
            </span>
            {classInfo?.grade && classInfo.siblingClassCount > 1 && (
              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 border border-slate-200 rounded-md px-2 py-0.5 tabular-nums">
                {classInfo.siblingClassCount} lớp tại {classInfo.campusName} (giữ nguyên GV của từng lớp)
              </span>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveOrder}
              disabled={loading || saving || savingOrder}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                orderDirty
                  ? "border-[#00A19A] bg-[#F0FDFA] text-[#003B3A] ring-1 ring-[#00A19A]/30"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              }`}
            >
              {savingOrder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ListOrdered className="w-3.5 h-3.5 text-[#008B85]" />}
              Lưu thứ tự{orderDirty ? " *" : ""}
            </button>

            <button
              type="button"
              onClick={() => setNameConfigMode((prev) => !prev)}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                nameConfigMode
                  ? "border-[#00A19A] bg-[#F0FDFA] text-[#003B3A]"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              }`}
            >
              <Tag className="w-3.5 h-3.5 text-[#00A19A]" />
              Cấu hình tên môn học
            </button>

            <button
              type="button"
              onClick={handleSaveAll}
              disabled={loading || saving || savingOrder}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#002B2A] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Cập nhật
            </button>
          </div>
        </div>

        {/* Filter & Status Bar */}
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm tên môn, mã MOET..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 outline-none focus:border-[#00A19A] w-56"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "STUDIED", label: "Đang học" },
                  { id: "UNSTUDIED", label: "Chưa học" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStudiedFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    studiedFilter === tab.id
                      ? "bg-[#003B3A] text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={entryTypeFilter}
              onChange={(e) => setEntryTypeFilter(e.target.value as any)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#00A19A]"
            >
              <option value="ALL">Tất cả loại nhập điểm</option>
              {GRADE_ENTRY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleGroupStudiedFirst}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/80 px-2.5 py-1.5 text-xs font-semibold text-[#003B3A] transition-colors disabled:opacity-50"
              title="Đưa tất cả các môn đang học lên đầu danh sách theo thứ tự"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#008B85]" />
              Đưa môn có học lên đầu
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums">
            {nameConfigMode && (
              <span className="text-[#00736E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg font-medium">
                Đang bật chế độ chỉnh sửa nhanh Mã MOET & Tùy chọn tên môn
              </span>
            )}
            <span className="text-slate-600 font-medium">
              Đang học: <strong className="text-[#003B3A]">{studiedCount}</strong> / {rows.length} môn
            </span>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {toastMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-medium">{toastMsg}</span>
          </div>
        )}

        {/* Main Ledger Table */}
        <div className="p-4 flex-1 overflow-hidden flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center py-16 text-slate-500 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-[#00A19A]" />
              <span className="text-xs font-medium">Đang tải danh mục môn học và phân công giảng dạy...</span>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex-1 flex flex-col">
              <div className="overflow-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#003B3A] border-b border-[#003B3A] sticky top-0 z-20">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="py-2.5 px-2.5 text-white text-center w-24">Số TT</th>
                      <th className="py-2.5 px-3 text-white min-w-[180px]">Tên môn học</th>
                      <th className="py-2.5 px-2.5 text-teal-100 w-28">Mã MOET</th>
                      <th className="py-2.5 px-2.5 text-white text-center w-16">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span>Học</span>
                          <input
                            type="checkbox"
                            checked={allVisibleStudied}
                            onChange={(e) => handleToggleAllVisibleStudied(e.target.checked)}
                            title="Chọn / bỏ chọn tất cả môn đang hiển thị"
                            className="w-3.5 h-3.5 rounded accent-[#00A19A] cursor-pointer"
                          />
                        </div>
                      </th>
                      <th className="py-2.5 px-2.5 text-teal-100 text-center w-16">Chuyên</th>
                      <th className="py-2.5 px-2.5 text-teal-100 min-w-[170px]">Tùy chọn tên môn</th>
                      <th className="py-2.5 px-2.5 text-teal-100 w-32">Chọn các kỳ sẽ học</th>
                      <th className="py-2.5 px-2 text-teal-100 text-center w-20">Hệ số kỳ 1</th>
                      <th className="py-2.5 px-2 text-teal-100 text-center w-20">Hệ số kỳ 2</th>
                      <th className="py-2.5 px-2 text-teal-100 text-center w-20">Hệ số CN</th>
                      <th className="py-2.5 px-2.5 text-teal-100 min-w-[185px]">GV giảng dạy học kỳ 1</th>
                      <th className="py-2.5 px-2.5 text-teal-100 min-w-[185px]">GV giảng dạy học kỳ 2</th>
                      <th className="py-2.5 px-3 text-[#5EEAD4] w-36">Loại nhập điểm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-10 text-center text-slate-400">
                          Không có môn học nào khớp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => {
                        const sem1Disabled = !row.isStudied || row.studyTerms === "HK2"
                        const sem2Disabled = !row.isStudied || row.studyTerms === "HK1"
                        const isDragging = draggedSubjectId === row.subjectId
                        const isDragOverAbove =
                          dragOverInfo?.subjectId === row.subjectId && dragOverInfo.position === "above"
                        const isDragOverBelow =
                          dragOverInfo?.subjectId === row.subjectId && dragOverInfo.position === "below"
                        return (
                          <tr
                            key={row.subjectId}
                            draggable
                            onDragStart={(e) => {
                              const tag = (e.target as HTMLElement)?.tagName
                              if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON") {
                                e.preventDefault()
                                return
                              }
                              e.dataTransfer.effectAllowed = "move"
                              e.dataTransfer.setData("text/plain", row.subjectId)
                              setDraggedSubjectId(row.subjectId)
                            }}
                            onDragOver={(e) => {
                              if (!draggedSubjectId || draggedSubjectId === row.subjectId) return
                              e.preventDefault()
                              e.dataTransfer.dropEffect = "move"
                              const rect = e.currentTarget.getBoundingClientRect()
                              const position = e.clientY < rect.top + rect.height / 2 ? "above" : "below"
                              setDragOverInfo((prev) =>
                                prev?.subjectId === row.subjectId && prev.position === position
                                  ? prev
                                  : { subjectId: row.subjectId, position }
                              )
                            }}
                            onDrop={(e) => {
                              e.preventDefault()
                              const sourceId = draggedSubjectId || e.dataTransfer.getData("text/plain")
                              if (sourceId && sourceId !== row.subjectId) {
                                const rect = e.currentTarget.getBoundingClientRect()
                                const position = e.clientY < rect.top + rect.height / 2 ? "above" : "below"
                                reorderRowByDrop(sourceId, row.subjectId, position)
                              }
                              setDraggedSubjectId(null)
                              setDragOverInfo(null)
                            }}
                            onDragEnd={() => {
                              setDraggedSubjectId(null)
                              setDragOverInfo(null)
                            }}
                            className={`transition-colors align-middle ${
                              isDragging
                                ? "opacity-45 bg-teal-50"
                                : row.isStudied
                                ? "bg-[#F0FDFA]/55 hover:bg-[#F0FDFA]"
                                : "hover:bg-[#F8FAFC] text-slate-500"
                            } ${
                              isDragOverAbove
                                ? "shadow-[inset_0_2px_0_0_#00A19A]"
                                : isDragOverBelow
                                ? "shadow-[inset_0_-2px_0_0_#00A19A]"
                                : ""
                            }`}
                          >
                            {/* Số TT */}
                            <td className="py-2 px-2 align-middle">
                              <div className="flex items-center justify-center gap-1">
                                <span
                                  className="p-0.5 text-slate-400 hover:text-[#003B3A] cursor-grab active:cursor-grabbing shrink-0"
                                  title="Kéo thả để sắp xếp thứ tự môn học"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  value={row.sortOrder}
                                  onChange={(e) => {
                                    updateRow(
                                      row.subjectId,
                                      "sortOrder",
                                      Math.max(1, parseInt(e.target.value || "1", 10))
                                    )
                                    setOrderDirty(true)
                                  }}
                                  className="w-11 rounded-md border border-slate-200 bg-white px-1 py-1 text-center text-xs font-medium text-slate-700 outline-none focus:border-[#00A19A]"
                                />
                                <div className="flex flex-col">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveRow(row.subjectId, "UP")}
                                    className="p-0.5 text-slate-400 hover:text-[#003B3A] disabled:opacity-25"
                                    title="Đẩy lên"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === filteredRows.length - 1}
                                    onClick={() => moveRow(row.subjectId, "DOWN")}
                                    className="p-0.5 text-slate-400 hover:text-[#003B3A] disabled:opacity-25"
                                    title="Đẩy xuống"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </td>

                            {/* Tên môn học */}
                            <td className="py-2 px-3 align-middle">
                              <div className="flex items-center gap-2">
                                <BookOpen
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    row.isStudied ? "text-[#008B85]" : "text-slate-300"
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div
                                    className={`font-semibold truncate ${
                                      row.isStudied ? "text-slate-800" : "text-slate-500"
                                    }`}
                                  >
                                    {row.subjectName}
                                  </div>
                                  <div className="text-[10px] text-slate-400">{row.subjectCode}</div>
                                </div>
                              </div>
                            </td>

                            {/* Mã MOET */}
                            <td className="py-2 px-2.5 align-middle">
                              <input
                                type="text"
                                value={row.moetCode}
                                onChange={(e) => updateRow(row.subjectId, "moetCode", e.target.value)}
                                placeholder="Mã MOET"
                                className={`w-24 rounded-lg border px-2 py-1 text-xs outline-none transition-colors ${
                                  nameConfigMode
                                    ? "border-[#00A19A] bg-teal-50/40 text-slate-800 font-medium"
                                    : "border-slate-200 bg-white text-slate-700 focus:border-[#00A19A]"
                                }`}
                              />
                            </td>

                            {/* Học */}
                            <td className="py-2 px-2.5 text-center align-middle">
                              <input
                                type="checkbox"
                                checked={row.isStudied}
                                onChange={(e) => updateRow(row.subjectId, "isStudied", e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 accent-[#003B3A] cursor-pointer"
                              />
                            </td>

                            {/* Chuyên */}
                            <td className="py-2 px-2.5 text-center align-middle">
                              <input
                                type="checkbox"
                                checked={row.isSpecialized}
                                disabled={!row.isStudied}
                                onChange={(e) => updateRow(row.subjectId, "isSpecialized", e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 accent-[#00A19A] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                            </td>

                            {/* Tùy chọn tên môn */}
                            <td className="py-2 px-2.5 align-middle">
                              <input
                                type="text"
                                value={row.customSubjectName}
                                onChange={(e) =>
                                  updateRow(row.subjectId, "customSubjectName", e.target.value)
                                }
                                placeholder={row.subjectName}
                                className={`w-full min-w-[150px] rounded-lg border px-2.5 py-1 text-xs outline-none transition-colors ${
                                  nameConfigMode
                                    ? "border-[#00A19A] bg-teal-50/40 text-slate-800 font-medium ring-1 ring-[#00A19A]/30"
                                    : "border-slate-200 bg-white text-slate-700 focus:border-[#00A19A]"
                                }`}
                              />
                            </td>

                            {/* Chọn các kỳ sẽ học */}
                            <td className="py-2 px-2.5 align-middle">
                              <select
                                value={row.studyTerms}
                                disabled={!row.isStudied}
                                onChange={(e) =>
                                  updateRow(row.subjectId, "studyTerms", e.target.value as StudyTermsType)
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-[#00A19A] disabled:bg-slate-100 disabled:text-slate-400"
                              >
                                {STUDY_TERMS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Hệ số kỳ 1 */}
                            <td className="py-2 px-2 text-center align-middle">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={10}
                                disabled={sem1Disabled}
                                value={row.weightSem1}
                                onChange={(e) =>
                                  updateRow(row.subjectId, "weightSem1", Number(e.target.value))
                                }
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs text-slate-700 outline-none focus:border-[#00A19A] disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </td>

                            {/* Hệ số kỳ 2 */}
                            <td className="py-2 px-2 text-center align-middle">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={10}
                                disabled={sem2Disabled}
                                value={row.weightSem2}
                                onChange={(e) =>
                                  updateRow(row.subjectId, "weightSem2", Number(e.target.value))
                                }
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs text-slate-700 outline-none focus:border-[#00A19A] disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </td>

                            {/* Hệ số CN */}
                            <td className="py-2 px-2 text-center align-middle">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={10}
                                disabled={!row.isStudied}
                                value={row.weightFullYear}
                                onChange={(e) =>
                                  updateRow(row.subjectId, "weightFullYear", Number(e.target.value))
                                }
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs text-slate-700 outline-none focus:border-[#00A19A] disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </td>

                            {/* GV giảng dạy học kỳ 1 */}
                            <td className="py-2 px-2.5 align-middle">
                              <div className="flex items-center gap-1">
                                <CompactTeacherSelect
                                  teachers={teachers}
                                  value={row.teacherSem1Id}
                                  disabled={sem1Disabled}
                                  campusId={classInfo?.campusId}
                                  onChange={(val) => updateRow(row.subjectId, "teacherSem1Id", val)}
                                />
                                {!sem1Disabled && !sem2Disabled && row.teacherSem1Id && row.teacherSem2Id !== row.teacherSem1Id && (
                                  <button
                                    type="button"
                                    onClick={() => updateRow(row.subjectId, "teacherSem2Id", row.teacherSem1Id)}
                                    title="Sao chép GV HK1 sang HK2"
                                    className="p-1 rounded-md text-slate-400 hover:text-[#008B85] hover:bg-teal-50 shrink-0"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* GV giảng dạy học kỳ 2 */}
                            <td className="py-2 px-2.5 align-middle">
                              <CompactTeacherSelect
                                teachers={teachers}
                                value={row.teacherSem2Id}
                                disabled={sem2Disabled}
                                campusId={classInfo?.campusId}
                                onChange={(val) => updateRow(row.subjectId, "teacherSem2Id", val)}
                              />
                            </td>

                            {/* Loại nhập điểm */}
                            <td className="py-2 px-3 align-middle">
                              <select
                                value={row.gradeEntryType}
                                onChange={(e) =>
                                  updateRow(
                                    row.subjectId,
                                    "gradeEntryType",
                                    e.target.value as GradeEntryType
                                  )
                                }
                                className={`w-full rounded-lg border px-2 py-1 text-xs font-semibold outline-none focus:ring-1 focus:ring-[#00A19A] ${getGradeEntryTypeBadgeClass(
                                  row.gradeEntryType
                                )}`}
                              >
                                {GRADE_ENTRY_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E2E8F0] px-5 py-3 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            Phân công GV giảng dạy HK1 / HK2 sẽ tự động đồng bộ sang bảng Phân công giảng dạy của năm học.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={loading || saving || savingOrder}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#002B2A] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Cập nhật cấu hình
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
