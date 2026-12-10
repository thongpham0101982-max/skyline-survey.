"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from "lucide-react"

export interface WorkflowStepMetrics {
  /** Đầu việc 1: Chuẩn khung định mức 40 tiết (QĐ 82/2026) */
  totalGrades: number
  exact40Grades: number
  overQuotaSubjectCount: number

  /** Đầu việc 2: Khớp phân công giảng dạy (GVVN/GVNN, CTQT, Đặc thù, GVCN) */
  totalQuotaPairs: number
  missingTeacherCount: number
  unhydratedSlotTeacherCount: number

  /** Đầu việc 3: Neo tiết cố định & Cụm GV liên cơ sở */
  fixedRuleCount: number
  multiCampusTeacherCount: number
  multiCampusMissingPeriods: number
  multiCampusPlacedUnlockedCount: number
  multiCampusLockedCount: number

  /** Đầu việc 4: Chia lịch tự động (CP-MRV + Kempe + Tabu) & Đóng cặp luân phiên */
  scheduledPeriodsTotal: number
  requiredPeriodsTotal: number
  missingActivityCount: number

  /** Đầu việc 5: Kiểm định 10 quy tắc & Gửi duyệt ban hành */
  hardViolationCount: number
  canSubmitApproval: boolean
  versionStatus: string
}

interface TimetableWorkflowBarProps {
  metrics: WorkflowStepMetrics
  isEditableDraft: boolean
  onlyMultiCampusActive: boolean
  syncingTeachers: boolean
  autoRunning: boolean
  submittingApproval: boolean
  publishPageHref: string
  quotaPageHref: string
  onOpenGradeStats: () => void
  onApplyQd82?: () => void
  onSyncTeachers: () => void
  onFocusMultiCampusTeachers: () => void
  onLockMultiCampusSlots: () => void
  onRunAutoSchedule: () => void
  onSubmitApproval: () => void
}

