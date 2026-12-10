"use client"

import { Fragment, useEffect, useState } from "react"
import { CheckCircle2, FileText, Loader2, Printer, X } from "lucide-react"
import {
  DEFAULT_PRESCHOOL_LETTER_TEMPLATES,
  PRESCHOOL_FORM_REGISTRY,
  formatPreschoolSystemLabel,
  renderPreschoolLetterTemplate,
} from "@/lib/preschool-workflow"

export interface PreschoolFormPreviewModalProps {
  open: boolean
  onClose: () => void
  formCode: string
  surveySystem?: string | null
  campusName?: string
  ageGroupOverride?: string
  /** Nếu truyền callback này, modal hiển thị thêm nút "Chọn mẫu phiếu này" cho Nhóm trưởng */
  onSelectForm?: (formCode: string) => void
}

export function PreschoolFormPreviewModal({
  open,
  onClose,
  formCode,
  surveySystem,
  campusName = "Hệ thống Giáo dục Sky-Line",
  ageGroupOverride,
  onSelectForm,
}: PreschoolFormPreviewModalProps) {
  const [loading, setLoading] = useState(false)
  const [templateData, setTemplateData] = useState<any>(null)

  useEffect(() => {
    if (!open || !formCode) return
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          code: formCode,
          includeCriteria: "1",
        })
        if (surveySystem && surveySystem !== "ALL") {
          params.set("surveySystem", surveySystem)
        }
        const res = await fetch(`/api/preschool-form-templates?${params.toString()}`)
        if (res.ok) {
          const data = await res.json()
          const matched = (data.templates || []).find((t: any) => t.code === formCode) || data.templates?.[0] || null
          if (!cancelled) setTemplateData(matched)
        }
      } catch {
        // Fallback to local registry
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, formCode, surveySystem])

  if (!open || !formCode) return null

  const regDef = PRESCHOOL_FORM_REGISTRY[formCode]
  const letterDef = DEFAULT_PRESCHOOL_LETTER_TEMPLATES[formCode]

  const title = templateData?.title || letterDef?.title || regDef?.title || `Mẫu phiếu ${formCode}`
  const version = templateData?.version || regDef?.version || "2026.2"
  const effSystem =
    surveySystem && surveySystem !== "ALL"
      ? formatPreschoolSystemLabel(surveySystem)
      : regDef?.system && regDef.system !== "ALL"
        ? formatPreschoolSystemLabel(regDef.system)
        : "Hệ S / Hệ Global"
  const effAgeGroup = ageGroupOverride || templateData?.ageGroup || regDef?.ageGroupLabel || "Mầm non"
  const isPsychology = formCode === "BM.KTĐBCL.09" || templateData?.category === "PSYCHOLOGY"
  const isLetter =
    formCode === "BM.KTĐBCL.17" ||
    formCode === "BM.KTĐBCL.04" ||
    formCode === "KQ_KHAO_SAT" ||
    templateData?.category === "LETTER_CONGRATS" ||
    templateData?.category === "LETTER_THANK_YOU_RESULT" ||
    templateData?.category === "RESULT_SUMMARY"

  const criteriaList: Array<{ code: string; area: string; name: string }> =
    Array.isArray(templateData?.criteria) && templateData.criteria.length > 0
      ? templateData.criteria
      : (regDef?.defaultCriteria || []).map((c) => ({
          code: c.code,
          area: c.area,
          name: c.name,
        }))

  const sampleVars = {
    fullName: "Nguyễn Minh Khang (Mẫu)",
    studentCode: "MN260001",
    grade: effAgeGroup,
    surveySystem: effSystem,
    surveyFormType: effSystem,
    campusName,
    admissionCampus: campusName,
    academicYear: "2026 - 2027",
    directorName: templateData?.directorName || "Giám đốc Điều hành Cơ sở",
  }

  const renderedLetterBody = renderPreschoolLetterTemplate(
    templateData?.bodyTemplate || letterDef?.bodyTemplate || "",
    sampleVars
  )

  const handlePrint = () => {
    const el = document.getElementById("preschool-form-preview-a4")
    if (!el) return
    const win = window.open("", "_blank", "width=920,height=1050")
    if (!win) return
    win.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${formCode} - Xem trước</title>
      <style>
        @page { size: A4; margin: 15mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F172A; line-height: 1.55; font-size: 12.5px; margin: 0; }
        .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #003B3A; padding-bottom: 10px; margin-bottom: 16px; }
        h1 { text-align: center; font-size: 16px; color: #003B3A; margin: 12px 0 14px; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 11.5px; }
        th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; }
        th { background: #003B3A; color: #FFFFFF; font-weight: 600; }
        .box { border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px 12px; margin: 10px 0; background: #F8FAFC; }
        .signs { display: flex; justify-content: space-between; margin-top: 28px; text-align: center; }
      </style></head><body>${el.innerHTML}</body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="bg-[#003B3A] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#5EEAD4]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#5EEAD4] tabular-nums">
                <span>{formCode}</span>
                <span>·</span>
                <span>Phiên bản {version}</span>
                <span>·</span>
                <span>{effSystem}</span>
              </div>
              <h3 className="text-sm font-bold text-white truncate">{title}</h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onSelectForm && (
              <button
                type="button"
                onClick={() => {
                  onSelectForm(formCode)
                  onClose()
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Chọn mẫu phiếu này</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In thử A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 cursor-pointer"
              aria-label="Đóng xem trước"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto bg-slate-100/80 flex-1">
          {loading ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#00A19A]" />
              <span>Đang tải cấu trúc mẫu phiếu {formCode}...</span>
            </div>
          ) : (
            <div
              id="preschool-form-preview-a4"
              className="bg-white border border-[#E2E8F0] rounded-xl p-7 sm:p-9 shadow-sm max-w-[794px] mx-auto text-slate-800 space-y-5"
            >
              {/* Official Sky-Line 3-column Header Box */}
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <tbody>
                  <tr>
                    <td rowSpan={2} className="border border-slate-400 p-3 w-36 text-center align-middle">
                      <div className="text-base font-black tracking-tight text-[#003B3A]">SKY-LINE</div>
                      <div className="text-[10px] text-[#00736E] font-semibold mt-0.5">{effSystem}</div>
                    </td>
                    <td className="border border-slate-400 px-3 py-2 text-center align-middle">
                      <div className="text-sm font-bold text-[#003B3A] leading-snug">{title}</div>
                    </td>
                    <td rowSpan={2} className="border border-slate-400 p-2.5 w-36 text-center align-middle tabular-nums">
                      <div className="font-bold text-[#003B3A] text-xs">{formCode}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Phiên bản {version}</div>
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5 text-center text-[11px] text-slate-700">
                      Đơn vị sở hữu: <strong>Ban Khảo thí &amp; Đảm bảo chất lượng</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Official Student Metadata Block */}
              <div className="grid grid-cols-12 gap-x-4 gap-y-2 text-xs tabular-nums px-1">
                <div className="col-span-8 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Họ và tên trẻ:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 font-semibold text-slate-800">{sampleVars.fullName}</span>
                </div>
                <div className="col-span-4 flex items-center justify-end gap-3 text-slate-700">
                  <span>Nam ☐</span>
                  <span>Nữ ☐</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Ngày sinh:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">____ / ____ / ________</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Khảo sát lần:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">1</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Họ và tên PH:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">&nbsp;</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Số điện thoại PH:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">&nbsp;</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Họ tên người khảo sát:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">&nbsp;</span>
                </div>
                <div className="col-span-6 flex items-baseline gap-1.5">
                  <span className="shrink-0 text-slate-600">Ngày khảo sát:</span>
                  <span className="flex-1 border-b border-dotted border-slate-400 text-slate-700">{new Date().toLocaleDateString("vi-VN")}</span>
                </div>
              </div>

              {/* Letter / Result content */}
              {isLetter ? (
                <div className="space-y-4">
                  <div className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line text-slate-700">
                    {renderedLetterBody}
                  </div>
                  {(formCode === "BM.KTĐBCL.04" || formCode === "KQ_KHAO_SAT") && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#003B3A] border-l-4 border-[#003B3A] pl-2.5">
                        Bảng tổng hợp kết quả khảo sát đầu vào
                      </div>
                      <table className="w-full border-collapse text-xs tabular-nums">
                        <thead>
                          <tr className="bg-[#003B3A] text-white">
                            <th className="p-2 border border-[#003B3A] text-left">Lĩnh vực đánh giá</th>
                            <th className="p-2 border border-[#003B3A] text-center w-28">Kết quả</th>
                            <th className="p-2 border border-[#003B3A] text-left">Ghi nhận chuyên môn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          <tr>
                            <td className="p-2 border border-[#E2E8F0] font-medium">Phát triển Thể chất &amp; Y tế (B4A)</td>
                            <td className="p-2 border border-[#E2E8F0] text-center text-emerald-700 font-semibold">Đạt</td>
                            <td className="p-2 border border-[#E2E8F0] text-slate-600">Chiều cao, cân nặng, vận động phù hợp độ tuổi</td>
                          </tr>
                          <tr>
                            <td className="p-2 border border-[#E2E8F0] font-medium">Phát triển Nhận thức &amp; Ngôn ngữ</td>
                            <td className="p-2 border border-[#E2E8F0] text-center text-amber-700 font-semibold">Cần hỗ trợ thêm</td>
                            <td className="p-2 border border-[#E2E8F0] text-slate-600">Tăng cường giao tiếp hai chiều và vốn từ chủ động</td>
                          </tr>
                          <tr>
                            <td className="p-2 border border-[#E2E8F0] font-medium">Tình cảm – Kỹ năng xã hội &amp; Thẩm mỹ</td>
                            <td className="p-2 border border-[#E2E8F0] text-center text-emerald-700 font-semibold">Đạt</td>
                            <td className="p-2 border border-[#E2E8F0] text-slate-600">Hợp tác tốt khi tham gia hoạt động cùng cô</td>
                          </tr>
                          {effSystem.includes("Global") && (
                            <tr>
                              <td className="p-2 border border-[#E2E8F0] font-medium">Tiếp xúc &amp; Phản xạ Tiếng Anh (Hệ Global)</td>
                              <td className="p-2 border border-[#E2E8F0] text-center text-[#00736E] font-semibold">Phản hồi tích cực</td>
                              <td className="p-2 border border-[#E2E8F0] text-slate-600">Hứng thú nghe bài hát và làm theo khẩu lệnh đơn giản</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                /* Evaluation / Psychology Criteria Table */
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#003B3A] border-l-4 border-[#003B3A] pl-2.5">
                      Nội dung tiêu chí đánh giá ({criteriaList.length} tiêu chí)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Nguồn: {templateData?.criteriaSource === "DATABASE" ? "Cấu hình CSDL hiện hành" : "Khung chuẩn BM.KTĐBCL"}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-400">
                    <table className="w-full border-collapse text-xs tabular-nums">
                      <thead>
                        <tr className="bg-[#003B3A] text-white text-[11px] font-semibold">
                          <th className="p-2.5 text-left border border-slate-500">Nội dung khảo sát</th>
                          {isPsychology ? (
                            <>
                              <th className="p-2.5 text-center w-20 border border-slate-500 text-[#5EEAD4]">Phù hợp</th>
                              <th className="p-2.5 text-center w-20 border border-slate-500 text-amber-200">Theo dõi</th>
                              <th className="p-2.5 text-center w-20 border border-slate-500 text-rose-200">Chuyên sâu</th>
                            </>
                          ) : (
                            <>
                              <th className="p-2.5 text-center w-20 border border-slate-500 text-amber-200">Chưa thể hiện</th>
                              <th className="p-2.5 text-center w-20 border border-slate-500 text-rose-200">Không đạt</th>
                              <th className="p-2.5 text-center w-16 border border-slate-500 text-[#5EEAD4]">Đạt</th>
                              <th className="p-2.5 text-center w-28 border border-slate-500 text-teal-100">Ghi chú</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"]
                          const groupedMap = new Map<string, typeof criteriaList>()
                          for (const c of criteriaList) {
                            const key = c.area || "Đánh giá phát triển"
                            if (!groupedMap.has(key)) groupedMap.set(key, [])
                            groupedMap.get(key)!.push(c)
                          }
                          const grouped = Array.from(groupedMap.entries()).map(([area, items]) => ({ area, items }))
                          return grouped.map((grp, gIdx) => (
                            <Fragment key={`grp-${gIdx}`}>
                              <tr className="bg-[#F0FDFA]">
                                <td
                                  colSpan={isPsychology ? 4 : 5}
                                  className="py-1.5 px-3 font-bold text-[#003B3A] text-xs uppercase text-center border border-slate-300"
                                >
                                  {roman[gIdx] || gIdx + 1}. {grp.area}
                                </td>
                              </tr>
                              {grp.items.map((c, idx) => (
                                <tr key={c.code || `${gIdx}-${idx}`} className="hover:bg-[#F8FAFC]">
                                  <td className="py-2 px-3 text-slate-800 whitespace-pre-line border border-slate-300">
                                    {c.name.startsWith("*") ? c.name : `* ${c.name}`}
                                  </td>
                                  <td className="p-2 text-center text-slate-300 border border-slate-300">☐</td>
                                  <td className="p-2 text-center text-slate-300 border border-slate-300">☐</td>
                                  <td className="p-2 text-center text-slate-300 border border-slate-300">☐</td>
                                  {!isPsychology && <td className="p-2 border border-slate-300" />}
                                </tr>
                              ))}
                            </Fragment>
                          ))
                        })()}
                      </tbody>
                    </table>
                  </div>

                  {/* Đánh giá chung theo đúng biểu mẫu BM.KTĐBCL */}
                  <div className="rounded-xl border border-[#CBD5E1] overflow-hidden text-xs">
                    <div className="bg-[#003B3A] text-white px-3 py-1.5 font-semibold text-center">
                      ĐÁNH GIÁ CHUNG
                    </div>
                    <div className="divide-y divide-[#E2E8F0]">
                      <div className="grid grid-cols-12">
                        <div className="col-span-4 p-2.5 bg-[#F8FAFC] font-semibold text-[#003B3A] border-r border-[#E2E8F0]">
                          Đánh giá của chuyên môn Mầm non
                        </div>
                        <div className="col-span-8 p-2.5 space-y-2">
                          <div className="h-4 border-b border-dotted border-slate-300" />
                          <div className="h-4 border-b border-dotted border-slate-300" />
                        </div>
                      </div>
                      <div className="grid grid-cols-12">
                        <div className="col-span-4 p-2.5 bg-[#F8FAFC] font-semibold text-[#003B3A] border-r border-[#E2E8F0]">
                          Lưu ý quan trọng <span className="font-normal text-slate-500">(dị ứng, tiền sử bệnh, thói quen đặc biệt cần hỗ trợ...)</span>
                        </div>
                        <div className="col-span-8 p-2.5 space-y-2">
                          <div className="h-4 border-b border-dotted border-slate-300" />
                          <div className="h-4 border-b border-dotted border-slate-300" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {!isPsychology && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                      <div className="font-semibold text-slate-800">
                        Đề nghị tâm lí đánh giá: &nbsp; Có ☐ &nbsp;&nbsp; Không ☐
                      </div>
                      <div className="flex items-center gap-3 text-slate-700 font-medium">
                        <span className="font-bold text-[#003B3A]">DUYỆT:</span>
                        <span>Đạt nhập học chính thức ☐</span>
                        <span>Cần khảo sát lần 2 ☐</span>
                        <span>Chưa đạt ☐</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Signatures */}
              <div className="signs flex justify-between pt-6 text-center text-xs">
                <div className="w-2/5">
                  <div className="font-semibold text-[#003B3A]">
                    {isLetter ? "Bộ phận Tư vấn / Giáo vụ" : isPsychology ? "Chuyên viên / GV Tâm lý" : "Giáo viên khảo sát"}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
                  <div className="h-12" />
                </div>
                <div className="w-2/5">
                  <div className="font-semibold text-[#003B3A]">
                    {isLetter ? (templateData?.directorName || "Giám đốc Điều hành Cơ sở") : "Nhóm trưởng Chuyên môn Mầm non"}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">(Ký xác nhận)</div>
                  <div className="h-12" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
