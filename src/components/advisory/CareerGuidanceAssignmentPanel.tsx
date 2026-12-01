"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  UserPlus,
  Users,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Search,
  AlertCircle,
  X,
  Compass
} from "lucide-react"

interface CareerGuidanceAssignmentPanelProps {
  academicYearId?: string
  defaultClassId?: string
  onAssigned?: () => void
  onClose?: () => void
  isModal?: boolean
}

interface TeacherOption {
  id: string
  teacherCode: string
  teacherName: string
  departmentName: string
  departmentCode: string
  position: string
}

interface ClassOption {
  id: string
  className: string
  grade: string
  campusName: string
  studentCount: number
}

interface AssignmentRecord {
  id: string
  teacherId: string
  teacherName: string
  teacherCode: string
  scopeType: "CLASS" | "STUDENT"
  classId: string | null
  className: string
  studentId: string | null
  studentName: string
  studentCode: string
  onlyHolland: boolean
  note: string
  autoSyncedCount: number
  assignedByName: string
  createdAt: string
}

export default function CareerGuidanceAssignmentPanel({
  academicYearId = "",
  defaultClassId = "",
  onAssigned,
  onClose,
  isModal = false
}: CareerGuidanceAssignmentPanelProps) {
  const [loading, setLoading] = useState(true)
  const [canManage, setCanManage] = useState(false)
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([])
  const [teachers, setTeachers] = useState<TeacherOption[]>([])
  const [classes, setClasses] = useState<ClassOption[]>([])

  const [teacherSearch, setTeacherSearch] = useState("")
  const [selectedTeacherId, setSelectedTeacherId] = useState("")
  const [scopeType, setScopeType] = useState<"CLASS" | "STUDENT">("CLASS")
  const [selectedClassId, setSelectedClassId] = useState(defaultClassId)
  const [onlyHolland, setOnlyHolland] = useState(false)
  const [note, setNote] = useState("")

  // For scopeType === "STUDENT"
  const [classStudents, setClassStudents] = useState<Array<{ id: string; studentCode: string; studentName: string }>>([])
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([])

  const [submitting, setSubmitting] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ includeOptions: "1" })
      if (academicYearId) qs.set("academicYearId", academicYearId)
      const res = await fetch(`/api/advisory/career-assignments?${qs.toString()}`, {
        cache: "no-store"
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải danh sách phân công hướng nghiệp")
      }
      setCanManage(Boolean(json.canManage))
      setAssignments(Array.isArray(json.assignments) ? json.assignments : [])
      setTeachers(Array.isArray(json.teachers) ? json.teachers : [])
      setClasses(Array.isArray(json.classes) ? json.classes : [])
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Lỗi tải dữ liệu" })
    } finally {
      setLoading(false)
    }
  }, [academicYearId])

  useEffect(() => {
    if (defaultClassId) {
      setScopeType("CLASS")
      setSelectedClassId(defaultClassId)
    }
  }, [defaultClassId])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Load students when scopeType === "STUDENT" and class is chosen
  useEffect(() => {
    if (scopeType !== "STUDENT" || !selectedClassId) {
      setClassStudents([])
      setSelectedStudentIds([])
      return
    }
    let cancelled = false
    setLoadingStudents(true)
    fetch(`/api/students/search?classId=${encodeURIComponent(selectedClassId)}`, {
      cache: "no-store"
    })
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        if (!cancelled && Array.isArray(data)) {
          setClassStudents(
            data.map((s: any) => ({
              id: s.id,
              studentCode: s.studentCode || "",
              studentName: s.studentName || ""
            }))
          )
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingStudents(false)
      })
    return () => {
      cancelled = true
    }
  }, [scopeType, selectedClassId])

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase()
    if (!q) return teachers
    return teachers.filter(
      t =>
        t.teacherName.toLowerCase().includes(q) ||
        t.teacherCode.toLowerCase().includes(q) ||
        t.departmentName.toLowerCase().includes(q)
    )
  }, [teachers, teacherSearch])

  const toggleStudent = (sid: string) => {
    setSelectedStudentIds(prev =>
      prev.includes(sid) ? prev.filter(id => id !== sid) : [...prev, sid]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTeacherId) {
      setFeedback({ type: "error", text: "Vui lòng chọn Giáo viên phụ trách hướng nghiệp." })
      return
    }
    if (scopeType === "CLASS" && !selectedClassId) {
      setFeedback({ type: "error", text: "Vui lòng chọn Lớp học cần phân công." })
      return
    }
    if (scopeType === "STUDENT" && selectedStudentIds.length === 0) {
      setFeedback({ type: "error", text: "Vui lòng chọn ít nhất 01 học sinh." })
      return
    }

    setSubmitting(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/advisory/career-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId,
          teacherId: selectedTeacherId,
          scopeType,
          classId: selectedClassId || null,
          studentIds: scopeType === "STUDENT" ? selectedStudentIds : [],
          onlyHolland: scopeType === "CLASS" ? onlyHolland : false,
          note: note.trim()
        })
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu phân công")
      }
      setFeedback({
        type: "success",
        text: json.message || "Phân công và tự động gán học sinh thành công!"
      })
      setNote("")
      setSelectedStudentIds([])
      await loadData()
      onAssigned?.()
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Lỗi khi lưu phân công" })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    setRemovingId(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/advisory/career-assignments?id=${encodeURIComponent(id)}`, {
        method: "DELETE"
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể gỡ phân công")
      }
      setFeedback({ type: "success", text: json.message || "Đã gỡ phân công." })
      await loadData()
      onAssigned?.()
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Lỗi gỡ phân công" })
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 bg-[#003B3A] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
            <Compass className="w-4 h-4 text-[#5EEAD4]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              Phân công Giáo viên phụ trách Hướng nghiệp chuyên sâu
            </h3>
            <p className="text-[11px] text-teal-100 mt-0.5">
              Giáo viên được phân công sẽ tự động được gán toàn bộ học sinh thuộc phạm vi vào tab &quot;5. Hướng nghiệp chuyên sâu&quot;.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
              feedback.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Assignment Form */}
        {canManage && (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#003B3A]">
              <UserPlus className="w-4 h-4 text-[#008B85]" />
              <span>Tạo phân công mới & Tự động gán Học sinh</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Teacher selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  1. Chọn Giáo viên phụ trách (chỉ GV thuộc Tổ Tâm lý)
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={teacherSearch}
                    onChange={e => setTeacherSearch(e.target.value)}
                    placeholder="Lọc nhanh tên GV, mã GV, tổ bộ môn..."
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
                  />
                </div>
                <select
                  required
                  value={selectedTeacherId}
                  onChange={e => setSelectedTeacherId(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008B85]"
                >
                  <option value="">-- Chọn giáo viên ({filteredTeachers.length}) --</option>
                  {filteredTeachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.teacherName} ({t.teacherCode})
                      {t.departmentName ? ` — ${t.departmentName}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Scope & Class selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  2. Phạm vi gán Học sinh
                </label>
                <div className="inline-flex rounded-xl bg-white border border-[#CBD5E1] p-0.5">
                  <button
                    type="button"
                    onClick={() => setScopeType("CLASS")}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      scopeType === "CLASS"
                        ? "bg-[#003B3A] text-white"
                        : "text-slate-600 hover:text-[#003B3A]"
                    }`}
                  >
                    Theo cả Lớp
                  </button>
                  <button
                    type="button"
                    onClick={() => setScopeType("STUDENT")}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      scopeType === "STUDENT"
                        ? "bg-[#003B3A] text-white"
                        : "text-slate-600 hover:text-[#003B3A]"
                    }`}
                  >
                    Chọn Học sinh cụ thể
                  </button>
                </div>

                <select
                  required
                  value={selectedClassId}
                  onChange={e => setSelectedClassId(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008B85]"
                >
                  <option value="">-- Chọn lớp học ({classes.length}) --</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      Lớp {c.className} ({c.studentCount} HS)
                      {c.campusName ? ` • ${c.campusName}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {scopeType === "CLASS" && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyHolland}
                  onChange={e => setOnlyHolland(e.target.checked)}
                  className="rounded border-slate-300 text-[#008B85] focus:ring-[#008B85]"
                />
                <span>
                  Chỉ tự động gán các học sinh <strong>đã hoàn thành khảo sát Holland</strong> trong lớp (bỏ tick để gán toàn bộ sĩ số lớp)
                </span>
              </label>
            )}

            {scopeType === "STUDENT" && selectedClassId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Chọn học sinh ({selectedStudentIds.length}/{classStudents.length} đã chọn)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds(classStudents.map(s => s.id))}
                      className="text-[#00736E] hover:underline font-semibold cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedStudentIds([])}
                      className="text-slate-500 hover:underline font-semibold cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>
                {loadingStudents ? (
                  <div className="text-xs text-slate-500 py-2">Đang tải danh sách học sinh...</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-2 rounded-xl bg-white border border-[#E2E8F0]">
                    {classStudents.map(st => {
                      const checked = selectedStudentIds.includes(st.id)
                      return (
                        <label
                          key={st.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer border transition-colors ${
                            checked
                              ? "bg-[#F0FDFA] border-[#008B85] text-[#003B3A] font-semibold"
                              : "bg-white border-transparent hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudent(st.id)}
                            className="rounded border-slate-300 text-[#008B85]"
                          />
                          <span className="truncate">
                            {st.studentName} ({st.studentCode})
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú phân công (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="VD: Phụ trách tư vấn hướng nghiệp khối 12 HK1..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  {submitting ? "Đang phân công..." : "Lưu phân công & Tự động gán HS"}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Active Assignments Table (Sky-Line Academic Ledger Table) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-[#003B3A]">
              <Users className="w-4 h-4 text-[#008B85]" />
              <span>Danh sách Phân công GV phụ trách Hướng nghiệp ({assignments.length})</span>
            </div>
          </div>

          {loading ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Đang tải danh sách phân công...
            </div>
          ) : assignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-slate-500">
              Chưa có phân công Giáo viên phụ trách hướng nghiệp nào trong năm học này.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                        Giáo viên phụ trách
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                        Phạm vi phân công
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4]">
                        HS tự động gán vào tab 5
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                        Ghi chú & Người giao
                      </th>
                      {canManage && (
                        <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white text-right">
                          Thao tác
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {assignments.map(row => (
                      <tr key={row.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                        <td className="py-3 px-3 align-middle">
                          <div className="font-semibold text-[#003B3A]">{row.teacherName}</div>
                          {row.teacherCode && (
                            <div className="text-[11px] text-slate-500">{row.teacherCode}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle">
                          {row.scopeType === "CLASS" ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] text-[11px] font-semibold">
                                Lớp {row.className}
                              </span>
                              {row.onlyHolland && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                                  Chỉ HS có Holland
                                </span>
                              )}
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold text-slate-800">
                                {row.studentName}
                              </span>{" "}
                              <span className="text-[11px] text-slate-500">
                                ({row.studentCode} • Lớp {row.className})
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{row.autoSyncedCount} học sinh</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 align-middle max-w-xs">
                          {row.note && <div className="text-slate-700">{row.note}</div>}
                          {row.assignedByName && (
                            <div className="text-[11px] text-slate-500">
                              Phân công bởi: {row.assignedByName}
                            </div>
                          )}
                        </td>
                        {canManage && (
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={removingId === row.id}
                              onClick={() => handleDelete(row.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Gỡ</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
