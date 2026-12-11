"use client"
import { confirmDialog } from "@/lib/confirmDialog";

import { useState, useEffect, useCallback, useMemo } from "react"
import {
  CheckCircle2,
  AlertCircle,
  Plus,
  Link2,
  Trash2,
  ExternalLink,
  MessageSquareText,
  Award,
  Loader2,
  X,
  Filter,
  ShieldCheck,
  Calendar,
  BookOpen,
} from "lucide-react"
import {
  FIVE_CORE_VALUES,
  CORE_VALUE_MAP,
  EVIDENCE_SOURCE_LABELS,
  PORTRAIT_LEVEL_OPTIONS,
  type CoreValueCode,
  type EvidenceSourceType,
  type PortraitEvidenceRecord,
  type PortraitLevelCode,
  type PortraitTimepointOption,
  type ValueSummaryItem,
} from "@/lib/student-portrait/constants"

interface SuggestedSourceItem {
  sourceType: EvidenceSourceType
  sourceId: string
  title: string
  description: string
  date: string | null
  evidenceUrl: string | null
  semester: "HK1" | "HK2"
  alreadyLinked: boolean
}

interface PortraitPayload {
  student: {
    id: string
    studentCode: string
    studentName: string
    className: string
    grade: string
    educationLevel: string
    educationLevelLabel: string
    academicYearId: string
    academicYearName: string
  }
  timepoints: PortraitTimepointOption[]
  activeTimepoint: PortraitTimepointOption
  valueSummaries: ValueSummaryItem[]
  evidences: PortraitEvidenceRecord[]
  suggestedSources: SuggestedSourceItem[]
  permissions: {
    canEdit: boolean
    canApprove: boolean
  }
}

interface StudentPortraitSectionProps {
  studentId: string
  studentCode?: string
  academicYearId?: string
  studentName?: string
  classNameLabel?: string
}

