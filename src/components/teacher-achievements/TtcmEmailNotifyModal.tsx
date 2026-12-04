"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import toast from "react-hot-toast"
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Mail,
  Send,
  Users,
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
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([])
  const [previewDeptId, setPreviewDeptId] = useState<string | null>(null)

  const [deadlineDate, setDeadlineDate] = useState<string>("")
  const [customNote, setCustomNote] = useState<string>("")
  const [ccEmails, setCcEmails] = useState<string>("")
  const [extraEmailsByDept, setExtraEmailsByDept] = useState<Record<string, string>>({})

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
      if (!res.ok) throw new Error(json?.error || "Không thể tải danh sách TTCM.")

      const depts: TtcmDepartmentPreviewItem[] = json.departments || []
      setDepartments(depts)
      setLogs(json.logs || [])

      setSelectedDeptIds((prev) => {
        if (prev.length > 0) return prev.filter((id) => depts.some((d) => d.departmentId === id))
        if (defaultDepartmentId && defaultDepartmentId !== "ALL") {
          return depts.some((d) => d.departmentId === defaultDepartmentId)
            ? [defaultDepartmentId]
            : []
        }
        return depts.filter((d) => d.recipients.length > 0).map((d) => d.departmentId)
      })
      setPreviewDeptId((prev) => prev || depts[0]?.departmentId || null)
    } catch (err: any) {
      setError(err?.message || "Lỗi tải dữ liệu gửi email TTCM.")
    } finally {
      setLoading(false)
    }
  }, [open, academicYearId, campusId, defaultDepartmentId, deadlineDate, customNote])

  useEffect(() => {
    if (open) {
      setSendSummary(null)
      fetchPreview()
    }
  }, [open, fetchPreview])

  const previewDept = useMemo(
    () => departments.find((d) => d.departmentId === previewDeptId) || departments[0] || null,
    [departments, previewDeptId]
  )

  const toggleDept = (deptId: string) => {
    setSelectedDeptIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    )
  }

  const toggleSelectAll = () => {
    if (selectedDeptIds.length === departments.length) {
      setSelectedDeptIds([])
    } else {
      setSelectedDeptIds(departments.map((d) => d.departmentId))
    }
  }

  const handleSend = async () => {
    if (selectedDeptIds.length === 0) {
      toast.error("Vui lòng chọn ít nhất một Tổ chuyên môn.")
      return
    }
    setSending(true)
    setError(null)
    try {
      const res = await fetch("/api/teacher-achievements/notify-ttcm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId,
          campusId: campusId && campusId !== "ALL" ? campusId : null,
          departmentIds: selectedDeptIds,
          deadlineDate: deadlineDate || null,
          customNote: customNote.trim() || null,
          ccEmails: ccEmails.trim() || null,
          extraEmailsByDept,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Gửi email thất bại.")
      setSendSummary(json)
      if (json.sentCount > 0) {
        toast.success(`Đã gửi email thành công đến ${json.sentCount} Tổ chuyên môn.`)
      } else {
        toast.error("Chưa gửi được email nào. Vui lòng kiểm tra lại địa chỉ email TTCM.")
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
                Gửi email thông tin Thành tích GV & Yêu cầu bổ sung đến TTCM
              </h2>
              <p className="text-[11px] text-teal-100 mt-0.5">
                Năm học {academicYearName} · Tự động tổng hợp thành tích đã ghi nhận & danh sách GV chưa có bản ghi theo từng Tổ chuyên môn.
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
              <span>Đang tổng hợp dữ liệu...</span>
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
              Vui lòng chọn một <strong>Năm học cụ thể</strong> trên bộ lọc chính trước khi gửi email thông báo đến TTCM.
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
                      {sendSummary.skippedCount} bỏ qua (thiếu email)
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
                            ? `Đã gửi (${d.recipients.length})`
                            : d.error || d.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Settings Bar: Deadline, CC, Custom Note */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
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
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    CC thêm email (cách nhau bằng dấu phẩy, tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                    placeholder="VD: gdcs@skylineschool.edu.vn, ktdbcl@skylineschool.edu.vn"
                    className="w-full h-9 px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ghi chú / Yêu cầu thêm gửi TTCM (hiển thị nổi bật trong email)
                  </label>
                  <textarea
                    rows={2}
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="VD: Kính nhờ Thầy/Cô rà soát thêm các sáng kiến, giải hội thi Sở/Ngành và cập nhật trước kỳ họp tổng kết học kỳ..."
                    className="w-full p-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs resize-y"
                  />
                </div>
              </div>

              {/* 2-Column Split: Department Selection (left) + Live Email Preview (right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Department list */}
                <div className="lg:col-span-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#003B3A] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#00736E]" />
                      <span>Chọn Tổ chuyên môn ({selectedDeptIds.length}/{departments.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="text-[11px] font-semibold text-[#00736E] hover:underline"
                    >
                      {selectedDeptIds.length === departments.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
                    </button>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                    {departments.map((d) => {
                      const checked = selectedDeptIds.includes(d.departmentId)
                      const isPreview = previewDept?.departmentId === d.departmentId
                      const hasEmail =
                        d.recipients.length > 0 ||
                        Boolean((extraEmailsByDept[d.departmentId] || "").includes("@"))
                      return (
                        <div
                          key={d.departmentId}
                          className={`p-3 rounded-xl border transition-all ${
                            isPreview
                              ? "border-[#003B3A] bg-[#F0FDFA]/70 ring-1 ring-[#003B3A]/30"
                              : "border-[#E2E8F0] bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleDept(d.departmentId)}
                                className="mt-0.5 accent-[#003B3A]"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#003B3A] truncate">{d.departmentName}</div>
                                <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                                  GV có thành tích:{" "}
                                  <strong>
                                    {d.teachersWithAchievements}/{d.totalTeachersInDept}
                                  </strong>{" "}
                                  · {d.totalRecords} bản ghi
                                </div>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => setPreviewDeptId(d.departmentId)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[10.5px] font-semibold text-[#00736E] hover:border-[#00736E] shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Xem</span>
                            </button>
                          </div>

                          <div className="mt-2 pt-2 border-t border-[#E2E8F0]/70 text-[11px]">
                            {d.recipients.length > 0 ? (
                              <div className="text-slate-700">
                                <span className="text-slate-500">TTCM/TPCM:</span>{" "}
                                {d.recipients.map((r) => `${r.teacherName} (${r.email})`).join(", ")}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <div className="text-amber-700 font-medium">
                                  Chưa có email TTCM tự động — nhập email nhận bổ sung:
                                </div>
                                <input
                                  type="text"
                                  value={extraEmailsByDept[d.departmentId] || ""}
                                  onChange={(e) =>
                                    setExtraEmailsByDept((prev) => ({
                                      ...prev,
                                      [d.departmentId]: e.target.value,
                                    }))
                                  }
                                  placeholder="ttcm@skylineschool.edu.vn"
                                  className="w-full h-7 px-2 rounded-lg border border-amber-300 bg-white text-[11px]"
                                />
                              </div>
                            )}
                            {!hasEmail && checked && (
                              <div className="text-[10.5px] text-rose-600 mt-1">
                                Cần nhập email nhận nếu muốn gửi cho tổ này.
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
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
                        Chọn một Tổ chuyên môn bên trái để xem trước email.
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
                      <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100">Người nhận (TTCM)</th>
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
                          Chưa có lịch sử gửi email thông báo TTCM trong năm học này.
                        </td>
                      </tr>
                    ) : (
                      logs.map((l) => (
                        <tr key={l.id} className="hover:bg-[#F8FAFC] align-middle">
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                            {new Date(l.sentAt).toLocaleString("vi-VN")}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#003B3A]">{l.departmentName}</td>
                          <td className="py-2.5 px-3 text-slate-700 max-w-[200px] truncate" title={l.recipients.join(", ")}>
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
            Email có sẵn liên kết mở thẳng trang Quản lý thành tích GV theo đúng Tổ chuyên môn.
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
                disabled={sending || selectedDeptIds.length === 0}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Gửi email đến {selectedDeptIds.length} tổ chuyên môn</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
