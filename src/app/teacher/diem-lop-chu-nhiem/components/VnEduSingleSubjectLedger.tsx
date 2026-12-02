"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Save,
  Sparkles,
  Unlock,
  UserCheck,
  X,
} from "lucide-react"
import * as XLSX from "xlsx"
import toast from "react-hot-toast"

interface VnEduSingleSubjectLedgerProps {
  classInfo: any
  subject: any
  students: any[]
  selectedPeriod: string
  periodLabel: string
  academicYearId: string
  onBackToAllSubjects: () => void
  onSaved?: () => void
}

const SAMPLE_REMARKS_BY_BAND = [
  { id: "GIOI", label: "Giỏi / Tốt (8.0 – 10 hoặc T)", text: "Hoàn thành tốt nội dung môn học, chủ động và tích cực phát biểu xây dựng bài." },
  { id: "KHA", label: "Khá / Hoàn thành (6.5 – <8.0 hoặc H)", text: "Nắm vững kiến thức cơ bản, có ý thức học tập tốt; cần rèn thêm kỹ năng vận dụng." },
  { id: "TB", label: "Trung bình / Đạt (5.0 – <6.5 hoặc Đ)", text: "Hoàn thành yêu cầu cơ bản của môn học; cần tập trung ôn luyện và làm bài đầy đủ hơn." },
  { id: "YEU", label: "Cần cố gắng (<5.0, C hoặc CĐ)", text: "Cần cố gắng nhiều hơn, chú ý nghe giảng và ôn tập lại kiến thức trọng tâm cùng giáo viên." },
]

function formatScoreVal(val: any): string {
  if (val === undefined || val === null) return ""
  const s = String(val).trim()
  if (s === "") return ""
  return s
}

function formatScoreDisplay(val: any): string {
  if (val === undefined || val === null) return ""
  const s = String(val).trim()
  if (s === "") return ""
  const n = Number(s.replace(",", "."))
  if (!Number.isNaN(n)) return Number.isInteger(n) ? String(n) : n.toFixed(1)
  return s
}

function formatRatingBadge(rating: string | null | undefined) {
  if (!rating) return <span className="text-slate-300">—</span>
  const up = String(rating).trim().toUpperCase()
  if (up === "T" || up === "Đ" || up === "DAT") {
    return (
      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
        {rating}
      </span>
    )
  }
  if (up === "H") {
    return (
      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] font-bold text-[11px]">
        {rating}
      </span>
    )
  }
  if (up === "C" || up === "CĐ" || up === "CD") {
    return (
      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px]">
        {rating}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px]">
      {rating}
    </span>
  )
}

