"use client"

import React, { useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import {
  Award,
  Building2,
  Landmark,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react"
import type { RecognitionGroupType, RecognitionRecordItem } from "@/lib/teacher-quality/types"
import { DateInput } from "@/components/ui/date-input"

interface DepartmentOption {
  id: string
  name: string
}

interface TeacherOption {
  id: string
  teacherCode: string
  teacherName: string
  departmentId?: string | null
  departmentName?: string
  campusName?: string
}

type DomainFieldType = "HE_THONG" | "SO_NGANH"

interface RecognitionModalProps {
  open: boolean
  groupType: Exclude<RecognitionGroupType, "PARENT_NPS">
  academicYearId: string
  departments?: DepartmentOption[]
  teachers: TeacherOption[]
  defaultDepartmentId?: string | null
  defaultTeacherId?: string | null
  lockTeacher?: boolean
  editingRecord?: RecognitionRecordItem | null
  onClose: () => void
  onSaved: () => void
}

const GROUP_TITLES: Record<Exclude<RecognitionGroupType, "PARENT_NPS">, string> = {
  DEPT_AWARD: "Khen thưởng Sở, ngành",
  SYSTEM_AWARD: "Khen thưởng Hệ thống",
  STUDENT_COMPETITION: "Bồi dưỡng HS các kỳ thi",
  AI_TECH: "Ứng dụng AI và công nghệ",
}

function normalizeSearch(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
}

export function RecognitionModal({
  open,
  groupType,
  academicYearId,
  departments = [],
  teachers,
  defaultDepartmentId,
  defaultTeacherId,
  lockTeacher = false,
  editingRecord,
  onClose,
  onSaved,
}: RecognitionModalProps) {
  const [selectedGroup, setSelectedGroup] =
    useState<Exclude<RecognitionGroupType, "PARENT_NPS">>(groupType)
  const [domainField, setDomainField] = useState<DomainFieldType>(
    groupType === "DEPT_AWARD" ? "SO_NGANH" : "HE_THONG"
  )
  const [selectedDeptId, setSelectedDeptId] = useState<string>("ALL")
  const [teacherSearch, setTeacherSearch] = useState<string>("")
  const [teacherEntries, setTeacherEntries] = useState<
    Array<{ teacherId: string; teacherRole: string }>
  >([{ teacherId: "", teacherRole: "" }])

  const [title, setTitle] = useState("")
  const [issuingAuthority, setIssuingAuthority] = useState("")
  const [awardScope, setAwardScope] = useState("")
  const [eventBatch, setEventBatch] = useState("")
  const [participantCount, setParticipantCount] = useState("")
  const [resultSummary, setResultSummary] = useState("")
  const [recordedDate, setRecordedDate] = useState("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setTeacherSearch("")
    if (editingRecord) {
      const recGroup =
        editingRecord.groupType === "PARENT_NPS" ? "DEPT_AWARD" : editingRecord.groupType
      setSelectedGroup(recGroup)
      const inferredDomain: DomainFieldType =
        recGroup === "DEPT_AWARD" ||
        (editingRecord.awardScope || "").toLowerCase().includes("sở")
          ? "SO_NGANH"
          : "HE_THONG"
      setDomainField(inferredDomain)

      const tMatch = teachers.find((t) => t.id === editingRecord.teacherId)
      setSelectedDeptId(tMatch?.departmentId || "ALL")
      setTeacherEntries([
        { teacherId: editingRecord.teacherId, teacherRole: editingRecord.teacherRole || "" },
      ])
      setTitle(editingRecord.title || "")
      setIssuingAuthority(editingRecord.issuingAuthority || "")
      setAwardScope(editingRecord.awardScope || "")
      setEventBatch(editingRecord.eventBatch || "")
      setParticipantCount(
        editingRecord.participantCount !== null && editingRecord.participantCount !== undefined
          ? String(editingRecord.participantCount)
          : ""
      )
      setResultSummary(editingRecord.resultSummary || "")
      setRecordedDate(editingRecord.recordedDate || "")
      setNotes(editingRecord.notes || "")
    } else {
      setSelectedGroup(groupType)
      const initialDomain: DomainFieldType =
        groupType === "DEPT_AWARD" ? "SO_NGANH" : "HE_THONG"
      setDomainField(initialDomain)

      const initDept =
        defaultDepartmentId && defaultDepartmentId !== "ALL" ? defaultDepartmentId : "ALL"
      setSelectedDeptId(initDept)

      const initialTid =
        defaultTeacherId && defaultTeacherId !== "ALL" ? defaultTeacherId : ""
      setTeacherEntries([
        {
          teacherId: initialTid,
          teacherRole: groupType === "STUDENT_COMPETITION" ? "GV bồi dưỡng chính" : "",
        },
      ])
      setTitle("")
      setIssuingAuthority("")
      setAwardScope(initialDomain === "SO_NGANH" ? "Sở, ngành" : "Hệ thống")
      setEventBatch("")
      setParticipantCount("")
      setResultSummary("")
      setRecordedDate(new Date().toISOString().slice(0, 10))
      setNotes("")
    }
  }, [open, editingRecord, defaultDepartmentId, defaultTeacherId, teachers, groupType])

  // Derive department options from props or teachers list
  const departmentOptions = useMemo(() => {
    if (departments.length > 0) return departments
    const map = new Map<string, string>()
    for (const t of teachers) {
      if (t.departmentId && t.departmentName) {
        map.set(t.departmentId, t.departmentName)
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"))
  }, [departments, teachers])

  // Filter teachers by selected Department + quick search
  const filteredTeachers = useMemo(() => {
    const q = normalizeSearch(teacherSearch)
    return teachers.filter((t) => {
      if (selectedDeptId !== "ALL" && t.departmentId && t.departmentId !== selectedDeptId) {
        return false
      }
      if (selectedDeptId !== "ALL" && !t.departmentId) {
        return false
      }
      if (q) {
        const hay = normalizeSearch(
          `${t.teacherName} ${t.teacherCode} ${t.departmentName || ""} ${t.campusName || ""}`
        )
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [teachers, selectedDeptId, teacherSearch])

  const selectedPrimaryTeacher = useMemo(
    () => teachers.find((t) => t.id === teacherEntries[0]?.teacherId) || null,
    [teachers, teacherEntries]
  )

  if (!open) return null

  const isEdit = Boolean(editingRecord)

  const handleDomainChange = (nextDomain: DomainFieldType) => {
    setDomainField(nextDomain)
    if (!isEdit && (selectedGroup === "DEPT_AWARD" || selectedGroup === "SYSTEM_AWARD")) {
      setSelectedGroup(nextDomain === "SO_NGANH" ? "DEPT_AWARD" : "SYSTEM_AWARD")
    }
    if (nextDomain === "SO_NGANH") {
      if (!awardScope || awardScope === "Hệ thống" || awardScope === "Cấp hệ thống") {
        setAwardScope("Sở, ngành")
      }
    } else {
      if (!awardScope || awardScope === "Sở, ngành") {
        setAwardScope("Hệ thống")
      }
    }
  }

  const handleDeptChange = (deptId: string) => {
    setSelectedDeptId(deptId)
    if (!isEdit && !lockTeacher) {
      // Clear selected teacher if they don't belong to the newly chosen department
      setTeacherEntries((prev) =>
        prev.map((entry) => {
          if (!entry.teacherId || deptId === "ALL") return entry
          const t = teachers.find((x) => x.id === entry.teacherId)
          if (t && t.departmentId !== deptId) {
            return { ...entry, teacherId: "" }
          }
          return entry
        })
      )
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("Vui lòng nhập nội dung / danh hiệu")
      return
    }
    const validEntries = teacherEntries.filter((x) => x.teacherId)
    if (validEntries.length === 0) {
      toast.error("Vui lòng chọn ít nhất một giáo viên")
      return
    }

    const domainLabel = domainField === "SO_NGANH" ? "Sở, ngành" : "Hệ thống"
    const finalAwardScope = awardScope.trim() || domainLabel

    setSaving(true)
    try {
      if (isEdit && editingRecord) {
        const res = await fetch(`/api/admin/teacher-quality/recognitions/${editingRecord.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            issuingAuthority: issuingAuthority.trim() || null,
            awardScope: finalAwardScope,
            eventBatch: eventBatch.trim() || null,
            teacherRole: validEntries[0].teacherRole.trim() || null,
            participantCount: participantCount ? Number(participantCount) : null,
            resultSummary: resultSummary.trim() || null,
            recordedDate: recordedDate.trim() || null,
            notes: notes.trim() || null,
          }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.error || "Không thể cập nhật")
        toast.success("Đã cập nhật bản ghi")
      } else {
        const res = await fetch("/api/admin/teacher-quality/recognitions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupType: selectedGroup,
            academicYearId,
            teacherEntries: validEntries,
            title: title.trim(),
            issuingAuthority: issuingAuthority.trim() || null,
            awardScope: finalAwardScope,
            eventBatch: eventBatch.trim() || null,
            participantCount: participantCount ? Number(participantCount) : null,
            resultSummary: resultSummary.trim() || null,
            recordedDate: recordedDate.trim() || null,
            notes: notes.trim() || null,
          }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.error || "Không thể lưu bản ghi")
        toast.success("Đã lưu ghi nhận thành tích")
      }
      onSaved()
      onClose()
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khi lưu")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#003B3A] bg-[#003B3A] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Award className="h-5 w-5 text-[#5EEAD4]" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                {isEdit ? "Chỉnh sửa ghi nhận" : "Thêm mới ghi nhận"} · {GROUP_TITLES[selectedGroup]}
              </h3>
              <p className="text-[11px] text-teal-100/90 mt-0.5">
                Chọn lĩnh vực, tổ chuyên môn, giáo viên và nhập chi tiết thành tích vào hồ sơ năm học.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-teal-100 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 text-xs">
          {/* STEP 1: Lĩnh vực (Hệ thống / Sở, ngành) */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#003B3A] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#008B85]" />
                <span>1. Lĩnh vực ghi nhận</span>
                <span className="text-rose-600">*</span>
              </span>
              <span className="text-[11px] text-slate-500">
                {domainField === "SO_NGANH" ? "Cấp Sở, ngành ngoài trường" : "Nội bộ Hệ thống Sky-Line"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDomainChange("HE_THONG")}
                className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${
                  domainField === "HE_THONG"
                    ? "border-[#003B3A] bg-white ring-1 ring-[#003B3A] shadow-2xs"
                    : "border-[#E2E8F0] bg-white/60 hover:bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    domainField === "HE_THONG"
                      ? "bg-[#003B3A] text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-[#003B3A]">Hệ thống</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Vinh danh cấp Cơ sở / Hệ thống Sky-Line, cải tiến, AI & chuyên môn
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleDomainChange("SO_NGANH")}
                className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${
                  domainField === "SO_NGANH"
                    ? "border-[#003B3A] bg-white ring-1 ring-[#003B3A] shadow-2xs"
                    : "border-[#E2E8F0] bg-white/60 hover:bg-white hover:border-slate-300"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    domainField === "SO_NGANH"
                      ? "bg-[#003B3A] text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-[#003B3A]">Sở, ngành</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Khen thưởng, danh hiệu, hội thi, sáng kiến cấp Quận / TP / Sở / Bộ
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* STEP 2: Tổ chuyên môn & Giáo viên ghi nhận */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#003B3A] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#008B85]" />
                <span>2. Tổ chuyên môn & Giáo viên ghi nhận</span>
                <span className="text-rose-600">*</span>
              </span>
              {!isEdit && selectedGroup === "STUDENT_COMPETITION" && !lockTeacher && (
                <button
                  type="button"
                  onClick={() =>
                    setTeacherEntries((prev) => [
                      ...prev,
                      { teacherId: "", teacherRole: "GV đồng hướng dẫn" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] px-2.5 py-1 text-[11px] font-semibold text-[#00736E] hover:bg-[#CCFBF1]/60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm GV cùng phụ trách
                </button>
              )}
            </div>

            {/* Department + Quick Teacher Search */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tổ chuyên môn
                </label>
                <select
                  value={selectedDeptId}
                  disabled={isEdit || lockTeacher}
                  onChange={(e) => handleDeptChange(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs text-slate-800 disabled:bg-slate-100 focus:border-[#00A19A] focus:outline-none"
                >
                  <option value="ALL">Tất cả tổ chuyên môn ({teachers.length} GV)</option>
                  {departmentOptions.map((d) => {
                    const cnt = teachers.filter((t) => t.departmentId === d.id).length
                    return (
                      <option key={d.id} value={d.id}>
                        {d.name} ({cnt} GV)
                      </option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tìm nhanh giáo viên
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    disabled={isEdit || lockTeacher}
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    placeholder="Nhập tên hoặc mã GV để lọc..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#CBD5E1] bg-white text-xs text-slate-800 disabled:bg-slate-100 focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Teacher Selector Rows */}
            <div className="space-y-2">
              {teacherEntries.map((entry, idx) => (
                <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <select
                    value={entry.teacherId}
                    disabled={isEdit || lockTeacher}
                    onChange={(e) =>
                      setTeacherEntries((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, teacherId: e.target.value } : x))
                      )
                    }
                    className="flex-1 min-w-[220px] h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs text-slate-800 disabled:bg-slate-100 focus:border-[#00A19A] focus:outline-none"
                  >
                    <option value="">
                      -- Chọn giáo viên ({filteredTeachers.length} kết quả) --
                    </option>
                    {/* Keep currently selected teacher visible even if filter changes */}
                    {entry.teacherId &&
                      !filteredTeachers.some((t) => t.id === entry.teacherId) &&
                      (() => {
                        const cur = teachers.find((t) => t.id === entry.teacherId)
                        return cur ? (
                          <option key={cur.id} value={cur.id}>
                            {cur.teacherName} ({cur.teacherCode})
                            {cur.campusName ? ` · ${cur.campusName}` : ""}
                          </option>
                        ) : null
                      })()}
                    {filteredTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.teacherName} ({t.teacherCode})
                        {t.campusName ? ` · ${t.campusName}` : ""}
                        {t.departmentName ? ` · ${t.departmentName}` : ""}
                      </option>
                    ))}
                  </select>

                  {selectedGroup === "STUDENT_COMPETITION" && (
                    <input
                      type="text"
                      value={entry.teacherRole}
                      onChange={(e) =>
                        setTeacherEntries((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, teacherRole: e.target.value } : x))
                        )
                      }
                      placeholder="Vai trò (VD: GV bồi dưỡng chính)"
                      className="w-full sm:w-44 h-9 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                    />
                  )}

                  {teacherEntries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTeacherEntries((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                      aria-label="Xóa dòng giáo viên"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}

              {selectedPrimaryTeacher && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-[#CCFBF1] px-3 py-2 text-[11px] text-[#003B3A]">
                  <UserCheck className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
                  <span className="font-semibold">{selectedPrimaryTeacher.teacherName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="tabular-nums text-slate-600">{selectedPrimaryTeacher.teacherCode}</span>
                  {selectedPrimaryTeacher.campusName && (
                    <>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700">{selectedPrimaryTeacher.campusName}</span>
                    </>
                  )}
                  {selectedPrimaryTeacher.departmentName && (
                    <>
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-[#00736E]">
                        {selectedPrimaryTeacher.departmentName}
                      </span>
                    </>
                  )}
                </div>
              )}

              {selectedGroup === "STUDENT_COMPETITION" && teacherEntries.length > 1 && (
                <p className="text-[11px] text-[#00736E]">
                  Hồ sơ từng GV sẽ hiển thị vai trò tương ứng; báo cáo tổng hợp tự động chỉ đếm kết quả HS này một lần.
                </p>
              )}
            </div>
          </div>

          {/* STEP 3: Chi tiết nội dung ghi nhận */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 space-y-3">
            <div className="font-bold text-[#003B3A]">3. Thông tin chi tiết thành tích</div>

            {selectedGroup === "DEPT_AWARD" && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Danh hiệu hoặc hình thức khen thưởng <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Giáo viên dạy giỏi cấp Thành phố, Giấy khen Giám đốc Sở GD&ĐT..."
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cơ quan khen thưởng</label>
                    <input
                      type="text"
                      value={issuingAuthority}
                      onChange={(e) => setIssuingAuthority(e.target.value)}
                      placeholder="VD: Sở GD&ĐT Đà Nẵng, UBND Quận..."
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thời điểm ghi nhận</label>
                    <DateInput
                      value={recordedDate}
                      onChange={(e) => setRecordedDate(e.target.value)}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {selectedGroup === "SYSTEM_AWARD" && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Danh hiệu khen thưởng <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Giáo viên tiêu biểu tháng, Chiến sĩ thi đua cơ sở Sky-Line..."
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Đợt khen thưởng</label>
                    <input
                      type="text"
                      value={eventBatch}
                      onChange={(e) => setEventBatch(e.target.value)}
                      placeholder="VD: Đợt 20/11, Cuối HK1..."
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cấp khen thưởng</label>
                    <select
                      value={awardScope}
                      onChange={(e) => setAwardScope(e.target.value)}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    >
                      <option value="Hệ thống">Cấp Hệ thống</option>
                      <option value="Cấp cơ sở">Cấp Cơ sở</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thời điểm</label>
                    <DateInput
                      value={recordedDate}
                      onChange={(e) => setRecordedDate(e.target.value)}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {selectedGroup === "STUDENT_COMPETITION" && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tên kỳ thi <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Kỳ thi HSG cấp Thành phố, Olympic Toán SASMO, VEX Robotics..."
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cấp thi</label>
                    <input
                      type="text"
                      value={issuingAuthority}
                      onChange={(e) => setIssuingAuthority(e.target.value)}
                      placeholder="VD: Thành phố, Quốc gia, Quốc tế"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Môn / Lĩnh vực</label>
                    <input
                      type="text"
                      value={eventBatch}
                      onChange={(e) => setEventBatch(e.target.value)}
                      placeholder="VD: Toán, Tiếng Anh, STEM"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Số HS dự thi</label>
                    <input
                      type="number"
                      min={0}
                      value={participantCount}
                      onChange={(e) => setParticipantCount(e.target.value)}
                      placeholder="VD: 5"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kết quả đạt được</label>
                  <input
                    type="text"
                    value={resultSummary}
                    onChange={(e) => setResultSummary(e.target.value)}
                    placeholder="VD: 1 Giải Nhất, 2 Giải Nhì cấp Thành phố"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
              </>
            )}

            {selectedGroup === "AI_TECH" && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nội dung AI / công nghệ đã áp dụng <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Ứng dụng Gemini tạo bài tập phân hóa, thiết kế học liệu tương tác..."
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mục đích</label>
                    <input
                      type="text"
                      value={issuingAuthority}
                      onChange={(e) => setIssuingAuthority(e.target.value)}
                      placeholder="VD: Cá nhân hóa bài tập"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phạm vi áp dụng</label>
                    <input
                      type="text"
                      value={awardScope}
                      onChange={(e) => setAwardScope(e.target.value)}
                      placeholder="VD: Khối 6, Tổ Toán"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thời điểm</label>
                    <DateInput
                      value={recordedDate}
                      onChange={(e) => setRecordedDate(e.target.value)}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ghi nhận ngắn về kết quả</label>
                  <textarea
                    rows={2}
                    value={resultSummary}
                    onChange={(e) => setResultSummary(e.target.value)}
                    placeholder="VD: Giảm 30% thời gian chấm bài, học sinh tương tác tích cực hơn..."
                    className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#F8FAFC]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#003B3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005250] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEdit ? "Lưu cập nhật" : "Lưu ghi nhận"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
