"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Mail,
  Send,
  UserCheck,
  X,
} from "lucide-react"
import type {
  TtcmDepartmentPreviewItem,
  TtcmEmailLogItem,
} from "@/lib/teacher-achievements/emailService"
import { formatIsoDateVi } from "@/lib/teacher-achievements/utils"

interface TtcmEmailNotifyModalProps {
  open: boolean
  onClose: () => void
  academicYearId: string
  academicYearName: string
  campusId?: string
  defaultDepartmentId?: string
}

interface FlatHeadTeacherRow {
  key: string // `${departmentId}::${email}`
  departmentId: string
  departmentName: string
  teacherId: string
  teacherName: string
  email: string
  campusName: string
  teachersWithAchievements: number
  totalTeachersInDept: number
  totalRecords: number
}

export function TtcmEmailNotifyModal({
  open,
  onClose,
  academicYearId,
  academicYearName,
  campusId,
  defaultDepartmentId,
}: TtcmEmailNotifyModalProps) {
  const [tab, setTab] = useState<"COMPOSE" | "HISTORY">("COMPOSE")
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [departments, setDepartments] = useState<TtcmDepartmentPreviewItem[]>([])
  const [logs, setLogs] = useState<TtcmEmailLogItem[]>([])
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string>(
    defaultDepartmentId && defaultDepartmentId !== "ALL" ? defaultDepartmentId : "ALL"
  )
  const [selectedLeaderKeys, setSelectedLeaderKeys] = useState<string[]>([])
  const [previewDeptId, setPreviewDeptId] = useState<string | null>(null)

  const [deadlineDate, setDeadlineDate] = useState<string>("")
  const [customNote, setCustomNote] = useState<string>("")
  const [ccEmails, setCcEmails] = useState<string>("")

  const [sendSummary, setSendSummary] = useState<{
    sentCount: number
    failedCount: number
    skippedCount: number
    details: Array<{
      departmentId: string
      departmentName: string
      recipients: string[]
      status: string
      error?: string
    }>
  } | null>(null)

  const fetchPreview = useCallback(async () => {
    if (!open || !academicYearId || academicYearId === "ALL") return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ academicYearId })
      if (campusId && campusId !== "ALL") qs.set("campusId", campusId)
      if (deadlineDate) qs.set("deadlineDate", deadlineDate)
      if (customNote.trim()) qs.set("customNote", customNote.trim())

      const res = await fetch(`/api/teacher-achievements/notify-ttcm?${qs.toString()}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể tải danh sách Tổ trưởng chuyên môn.")

      const depts: TtcmDepartmentPreviewItem[] = json.departments || []
      setDepartments(depts)
      setLogs(json.logs || [])

      const allKeys: string[] = []
      for (const d of depts) {
        for (const r of d.recipients) {
          if (r.email) allKeys.push(`${d.departmentId}::${r.email}`)
        }
      }

      setSelectedLeaderKeys((prev) => {
        if (prev.length > 0) return prev.filter((k) => allKeys.includes(k))
        if (defaultDepartmentId && defaultDepartmentId !== "ALL") {
          const matched = allKeys.filter((k) => k.startsWith(`${defaultDepartmentId}::`))
          return matched.length > 0 ? matched : allKeys
        }
        return allKeys
      })

      setPreviewDeptId((prev) => {
        if (prev && depts.some((d) => d.departmentId === prev)) return prev
        if (defaultDepartmentId && depts.some((d) => d.departmentId === defaultDepartmentId)) {
          return defaultDepartmentId
        }
        return depts[0]?.departmentId || null
      })
    } catch (err: any) {
      setError(err?.message || "Lỗi tải dữ liệu gửi email TTCM.")
    } finally {
      setLoading(false)
    }
  }, [open, academicYearId, campusId, defaultDepartmentId, deadlineDate, customNote])

  useEffect(() => {
    if (open) {
      setSendSummary(null)
      setSelectedDepartmentFilter(
        defaultDepartmentId && defaultDepartmentId !== "ALL" ? defaultDepartmentId : "ALL"
      )
      fetchPreview()
    }
  }, [open, defaultDepartmentId, fetchPreview])

  // Flatten all Tổ trưởng (TTCM) across departments, filtered by selected Tổ chuyên môn
  const visibleLeaders = useMemo<FlatHeadTeacherRow[]>(() => {
    const out: FlatHeadTeacherRow[] = []
    for (const d of departments) {
      if (selectedDepartmentFilter !== "ALL" && d.departmentId !== selectedDepartmentFilter) {
        continue
      }
      for (const r of d.recipients) {
        if (!r.email) continue
        out.push({
          key: `${d.departmentId}::${r.email}`,
          departmentId: d.departmentId,
          departmentName: d.departmentName,
          teacherId: r.teacherId,
          teacherName: r.teacherName,
          email: r.email,
          campusName: r.campusName,
          teachersWithAchievements: d.teachersWithAchievements,
          totalTeachersInDept: d.totalTeachersInDept,
          totalRecords: d.totalRecords,
        })
      }
    }
    return out
  }, [departments, selectedDepartmentFilter])

  const selectedVisibleKeys = useMemo(
    () => selectedLeaderKeys.filter((k) => visibleLeaders.some((l) => l.key === k)),
    [selectedLeaderKeys, visibleLeaders]
  )

  const previewDept = useMemo(() => {
    if (selectedDepartmentFilter !== "ALL") {
      return departments.find((d) => d.departmentId === selectedDepartmentFilter) || null
    }
    return departments.find((d) => d.departmentId === previewDeptId) || departments[0] || null
  }, [departments, selectedDepartmentFilter, previewDeptId])

  const toggleLeader = (key: string) => {
    setSelectedLeaderKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const toggleSelectAllVisible = () => {
    const visibleKeySet = new Set(visibleLeaders.map((l) => l.key))
    const allChecked =
      visibleLeaders.length > 0 && visibleLeaders.every((l) => selectedLeaderKeys.includes(l.key))
    if (allChecked) {
      setSelectedLeaderKeys((prev) => prev.filter((k) => !visibleKeySet.has(k)))
    } else {
      setSelectedLeaderKeys((prev) => Array.from(new Set([...prev, ...visibleLeaders.map((l) => l.key)])))
    }
  }

  const handleDepartmentDropdownChange = (nextDeptId: string) => {
    setSelectedDepartmentFilter(nextDeptId)
    if (nextDeptId !== "ALL") {
      setPreviewDeptId(nextDeptId)
      const dept = departments.find((d) => d.departmentId === nextDeptId)
      if (dept) {
        const deptKeys = dept.recipients.filter((r) => r.email).map((r) => `${dept.departmentId}::${r.email}`)
        setSelectedLeaderKeys(deptKeys)
      }
    }
  }

  const handleSend = async () => {
    if (selectedVisibleKeys.length === 0) {
      toast.error("Vui lòng chọn ít nhất một Tổ trưởng để gửi email.")
      return
    }

    // Group selected leader emails by departmentId
    const selectedEmailsByDept: Record<string, string[]> = {}
    for (const key of selectedVisibleKeys) {
      const [deptId, email] = key.split("::")
      if (!deptId || !email) continue
      if (!selectedEmailsByDept[deptId]) selectedEmailsByDept[deptId] = []
      selectedEmailsByDept[deptId].push(email)
    }
    const departmentIds = Object.keys(selectedEmailsByDept)

    setSending(true)
    setError(null)
    try {
      const res = await fetch("/api/teacher-achievements/notify-ttcm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId,
          campusId: campusId && campusId !== "ALL" ? campusId : null,
          departmentIds,
          selectedEmailsByDept,
          deadlineDate: deadlineDate || null,
          customNote: customNote.trim() || null,
          ccEmails: ccEmails.trim() || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Gửi email thất bại.")
      setSendSummary(json)
      if (json.sentCount > 0) {
        toast.success(`Đã gửi email thành công đến ${selectedVisibleKeys.length} Tổ trưởng (${json.sentCount} tổ).`)
      } else {
        toast.error("Chưa gửi được email nào. Vui lòng kiểm tra lại cấu hình SMTP hoặc email nhận.")
      }
      fetchPreview()
    } catch (err: any) {
      setError(err?.message || "Lỗi khi gửi email.")
    } finally {
      setSending(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ttcm-email-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#003B3A] bg-[#003B3A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-[#5EEAD4]" />
            </div>
            <div>
              <h2 id="ttcm-email-modal-title" className="text-sm sm:text-base font-bold">
                Gửi email thông tin Thành tích GV & Yêu cầu bổ sung đến Tổ trưởng (TTCM)
              </h2>
              <p className="text-[11px] text-teal-100 mt-0.5">
                Năm học {academicYearName} · Chọn Tổ chuyên môn và danh sách Tổ trưởng cần gửi thông báo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại gửi email TTCM"
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-white border border-[#E2E8F0] text-xs">
            <button
              type="button"
              onClick={() => setTab("COMPOSE")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                tab === "COMPOSE" ? "bg-[#003B3A] text-white" : "text-slate-700 hover:text-[#003B3A]"
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Soạn & gửi thông báo</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("HISTORY")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors tabular-nums ${
                tab === "HISTORY" ? "bg-[#003B3A] text-white" : "text-slate-700 hover:text-[#003B3A]"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử đã gửi ({logs.length})</span>
            </button>
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#00736E]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Đang tải danh sách Tổ trưởng...</span>
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {academicYearId === "ALL" ? (
            <div className="p-6 text-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
              Vui lòng chọn một <strong>Năm học cụ thể</strong> trên bộ lọc chính trước khi gửi email thông báo đến Tổ trưởng.
            </div>
          ) : tab === "COMPOSE" ? (
            <>
              {/* Send Summary Result Banner */}
              {sendSummary && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      Kết quả gửi: {sendSummary.sentCount} tổ thành công · {sendSummary.failedCount} lỗi ·{" "}
                      {sendSummary.skippedCount} bỏ qua
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {sendSummary.details.map((d) => (
                      <div
                        key={d.departmentId}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200/80 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-800">{d.departmentName}</span>
                        <span
                          className={
                            d.status === "SENT"
                              ? "text-emerald-700 font-semibold"
                              : d.status === "SKIPPED"
                                ? "text-amber-700 font-semibold"
                                : "text-rose-700 font-semibold"
                          }
                        >
                          {d.status === "SENT"
                            ? `Đã gửi (${d.recipients.length} TTCM)`
                            : d.error || d.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Settings Bar: Chọn Tổ chuyên môn + Hạn + CC + Ghi chú */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <label htmlFor="ttcm-dept-select" className="block font-semibold text-[#003B3A] mb-1">
                    Chọn Tổ chuyên môn
                  </label>
                  <select
                    id="ttcm-dept-select"
                    value={selectedDepartmentFilter}
                    onChange={(e) => handleDepartmentDropdownChange(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#00736E] bg-white text-xs font-semibold text-[#003B3A] focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30"
                  >
                    <option value="ALL">
                      Tất cả Tổ chuyên môn có Tổ trưởng ({departments.length} tổ)
                    </option>
                    {departments.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        {d.departmentName} ({d.recipients.length} Tổ trưởng)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Hạn hoàn thành bổ sung (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    CC thêm email (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                    placeholder="gdcs@skylineschool.edu.vn, ..."
                    className="w-full h-9 px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ghi chú / Yêu cầu thêm gửi Tổ trưởng (hiển thị nổi bật trong email)
                  </label>
                  <textarea
                    rows={2}
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="VD: Kính nhờ Thầy/Cô rà soát thêm các sáng kiến, giải hội thi Sở/Ngành và cập nhật trước kỳ họp tổng kết..."
                    className="w-full p-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs resize-y"
                  />
                </div>
              </div>

              {/* 2-Column Split: Danh sách Tổ trưởng (left) + Live Email Preview (right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Tổ trưởng list only */}
                <div className="lg:col-span-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#003B3A] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#00736E]" />
                      <span>
                        Danh sách Tổ trưởng ({selectedVisibleKeys.length}/{visibleLeaders.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllVisible}
                      className="text-[11px] font-semibold text-[#00736E] hover:underline"
                    >
                      {visibleLeaders.length > 0 &&
                      selectedVisibleKeys.length === visibleLeaders.length
                        ? "Bỏ chọn tất cả"
                        : "Chọn tất cả"}
                    </button>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                    {visibleLeaders.length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-dashed border-[#CBD5E1] text-slate-500">
                        Không có Tổ trưởng chuyên môn có địa chỉ email trong phạm vi đang chọn.
                      </div>
                    ) : (
                      visibleLeaders.map((leader) => {
                        const checked = selectedLeaderKeys.includes(leader.key)
                        const isPreview = previewDept?.departmentId === leader.departmentId
                        return (
                          <div
                            key={leader.key}
                            className={`p-3 rounded-xl border transition-all ${
                              isPreview
                                ? "border-[#003B3A] bg-[#F0FDFA]/70 ring-1 ring-[#003B3A]/25"
                                : "border-[#E2E8F0] bg-white hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleLeader(leader.key)}
                                  className="mt-0.5 accent-[#003B3A]"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-[#003B3A] truncate">
                                    {leader.teacherName}
                                  </div>
                                  <div className="text-[11px] text-slate-600 truncate">
                                    {leader.email}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                    <span className="px-2 py-0.5 rounded-md bg-[#003B3A]/8 border border-[#003B3A]/15 text-[10.5px] font-semibold text-[#003B3A]">
                                      {leader.departmentName}
                                    </span>
                                    {leader.campusName && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[10.5px] font-medium text-[#00736E]">
                                        <Building2 className="w-2.5 h-2.5" />
                                        {leader.campusName}
                                      </span>
                                    )}
                                    <span className="text-[10.5px] text-slate-500 tabular-nums">
                                      · {leader.teachersWithAchievements}/{leader.totalTeachersInDept} GV ({leader.totalRecords} bản ghi)
                                    </span>
                                  </div>
                                </div>
                              </label>
                              <button
                                type="button"
                                onClick={() => setPreviewDeptId(leader.departmentId)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[10.5px] font-semibold text-[#00736E] hover:border-[#00736E] shrink-0"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Xem</span>
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Right: Live Email HTML Preview */}
                <div className="lg:col-span-7 flex flex-col border border-[#E2E8F0] rounded-2xl overflow-hidden bg-white">
                  <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#003B3A]">
                        Xem trước nội dung Email {previewDept ? `— ${previewDept.departmentName}` : ""}
                      </div>
                      {previewDept && (
                        <div className="text-[10.5px] text-slate-500 truncate">
                          Tiêu đề: {previewDept.subject}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex-1 max-h-[380px] overflow-y-auto bg-[#F8FAFC] p-2">
                    {previewDept ? (
                      <div
                        className="rounded-xl overflow-hidden"
                        dangerouslySetInnerHTML={{ __html: previewDept.previewHtml }}
                      />
                    ) : (
                      <div className="py-16 text-center text-slate-400">
                        Chọn một Tổ trưởng bên trái để xem trước email.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* HISTORY TAB */
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Thời gian</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Tổ chuyên môn</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Tổ trưởng nhận email</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Số liệu lúc gửi</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Hạn bổ sung</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4]">Trạng thái</th>
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Người gửi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          Chưa có lịch sử gửi email thông báo Tổ trưởng trong năm học này.
                        </td>
                      </tr>
                    ) : (
                      logs.map((l) => (
                        <tr key={l.id} className="hover:bg-[#F8FAFC] align-middle">
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                            {new Date(l.sentAt).toLocaleString("vi-VN")}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#003B3A]">{l.departmentName}</td>
                          <td
                            className="py-2.5 px-3 text-slate-700 max-w-[200px] truncate"
                            title={l.recipients.join(", ")}
                          >
                            {l.recipients.join(", ")}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {l.teachersWithAchievements}/{l.totalTeachersInDept} GV · {l.totalRecords} bản ghi
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                            {formatIsoDateVi(l.deadlineDate)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                l.status === "SENT"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {l.status === "SENT" ? "Đã gửi" : "Lỗi"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{l.sentByName}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            Chỉ hiển thị và gửi đến các Tổ trưởng chuyên môn (TTCM).
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
            >
              Đóng
            </button>
            {tab === "COMPOSE" && academicYearId !== "ALL" && (
              <button
                type="button"
                disabled={sending || selectedVisibleKeys.length === 0}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Gửi email đến {selectedVisibleKeys.length} Tổ trưởng</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
