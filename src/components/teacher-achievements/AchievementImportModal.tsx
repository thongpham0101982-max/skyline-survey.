"use client"

import React, { useMemo, useRef, useState } from "react"
import toast from "react-hot-toast"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react"
import type { ImportPreviewResponse } from "@/lib/teacher-achievements/types"

interface AchievementImportModalProps {
  open: boolean
  onClose: () => void
  onImportCommitted: (importBatchId: string, batchCode: string) => void
}

export function AchievementImportModal({
  open,
  onClose,
  onImportCommitted,
}: AchievementImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [step, setStep] = useState<"UPLOAD" | "PREVIEW" | "DONE">("UPLOAD")
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [downloadingErrors, setDownloadingErrors] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null)
  const [statusFilter, setStatusFilter] = useState<"ALL" | "VALID" | "ERROR" | "DUPLICATE">("ALL")
  const [sheetFilter, setSheetFilter] = useState<"ALL" | "SO_NGANH" | "SKY_LINE" | "BOI_DUONG">("ALL")
  const [allowValidOnly, setAllowValidOnly] = useState(false)

  const [commitResult, setCommitResult] = useState<{
    importBatchId: string
    batchCode: string
    createdCount: number
    skippedCount: number
    errorCount: number
    duplicateCount: number
  } | null>(null)

  const resetAll = () => {
    setStep("UPLOAD")
    setErrorMsg(null)
    setPreview(null)
    setStatusFilter("ALL")
    setSheetFilter("ALL")
    setAllowValidOnly(false)
    setCommitResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleClose = () => {
    resetAll()
    onClose()
  }

  const handleFileSelected = async (file: File | null) => {
    if (!file) return
    setErrorMsg(null)
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/teacher-achievements/import/preview", {
        method: "POST",
        body: fd,
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể kiểm tra tệp Excel.")
      }
      setPreview(json)
      setAllowValidOnly(false)
      setStep("PREVIEW")
    } catch (err: any) {
      setErrorMsg(err?.message || "Lỗi đọc tệp Excel.")
    } finally {
      setUploading(false)
    }
  }

  const handleDownloadErrorFile = async () => {
    if (!preview) return
    setDownloadingErrors(true)
    try {
      const res = await fetch("/api/teacher-achievements/import/error-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previewToken: preview.previewToken }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.error || "Không thể tải file lỗi.")
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Loi_Nhap_Thanh_Tich_GV_${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      toast.error(err?.message || "Lỗi tải file lỗi.")
    } finally {
      setDownloadingErrors(false)
    }
  }

  const handleCommit = async () => {
    if (!preview) return
    setCommitting(true)
    setErrorMsg(null)
    try {
      const hasBadRows = preview.summary.errorRows > 0 || preview.summary.duplicateRows > 0
      const mode = hasBadRows && allowValidOnly ? "VALID_ONLY" : "STRICT_ALL"

      const res = await fetch("/api/teacher-achievements/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewToken: preview.previewToken,
          mode,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể ghi dữ liệu nhập Excel.")
      }
      setCommitResult(json)
      setStep("DONE")
      toast.success(`Đã nhập thành công ${json.createdCount} bản ghi (trạng thái Nháp).`)
    } catch (err: any) {
      setErrorMsg(err?.message || "Lỗi ghi dữ liệu.")
    } finally {
      setCommitting(false)
    }
  }

  const filteredRows = useMemo(() => {
    if (!preview) return []
    return preview.rows.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false
      if (sheetFilter !== "ALL" && r.sheetName !== sheetFilter) return false
      return true
    })
  }, [preview, statusFilter, sheetFilter])

  if (!open) return null

  const hasIssues = Boolean(
    preview && (preview.summary.errorRows > 0 || preview.summary.duplicateRows > 0)
  )
  const canCommit = Boolean(
    preview &&
      preview.summary.validRows > 0 &&
      (!hasIssues || allowValidOnly)
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#003B3A] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 id="import-modal-title" className="text-base font-bold text-[#003B3A]">
                Nhập thành tích giáo viên từ Excel (.xlsx)
              </h2>
              <p className="text-xs text-slate-500">
                Hỗ trợ nhập đồng thời 3 sheet SO_NGANH, SKY_LINE, BOI_DUONG. Bản ghi tạo mới ở trạng thái Nháp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng hộp thoại nhập Excel"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: UPLOAD & TEMPLATE */}
          {step === "UPLOAD" && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <div className="font-bold text-[#003B3A]">
                    Bước 1: Tải file mẫu Excel chuẩn SSM (kèm danh mục theo phạm vi quyền)
                  </div>
                  <p className="text-[11.5px] text-slate-600">
                    Workbook gồm 5 sheet: <strong>HUONG_DAN</strong>, <strong>SO_NGANH</strong>,{" "}
                    <strong>SKY_LINE</strong>, <strong>BOI_DUONG</strong> và <strong>DANH_MUC</strong>.
                    Các cột mã và số quyết định được định dạng Text để giữ số 0 ở đầu.
                  </p>
                </div>
                <a
                  href="/api/teacher-achievements/import/template"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] font-semibold text-xs shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải mẫu Excel (.xlsx)</span>
                </a>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  const f = e.dataTransfer.files?.[0] || null
                  handleFileSelected(f)
                }}
                className={`border-2 border-dashed rounded-2xl p-10 text-center transition-colors ${
                  dragging
                    ? "border-[#00736E] bg-[#F0FDFA]"
                    : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#00A19A]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
                />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 text-[#003B3A]">
                    <Loader2 className="w-8 h-8 animate-spin text-[#00736E]" />
                    <div className="font-semibold">Đang đọc và kiểm tra dữ liệu phía máy chủ...</div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#00736E] shadow-xs">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="font-bold text-slate-900 text-sm">
                      Bước 2: Kéo thả file .xlsx vào đây hoặc chọn từ máy tính
                    </div>
                    <p className="text-[11.5px] text-slate-500 max-w-md">
                      Chỉ chấp nhận tệp .xlsx chuẩn (tối đa 5MB, 2.000 dòng). Hệ thống tự động từ chối file chứa macro hoặc ô công thức.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-1 px-4 py-2 rounded-xl bg-white border border-[#003B3A] text-[#003B3A] hover:bg-[#F0FDFA] font-semibold"
                    >
                      Chọn file .xlsx
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: PREVIEW */}
          {step === "PREVIEW" && preview && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] text-slate-500">Tổng số dòng đọc được</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">{preview.summary.totalRows}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-700">Dòng hợp lệ</div>
                  <div className="text-lg font-bold text-emerald-800 mt-0.5">{preview.summary.validRows}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[11px] text-rose-700">Dòng lỗi</div>
                  <div className="text-lg font-bold text-rose-800 mt-0.5">{preview.summary.errorRows}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-800">Dòng trùng lặp</div>
                  <div className="text-lg font-bold text-amber-900 mt-0.5">{preview.summary.duplicateRows}</div>
                </div>
              </div>

              {/* Filter & Error file download bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", "VALID", "ERROR", "DUPLICATE"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl font-semibold transition-colors tabular-nums ${
                        statusFilter === st
                          ? "bg-[#003B3A] text-white"
                          : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:bg-slate-100"
                      }`}
                    >
                      {st === "ALL"
                        ? `Tất cả (${preview.summary.totalRows})`
                        : st === "VALID"
                          ? `Hợp lệ (${preview.summary.validRows})`
                          : st === "ERROR"
                            ? `Lỗi (${preview.summary.errorRows})`
                            : `Trùng (${preview.summary.duplicateRows})`}
                    </button>
                  ))}

                  <select
                    value={sheetFilter}
                    onChange={(e) => setSheetFilter(e.target.value as any)}
                    className="h-8 px-2.5 rounded-xl border border-[#E2E8F0] bg-white text-xs"
                  >
                    <option value="ALL">Tất cả sheet</option>
                    <option value="SO_NGANH">SO_NGANH ({preview.summary.bySheet.SO_NGANH.total})</option>
                    <option value="SKY_LINE">SKY_LINE ({preview.summary.bySheet.SKY_LINE.total})</option>
                    <option value="BOI_DUONG">BOI_DUONG ({preview.summary.bySheet.BOI_DUONG.total})</option>
                  </select>
                </div>

                {hasIssues && (
                  <button
                    type="button"
                    disabled={downloadingErrors}
                    onClick={handleDownloadErrorFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 font-semibold"
                  >
                    {downloadingErrors ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Tải file lỗi (.xlsx)</span>
                  </button>
                )}
              </div>

              {/* Preview Table */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Sheet / Dòng</th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Giáo viên & Phân công (SSM)</th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Thành tích / Kết quả</th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Năng lực chính</th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Trạng thái & Chi tiết kiểm tra</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {filteredRows.map((r) => (
                        <tr key={r.rowKey} className="hover:bg-[#F8FAFC] align-top">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-900">{r.sheetName}</div>
                            <div className="text-[11px] text-slate-500">Dòng {r.excelRowNumber}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {r.mapped.teacherName || r.rawValues.teacherCode || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.mapped.teacherCode || r.rawValues.teacherCode}
                              {r.mapped.campusName ? ` · ${r.mapped.campusName}` : ""}
                              {r.mapped.departmentName ? ` · ${r.mapped.departmentName}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[260px]">
                            <div className="font-medium text-slate-900">
                              {r.mapped.title || r.rawValues.title || r.rawValues.sourceResultCode || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.mapped.academicYearName || r.rawValues.academicYear}
                              {r.mapped.recordedDate ? ` · ${r.mapped.recordedDate}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-800">
                              {r.mapped.primaryCompetencyName || r.rawValues.primaryCompetencyCode || "—"}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 min-w-[260px]">
                            <div className="flex items-center gap-1.5 mb-1">
                              {r.status === "VALID" && (
                                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Hợp lệ
                                </span>
                              )}
                              {r.status === "ERROR" && (
                                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  Lỗi
                                </span>
                              )}
                              {r.status === "DUPLICATE" && (
                                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  Trùng lặp
                                </span>
                              )}
                              {r.hasWarning && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3" />
                                  Cảnh báo
                                </span>
                              )}
                            </div>
                            {r.issues.length > 0 && (
                              <ul className="space-y-1 text-[11px]">
                                {r.issues.map((iss, idx) => (
                                  <li
                                    key={idx}
                                    className={iss.severity === "WARNING" ? "text-amber-800" : "text-rose-700"}
                                  >
                                    <strong>[{iss.columnLabel}]</strong> {iss.message}{" "}
                                    <span className="text-slate-600">→ {iss.suggestion}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Partial import opt-in */}
              {hasIssues && preview.summary.validRows > 0 && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowValidOnly}
                    onChange={(e) => setAllowValidOnly(e.target.checked)}
                    className="mt-0.5 accent-[#003B3A]"
                  />
                  <div className="text-xs text-amber-950">
                    <div className="font-semibold">Chỉ nhập dòng hợp lệ</div>
                    <p className="text-[11.5px] text-amber-800 mt-0.5 tabular-nums">
                      Sẽ ghi <strong>{preview.summary.validRows}</strong> dòng hợp lệ vào SSM (trạng thái Nháp) và bỏ qua{" "}
                      <strong>{preview.summary.errorRows + preview.summary.duplicateRows}</strong> dòng lỗi/trùng.
                    </p>
                  </div>
                </label>
              )}
            </div>
          )}

          {/* STEP 3: DONE */}
          {step === "DONE" && commitResult && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#003B3A]">Hoàn tất nhập dữ liệu Excel</h3>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  Mã lượt nhập: <strong className="text-slate-900">{commitResult.batchCode}</strong>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto tabular-nums">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-700">Tạo mới (Nháp)</div>
                  <div className="text-xl font-bold text-emerald-800">{commitResult.createdCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-800">Bỏ qua / Trùng</div>
                  <div className="text-xl font-bold text-amber-900">{commitResult.skippedCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[11px] text-rose-700">Lỗi</div>
                  <div className="text-xl font-bold text-rose-800">{commitResult.errorCount}</div>
                </div>
              </div>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onImportCommitted(commitResult.importBatchId, commitResult.batchCode)
                    handleClose()
                  }}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] font-semibold"
                >
                  Mở danh sách bản ghi vừa nhập
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
          <div>
            {step === "PREVIEW" && (
              <button
                type="button"
                onClick={resetAll}
                className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Chọn file khác
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
            >
              Đóng
            </button>
            {step === "PREVIEW" && (
              <button
                type="button"
                disabled={!canCommit || committing}
                onClick={handleCommit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold disabled:opacity-50"
              >
                {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {hasIssues && allowValidOnly
                    ? `Nhập ${preview?.summary.validRows || 0} dòng hợp lệ`
                    : `Xác nhận nhập ${preview?.summary.validRows || 0} bản ghi`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
