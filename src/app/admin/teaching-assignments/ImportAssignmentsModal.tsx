"use client"
import { useState, useRef } from "react"
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
} from "lucide-react"
import toast from "react-hot-toast"
import {
  parseTeachingAssignmentsWorkbook,
  type ExcelClassRef,
  type ExcelSubjectRef,
  type ExcelTeacherRef,
  type TeachingAssignmentImportPreview,
} from "@/lib/timetable/teachingAssignmentExcel"
import { batchImportAssignmentsAction } from "./actions"

interface ImportAssignmentsModalProps {
  open: boolean
  onClose: () => void
  academicYearId: string
  academicYearName: string
  teachers: ExcelTeacherRef[]
  subjects: ExcelSubjectRef[]
  classes: ExcelClassRef[]
  onDownloadTemplate: () => void
  onImported: (yearAssignments: any[]) => void
}

export function ImportAssignmentsModal({
  open,
  onClose,
  academicYearId,
  academicYearName,
  teachers,
  subjects,
  classes,
  onDownloadTemplate,
  onImported,
}: ImportAssignmentsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [fileName, setFileName] = useState("")
  const [preview, setPreview] = useState<TeachingAssignmentImportPreview | null>(null)
  const [mode, setMode] = useState<"REPLACE_TEACHERS" | "MERGE">("REPLACE_TEACHERS")
  const [activeTab, setActiveTab] = useState<"summary" | "diagnostics">("summary")
  const [importing, setImporting] = useState(false)

  if (!open) return null

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    try {
      const buf = await file.arrayBuffer()
      const parsed = parseTeachingAssignmentsWorkbook(buf, {
        teachers,
        subjects,
        classes,
      })
      setPreview(parsed)
      setActiveTab(parsed.stats.errorCount > 0 && parsed.stats.matchedTeachers === 0 ? "diagnostics" : "summary")
    } catch (err: any) {
      toast.error(err?.message || "Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xlsx/.xls.")
      setPreview(null)
    }
  }

  const handleConfirmImport = async () => {
    if (!preview || preview.affectedTeacherIds.length === 0) {
      toast.error("Chưa có dữ liệu giáo viên hợp lệ để nhập.")
      return
    }
    setImporting(true)
    const res = await batchImportAssignmentsAction({
      academicYearId,
      mode,
      affectedTeacherIds: preview.affectedTeacherIds,
      items: preview.validItems.map((i) => ({
        teacherId: i.teacherId,
        classId: i.classId,
        subjectId: i.subjectId,
        semester: i.semester,
        weeklyPeriods: i.weeklyPeriods,
      })),
    })
    setImporting(false)

    if (!res.success) {
      toast.error(res.error || "Nhập phân công thất bại.")
      return
    }

    toast.success(
      `Đã nhập ${res.importedCount} phân công cho ${res.affectedTeacherCount} giáo viên trong năm học ${academicYearName}.`
    )
    onImported(res.yearAssignments)
    setPreview(null)
    setFileName("")
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4 tabular-nums">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#003B3A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#5EEAD4]" />
            <div>
              <h3 className="font-bold text-sm">Nhập phân công giảng dạy từ Excel</h3>
              <p className="text-xs text-teal-100 mt-0.5">
                Năm học {academicYearName || "đang chọn"} · Hỗ trợ đúng mẫu xuất chuẩn (STT, Họ tên giáo viên, Tên đăng nhập, Phân công HK1, Phân công HK2)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* Upload & Mode Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#CBD5E1] hover:border-[#00A19A] bg-[#F8FAFC] hover:bg-[#F0FDFA]/50 rounded-xl p-4 flex items-center gap-3 cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <div className="w-10 h-10 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#003B3A] truncate">
                  {fileName || "Chọn file Excel (.xlsx, .xls) để kiểm tra"}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Định dạng ô: <span className="font-medium text-slate-700">Ngữ văn: 10/1_CS1, 10/2_CS1; Toán học: 11/1_CS1</span>
                </div>
              </div>
            </div>

            <div className="border border-[#E2E8F0] rounded-xl p-3.5 bg-white flex flex-col justify-between gap-2">
              <div className="text-xs font-bold text-[#003B3A]">Chế độ ghi dữ liệu</div>
              <div className="flex flex-col gap-1.5 text-xs">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={mode === "REPLACE_TEACHERS"}
                    onChange={() => setMode("REPLACE_TEACHERS")}
                    className="mt-0.5 accent-[#003B3A]"
                  />
                  <span>
                    <strong className="text-slate-800">Ghi đè theo giáo viên có trong file</strong>
                    <span className="block text-[11px] text-slate-500">
                      Cập nhật trọn bộ HK1 &amp; HK2 của các giáo viên xuất hiện trong file Excel.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={mode === "MERGE"}
                    onChange={() => setMode("MERGE")}
                    className="mt-0.5 accent-[#003B3A]"
                  />
                  <span>
                    <strong className="text-slate-800">Bổ sung (giữ phân công cũ)</strong>
                    <span className="block text-[11px] text-slate-500">
                      Chỉ thêm mới hoặc cập nhật các môn/lớp có trong file, không xóa phân công cũ.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5">
            <span className="text-slate-600">
              Chưa có file đúng cấu trúc? Tải file mẫu kèm danh sách giáo viên hiện tại.
            </span>
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-[#00736E] font-semibold hover:underline cursor-pointer shrink-0 ml-3"
            >
              <Download className="w-3.5 h-3.5" />
              Tải file mẫu Excel
            </button>
          </div>

          {/* Preview Results */}
          {preview && (
            <div className="space-y-3">
              {/* Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white">
                  <div className="text-[11px] text-slate-500 font-medium">Giáo viên khớp</div>
                  <div className="text-lg font-bold text-[#003B3A] mt-0.5">
                    {preview.stats.matchedTeachers}
                    <span className="text-xs font-normal text-slate-400">
                      {" "}
                      / {preview.stats.totalDataRows} dòng
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white">
                  <div className="text-[11px] text-slate-500 font-medium">Phân công Học kỳ 1</div>
                  <div className="text-lg font-bold text-[#00736E] mt-0.5">
                    {preview.stats.hk1Items}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white">
                  <div className="text-[11px] text-slate-500 font-medium">Phân công Học kỳ 2</div>
                  <div className="text-lg font-bold text-[#00736E] mt-0.5">
                    {preview.stats.hk2Items}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white">
                  <div className="text-[11px] text-slate-500 font-medium">Cảnh báo / Lỗi</div>
                  <div
                    className={`text-lg font-bold mt-0.5 ${
                      preview.stats.errorCount > 0 ? "text-[#E11D48]" : "text-[#059669]"
                    }`}
                  >
                    {preview.stats.errorCount + preview.stats.warningCount}
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-2 border-b border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setActiveTab("summary")}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === "summary"
                      ? "border-[#003B3A] text-[#003B3A]"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Xem trước dữ liệu khớp ({preview.teacherSummaries.length} GV)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("diagnostics")}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                    activeTab === "diagnostics"
                      ? "border-[#003B3A] text-[#003B3A]"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <span>Cảnh báo &amp; Lỗi</span>
                  {preview.diagnostics.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-100 text-[#E11D48]">
                      {preview.diagnostics.length}
                    </span>
                  )}
                </button>
              </div>

              {activeTab === "summary" ? (
                <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden max-h-[300px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#003B3A] sticky top-0 z-10 border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-2 px-3 text-white w-14">Dòng</th>
                        <th className="py-2 px-3 text-white w-52">Giáo viên</th>
                        <th className="py-2 px-3 text-teal-100">Phân công học kỳ 1</th>
                        <th className="py-2 px-3 text-teal-100">Phân công học kỳ 2</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {preview.teacherSummaries.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-400 italic">
                            Không có giáo viên nào khớp trong file.
                          </td>
                        </tr>
                      ) : (
                        preview.teacherSummaries.map((row) => (
                          <tr key={`${row.teacherId}-${row.rowNumber}`} className="hover:bg-[#F8FAFC]">
                            <td className="py-2 px-3 text-slate-400">{row.rowNumber}</td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">{row.teacherName}</div>
                              <div className="text-[11px] text-slate-400">{row.loginName}</div>
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {row.hk1Preview || <span className="text-slate-400 italic">Trống</span>}
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {row.hk2Preview || <span className="text-slate-400 italic">Trống</span>}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden max-h-[300px] overflow-y-auto">
                  {preview.diagnostics.length === 0 ? (
                    <div className="py-8 text-center text-[#059669] text-xs font-medium flex flex-col items-center gap-1.5">
                      <CheckCircle2 className="w-6 h-6" />
                      <span>Tất cả giáo viên, môn học và lớp học đều khớp hợp lệ.</span>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0] text-xs">
                      {preview.diagnostics.map((d, idx) => (
                        <div key={idx} className="px-3.5 py-2.5 flex items-start gap-2.5">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              d.severity === "error" ? "text-[#E11D48]" : "text-[#D97706]"
                            }`}
                          />
                          <div>
                            <span className="font-semibold text-slate-800">
                              Dòng {d.rowNumber} ({d.teacherLabel}):
                            </span>{" "}
                            <span className="text-slate-600">{d.message}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between">
          <div className="text-xs text-slate-500">
            {preview ? (
              <span>
                Sẵn sàng nhập <strong className="text-[#003B3A]">{preview.validItems.length}</strong>{" "}
                phân công hợp lệ cho{" "}
                <strong className="text-[#003B3A]">{preview.affectedTeacherIds.length}</strong> giáo
                viên.
              </span>
            ) : (
              <span>Chọn file Excel để xem trước dữ liệu trước khi lưu.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={!preview || preview.affectedTeacherIds.length === 0 || importing}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{importing ? "Đang nhập dữ liệu..." : "Xác nhận nhập vào hệ thống"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