export function TimetableWorkflowBar({
  metrics,
  isEditableDraft,
  onlyMultiCampusActive,
  syncingTeachers,
  autoRunning,
  submittingApproval,
  publishPageHref,
  quotaPageHref,
  onOpenGradeStats,
  onApplyQd82,
  onSyncTeachers,
  onFocusMultiCampusTeachers,
  onLockMultiCampusSlots,
  onRunAutoSchedule,
  onSubmitApproval,
}: TimetableWorkflowBarProps) {
  const [collapsed, setCollapsed] = useState(false)

  const step1Done =
    metrics.totalGrades > 0 &&
    metrics.exact40Grades === metrics.totalGrades &&
    metrics.overQuotaSubjectCount === 0
  const step2Done =
    metrics.totalQuotaPairs > 0 &&
    metrics.missingTeacherCount === 0 &&
    metrics.unhydratedSlotTeacherCount === 0
  const step3Done =
    metrics.multiCampusMissingPeriods <= 0 &&
    metrics.multiCampusPlacedUnlockedCount === 0
  const step4Done =
    metrics.requiredPeriodsTotal > 0 && metrics.missingActivityCount === 0
  const step5Done =
    step4Done && metrics.hardViolationCount === 0

  const stepList = [
    {
      num: 1,
      shortTitle: "Chuẩn khung 40t",
      done: step1Done,
      hasError: metrics.overQuotaSubjectCount > 0,
    },
    {
      num: 2,
      shortTitle: "Khớp phân công GV",
      done: step2Done,
      hasError: metrics.missingTeacherCount > 0,
    },
    {
      num: 3,
      shortTitle: "Neo cố định & Liên CS",
      done: step3Done,
      hasError: false,
    },
    {
      num: 4,
      shortTitle: "Chia tự động & Đóng cặp",
      done: step4Done,
      hasError: false,
    },
    {
      num: 5,
      shortTitle: "Kiểm định & Ban hành",
      done: step5Done,
      hasError: metrics.hardViolationCount > 0,
    },
  ]

  const completedStepsCount = stepList.filter((s) => s.done).length

  const statusTone = (done: boolean, hasError = false) => {
    if (hasError) {
      return {
        card: "border-rose-200 bg-rose-50/40",
        dot: "bg-[#E11D48] text-white",
        pill: "bg-rose-50 text-[#E11D48] border-rose-200",
      }
    }
    if (done) {
      return {
        card: "border-emerald-200 bg-emerald-50/20",
        dot: "bg-[#059669] text-white",
        pill: "bg-emerald-50 text-[#059669] border-emerald-200",
      }
    }
    return {
      card: "border-[#E2E8F0] bg-[#F8FAFC]/80",
      dot: "bg-[#003B3A] text-white",
      pill: "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0]",
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-xs overflow-hidden tabular-nums">
      <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#003B3A]">
            Danh mục 5 đầu việc chia Thời khóa biểu
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold">
            Đạt {completedStepsCount}/5 đầu việc
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] text-slate-600 border border-[#E2E8F0] text-[11px] font-medium hidden xl:inline">
            Thuật toán 3 tầng: CP-MRV • Kempe Chain • Tabu
          </span>

          {collapsed && (
            <div className="flex flex-wrap items-center gap-1">
              {stepList.map((st) => {
                const t = statusTone(st.done, st.hasError)
                return (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => setCollapsed(false)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer ${t.pill}`}
                  >
                    <span>
                      {st.num}. {st.shortTitle}
                    </span>
                    {st.done && <CheckCircle2 className="w-3 h-3 text-[#059669]" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-[#003B3A] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <span>{collapsed ? "Mở 5 đầu việc" : "Thu gọn 1 dòng"}</span>
          {collapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="p-2.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2">
          {/* ĐẦU VIỆC 1 */}
          {(() => {
            const tone = statusTone(step1Done, metrics.overQuotaSubjectCount > 0)
            return (
              <div className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${tone.card}`}>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${tone.dot}`}
                      >
                        1
                      </span>
                      <span>Đầu việc 1: Chuẩn 40 tiết</span>
                    </span>
                    {step1Done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Đạt chuẩn <strong>{metrics.exact40Grades}/{metrics.totalGrades}</strong> khối (Hệ S & Hệ I)
                    {metrics.overQuotaSubjectCount > 0 && (
                      <span className="text-[#E11D48] font-semibold">
                        {" "}• {metrics.overQuotaSubjectCount} môn vượt
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={onOpenGradeStats}
                    className="px-2 py-0.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#00A19A] text-[#003B3A] text-[11px] font-semibold cursor-pointer"
                  >
                    Bảng khối 40t
                  </button>
                  {!step1Done && onApplyQd82 && isEditableDraft && (
                    <button
                      type="button"
                      onClick={onApplyQd82}
                      className="px-2 py-0.5 rounded-lg bg-[#F0FDFA] border border-teal-200 hover:bg-teal-100/80 text-[#00736E] text-[11px] font-semibold cursor-pointer"
                    >
                      Áp chuẩn QĐ 82
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* ĐẦU VIỆC 2 */}
          {(() => {
            const tone = statusTone(step2Done, metrics.missingTeacherCount > 0)
            return (
              <div className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${tone.card}`}>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${tone.dot}`}
                      >
                        2
                      </span>
                      <span>Đầu việc 2: Khớp phân công</span>
                    </span>
                    {step2Done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {metrics.missingTeacherCount === 0
                      ? `Đủ 100% GV trên ${metrics.totalQuotaPairs} môn-lớp (PCGD, GVVN/NN, CTQT)`
                      : `Thiếu GV ở ${metrics.missingTeacherCount}/${metrics.totalQuotaPairs} môn-lớp`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {isEditableDraft && (
                    <button
                      type="button"
                      disabled={syncingTeachers}
                      onClick={onSyncTeachers}
                      title="Đồng bộ chính xác 100% giáo viên chính, GVVN+GVNN và luân phiên theo bảng Phân công giảng dạy"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F0FDFA] border border-teal-200 hover:bg-teal-100/80 text-[#003B3A] text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 text-[#00736E] ${syncingTeachers ? "animate-spin" : ""}`} />
                      <span>{syncingTeachers ? "Đang khớp..." : "Khớp GV chuẩn PCGD"}</span>
                    </button>
                  )}
                  {metrics.missingTeacherCount > 0 && (
                    <Link
                      href={quotaPageHref}
                      className="px-2 py-0.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#00A19A] text-slate-700 text-[11px] font-semibold"
                    >
                      Gán GV
                    </Link>
                  )}
                </div>
              </div>
            )
          })()}

          {/* ĐẦU VIỆC 3 */}
          {(() => {
            const tone = statusTone(step3Done)
            return (
              <div className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${tone.card}`}>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${tone.dot}`}
                      >
                        3
                      </span>
                      <span>Đầu việc 3: Cố định & Liên CS</span>
                    </span>
                    {step3Done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    <strong>{metrics.multiCampusTeacherCount}</strong> GV liên CS •{" "}
                    {metrics.multiCampusMissingPeriods > 0 ? (
                      <span className="text-[#D97706] font-semibold">
                        Còn {metrics.multiCampusMissingPeriods} tiết
                      </span>
                    ) : (
                      <span className="text-[#059669] font-semibold">Đủ tiết liên CS</span>
                    )}{" "}
                    • {metrics.fixedRuleCount} tiết neo
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {isEditableDraft && (
                    <button
                      type="button"
                      onClick={onFocusMultiCampusTeachers}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        onlyMultiCampusActive
                          ? "bg-[#003B3A] border-[#003B3A] text-white"
                          : "bg-white border-[#E2E8F0] hover:border-[#00A19A] text-[#003B3A]"
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      <span>{onlyMultiCampusActive ? "Đang lọc Liên CS" : "Lọc GV liên CS"}</span>
                    </button>
                  )}
                  {isEditableDraft && metrics.multiCampusPlacedUnlockedCount > 0 && (
                    <button
                      type="button"
                      onClick={onLockMultiCampusSlots}
                      title="Khóa bảo vệ các tiết đã xếp của GV liên cơ sở để cố định cụm buổi dạy"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-[#D97706] text-[11px] font-semibold cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Khóa ({metrics.multiCampusPlacedUnlockedCount})</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* ĐẦU VIỆC 4 */}
          {(() => {
            const tone = statusTone(step4Done)
            return (
              <div className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${tone.card}`}>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${tone.dot}`}
                      >
                        4
                      </span>
                      <span>Đầu việc 4: Chia lịch & Cặp</span>
                    </span>
                    {step4Done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Đã xếp <strong>{metrics.scheduledPeriodsTotal}/{metrics.requiredPeriodsTotal}</strong> tiết
                    {metrics.missingActivityCount > 0
                      ? ` • Thiếu ${metrics.missingActivityCount} môn-lớp`
                      : " • Đủ 100% định mức"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {isEditableDraft && (
                    <button
                      type="button"
                      disabled={autoRunning}
                      onClick={onRunAutoSchedule}
                      title="Chạy bộ giải 3 tầng (CP-MRV + Kempe Chain + Tabu): chia đúng 100% phân công, tránh trùng liên cơ sở, gom cặp T1–2 / T3–4 và ghép cặp 0.5 luân phiên"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#00A19A] hover:bg-[#008B85] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{autoRunning ? "Đang giải TKB..." : "Chia lịch tự động"}</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* ĐẦU VIỆC 5 */}
          {(() => {
            const tone = statusTone(step5Done, metrics.hardViolationCount > 0)
            return (
              <div className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between gap-1.5 ${tone.card}`}>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${tone.dot}`}
                      >
                        5
                      </span>
                      <span>Đầu việc 5: Duyệt & Ban hành</span>
                    </span>
                    {step5Done && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {metrics.hardViolationCount > 0 ? (
                      <span className="text-[#E11D48] font-semibold">
                        Còn {metrics.hardViolationCount} xung đột bắt buộc
                      </span>
                    ) : step4Done ? (
                      <span className="text-[#059669] font-semibold">
                        0 lỗi bắt buộc — Đủ điều kiện duyệt
                      </span>
                    ) : (
                      "Hoàn tất Đầu việc 4 để trình duyệt"
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {metrics.versionStatus === "DRAFT" && metrics.canSubmitApproval ? (
                    <button
                      type="button"
                      disabled={submittingApproval}
                      onClick={onSubmitApproval}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#003B3A] hover:bg-[#005250] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>{submittingApproval ? "Đang gửi..." : "Gửi chờ duyệt"}</span>
                    </button>
                  ) : null}
                  <Link
                    href={publishPageHref}
                    className="px-2 py-0.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#00A19A] text-[#003B3A] text-[11px] font-semibold"
                  >
                    Trang Ban hành
                  </Link>
                </div>
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