export function VnEduSingleSubjectLedger({
  classInfo,
  subject,
  students,
  selectedPeriod,
  periodLabel,
  academicYearId,
  onBackToAllSubjects,
  onSaved,
}: VnEduSingleSubjectLedgerProps) {
  const levelCode = String(classInfo?.levelCode || "THPT").toUpperCase()
  const isPrimary = levelCode === "TIEU_HOC"
  const cfg = subject?.config || {}
  const isCommentOnly = Boolean(cfg.isCommentOnly || cfg.evaluationMode === "RATING_ONLY")
  const hasPrimaryTestColumn = Boolean(cfg.hasPrimaryTestColumn)
  const txCount = Math.min(4, Math.max(2, Number(cfg.txCount || 4)))
  const isLocked = Boolean(cfg.isLocked)
  const canEdit = Boolean(cfg.canEdit) && !isLocked

  // Editable draft state keyed by studentId
  const [drafts, setDrafts] = useState<Record<string, any>>({})
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showSampleModal, setShowSampleModal] = useState(false)
  const [sampleOverwrite, setSampleOverwrite] = useState(false)
  const [showCopyHk2Modal, setShowCopyHk2Modal] = useState(false)
  const [copyHk2Overwrite, setCopyHk2Overwrite] = useState(false)

  useEffect(() => {
    const next: Record<string, any> = {}
    students.forEach((st) => {
      const g = st.subjectGrades?.[subject.id] || {}
      const comp = g.componentScores || {}
      next[st.studentId] = {
        tx1: formatScoreVal(comp.tx1 ?? comp.col0),
        tx2: formatScoreVal(comp.tx2 ?? comp.col1),
        tx3: formatScoreVal(comp.tx3 ?? comp.col2),
        tx4: formatScoreVal(comp.tx4 ?? comp.col3),
        gk: formatScoreVal(comp.gk ?? comp.ĐĐGgk ?? comp.col4),
        ck: formatScoreVal(comp.ck ?? comp.ĐĐGck ?? comp.col5),
        score: g.score !== null && g.score !== undefined ? String(g.score) : "",
        ratingValue: g.ratingValue ? String(g.ratingValue) : "",
        retestScore: g.retestScore !== null && g.retestScore !== undefined ? String(g.retestScore) : "",
        retestRating: g.retestRating ? String(g.retestRating) : "",
        notes: g.notes ? String(g.notes) : "",
        remark: g.remark ? String(g.remark) : "",
        tbHk1: g.tbHk1 !== null && g.tbHk1 !== undefined ? String(g.tbHk1) : "",
        tbHk2: g.tbHk2 !== null && g.tbHk2 !== undefined ? String(g.tbHk2) : "",
        tbCn: g.tbCn !== null && g.tbCn !== undefined ? String(g.tbCn) : "",
        hk2Remark: g.hk2Remark ? String(g.hk2Remark) : "",
      }
    })
    setDrafts(next)
    setDirty(false)
  }, [students, subject?.id, selectedPeriod])

  const updateCell = (studentId: string, field: string, value: string) => {
    if (!canEdit) return
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [field]: value,
      },
    }))
    setDirty(true)
  }

  // Copy HK2 remarks preview (for Cả năm)
  const copyHk2Candidates = useMemo(() => {
    return students.filter((st) => {
      const d = drafts[st.studentId]
      if (!d?.hk2Remark) return false
      if (copyHk2Overwrite) return true
      return !String(d.remark || "").trim()
    })
  }, [students, drafts, copyHk2Overwrite])

  const handleApplyCopyHk2 = () => {
    if (!canEdit) return
    let count = 0
    setDrafts((prev) => {
      const next = { ...prev }
      students.forEach((st) => {
        const cur = next[st.studentId]
        if (!cur?.hk2Remark) return
        if (!copyHk2Overwrite && String(cur.remark || "").trim()) return
        next[st.studentId] = { ...cur, remark: cur.hk2Remark }
        count++
      })
      return next
    })
    if (count > 0) setDirty(true)
    setShowCopyHk2Modal(false)
    toast.success(`Đã sao chép nhận xét học kỳ 2 cho ${count} học sinh. Nhấn "Lưu sổ điểm" để ghi nhận.`)
  }

  const handleApplySampleRemark = (bandId: string, text: string) => {
    if (!canEdit) return
    let count = 0
    setDrafts((prev) => {
      const next = { ...prev }
      students.forEach((st) => {
        const cur = next[st.studentId]
        if (!cur) return
        if (!sampleOverwrite && String(cur.remark || "").trim()) return
        const numScore = cur.score !== "" && !Number.isNaN(Number(cur.score)) ? Number(cur.score) : null
        const rUp = String(cur.ratingValue || "").toUpperCase()
        let match = false
        if (bandId === "GIOI") match = (numScore !== null && numScore >= 8.0) || rUp === "T"
        else if (bandId === "KHA") match = (numScore !== null && numScore >= 6.5 && numScore < 8.0) || rUp === "H"
        else if (bandId === "TB") match = (numScore !== null && numScore >= 5.0 && numScore < 6.5) || rUp === "Đ" || rUp === "DAT"
        else if (bandId === "YEU") match = (numScore !== null && numScore < 5.0) || rUp === "C" || rUp === "CĐ" || rUp === "CD"
        if (match) {
          next[st.studentId] = { ...cur, remark: text }
          count++
        }
      })
      return next
    })
    if (count > 0) setDirty(true)
    setShowSampleModal(false)
    toast.success(`Đã áp dụng nhận xét mẫu cho ${count} học sinh.`)
  }

  const handleSave = async () => {
    if (!canEdit || saving) return
    try {
      setSaving(true)
      const entriesPayload = students.map((st) => {
        const d = drafts[st.studentId] || {}
        const g = st.subjectGrades?.[subject.id] || {}
        const nextComp: Record<string, any> = { ...(g.componentScores || {}) }

        if (!isPrimary && (selectedPeriod === "HK1" || selectedPeriod === "HK2")) {
          nextComp.tx1 = d.tx1
          nextComp.col0 = d.tx1
          nextComp.tx2 = d.tx2
          nextComp.col1 = d.tx2
          if (txCount >= 3) { nextComp.tx3 = d.tx3; nextComp.col2 = d.tx3 }
          if (txCount >= 4) { nextComp.tx4 = d.tx4; nextComp.col3 = d.tx4 }
          nextComp.gk = d.gk
          nextComp[`col${txCount}`] = d.gk
          nextComp.ck = d.ck
          nextComp[`col${txCount + 1}`] = d.ck
        } else if (!isPrimary && (selectedPeriod === "GK1" || selectedPeriod === "GK2")) {
          nextComp.gk = d.score
          nextComp.col4 = d.score
        } else if (!isPrimary && (selectedPeriod === "CK1" || selectedPeriod === "CK2")) {
          nextComp.ck = d.score
          nextComp.col5 = d.score
        } else if (selectedPeriod === "CN" || (isPrimary && selectedPeriod === "CK2")) {
          if (d.retestScore !== "") nextComp.ktl = d.retestScore
          if (d.retestRating !== "") nextComp.xl_ktl = d.retestRating
          if (d.notes !== "") nextComp.note = d.notes
        }

        const parsedComposite =
          d.score !== "" && !Number.isNaN(Number(String(d.score).replace(",", ".")))
            ? Number(String(d.score).replace(",", "."))
            : null

        return {
          studentId: st.studentId,
          componentScores: nextComp,
          compositeScore: parsedComposite,
          ratingValue: d.ratingValue || null,
          remark: d.remark || "",
        }
      })

      const res = await fetch("/api/teacher/grade-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: classInfo?.id,
          subjectId: subject?.id,
          academicYearId,
          evaluationPeriod: selectedPeriod,
          configId: cfg.configId || null,
          entries: entriesPayload,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu sổ điểm (kiểm tra quyền hoặc trạng thái khóa sổ)")
      }
      setDirty(false)
      toast.success("Đã lưu sổ điểm chi tiết thành công!")
      onSaved?.()
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khi lưu sổ điểm")
    } finally {
      setSaving(false)
    }
  }

  // Export single-subject vnEdu Excel
  const handleExportSingleSubjectExcel = () => {
    const rows = students.map((st, idx) => {
      const d = drafts[st.studentId] || {}
      const base: Record<string, any> = {
        "STT": idx + 1,
        "Mã HS": st.studentCode,
        "Họ và tên": st.studentName,
        "Ngày sinh": st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "",
      }

      if (selectedPeriod === "KSĐN") {
        base["Kết quả KSĐN"] = d.score !== "" ? d.score : d.ratingValue || ""
        base["Nhận xét KSĐN"] = d.remark || ""
      } else if (isPrimary) {
        const remarkHeader = selectedPeriod === "GK1" || selectedPeriod === "GK2" ? "Nhận xét giữa kỳ" : "Nhận xét cuối kỳ"
        base[remarkHeader] = d.remark || ""
        if (selectedPeriod === "CK2" || selectedPeriod === "CN") {
          if (hasPrimaryTestColumn) base["KT CN"] = d.score
          base["XL CN"] = d.ratingValue
          if (hasPrimaryTestColumn) base["KT CN sau kiểm tra lại"] = d.retestScore
          base["XL CN sau kiểm tra lại"] = d.retestRating
        } else {
          if (hasPrimaryTestColumn) base[`KT ${selectedPeriod}`] = d.score
          base[`XL ${selectedPeriod}`] = d.ratingValue
        }
      } else if (selectedPeriod === "HK1" || selectedPeriod === "HK2") {
        base["TX1"] = d.tx1
        base["TX2"] = d.tx2
        if (txCount >= 3) base["TX3"] = d.tx3
        if (txCount >= 4) base["TX4"] = d.tx4
        base["ĐĐGgk"] = d.gk
        base["ĐĐGck"] = d.ck
        base[isCommentOnly ? "Mức đạt (Đ/CĐ)" : "ĐTBmhk"] = isCommentOnly ? d.ratingValue : d.score
        base["Nhận xét"] = d.remark || ""
      } else if (selectedPeriod === "CN") {
        base["TBHK1"] = d.tbHk1
        base["TBHK2"] = d.tbHk2
        base["TB cả năm"] = d.tbCn || d.score
        base["Điểm kiểm tra lại"] = d.retestScore
        base["Ghi chú"] = d.notes
        base["Nhận xét"] = d.remark || ""
      } else {
        const colLabel =
          selectedPeriod === "GK1" || selectedPeriod === "GK2"
            ? isCommentOnly ? `Mức đạt ${selectedPeriod}` : `ĐĐGgk (${selectedPeriod})`
            : isCommentOnly ? `Mức đạt ${selectedPeriod}` : `ĐĐGck (${selectedPeriod})`
        base[colLabel] = isCommentOnly ? d.ratingValue : d.score
        base["Nhận xét"] = d.remark || ""
      }

      return base
    })

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, "SoDiemChiTiet")
    XLSX.writeFile(wb, `SoDiem_${classInfo?.className || "Lop"}_${subject?.code || "Mon"}_${selectedPeriod}.xlsx`)
  }

  const txIndexes = Array.from({ length: txCount }, (_, i) => i + 1)
  const isSecondarySemester = !isPrimary && (selectedPeriod === "HK1" || selectedPeriod === "HK2")

  return (
    <div className="space-y-3">
      {/* Compact vnEdu Subject Ledger Header Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onBackToAllSubjects}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-700 font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Tất cả môn</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
            <span className="font-bold text-[#003B3A]">{classInfo?.className}</span>
            <span className="text-slate-300">·</span>
            <span className="font-bold text-[#00736E]">{subject?.name}</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold">{periodLabel}</span>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1 text-slate-600">
              <UserCheck className="w-3.5 h-3.5 text-[#008B85]" />
              GV: <strong className="text-slate-800">{subject?.teacherName || "Chưa phân công"}</strong>
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
              canEdit
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-slate-50 border-slate-200 text-slate-600"
            }`}
          >
            {canEdit ? "Có quyền nhập / sửa" : "Chỉ xem (GVCN)"}
          </span>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
              isLocked
                ? "bg-amber-50 border-amber-200 text-amber-800"
                : "bg-[#F0FDFA] border-[#CCFBF1] text-[#00736E]"
            }`}
          >
            {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{isLocked ? "Sổ đã khóa" : "Sổ đang mở"}</span>
          </span>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setShowSampleModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 border border-[#CCFBF1] text-[#00736E] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Nhận xét mẫu</span>
              </button>

              {selectedPeriod === "CN" && (
                <button
                  type="button"
                  onClick={() => setShowCopyHk2Modal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép nhận xét HK2</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !dirty}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#005B58] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>{saving ? "Đang lưu..." : "Lưu sổ điểm"}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportSingleSubjectExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel môn</span>
          </button>
        </div>
      </div>

      {/* vnEdu Detailed Gradebook Table (Sticky header + Sticky 4 ID columns) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead className="bg-[#003B3A] text-white sticky top-0 z-20">
              <tr className="text-[11px] font-semibold whitespace-nowrap">
                <th
                  rowSpan={isSecondarySemester ? 2 : 1}
                  className="py-2.5 px-2 text-center w-10 sticky left-0 z-30 bg-[#003B3A] text-teal-100 border-r border-white/10"
                >
                  STT
                </th>
                <th
                  rowSpan={isSecondarySemester ? 2 : 1}
                  className="py-2.5 px-2.5 w-24 sticky left-10 z-30 bg-[#003B3A] text-teal-100 border-r border-white/10"
                >
                  Mã HS
                </th>
                <th
                  rowSpan={isSecondarySemester ? 2 : 1}
                  className="py-2.5 px-3 min-w-[165px] sticky left-[136px] z-30 bg-[#003B3A] text-white border-r border-white/10"
                >
                  Họ và tên
                </th>
                <th
                  rowSpan={isSecondarySemester ? 2 : 1}
                  className="py-2.5 px-2.5 w-24 text-center bg-[#003B3A] text-teal-100 border-r border-white/15"
                >
                  Ngày sinh
                </th>

                {/* 1. KSĐN */}
                {selectedPeriod === "KSĐN" && (
                  <>
                    <th className="py-2.5 px-3 text-center w-28 text-[#5EEAD4] border-r border-white/10">
                      Kết quả KSĐN
                    </th>
                    <th className="py-2.5 px-3 text-white min-w-[260px]">Nhận xét KSĐN</th>
                  </>
                )}

                {/* 2. Tiểu học (TT27) */}
                {selectedPeriod !== "KSĐN" && isPrimary && (
                  <>
                    <th className="py-2.5 px-3 text-white min-w-[260px] border-r border-white/10">
                      {selectedPeriod === "GK1" || selectedPeriod === "GK2"
                        ? "Nhận xét giữa kỳ"
                        : "Nhận xét cuối kỳ"}
                    </th>
                    {selectedPeriod === "CK2" || selectedPeriod === "CN" ? (
                      <>
                        {hasPrimaryTestColumn && (
                          <th className="py-2.5 px-2.5 text-center w-20 text-[#5EEAD4] border-r border-white/10">
                            KT CN
                          </th>
                        )}
                        <th className="py-2.5 px-2.5 text-center w-20 text-[#5EEAD4] border-r border-white/10">
                          XL CN
                        </th>
                        {hasPrimaryTestColumn && (
                          <th className="py-2.5 px-2.5 text-center w-28 text-teal-100 border-r border-white/10">
                            KT CN sau KTL
                          </th>
                        )}
                        <th className="py-2.5 px-2.5 text-center w-28 text-teal-100">
                          XL CN sau KTL
                        </th>
                      </>
                    ) : (
                      <>
                        {hasPrimaryTestColumn && (
                          <th className="py-2.5 px-2.5 text-center w-24 text-[#5EEAD4] border-r border-white/10">
                            KT {selectedPeriod}
                          </th>
                        )}
                        <th className="py-2.5 px-2.5 text-center w-24 text-[#5EEAD4]">
                          XL {selectedPeriod}
                        </th>
                      </>
                    )}
                  </>
                )}

                {/* 3. THCS/THPT — Học kỳ 1 hoặc 2 (Full vnEdu layout) */}
                {isSecondarySemester && (
                  <>
                    <th
                      colSpan={txCount}
                      className="py-2 px-2 text-center text-teal-100 border-r border-b border-white/10"
                    >
                      ĐĐGtx
                    </th>
                    <th rowSpan={2} className="py-2.5 px-2.5 text-center w-16 text-[#5EEAD4] border-r border-white/10">
                      ĐĐGgk
                    </th>
                    <th rowSpan={2} className="py-2.5 px-2.5 text-center w-16 text-[#5EEAD4] border-r border-white/10">
                      ĐĐGck
                    </th>
                    <th rowSpan={2} className="py-2.5 px-2.5 text-center w-24 text-[#5EEAD4] border-r border-white/10">
                      {isCommentOnly ? "Mức đạt (Đ/CĐ)" : "ĐTBmhk"}
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 text-white min-w-[240px]">
                      Nhận xét
                    </th>
                  </>
                )}

                {/* 4. THCS/THPT — Giữa kỳ hoặc Cuối kỳ */}
                {!isPrimary && (selectedPeriod === "GK1" || selectedPeriod === "GK2" || selectedPeriod === "CK1" || selectedPeriod === "CK2") && (
                  <>
                    <th className="py-2.5 px-3 text-center w-32 text-[#5EEAD4] border-r border-white/10">
                      {isCommentOnly
                        ? `Mức đạt ${selectedPeriod} (Đ/CĐ)`
                        : selectedPeriod === "GK1" || selectedPeriod === "GK2"
                          ? `Điểm ĐĐGgk (${selectedPeriod})`
                          : `Điểm ĐĐGck (${selectedPeriod})`}
                    </th>
                    <th className="py-2.5 px-3 text-white min-w-[280px]">
                      Nhận xét ({selectedPeriod})
                    </th>
                  </>
                )}

                {/* 5. THCS/THPT — Cả năm */}
                {!isPrimary && selectedPeriod === "CN" && (
                  <>
                    <th className="py-2.5 px-2.5 text-center w-20 text-teal-100 border-r border-white/10">TBHK1</th>
                    <th className="py-2.5 px-2.5 text-center w-20 text-teal-100 border-r border-white/10">TBHK2</th>
                    <th className="py-2.5 px-2.5 text-center w-24 text-[#5EEAD4] border-r border-white/10">TB cả năm</th>
                    <th className="py-2.5 px-2.5 text-center w-28 text-teal-100 border-r border-white/10">Điểm KTL</th>
                    <th className="py-2.5 px-3 text-teal-100 min-w-[150px] border-r border-white/10">Ghi chú</th>
                    <th className="py-2.5 px-3 text-white min-w-[240px]">Nhận xét</th>
                  </>
                )}
              </tr>

              {isSecondarySemester && (
                <tr className="text-[10.5px] font-semibold bg-[#004A48] whitespace-nowrap">
                  {txIndexes.map((n) => (
                    <th
                      key={`tx-h-${n}`}
                      className="py-1.5 px-2 text-center text-[#CCFBF1] border-r border-white/10 w-14"
                    >
                      TX{n}
                    </th>
                  ))}
                </tr>
              )}
            </thead>

            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {students.map((st, idx) => {
                const d = drafts[st.studentId] || {}
                const dobStr = st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "—"
                return (
                  <tr key={st.studentId} className="hover:bg-[#F8FAFC] transition-colors align-middle">
                    <td className="py-2 px-2 text-center font-semibold text-slate-500 sticky left-0 z-10 bg-white border-r border-[#E2E8F0]">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-2.5 font-medium text-slate-600 sticky left-10 z-10 bg-white border-r border-[#E2E8F0]">
                      {st.studentCode}
                    </td>
                    <td className="py-2 px-3 font-bold text-[#003B3A] sticky left-[136px] z-10 bg-white border-r border-[#E2E8F0] whitespace-nowrap">
                      {st.studentName}
                    </td>
                    <td className="py-2 px-2.5 text-center text-slate-500 border-r border-[#E2E8F0] whitespace-nowrap">
                      {dobStr}
                    </td>

                    {/* 1. KSĐN */}
                    {selectedPeriod === "KSĐN" && (
                      <>
                        <td className="py-2 px-2.5 text-center border-r border-[#E2E8F0] font-bold text-[#003B3A]">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.score ?? ""}
                              onChange={(e) => updateCell(st.studentId, "score", e.target.value)}
                              className="w-16 text-center px-1.5 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : formatScoreDisplay(d.score) !== "" ? (
                            formatScoreDisplay(d.score)
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.remark ?? ""}
                              onChange={(e) => updateCell(st.studentId, "remark", e.target.value)}
                              placeholder="Nhập nhận xét KSĐN..."
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : (
                            d.remark || <span className="text-slate-300 italic">Chưa nhập</span>
                          )}
                        </td>
                      </>
                    )}

                    {/* 2. Tiểu học (TT27) */}
                    {selectedPeriod !== "KSĐN" && isPrimary && (
                      <>
                        <td className="py-2 px-3 border-r border-[#E2E8F0] text-slate-700">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.remark ?? ""}
                              onChange={(e) => updateCell(st.studentId, "remark", e.target.value)}
                              placeholder="Nhập nhận xét..."
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : (
                            d.remark || <span className="text-slate-300 italic">Chưa nhập</span>
                          )}
                        </td>

                        {selectedPeriod === "CK2" || selectedPeriod === "CN" ? (
                          <>
                            {hasPrimaryTestColumn && (
                              <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-bold text-[#003B3A]">
                                {canEdit ? (
                                  <input
                                    type="text"
                                    value={d.score ?? ""}
                                    onChange={(e) => updateCell(st.studentId, "score", e.target.value)}
                                    className="w-14 text-center px-1 py-1 rounded border border-slate-200 bg-[#F8FAFC]"
                                  />
                                ) : formatScoreDisplay(d.score) !== "" ? (
                                  formatScoreDisplay(d.score)
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            )}
                            <td className="py-2 px-2 text-center border-r border-[#E2E8F0]">
                              {canEdit ? (
                                <select
                                  value={d.ratingValue ?? ""}
                                  onChange={(e) => updateCell(st.studentId, "ratingValue", e.target.value)}
                                  className="px-1.5 py-1 rounded border border-slate-200 bg-[#F8FAFC] text-xs font-bold"
                                >
                                  <option value="">—</option>
                                  <option value="T">T</option>
                                  <option value="H">H</option>
                                  <option value="C">C</option>
                                </select>
                              ) : (
                                formatRatingBadge(d.ratingValue)
                              )}
                            </td>
                            {hasPrimaryTestColumn && (
                              <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-semibold text-slate-700">
                                {canEdit ? (
                                  <input
                                    type="text"
                                    value={d.retestScore ?? ""}
                                    onChange={(e) => updateCell(st.studentId, "retestScore", e.target.value)}
                                    className="w-14 text-center px-1 py-1 rounded border border-slate-200 bg-[#F8FAFC]"
                                  />
                                ) : formatScoreDisplay(d.retestScore) !== "" ? (
                                  formatScoreDisplay(d.retestScore)
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            )}
                            <td className="py-2 px-2 text-center">
                              {canEdit ? (
                                <select
                                  value={d.retestRating ?? ""}
                                  onChange={(e) => updateCell(st.studentId, "retestRating", e.target.value)}
                                  className="px-1.5 py-1 rounded border border-slate-200 bg-[#F8FAFC] text-xs font-bold"
                                >
                                  <option value="">—</option>
                                  <option value="T">T</option>
                                  <option value="H">H</option>
                                  <option value="C">C</option>
                                </select>
                              ) : (
                                formatRatingBadge(d.retestRating)
                              )}
                            </td>
                          </>
                        ) : (
                          <>
                            {hasPrimaryTestColumn && (
                              <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-bold text-[#003B3A]">
                                {canEdit ? (
                                  <input
                                    type="text"
                                    value={d.score ?? ""}
                                    onChange={(e) => updateCell(st.studentId, "score", e.target.value)}
                                    className="w-14 text-center px-1 py-1 rounded border border-slate-200 bg-[#F8FAFC]"
                                  />
                                ) : formatScoreDisplay(d.score) !== "" ? (
                                  formatScoreDisplay(d.score)
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            )}
                            <td className="py-2 px-2 text-center">
                              {canEdit ? (
                                <select
                                  value={d.ratingValue ?? ""}
                                  onChange={(e) => updateCell(st.studentId, "ratingValue", e.target.value)}
                                  className="px-1.5 py-1 rounded border border-slate-200 bg-[#F8FAFC] text-xs font-bold"
                                >
                                  <option value="">—</option>
                                  <option value="T">T</option>
                                  <option value="H">H</option>
                                  <option value="C">C</option>
                                </select>
                              ) : (
                                formatRatingBadge(d.ratingValue)
                              )}
                            </td>
                          </>
                        )}
                      </>
                    )}

                    {/* 3. THCS/THPT — Học kỳ 1 hoặc 2 */}
                    {isSecondarySemester && (
                      <>
                        {txIndexes.map((n) => {
                          const fKey = `tx${n}`
                          return (
                            <td key={fKey} className="py-2 px-1.5 text-center border-r border-[#E2E8F0]">
                              {canEdit ? (
                                <input
                                  type="text"
                                  value={d[fKey] ?? ""}
                                  onChange={(e) => updateCell(st.studentId, fKey, e.target.value)}
                                  className="w-11 text-center px-1 py-1 rounded border border-slate-200 bg-[#F8FAFC] font-medium"
                                />
                              ) : formatScoreDisplay(d[fKey]) !== "" ? (
                                <span className="font-semibold text-[#003B3A]">{formatScoreDisplay(d[fKey])}</span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          )
                        })}
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] bg-[#F8FAFC]/60">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.gk ?? ""}
                              onChange={(e) => updateCell(st.studentId, "gk", e.target.value)}
                              className="w-12 text-center px-1 py-1 rounded border border-slate-200 bg-white font-bold"
                            />
                          ) : formatScoreDisplay(d.gk) !== "" ? (
                            <span className="font-bold text-[#003B3A]">{formatScoreDisplay(d.gk)}</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] bg-[#F8FAFC]/60">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.ck ?? ""}
                              onChange={(e) => updateCell(st.studentId, "ck", e.target.value)}
                              className="w-12 text-center px-1 py-1 rounded border border-slate-200 bg-white font-bold"
                            />
                          ) : formatScoreDisplay(d.ck) !== "" ? (
                            <span className="font-bold text-[#003B3A]">{formatScoreDisplay(d.ck)}</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-bold">
                          {isCommentOnly ? (
                            formatRatingBadge(d.ratingValue)
                          ) : formatScoreDisplay(d.score) !== "" ? (
                            <span className="px-2 py-0.5 rounded bg-[#F0FDFA] border border-[#CCFBF1] text-[#003B3A]">
                              {formatScoreDisplay(d.score)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.remark ?? ""}
                              onChange={(e) => updateCell(st.studentId, "remark", e.target.value)}
                              placeholder="Nhập nhận xét..."
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : (
                            d.remark || <span className="text-slate-300 italic">Chưa nhập</span>
                          )}
                        </td>
                      </>
                    )}

                    {/* 4. THCS/THPT — Giữa kỳ / Cuối kỳ */}
                    {!isPrimary && (selectedPeriod === "GK1" || selectedPeriod === "GK2" || selectedPeriod === "CK1" || selectedPeriod === "CK2") && (
                      <>
                        <td className="py-2 px-3 text-center border-r border-[#E2E8F0] font-bold text-[#003B3A]">
                          {isCommentOnly ? (
                            canEdit ? (
                              <select
                                value={d.ratingValue ?? ""}
                                onChange={(e) => updateCell(st.studentId, "ratingValue", e.target.value)}
                                className="px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] text-xs font-bold"
                              >
                                <option value="">—</option>
                                <option value="Đ">Đ (Đạt)</option>
                                <option value="CĐ">CĐ (Chưa đạt)</option>
                              </select>
                            ) : (
                              formatRatingBadge(d.ratingValue)
                            )
                          ) : canEdit ? (
                            <input
                              type="text"
                              value={d.score ?? ""}
                              onChange={(e) => updateCell(st.studentId, "score", e.target.value)}
                              className="w-16 text-center px-1.5 py-1 rounded border border-slate-200 bg-[#F8FAFC] font-bold"
                            />
                          ) : formatScoreDisplay(d.score) !== "" ? (
                            formatScoreDisplay(d.score)
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.remark ?? ""}
                              onChange={(e) => updateCell(st.studentId, "remark", e.target.value)}
                              placeholder={`Nhập nhận xét ${selectedPeriod}...`}
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : (
                            d.remark || <span className="text-slate-300 italic">Chưa nhập</span>
                          )}
                        </td>
                      </>
                    )}

                    {/* 5. THCS/THPT — Cả năm */}
                    {!isPrimary && selectedPeriod === "CN" && (
                      <>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-semibold text-slate-700">
                          {formatScoreDisplay(d.tbHk1) !== "" ? formatScoreDisplay(d.tbHk1) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-semibold text-slate-700">
                          {formatScoreDisplay(d.tbHk2) !== "" ? formatScoreDisplay(d.tbHk2) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0] font-bold text-[#003B3A] bg-[#F0FDFA]/50">
                          {isCommentOnly
                            ? formatRatingBadge(d.ratingValue)
                            : formatScoreDisplay(d.tbCn || d.score) !== ""
                              ? formatScoreDisplay(d.tbCn || d.score)
                              : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-[#E2E8F0]">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.retestScore ?? ""}
                              onChange={(e) => updateCell(st.studentId, "retestScore", e.target.value)}
                              className="w-14 text-center px-1 py-1 rounded border border-slate-200 bg-[#F8FAFC]"
                            />
                          ) : formatScoreDisplay(d.retestScore) !== "" ? (
                            <span className="font-bold text-amber-700">{formatScoreDisplay(d.retestScore)}</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#E2E8F0] text-slate-600">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.notes ?? ""}
                              onChange={(e) => updateCell(st.studentId, "notes", e.target.value)}
                              placeholder="Ghi chú..."
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC]"
                            />
                          ) : (
                            d.notes || <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {canEdit ? (
                            <input
                              type="text"
                              value={d.remark ?? ""}
                              onChange={(e) => updateCell(st.studentId, "remark", e.target.value)}
                              placeholder="Nhập nhận xét cả năm..."
                              className="w-full px-2 py-1 rounded border border-slate-200 bg-[#F8FAFC] focus:outline-none focus:border-[#00A19A]"
                            />
                          ) : (
                            d.remark || <span className="text-slate-300 italic">Chưa nhập</span>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Áp dụng nhận xét mẫu theo mức đánh giá / khoảng điểm */}
      {showSampleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowSampleModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003B3A] px-4 py-3 text-white flex items-center justify-between">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#5EEAD4]" />
                <span>Áp dụng nhận xét mẫu theo mức / khoảng điểm</span>
              </div>
              <button onClick={() => setShowSampleModal(false)} className="text-white/70 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sampleOverwrite}
                  onChange={(e) => setSampleOverwrite(e.target.checked)}
                  className="rounded border-slate-300 text-[#008B85]"
                />
                <span>Ghi đè cả những học sinh đã có nhận xét (mặc định chỉ điền ô trống)</span>
              </label>

              <div className="space-y-2">
                {SAMPLE_REMARKS_BY_BAND.map((band) => (
                  <div
                    key={band.id}
                    className="p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-[#003B3A]">{band.label}</div>
                      <p className="text-slate-600 mt-0.5">{band.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplySampleRemark(band.id, band.text)}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-[#008B85] hover:bg-[#00736E] text-white font-semibold cursor-pointer"
                    >
                      Áp dụng
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Sao chép nhận xét học kỳ 2 (Cả năm) */}
      {showCopyHk2Modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCopyHk2Modal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003B3A] px-4 py-3 text-white flex items-center justify-between">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Copy className="w-4 h-4 text-[#5EEAD4]" />
                <span>Xem trước sao chép nhận xét Học kỳ 2 sang Cả năm</span>
              </div>
              <button onClick={() => setShowCopyHk2Modal(false)} className="text-white/70 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={copyHk2Overwrite}
                  onChange={(e) => setCopyHk2Overwrite(e.target.checked)}
                  className="rounded border-slate-300 text-[#008B85]"
                />
                <span>Ghi đè cả các ô đã có nhận xét (mặc định chỉ điền ô trống)</span>
              </label>

              <div className="p-3 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#003B3A] font-semibold">
                Số học sinh sẽ được điền nhận xét từ HK2: <strong>{copyHk2Candidates.length}</strong> / {students.length} học sinh
              </div>

              {copyHk2Candidates.length > 0 && (
                <div className="max-h-48 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl">
                  {copyHk2Candidates.slice(0, 15).map((st) => (
                    <div key={st.studentId} className="p-2.5 text-[11px]">
                      <div className="font-bold text-[#003B3A]">{st.studentName}</div>
                      <div className="text-slate-600 mt-0.5">{drafts[st.studentId]?.hk2Remark}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCopyHk2Modal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleApplyCopyHk2}
                  disabled={copyHk2Candidates.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#005B58] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Xác nhận sao chép</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
