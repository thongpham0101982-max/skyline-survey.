"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  X,
  XCircle,
} from "lucide-react"
import type {
  DepartmentQualityEmailLogRecord,
  EmailPreviewItem,
} from "@/lib/department-quality/types"

interface SendTtcmEmailModalProps {
  open: boolean
  onClose: () => void
  departments: Array<{ id: string; code: string; name: string }>
  defaultDepartmentId: string
  generalFilters: {
    academicYearId: string
    campusId: string
    level: string
    subjectId: string
    grade: string
    evaluationPeriod: string
  }
}

export function SendTtcmEmailModal({
  open,
  onClose,
  departments,
  defaultDepartmentId,
  generalFilters,
}: SendTtcmEmailModalProps) {
  const [activeTab, setActiveTab] = useState<"compose" | "history">("compose")
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([])
  const [previews, setPreviews] = useState<EmailPreviewItem[]>([])
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendResults, setSendResults] = useState<Array<{
    logId: string
    departmentId: string
    departmentName: string
    recipientName: string | null
    recipientEmail: string | null
    status: "SENT" | "FAILED" | "SKIPPED" | "MISSING_RECIPIENT"
    deduplicated?: boolean
    errorMessage?: string | null
  }> | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [clientRequestId, setClientRequestId] = useState<string>("")

  const [historyLogs, setHistoryLogs] = useState<DepartmentQualityEmailLogRecord[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null)

  // Manual extra emails per department + draft input text per department
  const [extraEmailsByDept, setExtraEmailsByDept] = useState<Record<string, string[]>>({})
  const [emailInputByDept, setEmailInputByDept] = useState<Record<string, string>>({})
  const [emailInputErrorByDept, setEmailInputErrorByDept] = useState<Record<string, string>>({})

  const newRequestId = () =>
    `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`

  const addExtraEmailsForDept = (deptId: string, rawText?: string) => {
    const input = (rawText !== undefined ? rawText : emailInputByDept[deptId] || "").trim()
    if (!input) return
    const parts = input.split(/[,;\s\r\n]+/).map((s) => s.trim()).filter(Boolean)
    const valid: string[] = []
    const invalid: string[] = []
    for (const p of parts) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p)) {
        valid.push(p)
      } else {
        invalid.push(p)
      }
    }
    if (valid.length > 0) {
      setExtraEmailsByDept((prev) => {
        const existing = prev[deptId] || []
        const seen = new Set(existing.map((e) => e.toLowerCase()))
        const next = [...existing]
        for (const v of valid) {
          if (!seen.has(v.toLowerCase())) {
            seen.add(v.toLowerCase())
            next.push(v)
          }
        }
        return { ...prev, [deptId]: next }
      })
      setClientRequestId(newRequestId())
    }
    if (invalid.length > 0) {
      setEmailInputErrorByDept((prev) => ({
        ...prev,
        [deptId]: `Địa chỉ email chưa hợp lệ: ${invalid.join(", ")}`,
      }))
      setEmailInputByDept((prev) => ({ ...prev, [deptId]: invalid.join(", ") }))
    } else {
      setEmailInputErrorByDept((prev) => ({ ...prev, [deptId]: "" }))
      setEmailInputByDept((prev) => ({ ...prev, [deptId]: "" }))
    }
  }

  const removeExtraEmailForDept = (deptId: string, emailToRemove: string) => {
    setExtraEmailsByDept((prev) => ({
      ...prev,
      [deptId]: (prev[deptId] || []).filter(
        (e) => e.toLowerCase() !== emailToRemove.toLowerCase()
      ),
    }))
    setClientRequestId(newRequestId())
  }

  useEffect(() => {
    if (!open) return
    setActiveTab("compose")
    setSendResults(null)
    setErrorMsg(null)
    setExtraEmailsByDept({})
    setEmailInputByDept({})
    setEmailInputErrorByDept({})
    setClientRequestId(newRequestId())
    if (defaultDepartmentId && defaultDepartmentId !== "ALL") {
      setSelectedDeptIds([defaultDepartmentId])
    } else if (departments.length > 0) {
      setSelectedDeptIds([departments[0].id])
    } else {
      setSelectedDeptIds([])
    }
  }, [open, defaultDepartmentId, departments])

  const loadPreviews = useCallback(
    async (deptIds: string[]) => {
      if (deptIds.length === 0) {
        setPreviews([])
        return
      }
      setLoadingPreview(true)
      setErrorMsg(null)
      setSendResults(null)
      setClientRequestId(newRequestId())
      try {
        const res = await fetch("/api/admin/department-quality/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "preview",
            departmentIds: deptIds,
            generalFilters,
          }),
        })
        const json = await res.json()
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Không thể tải bản xem trước email.")
        }
        setPreviews(json.previews || [])
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : "Lỗi khi tải bản xem trước email.")
        setPreviews([])
      } finally {
        setLoadingPreview(false)
      }
    },
    [generalFilters]
  )

  useEffect(() => {
    if (open && activeTab === "compose" && selectedDeptIds.length > 0) {
      loadPreviews(selectedDeptIds)
    }
  }, [open, activeTab, selectedDeptIds, loadPreviews])

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const qs = new URLSearchParams()
      if (generalFilters.academicYearId) qs.set("academicYearId", generalFilters.academicYearId)
      const res = await fetch(`/api/admin/department-quality/email?${qs.toString()}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setHistoryLogs(json.logs || [])
      }
    } finally {
      setLoadingHistory(false)
    }
  }, [generalFilters.academicYearId])

  useEffect(() => {
    if (open && activeTab === "history") {
      loadHistory()
    }
  }, [open, activeTab, loadHistory])

  const toggleDept = (deptId: string) => {
    setSelectedDeptIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    )
  }

  const handleConfirmSend = async () => {
    if (sending || selectedDeptIds.length === 0) return

    // Flush any pending typed email in input boxes before sending
    const mergedExtras: Record<string, string[]> = { ...extraEmailsByDept }
    for (const deptId of selectedDeptIds) {
      const draft = (emailInputByDept[deptId] || "").trim()
      if (draft) {
        const parts = draft.split(/[,;\s\r\n]+/).map((s) => s.trim()).filter(Boolean)
        const valid = parts.filter((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p))
        if (valid.length > 0) {
          const existing = mergedExtras[deptId] || []
          const seen = new Set(existing.map((e) => e.toLowerCase()))
          const next = [...existing]
          for (const v of valid) {
            if (!seen.has(v.toLowerCase())) {
              seen.add(v.toLowerCase())
              next.push(v)
            }
          }
          mergedExtras[deptId] = next
        }
      }
    }
    setExtraEmailsByDept(mergedExtras)

    setSending(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/admin/department-quality/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          departmentIds: selectedDeptIds,
          generalFilters,
          clientRequestId,
          extraEmailsByDepartment: mergedExtras,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gửi báo cáo thất bại.")
      }
      setSendResults(json.results || [])
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi khi gửi báo cáo.")
    } finally {
      setSending(false)
    }
  }

  const handleRetryLog = async (logId: string) => {
    if (retryingLogId) return
    setRetryingLogId(logId)
    try {
      const res = await fetch("/api/admin/department-quality/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retry",
          logId,
          clientRequestId: newRequestId(),
        }),
      })
      await res.json()
      await loadHistory()
    } finally {
      setRetryingLogId(null)
    }
  }

  if (!open) return null

  const totalValidRecipients = previews.reduce((acc, p) => {
    const seen = new Set(p.recipients.map((r) => (r.email || "").toLowerCase()).filter(Boolean))
    for (const extra of extraEmailsByDept[p.departmentId] || []) {
      seen.add(extra.toLowerCase())
    }
    return acc + seen.size
  }, 0)
  const totalMissingRecipients = previews.reduce((acc, p) => {
    const hasAuto = p.recipients.length > 0
    const hasManual = (extraEmailsByDept[p.departmentId] || []).length > 0
    return acc + (!hasAuto && !hasManual ? p.missingRecipients.length : 0)
  }, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#003B3A] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#5EEAD4]" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Gửi báo cáo chất lượng kiểm tra cho TTCM
              </h3>
              <p className="text-xs text-teal-100 mt-0.5">
                Phạm vi gửi mặc định là Toàn tổ theo bộ lọc chung hiện tại (không bị giới hạn bởi bộ lọc GV/Lớp).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="bg-white border-b border-[#E2E8F0] px-6 flex items-center gap-6 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("compose")}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === "compose"
                ? "border-[#003B3A] text-[#003B3A] font-semibold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            Xem trước & Xác nhận gửi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === "history"
                ? "border-[#003B3A] text-[#003B3A] font-semibold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Lịch sử gửi email
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === "compose" ? (
            <>
              {/* Multi-department picker */}
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#003B3A]">
                    Chọn Tổ chuyên môn nhận báo cáo ({selectedDeptIds.length} tổ)
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedDeptIds(departments.map((d) => d.id))}
                      className="text-[#00736E] hover:underline"
                    >
                      Chọn tất cả
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDeptIds(
                          defaultDepartmentId && defaultDepartmentId !== "ALL"
                            ? [defaultDepartmentId]
                            : []
                        )
                      }
                      className="text-slate-500 hover:underline"
                    >
                      Chỉ tổ đang xem
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {departments.map((d) => {
                    const checked = selectedDeptIds.includes(d.id)
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleDept(d.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                          checked
                            ? "bg-[#003B3A] text-white border-[#003B3A]"
                            : "bg-white text-slate-700 border-[#E2E8F0] hover:bg-slate-50"
                        }`}
                      >
                        {d.name}
                      </button>
                    )
                  })}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-[#E11D48] flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {sendResults && (
                <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 space-y-2">
                  <div className="text-xs font-semibold text-[#003B3A]">
                    Kết quả gửi báo cáo ({sendResults.length} lượt xử lý)
                  </div>
                  <div className="divide-y divide-[#F1F5F9] text-xs">
                    {sendResults.map((r, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <span className="font-medium text-slate-900">{r.departmentName}</span>
                          {" · "}
                          <span className="text-slate-600">
                            {r.recipientName || "Chưa có TTCM"}
                            {r.recipientEmail ? ` (${r.recipientEmail})` : ""}
                          </span>
                          {r.errorMessage && (
                            <div className="text-[11px] text-[#E11D48] mt-0.5">{r.errorMessage}</div>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${
                            r.status === "SENT"
                              ? "bg-emerald-50 text-[#059669]"
                              : r.status === "FAILED"
                                ? "bg-rose-50 text-[#E11D48]"
                                : "bg-amber-50 text-[#D97706]"
                          }`}
                        >
                          {r.status === "SENT"
                            ? r.deduplicated
                              ? "Đã gửi (chống trùng)"
                              : "Đã gửi"
                            : r.status === "FAILED"
                              ? "Gửi lỗi"
                              : r.status === "MISSING_RECIPIENT"
                                ? "Thiếu TTCM / Email"
                                : "Bỏ qua"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {loadingPreview ? (
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                  Đang dựng bản xem trước báo cáo cho TTCM...
                </div>
              ) : previews.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                  Chọn ít nhất một Tổ chuyên môn để xem trước nội dung email.
                </div>
              ) : (
                <div className="space-y-4">
                  {previews.map((p) => (
                    <div
                      key={p.departmentId}
                      className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden"
                    >
                      <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#003B3A]">
                            Tiêu đề: {p.subjectLine}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Năm học {p.academicYearName} · Kỳ {p.evaluationPeriodLabel} · {p.scopeSummary}
                          </div>
                        </div>
                        <a
                          href={p.reportLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#00736E] hover:underline"
                        >
                          Mở báo cáo trên SSM
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      <div className="p-4 space-y-3">
                        {/* Recipients */}
                        <div className="space-y-2 text-xs">
                          <div className="font-medium text-slate-700">Người nhận (TTCM / Quản lý tổ):</div>
                          {(p.recipients.length > 0 || (extraEmailsByDept[p.departmentId] || []).length > 0) && (
                            <div className="flex flex-wrap gap-2">
                              {p.recipients.map((r) => (
                                <span
                                  key={`${r.teacherId}_${r.email}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#003B3A]"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                                  <span className="font-medium">
                                    {r.teacherName}
                                    {r.position ? ` (${r.position})` : ""}
                                  </span>
                                  <span className="text-slate-500">({r.email})</span>
                                </span>
                              ))}
                              {(extraEmailsByDept[p.departmentId] || []).map((extraEmail) => (
                                <span
                                  key={`extra_${extraEmail}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[#003B3A]"
                                >
                                  <Mail className="w-3 h-3 text-[#00A19A]" />
                                  <span className="font-medium">{extraEmail}</span>
                                  <button
                                    type="button"
                                    onClick={() => removeExtraEmailForDept(p.departmentId, extraEmail)}
                                    className="text-slate-400 hover:text-[#E11D48] ml-0.5"
                                    aria-label={`Xóa ${extraEmail}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                          {p.recipients.length === 0 &&
                            (extraEmailsByDept[p.departmentId] || []).length === 0 &&
                            p.missingRecipients.map((m, i) => (
                              <div
                                key={i}
                                className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[#D97706]"
                              >
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{m.missingReason}</span>
                              </div>
                            ))}

                          {/* Add extra recipient email input */}
                          <div className="pt-1">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={emailInputByDept[p.departmentId] || ""}
                                onChange={(e) => {
                                  setEmailInputByDept((prev) => ({
                                    ...prev,
                                    [p.departmentId]: e.target.value,
                                  }))
                                  if (emailInputErrorByDept[p.departmentId]) {
                                    setEmailInputErrorByDept((prev) => ({
                                      ...prev,
                                      [p.departmentId]: "",
                                    }))
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault()
                                    addExtraEmailsForDept(p.departmentId)
                                  }
                                }}
                                placeholder="Nhập thêm email nhận báo cáo (VD: abc@skylineschool.edu.vn, cách nhau bởi dấu phẩy)..."
                                className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => addExtraEmailsForDept(p.departmentId)}
                                className="px-3 py-1.5 rounded-xl border border-[#00A19A] bg-[#F0FDFA] text-[#00736E] hover:bg-[#CCFBF1]/60 font-medium text-xs whitespace-nowrap transition-colors"
                              >
                                + Thêm email
                              </button>
                            </div>
                            {emailInputErrorByDept[p.departmentId] && (
                              <div className="text-[11px] text-[#E11D48] mt-1">
                                {emailInputErrorByDept[p.departmentId]}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Subject-Grade summary table */}
                        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                          <table className="w-full border-collapse">
                            <thead>
                              <tr className="bg-[#003B3A] border-b border-[#003B3A] text-[11px] font-semibold">
                                <th className="py-2 px-3 text-left text-white whitespace-nowrap">
                                  Môn – Khối
                                </th>
                                <th className="py-2 px-3 text-right text-teal-100 whitespace-nowrap">
                                  HS có điểm
                                </th>
                                <th className="py-2 px-3 text-right text-teal-100 whitespace-nowrap">
                                  % dưới 5
                                </th>
                                <th className="py-2 px-3 text-right text-teal-100 whitespace-nowrap">
                                  % từ 7 trở lên
                                </th>
                                <th className="py-2 px-3 text-right text-[#5EEAD4] whitespace-nowrap">
                                  % HS tiến bộ so với KSĐN
                                </th>
                                <th className="py-2 px-3 text-right text-teal-100 whitespace-nowrap">
                                  ĐLC KSĐN
                                </th>
                                <th className="py-2 px-3 text-right text-teal-100 whitespace-nowrap">
                                  ĐLC KT định kỳ
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                              {p.groups.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="py-4 text-center text-slate-500">
                                    Chưa có điểm kiểm tra hợp lệ trong phạm vi này.
                                  </td>
                                </tr>
                              ) : (
                                p.groups.map((g) => (
                                  <tr key={g.groupKey} className="hover:bg-[#F8FAFC]">
                                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                                      {g.subjectName} – {g.gradeLabel}
                                    </td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      {g.validCount} HS
                                    </td>
                                    <td className="py-2 px-3 text-right text-[#E11D48] whitespace-nowrap">
                                      {g.belowFiveDisplay}
                                    </td>
                                    <td className="py-2 px-3 text-right text-[#059669] whitespace-nowrap">
                                      {g.sevenOrAboveDisplay}
                                    </td>
                                    <td className="py-2 px-3 text-right font-semibold text-[#00736E] whitespace-nowrap">
                                      {g.improvedDisplay}
                                    </td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      {g.stdDevBaselineDisplay}
                                      {g.pairedCount > 0 && (
                                        <span className="text-[11px] text-slate-400 ml-1">
                                          ({g.pairedCount} cặp)
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      {g.stdDevCurrentDisplay}
                                      {g.pairedCount > 0 && (
                                        <span className="text-[11px] text-slate-400 ml-1">
                                          ({g.pairedCount} cặp)
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        {/* Detailed Distribution Chart + Teacher Table Preview per Môn - Khối */}
                        {p.groups.map((g) => {
                          const maxPct = Math.max(...(g.buckets || []).map((b) => b.percent ?? 0), 10)
                          return (
                            <div
                              key={`detail_${g.groupKey}`}
                              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-3.5 space-y-3"
                            >
                              <div className="border-l-4 border-[#003B3A] pl-2.5">
                                <div className="text-xs font-semibold text-[#003B3A]">
                                  Phổ điểm kiểm tra định kỳ · {g.subjectName} – {g.gradeLabel}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Điểm phổ biến nhất: <strong>{g.modeDisplay}</strong> · Trung vị:{" "}
                                  <strong>{g.medianDisplay}</strong> · Điểm 10:{" "}
                                  <strong>
                                    {g.scoreTenCount}/{g.validCount} HS
                                  </strong>
                                </div>
                              </div>

                              {/* Mini 8-bucket bar chart preview */}
                              {g.buckets && g.buckets.length > 0 && (
                                <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                                  <div className="grid grid-cols-8 gap-1.5 items-end h-[110px] pt-4 tabular-nums">
                                    {g.buckets.map((b) => {
                                      const pct = b.percent ?? 0
                                      const h = pct > 0 ? Math.max(8, Math.round((pct / maxPct) * 76)) : 2
                                      const barColor = b.isBelowFive
                                        ? "bg-[#E11D48]"
                                        : b.id === "EXACT_10"
                                          ? "bg-[#059669]"
                                          : b.isSevenOrAbove
                                            ? "bg-[#00A19A]"
                                            : "bg-[#003B3A]"
                                      return (
                                        <div key={b.id} className="flex flex-col items-center justify-end">
                                          <span className="text-[10px] font-semibold text-slate-800 mb-1">
                                            {b.percentDisplay}
                                          </span>
                                          <div
                                            className={`w-6 rounded-t-sm ${pct > 0 ? barColor : "bg-slate-200"}`}
                                            style={{ height: `${h}px` }}
                                          />
                                        </div>
                                      )
                                    })}
                                  </div>
                                  <div className="grid grid-cols-8 gap-1.5 border-t border-slate-200 pt-1.5 mt-1 text-center tabular-nums">
                                    {g.buckets.map((b) => (
                                      <div key={`lbl_${b.id}`}>
                                        <div className="text-[10px] font-semibold text-slate-700">
                                          {b.shortLabel}
                                        </div>
                                        <div className="text-[9px] text-slate-500">
                                          {b.count}/{b.denominator}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Detailed Teacher Table Preview */}
                              <div className="text-[11px] font-semibold text-[#003B3A]">
                                Bảng chất lượng theo giáo viên chi tiết ({g.teacherRows?.length || 0} GV)
                              </div>
                              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                                <table className="w-full border-collapse">
                                  <thead>
                                    <tr className="bg-[#003B3A] text-[10px] font-semibold">
                                      <th className="py-2 px-2.5 text-left text-white whitespace-nowrap">Giáo viên</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">Lớp</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">HS</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">Trung vị</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">&lt; 5</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">≥ 7</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">Điểm 10</th>
                                      <th className="py-2 px-2 text-right text-[#5EEAD4] whitespace-nowrap">Tiến bộ</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">ĐLC KSĐN</th>
                                      <th className="py-2 px-2 text-right text-teal-100 whitespace-nowrap">ĐLC định kỳ</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#E2E8F0] text-[11px] tabular-nums">
                                    <tr className="bg-[#F0FDFA] font-semibold text-[#003B3A]">
                                      <td className="py-1.5 px-2.5 whitespace-nowrap">Toàn tổ</td>
                                      <td className="py-1.5 px-2 text-right">{g.classCount}</td>
                                      <td className="py-1.5 px-2 text-right">{g.validCount}</td>
                                      <td className="py-1.5 px-2 text-right">{g.medianDisplay}</td>
                                      <td className="py-1.5 px-2 text-right text-[#E11D48]">{g.belowFiveDisplay}</td>
                                      <td className="py-1.5 px-2 text-right text-[#059669]">{g.sevenOrAboveDisplay}</td>
                                      <td className="py-1.5 px-2 text-right">{g.scoreTenCount}</td>
                                      <td className="py-1.5 px-2 text-right text-[#00736E]">{g.improvedDisplay}</td>
                                      <td className="py-1.5 px-2 text-right">{g.stdDevBaselineDisplay}</td>
                                      <td className="py-1.5 px-2 text-right">{g.stdDevCurrentDisplay}</td>
                                    </tr>
                                    {(g.teacherRows || []).map((t) => (
                                      <tr key={t.teacherId} className="hover:bg-[#F8FAFC]">
                                        <td className="py-1.5 px-2.5 font-medium text-slate-900 whitespace-nowrap">
                                          {t.teacherName}
                                        </td>
                                        <td className="py-1.5 px-2 text-right">{t.classCount}</td>
                                        <td className="py-1.5 px-2 text-right">{t.validCount}</td>
                                        <td className="py-1.5 px-2 text-right">{t.medianDisplay}</td>
                                        <td className="py-1.5 px-2 text-right text-[#E11D48]">{t.belowFiveDisplay}</td>
                                        <td className="py-1.5 px-2 text-right text-[#059669]">{t.sevenOrAboveDisplay}</td>
                                        <td className="py-1.5 px-2 text-right">{t.scoreTenCount}</td>
                                        <td className="py-1.5 px-2 text-right text-[#00736E] font-medium">{t.improvedDisplay}</td>
                                        <td className="py-1.5 px-2 text-right">{t.stdDevBaselineDisplay}</td>
                                        <td className="py-1.5 px-2 text-right">{t.stdDevCurrentDisplay}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )
                        })}

                        <div className="text-[11px] text-slate-500">
                          Ký tên: <strong>Ban Khảo thí & Đảm bảo chất lượng</strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* History tab */
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
                <div className="text-xs font-semibold text-[#003B3A]">
                  Lịch sử gửi báo cáo cho TTCM
                </div>
                <button
                  type="button"
                  onClick={loadHistory}
                  className="inline-flex items-center gap-1.5 text-xs text-[#00736E] hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Làm mới
                </button>
              </div>
              {loadingHistory ? (
                <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                  Đang tải lịch sử gửi...
                </div>
              ) : historyLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Chưa có lượt gửi báo cáo nào được ghi nhận.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-[#003B3A] border-b border-[#003B3A] text-[11px] font-semibold">
                        <th className="py-2.5 px-3 text-left text-white whitespace-nowrap">
                          Thời điểm
                        </th>
                        <th className="py-2.5 px-3 text-left text-teal-100 whitespace-nowrap">
                          Người gửi
                        </th>
                        <th className="py-2.5 px-3 text-left text-white whitespace-nowrap">
                          Người nhận (TTCM)
                        </th>
                        <th className="py-2.5 px-3 text-left text-teal-100 whitespace-nowrap">
                          Phạm vi
                        </th>
                        <th className="py-2.5 px-3 text-center text-[#5EEAD4] whitespace-nowrap">
                          Trạng thái
                        </th>
                        <th className="py-2.5 px-3 text-right text-white whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {historyLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#F8FAFC] align-middle">
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {new Date(log.sentAt).toLocaleString("vi-VN")}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {log.senderName || log.senderEmail || "—"}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-medium text-slate-900">
                              {log.recipientName || "Chưa có TTCM"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {log.recipientEmail || "Thiếu email"}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div className="font-medium">{log.departmentName}</div>
                            <div className="text-[11px] text-slate-500">
                              {log.evaluationPeriod} · {log.scopeSummary || log.campusName}
                            </div>
                            {log.errorMessage && (
                              <div className="text-[11px] text-[#E11D48] mt-0.5">
                                {log.errorMessage}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                log.status === "SENT"
                                  ? "bg-emerald-50 text-[#059669]"
                                  : log.status === "FAILED"
                                    ? "bg-rose-50 text-[#E11D48]"
                                    : "bg-amber-50 text-[#D97706]"
                              }`}
                            >
                              {log.status === "SENT"
                                ? "Đã gửi"
                                : log.status === "FAILED"
                                  ? "Lỗi gửi"
                                  : log.status === "MISSING_RECIPIENT"
                                    ? "Thiếu TTCM/Email"
                                    : "Bỏ qua"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {log.status === "FAILED" && (
                              <button
                                type="button"
                                disabled={retryingLogId === log.id}
                                onClick={() => handleRetryLog(log.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#003B3A] text-white hover:bg-[#005250] disabled:opacity-50 text-[11px] font-medium"
                              >
                                {retryingLogId === log.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3 h-3" />
                                )}
                                Gửi lại
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {activeTab === "compose" && (
          <div className="bg-white border-t border-[#E2E8F0] px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              Sẵn sàng gửi tới <strong>{totalValidRecipients}</strong> địa chỉ TTCM
              {totalMissingRecipients > 0 && (
                <span className="text-[#D97706] ml-2">
                  ({totalMissingRecipients} tổ/phạm vi thiếu TTCM hoặc email)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={sending || loadingPreview || selectedDeptIds.length === 0}
                onClick={handleConfirmSend}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] disabled:opacity-50 transition-colors"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Xác nhận gửi
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
