"use client"
import { confirmDialog } from "@/lib/confirmDialog";

import React, { useEffect, useState } from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react"
import {
  STATUS_META,
  type TeacherAchievementItem,
} from "@/lib/teacher-achievements/types"
import { formatIsoDateVi } from "@/lib/teacher-achievements/utils"

interface AchievementDetailDrawerProps {
  achievementId: string | null
  profileBasePath?: string
  onClose: () => void
  onEdit: (item: TeacherAchievementItem) => void
  onMutated: () => void
}

const HISTORY_ACTION_LABELS: Record<string, string> = {
  CREATED: "Tạo bản nháp",
  UPDATED: "Cập nhật nội dung",
  SUBMITTED: "Gửi xác nhận",
  CONFIRMED: "Xác nhận thành tích",
  RETURNED_TO_DRAFT: "Trả về nháp",
  IMPORTED: "Nhập từ Excel",
}

export function AchievementDetailDrawer({
  achievementId,
  profileBasePath = "/admin/ho-so-giao-vien",
  onClose,
  onEdit,
  onMutated,
}: AchievementDetailDrawerProps) {
  const [item, setItem] = useState<TeacherAchievementItem | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [actionBusy, setActionBusy] = useState(false)
  const [showReturnBox, setShowReturnBox] = useState(false)
  const [returnReason, setReturnReason] = useState("")

  const fetchDetail = async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/teacher-achievements/${encodeURIComponent(id)}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể tải chi tiết thành tích.")
      setItem(json.item)
    } catch (err: any) {
      setError(err?.message || "Lỗi tải dữ liệu.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!achievementId) {
      setItem(null)
      setShowReturnBox(false)
      setReturnReason("")
      return
    }
    fetchDetail(achievementId)
  }, [achievementId])

  useEffect(() => {
    if (!achievementId) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [achievementId, onClose])

  if (!achievementId) return null

  const handleTransition = async (action: "SUBMIT" | "CONFIRM" | "RETURN_TO_DRAFT") => {
    if (!item) return
    if (action === "RETURN_TO_DRAFT" && !returnReason.trim()) {
      toast.error("Vui lòng nhập lý do trả về nháp.")
      return
    }
    setActionBusy(true)
    try {
      const res = await fetch(`/api/teacher-achievements/${encodeURIComponent(item.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason: action === "RETURN_TO_DRAFT" ? returnReason.trim() : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Thao tác thất bại.")
      setItem(json.item)
      setShowReturnBox(false)
      setReturnReason("")
      toast.success(
        action === "SUBMIT"
          ? "Đã gửi xác nhận thành tích."
          : action === "CONFIRM"
            ? "Đã xác nhận thành tích."
            : "Đã trả bản ghi về trạng thái Nháp."
      )
      onMutated()
    } catch (err: any) {
      toast.error(err?.message || "Lỗi thực hiện thao tác.")
    } finally {
      setActionBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!item) return
    if (!(await confirmDialog(`Xóa bản nháp "${item.title}" của giáo viên ${item.teacherName}?`))) return
    setActionBusy(true)
    try {
      const res = await fetch(`/api/teacher-achievements/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || "Không thể xóa bản ghi.")
      toast.success("Đã xóa bản nháp.")
      onMutated()
      onClose()
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khi xóa.")
    } finally {
      setActionBusy(false)
    }
  }

  const statusMeta = item ? STATUS_META[item.status] : null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết kết quả, thành tích giáo viên"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full sm:max-w-2xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[#00736E] tabular-nums">
                {item?.recordCode || "Chi tiết thành tích"}
              </span>
              {statusMeta && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
              )}
              {item && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white border border-[#E2E8F0] text-slate-700">
                  {item.groupLabel}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-[#003B3A] mt-1 leading-snug">
              {item?.title || "Đang tải chi tiết..."}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#00736E]" />
              <span>Đang tải chi tiết bản ghi...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">{error}</div>
          ) : item ? (
            <>
              {/* Return Reason Alert */}
              {item.status === "DRAFT" && item.returnReason && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Bản ghi đã được trả về nháp để bổ sung</span>
                  </div>
                  <p className="text-xs">{item.returnReason}</p>
                  {item.returnedByName && (
                    <p className="text-[11px] text-amber-700">
                      Trả về bởi {item.returnedByName}
                      {item.returnedAt ? ` lúc ${new Date(item.returnedAt).toLocaleString("vi-VN")}` : ""}
                    </p>
                  )}
                </div>
              )}

              {/* Teacher & Historical Assignment Snapshot */}
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#003B3A] text-white flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{item.teacherName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Mã GV: {item.teacherCode} · Năm học {item.academicYearName}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`${profileBasePath}/${encodeURIComponent(item.teacherId)}?tab=achievements&yearId=${encodeURIComponent(item.academicYearId)}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-[#00736E] hover:border-[#00736E] font-semibold text-[11px] transition-colors"
                  >
                    <span>Mở Hồ sơ giáo viên</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E2E8F0] text-[11.5px]">
                  <div className="flex items-start gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-500">Cơ sở tại thời điểm ghi nhận</div>
                      <div className="font-semibold text-slate-800">
                        {item.campusName} ({item.campusCode})
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-500">Tổ chuyên môn tại thời điểm ghi nhận</div>
                      <div className="font-semibold text-slate-800">
                        {item.departmentName
                          ? `${item.departmentName} (${item.departmentCode || ""})`
                          : "Chưa gắn tổ chuyên môn"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Achievement Details Grid */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                <h3 className="font-bold text-[#003B3A] flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#00736E]" />
                  <span>Thông tin thành tích</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Loại thành tích</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{item.achievementTypeLabel}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">
                      {item.groupType === "BOI_DUONG"
                        ? "Cấp / Vòng thi"
                        : item.groupType === "SKY_LINE"
                          ? "Cấp ghi nhận"
                          : "Cấp công nhận"}
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">{item.recognitionLevel || "—"}</div>
                  </div>

                  {item.groupType === "SO_NGANH" && (
                    <>
                      <div>
                        <div className="text-[11px] text-slate-500">Đơn vị tổ chức</div>
                        <div className="font-medium text-slate-800 mt-0.5">{item.organizingUnit || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Đơn vị công nhận</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.recognizingUnit || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Số quyết định</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.decisionNumber || "—"}</div>
                      </div>
                    </>
                  )}

                  {item.groupType === "SKY_LINE" && (
                    <>
                      <div>
                        <div className="text-[11px] text-slate-500">Đơn vị xác nhận</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.recognizingUnit || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Phạm vi áp dụng</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.applicationScope || "—"}</div>
                      </div>
                    </>
                  )}

                  {item.groupType === "BOI_DUONG" && (
                    <>
                      <div>
                        <div className="text-[11px] text-slate-500">Kỳ thi nguồn</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.examName || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Học sinh / Đội thi</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.studentOrTeam || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Giải thưởng học sinh</div>
                        <div className="font-semibold text-[#00736E] mt-0.5">{item.awardLabel || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Vai trò bồi dưỡng</div>
                        <div className="font-semibold text-slate-900 mt-0.5">{item.coachingRoleLabel || "—"}</div>
                      </div>
                      <div className="sm:col-span-2">
                        <div className="text-[11px] text-slate-500">Mã kết quả nguồn (Kỳ thi & Thành tích HS)</div>
                        <div className="font-mono text-[11px] text-slate-700 mt-0.5">
                          {item.sourceStudentAchievementId || "—"}
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>Ngày công nhận / ghi nhận</span>
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {formatIsoDateVi(item.recordedDate)}
                    </div>
                  </div>
                </div>

                {item.evidenceUrl && (
                  <div className="pt-2 border-t border-[#E2E8F0]">
                    <a
                      href={item.evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#00736E] hover:underline font-semibold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Xem tệp / đường dẫn minh chứng</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {/* Co-coaches list for Group C */}
              {item.groupType === "BOI_DUONG" && item.coCoaches && item.coCoaches.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                    <h3 className="font-bold text-[#003B3A] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#00736E]" />
                      <span>Danh sách giáo viên cùng bồi dưỡng kết quả này ({item.coCoaches.length} GV)</span>
                    </h3>
                    <span className="text-[11px] text-slate-500">Tính là 1 kết quả giải duy nhất</span>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {item.coCoaches.map((c) => (
                      <div key={c.id} className="p-3.5 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {c.teacherName}{" "}
                            <span className="text-slate-500 font-normal tabular-nums">({c.teacherCode})</span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Năng lực chính: {c.primaryCompetencyName || "Chưa gán"}
                          </div>
                          {(c.workSummary || c.resultSummary) && (
                            <div className="text-[11px] text-slate-500 mt-1">
                              {c.workSummary || c.resultSummary}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                              c.coachingRole === "PHU_TRACH_CHINH"
                                ? "bg-[#003B3A] text-white"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {c.coachingRoleLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                              STATUS_META[c.status]?.badgeClass
                            }`}
                          >
                            {STATUS_META[c.status]?.label}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Competency Reference Box */}
              <div className="bg-[#F0FDFA]/60 rounded-2xl border border-[#CCFBF1] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-[#003B3A]">Đối chiếu năng lực giáo viên</h3>
                  {item.primaryCompetencyCode ? (
                    <span className="px-2.5 py-1 rounded-lg bg-[#003B3A] text-white text-[11px] font-semibold">
                      {item.primaryCompetencyName}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                      Chưa chọn năng lực chính
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1">Phần việc thực tế</div>
                    <div className="text-slate-800 whitespace-pre-wrap">{item.workSummary || "—"}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1">Kết quả triển khai</div>
                    <div className="text-slate-800 whitespace-pre-wrap">{item.resultSummary || "—"}</div>
                  </div>
                </div>
                <p className="text-[11px] text-[#00736E]">
                  Ghi chú: Dữ liệu này dùng để tham chiếu năng lực trên Hồ sơ giáo viên, không tự động quy đổi thành xếp hạng hay điểm KPI.
                </p>
              </div>

              {/* Return to Draft inline reason box */}
              {showReturnBox && (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <label htmlFor="return-reason-input" className="block font-semibold text-amber-900">
                    Lý do trả về nháp <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="return-reason-input"
                    rows={2}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Nêu rõ thông tin cần giáo viên / tổ chuyên môn bổ sung hoặc điều chỉnh..."
                    className="w-full p-2.5 rounded-xl border border-amber-300 bg-white text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowReturnBox(false)
                        setReturnReason("")
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition("RETURN_TO_DRAFT")}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-semibold"
                    >
                      Xác nhận trả về nháp
                    </button>
                  </div>
                </div>
              )}

              {/* Audit History */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                <h3 className="font-bold text-[#003B3A] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#00736E]" />
                  <span>Lịch sử xử lý & xác nhận</span>
                </h3>
                {!item.history || item.history.length === 0 ? (
                  <p className="text-slate-500">Chưa có nhật ký xử lý.</p>
                ) : (
                  <ol className="space-y-2.5">
                    {item.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-2.5 text-xs">
                        <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">
                              {HISTORY_ACTION_LABELS[h.action] || h.action}
                            </span>
                            <span className="text-slate-500">bởi {h.actorName}</span>
                            {h.actorRole && (
                              <span className="text-[10.5px] text-slate-500">({h.actorRole})</span>
                            )}
                          </div>
                          {h.reason && (
                            <p className="text-slate-600 mt-0.5 bg-[#F8FAFC] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0]">
                              {h.reason}
                            </p>
                          )}
                          <div className="text-[10.5px] text-slate-400 mt-0.5 tabular-nums">
                            {new Date(h.createdAt).toLocaleString("vi-VN")}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer Actions */}
        {item && (
          <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {item.canEdit && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => onEdit(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa</span>
                </button>
              )}
              {item.canDelete && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa nháp</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.canReturn && !showReturnBox && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setShowReturnBox(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Trả về nháp</span>
                </button>
              )}
              {item.canSubmit && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleTransition("SUBMIT")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#00736E] text-white hover:bg-[#005E5A] text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi xác nhận</span>
                </button>
              )}
              {item.canConfirm && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleTransition("CONFIRM")}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#003B3A] text-white hover:bg-[#00524F] text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Xác nhận thành tích</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