export function StudentPortraitSection({
  studentId,
  studentCode,
  academicYearId,
  studentName,
  classNameLabel,
}: StudentPortraitSectionProps) {
  const [data, setData] = useState<PortraitPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedTimepointKey, setSelectedTimepointKey] = useState<string>("")
  const [filterValueCode, setFilterValueCode] = useState<CoreValueCode | "ALL">("ALL")
  const [filterSource, setFilterSource] = useState<EvidenceSourceType | "ALL">("ALL")

  // Modal: Thêm minh chứng thủ công
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newDescription, setNewDescription] = useState("")
  const [newDate, setNewDate] = useState(() => new Date().toISOString().split("T")[0])
  const [newUrl, setNewUrl] = useState("")
  const [newSemester, setNewSemester] = useState<"HK1" | "HK2">("HK2")
  const [newValueCodes, setNewValueCodes] = useState<CoreValueCode[]>([])
  const [submittingEvidence, setSubmittingEvidence] = useState(false)

  // Modal: Gắn từ dữ liệu sẵn có trên SSM
  const [isSuggestModalOpen, setIsSuggestModalOpen] = useState(false)
  const [linkingSourceId, setLinkingSourceId] = useState<string | null>(null)
  const [suggestTagMap, setSuggestTagMap] = useState<Record<string, CoreValueCode[]>>({})

  // Modal: Nhận xét 5 giá trị / Xếp mức cuối cấp
  const [evalTarget, setEvalTarget] = useState<ValueSummaryItem | null>(null)
  const [evalComment, setEvalComment] = useState("")
  const [evalLevel, setEvalLevel] = useState<PortraitLevelCode | "">("")
  const [savingEval, setSavingEval] = useState(false)

  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const showToast = (type: "success" | "error", text: string) => {
    setToastMsg({ type, text })
    setTimeout(() => setToastMsg(null), 3500)
  }

  const fetchPortrait = useCallback(
    async (timepointKeyOverride?: string) => {
      if (!studentId && !studentCode) return
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams()
        if (studentId) params.set("studentId", studentId)
        if (studentCode) params.set("studentCode", studentCode)
        if (academicYearId) params.set("academicYearId", academicYearId)
        const tpKey = timepointKeyOverride ?? selectedTimepointKey
        if (tpKey) params.set("timepointKey", tpKey)

        const res = await fetch(`/api/student-portrait?${params.toString()}`)
        const json = await res.json()
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Không thể tải dữ liệu Hồ sơ chân dung học sinh.")
        }
        setData(json.data)
        if (!tpKey && json.data?.activeTimepoint?.key) {
          setSelectedTimepointKey(json.data.activeTimepoint.key)
        }
        if (json.data?.activeTimepoint?.semester) {
          setNewSemester(json.data.activeTimepoint.semester)
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Lỗi kết nối máy chủ.")
      } finally {
        setLoading(false)
      }
    },
    [studentId, studentCode, academicYearId, selectedTimepointKey]
  )

  useEffect(() => {
    setSelectedTimepointKey("")
    setFilterValueCode("ALL")
    setFilterSource("ALL")
    fetchPortrait("")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, studentCode, academicYearId])

  const handleTimepointChange = (newKey: string) => {
    setSelectedTimepointKey(newKey)
    fetchPortrait(newKey)
  }

  const filteredEvidences = useMemo(() => {
    if (!data?.evidences) return []
    return data.evidences.filter((ev) => {
      if (filterValueCode !== "ALL" && !ev.valueCodes.includes(filterValueCode)) {
        return false
      }
      if (filterSource !== "ALL" && ev.sourceType !== filterSource) {
        return false
      }
      return true
    })
  }, [data?.evidences, filterValueCode, filterSource])

  const readyCount = useMemo(
    () => (data?.valueSummaries || []).filter((v) => v.isReady).length,
    [data?.valueSummaries]
  )

  const unlinkedSuggestions = useMemo(
    () => (data?.suggestedSources || []).filter((s) => !s.alreadyLinked),
    [data?.suggestedSources]
  )

  const toggleNewValueCode = (code: CoreValueCode) => {
    setNewValueCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  const handleCreateManualEvidence = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!data) return
    if (!newTitle.trim()) {
      showToast("error", "Vui lòng nhập tiêu đề minh chứng.")
      return
    }
    if (newValueCodes.length === 0) {
      showToast("error", "Vui lòng chọn ít nhất 1 trong 5 giá trị cốt lõi.")
      return
    }
    setSubmittingEvidence(true)
    try {
      const res = await fetch("/api/student-portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createEvidence",
          studentId: data.student.id,
          studentCode: data.student.studentCode,
          academicYearId: data.student.academicYearId,
          grade: data.student.grade,
          semester: data.activeTimepoint.semester || newSemester,
          valueCodes: newValueCodes,
          title: newTitle.trim(),
          description: newDescription.trim() || null,
          evidenceDate: newDate || null,
          evidenceUrl: newUrl.trim() || null,
          sourceType: "MANUAL",
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu minh chứng.")
      }
      setIsAddModalOpen(false)
      setNewTitle("")
      setNewDescription("")
      setNewUrl("")
      setNewValueCodes([])
      showToast("success", "Đã thêm minh chứng vào hồ sơ học sinh.")
      await fetchPortrait(data.activeTimepoint.key)
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Lỗi thêm minh chứng.")
    } finally {
      setSubmittingEvidence(false)
    }
  }

  const handleLinkSuggestedSource = async (item: SuggestedSourceItem) => {
    if (!data) return
    const key = `${item.sourceType}:${item.sourceId}`
    const selectedCodes = suggestTagMap[key] || []
    if (selectedCodes.length === 0) {
      showToast("error", "Vui lòng chọn ít nhất 1 giá trị cốt lõi để gắn cho mục này.")
      return
    }
    setLinkingSourceId(key)
    try {
      const res = await fetch("/api/student-portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createEvidence",
          studentId: data.student.id,
          studentCode: data.student.studentCode,
          academicYearId: data.student.academicYearId,
          grade: data.student.grade,
          semester: data.activeTimepoint.semester || item.semester,
          valueCodes: selectedCodes,
          title: item.title,
          description: item.description,
          evidenceDate: item.date,
          evidenceUrl: item.evidenceUrl,
          sourceType: item.sourceType,
          sourceId: item.sourceId,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể gắn minh chứng.")
      }
      showToast("success", "Đã gắn minh chứng từ dữ liệu SSM.")
      await fetchPortrait(data.activeTimepoint.key)
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Lỗi gắn minh chứng.")
    } finally {
      setLinkingSourceId(null)
    }
  }

  const handleDeleteEvidence = async (ev: PortraitEvidenceRecord) => {
    if (!data) return
    if (!(await confirmDialog(`Xóa minh chứng "${ev.title}" khỏi hồ sơ chân dung học sinh?`))) return
    try {
      const res = await fetch("/api/student-portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteEvidence",
          studentId: data.student.id,
          studentCode: data.student.studentCode,
          evidenceId: ev.id,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể xóa minh chứng.")
      }
      showToast("success", "Đã xóa minh chứng.")
      await fetchPortrait(data.activeTimepoint.key)
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Lỗi xóa minh chứng.")
    }
  }

  const openEvaluationModal = (summary: ValueSummaryItem) => {
    setEvalTarget(summary)
    setEvalComment(summary.evaluation?.comment || "")
    setEvalLevel(summary.evaluation?.portraitLevel || "")
  }

  const handleSaveEvaluation = async (status: "SUBMITTED" | "APPROVED") => {
    if (!data || !evalTarget) return
    setSavingEval(true)
    try {
      const res = await fetch("/api/student-portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "saveEvaluation",
          studentId: data.student.id,
          studentCode: data.student.studentCode,
          academicYearId: data.student.academicYearId,
          grade: data.activeTimepoint.grade,
          checkpointKey: data.activeTimepoint.key,
          checkpointType: data.activeTimepoint.checkpointType,
          semester: data.activeTimepoint.semester,
          valueCode: evalTarget.value.code,
          comment: evalComment,
          portraitLevel: data.activeTimepoint.allowsLevelRating ? evalLevel || null : null,
          evidenceCountAtEval: evalTarget.evidenceCount,
          status,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu đánh giá.")
      }
      setEvalTarget(null)
      showToast(
        "success",
        status === "APPROVED"
          ? `Đã phê duyệt giá trị ${evalTarget.value.label}.`
          : `Đã lưu nhận xét giá trị ${evalTarget.value.label}.`
      )
      await fetchPortrait(data.activeTimepoint.key)
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Lỗi lưu nhận xét.")
    } finally {
      setSavingEval(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#00A19A]" />
        <p className="text-sm font-medium">Đang tải Hồ sơ chân dung 5 giá trị và kho minh chứng...</p>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-rose-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
        <button
          onClick={() => fetchPortrait()}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#002928]"
        >
          Thử lại
        </button>
      </div>
    )
  }

  if (!data) return null

  const activeTp = data.activeTimepoint
  const displayStudentName = studentName || data.student.studentName
  const displayClassName = classNameLabel || data.student.className

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between border ${
            toastMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          <span>{toastMsg.text}</span>
          <button onClick={() => setToastMsg(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MASTHEAD + BỘ CHỌN THỜI ĐIỂM */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-[#003B3A]">
                Hồ sơ chân dung 5 giá trị &amp; Kho minh chứng
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#00A19A]/30">
                {activeTp.allowsLevelRating ? "Mốc cuối cấp — Xếp mức" : "Mốc học kỳ — Chỉ nhận xét"}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              Học sinh <span className="font-semibold text-slate-900">{displayStudentName}</span>
              {displayClassName ? <> ({displayClassName})</> : null}. Hồ sơ gồm hai phần:{" "}
              <span className="font-medium text-slate-800">Phần Tổng hợp</span> (thẻ 5 giá trị cốt lõi &amp; học bạ số) và{" "}
              <span className="font-medium text-slate-800">Phần Minh chứng</span>. Chọn &ldquo;Thời điểm&rdquo; để so sánh cách dùng cùng một dữ liệu ở học kỳ (chỉ nhận xét) và ở mốc cuối cấp (xếp mức chân dung).
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 bg-[#F8FAFC] px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] tabular-nums">
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Mức sẵn sàng minh chứng</div>
              <div className="text-sm font-bold text-[#003B3A]">
                {readyCount}/5 giá trị đạt ngưỡng
              </div>
            </div>
            <div className="h-8 w-px bg-[#E2E8F0]" />
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Tổng minh chứng</div>
              <div className="text-sm font-bold text-[#008B85]">{data.evidences.length}</div>
            </div>
          </div>
        </div>

        {/* Bộ chọn Thời điểm */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#F1F5F9]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label
              htmlFor="portrait-timepoint-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Thời điểm
            </label>
            <select
              id="portrait-timepoint-select"
              value={activeTp.key}
              onChange={(e) => handleTimepointChange(e.target.value)}
              className="px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00A19A] min-w-[300px]"
            >
              {data.timepoints.map((tp) => (
                <option key={tp.key} value={tp.key}>
                  {tp.label}
                </option>
              ))}
            </select>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />}
          </div>

          {data.permissions.canEdit && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsSuggestModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#00A19A] text-[#00736E] bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                Gắn từ dữ liệu SSM
                {unlinkedSuggestions.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#003B3A] text-white text-[10px] tabular-nums">
                    {unlinkedSuggestions.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewValueCodes(filterValueCode !== "ALL" ? [filterValueCode] : [])
                  setIsAddModalOpen(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#002928] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm minh chứng
              </button>
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
          <span>{activeTp.modeHint}</span>
        </p>
      </div>

      {/* PHẦN 1: TỔNG HỢP — THẺ 5 GIÁ TRỊ CỐT LÕI */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#003B3A]">
            Phần 1. Tổng hợp thẻ 5 giá trị cốt lõi
          </h3>
          {filterValueCode !== "ALL" && (
            <button
              type="button"
              onClick={() => setFilterValueCode("ALL")}
              className="text-xs font-medium text-[#00736E] hover:underline"
            >
              Xem tất cả 5 giá trị
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {data.valueSummaries.map((item) => {
            const isSelected = filterValueCode === item.value.code
            const levelMeta = item.evaluation?.portraitLevel
              ? PORTRAIT_LEVEL_OPTIONS.find((o) => o.code === item.evaluation?.portraitLevel)
              : null

            return (
              <div
                key={item.value.code}
                onClick={() =>
                  setFilterValueCode((prev) =>
                    prev === item.value.code ? "ALL" : item.value.code
                  )
                }
                className={`cursor-pointer bg-white rounded-xl border border-[#E2E8F0] border-t-4 ${item.value.borderClass} p-3.5 flex flex-col justify-between gap-3 transition-all hover:shadow-sm ${
                  isSelected ? "ring-2 ring-[#00A19A] bg-[#F0FDFA]/30" : ""
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{item.value.label}</h4>
                    {item.evaluation?.status === "APPROVED" && (
                      <span title="Ban Khảo thí đã phê duyệt">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      </span>
                    )}
                  </div>

                  {/* Số lượng minh chứng */}
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 flex items-center justify-between tabular-nums">
                    <span className="text-xs font-semibold text-slate-800">
                      {item.evidenceCount} minh chứng
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Ngưỡng ≥ {item.minRequired}
                    </span>
                  </div>

                  {/* Trạng thái đủ / cần thêm minh chứng */}
                  <div
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 border ${
                      item.isReady
                        ? "bg-emerald-50/80 text-emerald-800 border-emerald-200"
                        : "bg-amber-50/80 text-amber-800 border-amber-200"
                    }`}
                  >
                    {item.isReady ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span>{item.readinessLabel}</span>
                  </div>

                  {/* Mức xếp loại (CHỈ hiển thị khi là mốc cuối cấp) */}
                  {activeTp.allowsLevelRating && (
                    <div className="pt-1">
                      {levelMeta ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${levelMeta.badgeClass}`}
                        >
                          <Award className="w-3 h-3" />
                          {levelMeta.label}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          Chưa xếp mức cuối cấp
                        </span>
                      )}
                    </div>
                  )}

                  {/* Trích dẫn nhận xét */}
                  {item.evaluation?.comment ? (
                    <p className="text-[11px] text-slate-600 line-clamp-3 leading-relaxed border-t border-[#F1F5F9] pt-2">
                      {item.evaluation.comment}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic border-t border-[#F1F5F9] pt-2">
                      Chưa có nhận xét cho thời điểm này
                    </p>
                  )}
                </div>

                {data.permissions.canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      openEvaluationModal(item)
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#CBD5E1] text-slate-700 bg-white hover:border-[#003B3A] hover:text-[#003B3A] transition-colors"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    {activeTp.allowsLevelRating
                      ? item.evaluation
                        ? "Sửa xếp mức & nhận xét"
                        : "Xếp mức cuối cấp"
                      : item.evaluation
                        ? "Sửa nhận xét kỳ"
                        : "Viết nhận xét kỳ"}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* PHẦN 2: KHO MINH CHỨNG (HỒ SƠ HỌC TẬP) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#003B3A]">
              Phần 2. Kho minh chứng học tập
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              ({filteredEvidences.length} mục)
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5" />
              <span>Lọc nguồn:</span>
            </div>
            <select
              value={filterSource}
              onChange={(e) => setFilterSource(e.target.value as EvidenceSourceType | "ALL")}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-slate-700 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="ALL">Tất cả nguồn minh chứng</option>
              {(Object.keys(EVIDENCE_SOURCE_LABELS) as EvidenceSourceType[]).map((src) => (
                <option key={src} value={src}>
                  {EVIDENCE_SOURCE_LABELS[src]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bảng Sổ cái Học thuật chuẩn Sky-Line */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A] text-[11px] font-semibold whitespace-nowrap">
                  <th className="py-3 px-3 text-white w-10 text-center">STT</th>
                  <th className="py-3 px-3 text-white min-w-[220px]">Nội dung minh chứng</th>
                  <th className="py-3 px-3 text-[#5EEAD4] min-w-[180px]">Giá trị gắn kết</th>
                  <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Nguồn dữ liệu</th>
                  <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Thời điểm</th>
                  <th className="py-3 px-3 text-teal-100 whitespace-nowrap">Người xác nhận</th>
                  {data.permissions.canEdit && (
                    <th className="py-3 px-3 text-white text-center w-20">Thao tác</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {filteredEvidences.length === 0 ? (
                  <tr>
                    <td
                      colSpan={data.permissions.canEdit ? 7 : 6}
                      className="py-10 px-4 text-center text-slate-500"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <BookOpen className="w-6 h-6 text-slate-300" />
                        <p className="font-medium text-slate-600">
                          Chưa có minh chứng nào khớp với bộ lọc hiện tại.
                        </p>
                        {data.permissions.canEdit && (
                          <p className="text-[11px] text-slate-400">
                            Sử dụng nút &ldquo;Gắn từ dữ liệu SSM&rdquo; hoặc &ldquo;Thêm minh chứng&rdquo; ở phía trên để bổ sung.
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredEvidences.map((ev, idx) => (
                    <tr
                      key={ev.id}
                      className="transition-colors align-middle hover:bg-[#F8FAFC]"
                    >
                      <td className="py-3 px-3 text-center text-slate-500 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        {ev.description && (
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                            {ev.description}
                          </p>
                        )}
                        {ev.evidenceUrl && (
                          <a
                            href={ev.evidenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#00736E] hover:underline mt-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Xem tệp / liên kết minh chứng
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {ev.valueCodes.map((code) => {
                            const meta = CORE_VALUE_MAP[code]
                            if (!meta) return null
                            return (
                              <span
                                key={code}
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.badgeBgClass} ${meta.badgeTextClass}`}
                              >
                                {meta.label}
                              </span>
                            )
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {EVIDENCE_SOURCE_LABELS[ev.sourceType] || ev.sourceType}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        <div>
                          {ev.semester === "HK1" ? "HK I" : "HK II"} — Lớp {ev.grade}
                        </div>
                        {ev.evidenceDate && (
                          <div className="text-[10px] text-slate-400">{ev.evidenceDate}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {ev.verifiedByName || ev.createdByName || "—"}
                      </td>
                      {data.permissions.canEdit && (
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteEvidence(ev)}
                            title="Xóa minh chứng"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL 1: THÊM MINH CHỨNG THỦ CÔNG */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white">
              <h4 className="text-sm font-bold">Thêm minh chứng vào hồ sơ học sinh</h4>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-teal-100 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateManualEvidence} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gắn với 5 giá trị cốt lõi (chọn 1 hoặc nhiều)
                </label>
                <div className="flex flex-wrap gap-2">
                  {FIVE_CORE_VALUES.map((val) => {
                    const checked = newValueCodes.includes(val.code)
                    return (
                      <button
                        key={val.code}
                        type="button"
                        onClick={() => toggleNewValueCode(val.code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          checked
                            ? "bg-[#003B3A] text-white border-[#003B3A]"
                            : "bg-white text-slate-700 border-[#CBD5E1] hover:border-[#00A19A]"
                        }`}
                      >
                        {val.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tiêu đề minh chứng
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ví dụ: Chủ động hỗ trợ bạn hoàn thành bài thuyết trình nhóm"
                  className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả biểu hiện / kết quả cụ thể
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Mô tả ngắn gọn bối cảnh, hành vi quan sát được hoặc sản phẩm học tập..."
                  className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Học kỳ ghi nhận
                  </label>
                  <select
                    value={activeTp.semester || newSemester}
                    onChange={(e) => setNewSemester(e.target.value as "HK1" | "HK2")}
                    disabled={Boolean(activeTp.semester)}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl bg-white disabled:bg-slate-50"
                  >
                    <option value="HK1">Học kỳ I</option>
                    <option value="HK2">Học kỳ II</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngày ghi nhận
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Liên kết tệp / sản phẩm minh chứng (không bắt buộc)
                </label>
                <input
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingEvidence}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#002928] disabled:opacity-60"
                >
                  {submittingEvidence && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Lưu minh chứng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: GẮN MINH CHỨNG TỪ DỮ LIỆU SSM SẴN CÓ */}
      {isSuggestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div>
                <h4 className="text-sm font-bold">Gắn minh chứng từ dữ liệu SSM sẵn có</h4>
                <p className="text-[11px] text-teal-100 mt-0.5">
                  Chọn giá trị cốt lõi phù hợp để đưa hoạt động trải nghiệm, thành tích, tự phản chiếu hoặc mục tiêu cố vấn vào kho minh chứng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSuggestModalOpen(false)}
                className="text-teal-100 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 flex-1">
              {unlinkedSuggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Không còn bản ghi chưa gắn từ các phân hệ khác cho học sinh này.
                </div>
              ) : (
                unlinkedSuggestions.map((item) => {
                  const key = `${item.sourceType}:${item.sourceId}`
                  const selected = suggestTagMap[key] || []
                  const isBusy = linkingSourceId === key
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-[#E2E8F0] p-3.5 space-y-2.5 bg-[#F8FAFC]/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white border border-[#CBD5E1] text-slate-600 mb-1">
                            {EVIDENCE_SOURCE_LABELS[item.sourceType]}
                          </span>
                          <div className="text-xs font-bold text-slate-900">{item.title}</div>
                          <p className="text-[11px] text-slate-600 mt-0.5">{item.description}</p>
                        </div>
                        {item.date && (
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {item.date}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                        <div className="flex flex-wrap gap-1.5">
                          {FIVE_CORE_VALUES.map((val) => {
                            const active = selected.includes(val.code)
                            return (
                              <button
                                key={val.code}
                                type="button"
                                onClick={() => {
                                  setSuggestTagMap((prev) => {
                                    const cur = prev[key] || []
                                    return {
                                      ...prev,
                                      [key]: cur.includes(val.code)
                                        ? cur.filter((c) => c !== val.code)
                                        : [...cur, val.code],
                                    }
                                  })
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                  active
                                    ? "bg-[#003B3A] text-white border-[#003B3A]"
                                    : "bg-white text-slate-600 border-[#CBD5E1] hover:border-[#00A19A]"
                                }`}
                              >
                                {val.label}
                              </button>
                            )
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={isBusy || selected.length === 0}
                          onClick={() => handleLinkSuggestedSource(item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#008B85] text-white hover:bg-[#00736E] disabled:opacity-50 shrink-0"
                        >
                          {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                          Gắn vào hồ sơ
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: NHẬN XÉT 5 GIÁ TRỊ (HỌC KỲ) / XẾP MỨC CHÂN DUNG (CUỐI CẤP) */}
      {evalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white">
              <div>
                <h4 className="text-sm font-bold">
                  {activeTp.allowsLevelRating ? "Xếp mức chân dung cuối cấp" : "Nhận xét học kỳ"} —{" "}
                  {evalTarget.value.label}
                </h4>
                <p className="text-[11px] text-teal-100 mt-0.5">{activeTp.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setEvalTarget(null)}
                className="text-teal-100 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {!evalTarget.isReady && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    Hiện mới có <strong className="tabular-nums">{evalTarget.evidenceCount}</strong> minh chứng
                    (ngưỡng khuyến nghị ≥ <strong className="tabular-nums">{evalTarget.minRequired}</strong>).
                    Bạn nên bổ sung minh chứng để nhận xét có căn cứ đầy đủ hơn.
                  </div>
                </div>
              )}

              {/* Danh sách minh chứng liên quan đến giá trị này */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5 max-h-36 overflow-y-auto">
                <div className="text-[11px] font-semibold text-slate-600">
                  Minh chứng đã gắn cho giá trị {evalTarget.value.label} ({evalTarget.evidenceCount}):
                </div>
                {data.evidences.filter((e) => e.valueCodes.includes(evalTarget.value.code)).length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">Chưa có minh chứng nào.</p>
                ) : (
                  data.evidences
                    .filter((e) => e.valueCodes.includes(evalTarget.value.code))
                    .map((ev) => (
                      <div key={ev.id} className="text-[11px] text-slate-700 flex items-start gap-1.5">
                        <span className="text-[#008B85] font-bold">•</span>
                        <span>
                          <strong className="font-semibold">{ev.title}</strong>
                          {ev.evidenceDate ? ` (${ev.evidenceDate})` : ""}
                        </span>
                      </div>
                    ))
                )}
              </div>

              {/* Chỉ hiện chọn xếp mức khi là MỐC CUỐI CẤP */}
              {activeTp.allowsLevelRating ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mức đạt so với Chân dung học sinh cuối cấp
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {PORTRAIT_LEVEL_OPTIONS.map((opt) => (
                      <label
                        key={opt.code}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          evalLevel === opt.code
                            ? "border-[#003B3A] bg-[#F0FDFA]/60"
                            : "border-[#E2E8F0] hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="portraitLevel"
                          value={opt.code}
                          checked={evalLevel === opt.code}
                          onChange={() => setEvalLevel(opt.code)}
                          className="mt-0.5 accent-[#003B3A]"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                          <div className="text-[11px] text-slate-500">{opt.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 bg-slate-50 border border-[#E2E8F0] rounded-lg px-3 py-2">
                  Quy định mốc học kỳ: <strong>chỉ viết nhận xét định tính, không xếp mức</strong>. Dữ liệu minh chứng sẽ tự động tích lũy để xếp mức ở mốc cuối cấp.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nhận xét về sự tiến bộ của học sinh
                </label>
                <textarea
                  rows={4}
                  value={evalComment}
                  onChange={(e) => setEvalComment(e.target.value)}
                  placeholder={`Nhận xét cụ thể về biểu hiện và sự tiến bộ ở giá trị ${evalTarget.value.label}...`}
                  className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setEvalTarget(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingEval}
                  onClick={() => handleSaveEvaluation("SUBMITTED")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#008B85] text-white hover:bg-[#00736E] disabled:opacity-60"
                >
                  {savingEval && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Lưu nhận xét
                </button>
                {data.permissions.canApprove && (
                  <button
                    type="button"
                    disabled={savingEval}
                    onClick={() => handleSaveEvaluation("APPROVED")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#002928] disabled:opacity-60"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Ban Khảo thí duyệt
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
