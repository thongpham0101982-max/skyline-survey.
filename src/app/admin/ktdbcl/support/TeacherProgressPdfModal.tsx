"use client"

import React, { useState, useEffect, useMemo } from "react"
import {
  X, Printer, Download, FileSpreadsheet,
  Brain, GraduationCap, Loader2,
  Building2, Calendar, Layers, Filter, CheckCircle2, BookOpen, BarChart3
} from "lucide-react"
import toast from "react-hot-toast"
import { exportTeacherProgressReportExcel } from "@/lib/support/exportTrackingBookExcel"
import { ACADEMIC_MONTHS, MONTH_WEEKS_CONFIG } from "@/app/teacher/ho-tro-hoc-tap/academic-calendar"
import {
  computeMonthlyBookAnalytics,
  findMonthEvaluationsExact,
  getTargetTerminatedInfo,
  isCommitmentTargetSafe,
  isTargetTerminatedBeforeMonth
} from "@/lib/support/psychologyPdfMetrics"
import {
  MonthlyTrackingComboChart,
  OutcomeDistributionDonutChart
} from "./PsychologyPdfCharts"

interface TeacherProgressPdfModalProps {
  isOpen: boolean
  onClose: () => void
  targets: any[]
  teacherStats?: any[]
  campuses?: any[]
  selectedCampusId?: string
  selectedTeacherId?: string
  currentTeacher?: any
  academicYearName?: string
  supportType?: "PSYCHOLOGICAL" | "ACADEMIC" | "ALL"
  initialMonth?: string
  initialPeriodMode?: "FULL" | "WEEKLY" | "MONTHLY"
}

type MonthScopeMode = "ACTIVE_MONTHS" | "ALL_10_MONTHS" | "SINGLE_MONTH"

export function TeacherProgressPdfModal({
  isOpen,
  onClose,
  targets = [],
  campuses = [],
  selectedCampusId = "ALL",
  selectedTeacherId = "ALL",
  currentTeacher: propCurrentTeacher = null,
  academicYearName = "2026-2027",
  supportType = "PSYCHOLOGICAL",
  initialMonth,
  initialPeriodMode = "FULL"
}: TeacherProgressPdfModalProps) {
  const [isDownloading, setIsDownloading] = useState(false)
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("portrait")
  const isPortrait = orientation === "portrait"
  const [activeCampusId, setActiveCampusId] = useState<string>(selectedCampusId || "ALL")
  const [activeTeacherId, setActiveTeacherId] = useState<string>(
    propCurrentTeacher?.id || propCurrentTeacher?.teacherId || selectedTeacherId || "ALL"
  )
  const [monthScope, setMonthScope] = useState<MonthScopeMode>(
    initialPeriodMode === "WEEKLY" ? "SINGLE_MONTH" : "ACTIVE_MONTHS"
  )
  const [includeCover, setIncludeCover] = useState(true)
  const [includeOverview, setIncludeOverview] = useState(true)
  const [includeMatrix, setIncludeMatrix] = useState(true)

  const isPsychology = supportType !== "ACADEMIC"

  // Tự động nhận diện tháng gần nhất có dữ liệu đánh giá hoặc tháng hiện tại
  const detectedDefaultMonth = useMemo(() => {
    if (initialMonth && ACADEMIC_MONTHS.includes(initialMonth)) return initialMonth
    for (let i = ACADEMIC_MONTHS.length - 1; i >= 0; i--) {
      const m = ACADEMIC_MONTHS[i]
      const hasAny = targets.some(t => findMonthEvaluationsExact(t.evaluations || [], m).length > 0)
      if (hasAny) return m
    }
    const curMonthNum = new Date().getMonth() + 1
    const curMonthLabel = `Tháng ${curMonthNum}`
    if (ACADEMIC_MONTHS.includes(curMonthLabel)) return curMonthLabel
    return "Tháng 10"
  }, [targets, initialMonth])

  const [activeMonth, setActiveMonth] = useState<string>(detectedDefaultMonth)

  // Đồng bộ state khi mở modal với props mới
  useEffect(() => {
    if (isOpen) {
      setActiveCampusId(selectedCampusId || "ALL")
      if (propCurrentTeacher?.id || propCurrentTeacher?.teacherId) {
        setActiveTeacherId(propCurrentTeacher.id || propCurrentTeacher.teacherId)
      } else {
        setActiveTeacherId(selectedTeacherId || "ALL")
      }
      setActiveMonth(detectedDefaultMonth)
    }
  }, [isOpen, selectedCampusId, selectedTeacherId, propCurrentTeacher, detectedDefaultMonth])

  // Helper lấy thông tin Cơ sở của target
  const getTargetCampusInfo = (t: any): { id: string; name: string } => {
    const cId =
      t.student?.class?.campusId ||
      t.student?.campusId ||
      t.campusId ||
      t.student?.class?.campus?.id ||
      ""
    const cName =
      t.student?.class?.campus?.campusName ||
      t.student?.campus?.campusName ||
      t.campusName ||
      (cId && campuses.find((c: any) => c.id === cId)?.campusName) ||
      "Sky-Line"
    return {
      id: cId || cName,
      name: cName
    }
  }

  // Helper lấy danh sách GV phụ trách được gán của target (đồng bộ 100% với bảng phân công chính)
  const getTargetTeachers = (t: any): { id: string; name: string }[] => {
    const result: { id: string; name: string }[] = []
    const seen = new Set<string>()
    const add = (id?: string, name?: string) => {
      const cleanName = (name || "").trim()
      const cleanId = (id || cleanName).trim()
      if (!cleanId || !cleanName || seen.has(cleanId)) return
      seen.add(cleanId)
      result.push({ id: cleanId, name: cleanName })
    }

    if (isPsychology) {
      // Đồng bộ logic tab Hỗ trợ Tâm lý: ưu tiên GV phụ trách (createdBy) và GV trong assignments
      if (t.createdBy?.teacherName) {
        add(t.createdBy.id, t.createdBy.teacherName)
      }
      if (Array.isArray(t.assignments)) {
        t.assignments.forEach((a: any) => {
          if (a.teacher?.teacherName || a.teacherName) {
            add(a.teacher?.id || a.teacherId, a.teacher?.teacherName || a.teacherName)
          }
        })
      }
    } else {
      if (Array.isArray(t.assignments)) {
        t.assignments.forEach((a: any) => {
          if (a.teacher?.teacherName || a.teacherName) {
            add(a.teacher?.id || a.teacherId, a.teacher?.teacherName || a.teacherName)
          }
        })
      }
      if (t.createdBy?.teacherName) {
        add(t.createdBy.id, t.createdBy.teacherName)
      }
    }

    if (result.length > 0) return result
    if (t.counselorName) {
      return [{ id: t.counselorName, name: t.counselorName }]
    }
    if (propCurrentTeacher?.teacherName) {
      return [{ id: propCurrentTeacher.id || propCurrentTeacher.teacherName, name: propCurrentTeacher.teacherName }]
    }
    return [{ id: "UNASSIGNED", name: "Chưa phân công GV" }]
  }

  const getTargetTeacherNames = (t: any): string => {
    return getTargetTeachers(t).map(x => x.name).join(", ")
  }

  // Danh sách Giáo viên khả dụng theo toàn bộ số học sinh được gán (không bị cắt bởi cơ sở)
  const availableTeachers = useMemo(() => {
    const map = new Map<string, { teacherId: string; teacherName: string; count: number; studentIds: Set<string> }>()
    targets.forEach(t => {
      const stKey = t.studentId || t.student?.id || t.id
      const tchs = getTargetTeachers(t)
      tchs.forEach(tch => {
        if (!map.has(tch.id)) {
          map.set(tch.id, { teacherId: tch.id, teacherName: tch.name, count: 0, studentIds: new Set() })
        }
        const entry = map.get(tch.id)!
        if (!entry.studentIds.has(stKey)) {
          entry.studentIds.add(stKey)
          entry.count++
        }
      })
    })
    return Array.from(map.values())
      .map(({ teacherId, teacherName, count }) => ({ teacherId, teacherName, count }))
      .sort((a, b) => b.count - a.count)
  }, [targets, isPsychology])

  // Bước 1: Lọc theo Giáo viên phụ trách (lấy đủ 100% số học sinh được gán cho GV đó)
  const teacherFilteredTargets = useMemo(() => {
    if (!isOpen) return []
    if (activeTeacherId === "ALL") return targets
    const selectedTchObj = availableTeachers.find(t => t.teacherId === activeTeacherId)
    return targets.filter(t => {
      const tchs = getTargetTeachers(t)
      return tchs.some(
        tch =>
          tch.id === activeTeacherId ||
          tch.name === activeTeacherId ||
          (selectedTchObj && tch.name === selectedTchObj.teacherName)
      )
    })
  }, [isOpen, targets, activeTeacherId, availableTeachers, isPsychology])

  // Danh sách Cơ sở khả dụng trong phạm vi số học sinh được gán đang chọn
  const availableCampuses = useMemo(() => {
    const map = new Map<string, { id: string; campusName: string; count: number }>()
    teacherFilteredTargets.forEach(t => {
      const cInfo = getTargetCampusInfo(t)
      let existingKey = cInfo.id
      for (const [k, val] of map.entries()) {
        if (k === cInfo.id || val.campusName === cInfo.name) {
          existingKey = k
          break
        }
      }
      if (!map.has(existingKey)) {
        map.set(existingKey, { id: existingKey, campusName: cInfo.name, count: 0 })
      }
      map.get(existingKey)!.count++
    })
    return Array.from(map.values()).sort((a, b) => b.count - a.count)
  }, [teacherFilteredTargets, campuses])

  // Bước 2: Danh sách học sinh hiển thị cuối cùng (lọc thêm theo Cơ sở nếu người dùng chọn thu hẹp)
  const displayTargets = useMemo(() => {
    if (!isOpen) return []
    if (activeCampusId === "ALL") return teacherFilteredTargets
    const selectedCampusObj = availableCampuses.find(c => c.id === activeCampusId)
    return teacherFilteredTargets.filter(t => {
      const cInfo = getTargetCampusInfo(t)
      return (
        cInfo.id === activeCampusId ||
        cInfo.name === activeCampusId ||
        (selectedCampusObj && cInfo.name === selectedCampusObj.campusName)
      )
    })
  }, [isOpen, teacherFilteredTargets, activeCampusId, availableCampuses])

  // Phân tích dữ liệu 10 tháng toàn diện cho Sổ PDF
  const bookAnalytics = useMemo(() => {
    if (!isOpen) return null
    return computeMonthlyBookAnalytics(displayTargets)
  }, [isOpen, displayTargets])

  // Thống kê tóm tắt theo Giáo viên / Chuyên viên phụ trách
  const teacherSummaryRows = useMemo(() => {
    if (!isOpen) return []
    const map = new Map<string, {
      teacherId: string
      teacherName: string
      campuses: Set<string>
      total: number
      active: number
      terminated: number
      commitment: number
      totalEvals: number
      monthsEvaluated: Set<string>
    }>()

    displayTargets.forEach(t => {
      const cInfo = getTargetCampusInfo(t)
      const isTerm = t.terminationStatus === "TERMINATED"
      const isComm = isCommitmentTargetSafe(t)
      const evals = t.evaluations || []

      getTargetTeachers(t).forEach(tch => {
        if (!map.has(tch.id)) {
          map.set(tch.id, {
            teacherId: tch.id,
            teacherName: tch.name,
            campuses: new Set(),
            total: 0,
            active: 0,
            terminated: 0,
            commitment: 0,
            totalEvals: 0,
            monthsEvaluated: new Set()
          })
        }
        const item = map.get(tch.id)!
        item.total++
        if (cInfo.name) item.campuses.add(cInfo.name)
        if (isTerm) item.terminated++
        else item.active++
        if (isComm) item.commitment++
        item.totalEvals += evals.length
        ACADEMIC_MONTHS.forEach(m => {
          if (findMonthEvaluationsExact(evals, m).length > 0) {
            item.monthsEvaluated.add(m.replace("Tháng ", "Th"))
          }
        })
      })
    })

    return Array.from(map.values())
      .map(item => ({
        ...item,
        campusList: Array.from(item.campuses).join(", ") || "Sky-Line",
        monthsListText: Array.from(item.monthsEvaluated).join(", ") || "Chưa ĐG"
      }))
      .sort((a, b) => b.total - a.total)
  }, [isOpen, displayTargets])

  // Danh sách các tháng sẽ kết xuất trang chi tiết
  const visibleMonthlyBuckets = useMemo(() => {
    if (!bookAnalytics) return []
    if (monthScope === "ALL_10_MONTHS") return bookAnalytics.months
    if (monthScope === "SINGLE_MONTH") {
      return bookAnalytics.months.filter(m => m.monthLabel === activeMonth)
    }
    // ACTIVE_MONTHS: Các tháng có hoạt động đánh giá hoặc có học sinh chấm dứt
    const active = bookAnalytics.months.filter(m => m.hasActivity)
    if (active.length > 0) return active
    // Fallback nếu chưa có dữ liệu đánh giá nào: hiện tháng đang chọn
    return bookAnalytics.months.filter(m => m.monthLabel === activeMonth)
  }, [bookAnalytics, monthScope, activeMonth])

  if (!isOpen || !bookAnalytics) return null

  const { months: allTenMonths, terminatedList, summary } = bookAnalytics

  const isAllCampus = activeCampusId === "ALL"
  const isAllTeacher = activeTeacherId === "ALL"
  const selectedCampusObj = !isAllCampus
    ? availableCampuses.find(c => c.id === activeCampusId || c.campusName === activeCampusId)
    : null
  const assignedCampusesText = availableCampuses.map(c => c.campusName).filter(Boolean).join(", ")
  const campusNameDisplay = selectedCampusObj
    ? selectedCampusObj.campusName
    : !isAllTeacher && assignedCampusesText
      ? assignedCampusesText
      : "Toàn hệ thống Sky-Line"

  const selectedTeacherObj = !isAllTeacher
    ? availableTeachers.find(t => t.teacherId === activeTeacherId)
    : null
  const teacherNameDisplay = selectedTeacherObj
    ? selectedTeacherObj.teacherName
    : propCurrentTeacher?.teacherName ||
      (teacherSummaryRows.length === 1
        ? teacherSummaryRows[0].teacherName
        : `Tất cả GV / Chuyên viên (${teacherSummaryRows.length} GV)`)

  const departmentTitle = isPsychology ? "Tổ Tâm Lý Hướng Nghiệp" : "Tổ Chuyên môn & Bồi dưỡng Học tập"
  const bookMainTitle = isPsychology
    ? "SỔ THEO DÕI ĐÁNH GIÁ TÂM LÝ"
    : "SỔ THEO DÕI ĐÁNH GIÁ BỒI DƯỠNG HỌC TẬP"

  const today = new Date()
  const formattedDateLine = `Đà Nẵng, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`

  // Helper rút gọn hiển thị mức độ đánh giá (tối ưu cho khổ A4 Dọc không tràn cột)
  const formatShortLevel = (levelStr: string | undefined | null, ultraCompact = false) => {
    if (!levelStr) return "—"
    const l = levelStr.trim()
    const lower = l.toLowerCase()
    if (lower.includes("đạt mục tiêu") || lower.includes("đã ổn định")) return ultraCompact ? "Ổn định" : "Ổn định / Đạt"
    if (lower.includes("chưa tiến bộ")) return ultraCompact ? "Chưa TB" : "Chưa tiến bộ"
    if (lower.includes("có tiến bộ") || lower.includes("tiến bộ")) return ultraCompact ? "Tiến bộ" : "Có tiến bộ"
    if (lower.includes("duy trì")) return ultraCompact ? "Duy trì" : "Duy trì TD"
    if (lower.includes("can thiệp") || lower.includes("chuyên sâu")) return ultraCompact ? "Can thiệp" : "Cần can thiệp"
    const limit = ultraCompact ? 10 : 16
    return l.length > limit + 2 ? l.slice(0, limit) + "…" : l
  }

  const getLevelStyle = (levelStr: string | undefined | null): React.CSSProperties => {
    if (!levelStr || levelStr === "—" || levelStr === "Chưa ĐG") {
      return { color: "#94a3b8", fontWeight: 500 }
    }
    const lower = levelStr.toLowerCase()
    if (lower.includes("chưa tiến bộ") || lower.includes("can thiệp") || lower.includes("chuyên sâu") || lower.includes("chưa đạt")) {
      return { color: "#be123c", fontWeight: 700 }
    }
    if (lower.includes("ổn định") || lower.includes("đạt") || lower.includes("tốt")) {
      return { color: "#047857", fontWeight: 700 }
    }
    if (lower.includes("tiến bộ") || lower.includes("khá")) {
      return { color: "#00736E", fontWeight: 700 }
    }
    return { color: "#b45309", fontWeight: 600 }
  }

  // CSS thuần HEX dành riêng cho #teacher-progress-report-pdf (chuẩn Sky-Line Academic Ledger, tương thích 100% Puppeteer + Print + html2pdf)
  const pdfHexStyles = `
    #teacher-progress-report-pdf {
      background-color: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      font-variant-numeric: tabular-nums !important;
    }
    #teacher-progress-report-pdf *,
    #teacher-progress-report-pdf *::before,
    #teacher-progress-report-pdf *::after {
      box-sizing: border-box !important;
      outline-color: transparent !important;
      box-shadow: none !important;
    }
    #teacher-progress-report-pdf table.ledger-table {
      width: 100% !important;
      border-collapse: collapse !important;
      border: 1px solid #cbd5e1 !important;
    }
    #teacher-progress-report-pdf table.ledger-table thead {
      display: table-header-group !important;
    }
    #teacher-progress-report-pdf table.ledger-table tr {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    #teacher-progress-report-pdf table.ledger-table th,
    #teacher-progress-report-pdf table.ledger-table td {
      border: 1px solid #cbd5e1 !important;
      vertical-align: middle !important;
    }
    #teacher-progress-report-pdf table.ledger-table thead.ledger-head th {
      background-color: #003B3A !important;
      color: #ffffff !important;
      border-color: #115e59 !important;
      font-weight: 600 !important;
    }
    #teacher-progress-report-pdf table.ledger-table thead.emerald-head th {
      background-color: #065f46 !important;
      color: #ffffff !important;
      border-color: #047857 !important;
      font-weight: 600 !important;
    }
    #teacher-progress-report-pdf .pdf-cover-page {
      page-break-after: always !important;
      break-after: page !important;
    }
    #teacher-progress-report-pdf .pdf-page-break {
      page-break-before: always !important;
      break-before: page !important;
    }
    #teacher-progress-report-pdf .page-break-inside-avoid {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
  `

  const buildFileBaseName = () => {
    const safeCampus = isAllCampus
      ? "Toan_He_Thong"
      : campusNameDisplay.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, "_").slice(0, 20)
    const safeTeacher = isAllTeacher
      ? "To_Tam_Ly_Huong_Nghiep"
      : teacherNameDisplay.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, "_").slice(0, 26)
    const safeYear = academicYearName.replace(/[^a-zA-Z0-9_-]/g, "_")
    return `So_Theo_Doi_Danh_Gia_${isPsychology ? "Tam_Ly" : "Hoc_Tap"}_${safeCampus}_${safeTeacher}_${safeYear}`
  }

  // Tạo chuỗi HTML độc lập chuẩn A4 (phục vụ cả Server Puppeteer Vector PDF & Iframe Print)
  const buildStandalonePdfHtml = (element: HTMLElement, titleText: string) => {
    const headStyles = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
      .map(node => node.outerHTML)
      .join("\n")

    return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${titleText}</title>
  ${headStyles}
  <style>
    @page {
      size: A4 ${orientation};
      margin: ${isPortrait ? "10mm 8mm 10mm 8mm" : "7mm 7mm 8mm 7mm"};
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    #teacher-progress-report-pdf {
      width: 100% !important;
      max-width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }
    #teacher-progress-report-pdf .pdf-cover-page {
      min-height: ${isPortrait ? "274mm" : "190mm"} !important;
      height: ${isPortrait ? "274mm" : "190mm"} !important;
      margin-bottom: 0 !important;
      border-radius: 0 !important;
    }
    #teacher-progress-report-pdf .screen-page-divider {
      display: none !important;
    }
    ${pdfHexStyles}
  </style>
</head>
<body>
  ${element.outerHTML}
</body>
</html>`
  }

  // In A4 thông qua Iframe độc lập để không bị cắt trang bởi Modal scroll
  const handlePrintA4 = () => {
    const element = document.getElementById("teacher-progress-report-pdf")
    if (!element) {
      window.print()
      return
    }

    const pdfTitle = buildFileBaseName()
    const existingIframe = document.getElementById("skyline-support-print-iframe")
    if (existingIframe) existingIframe.remove()

    const iframe = document.createElement("iframe")
    iframe.id = "skyline-support-print-iframe"
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    iframe.style.visibility = "hidden"
    document.body.appendChild(iframe)

    const iframeDoc = iframe.contentWindow?.document || iframe.contentDocument
    if (!iframeDoc) {
      window.print()
      return
    }

    iframeDoc.open()
    iframeDoc.write(buildStandalonePdfHtml(element, pdfTitle))
    iframeDoc.close()

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
      } catch {
        window.print()
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe)
          }
        }, 2000)
      }
    }, 450)
  }

  // Xử lý tải trực tiếp file PDF (Ưu tiên Vector PDF qua Server Puppeteer, Fallback html2pdf với chuẩn hóa màu RGB)
  const handleDownloadPdf = async () => {
    const element = document.getElementById("teacher-progress-report-pdf")
    if (!element) {
      handlePrintA4()
      return
    }

    setIsDownloading(true)
    const toastId = toast.loading("Đang kết xuất Sổ PDF Theo dõi Đánh giá chuẩn A4...")
    const filename = `${buildFileBaseName()}.pdf`

    try {
      // 1. Ưu tiên kết xuất PDF Vector sắc nét từ Server (Puppeteer A4)
      try {
        const standaloneHtml = buildStandalonePdfHtml(element, filename.replace(/\.pdf$/i, ""))
        const res = await fetch("/api/admin/student-profiles/render-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            html: standaloneHtml,
            fileName: filename,
            landscape: orientation === "landscape",
            margin: isPortrait
              ? { top: "10mm", right: "8mm", bottom: "10mm", left: "8mm" }
              : { top: "7mm", right: "7mm", bottom: "8mm", left: "7mm" }
          })
        })

        if (res.ok) {
          const blob = await res.blob()
          if (blob && blob.size > 500) {
            const url = URL.createObjectURL(blob)
            const a = document.createElement("a")
            a.href = url
            a.download = filename
            document.body.appendChild(a)
            a.click()
            a.remove()
            setTimeout(() => URL.revokeObjectURL(url), 3000)
            toast.success(`Đã xuất Sổ PDF chuẩn A4: ${filename}`, { id: toastId, duration: 4000 })
            return
          }
        }
      } catch (serverErr) {
        console.warn("Server PDF render fallback to html2pdf:", serverErr)
      }

      // 2. Fallback: html2pdf.js ở trình duyệt với bộ chuyển đổi 100% oklch/lab -> RGB
      const html2pdf = (await import("html2pdf.js")).default

      const canvas = document.createElement("canvas")
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      const colorCache = new Map<string, string>()

      const convertCssColorToRgb = (rawColor: string): string => {
        if (!rawColor || !/(oklch|oklab|lab|lch|color\(|color-mix)/i.test(rawColor)) return rawColor
        const cached = colorCache.get(rawColor)
        if (cached) return cached
        if (!ctx) return "#0f172a"
        try {
          ctx.clearRect(0, 0, 1, 1)
          ctx.fillStyle = "rgba(0,0,0,0)"
          ctx.fillStyle = rawColor
          ctx.fillRect(0, 0, 1, 1)
          const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
          const result =
            a === 0
              ? "rgba(0, 0, 0, 0)"
              : a === 255
                ? `rgb(${r}, ${g}, ${b})`
                : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`
          colorCache.set(rawColor, result)
          return result
        } catch {
          return "#0f172a"
        }
      }

      const replaceModernColorsInText = (cssText: string): string => {
        if (!cssText || !/(oklch|oklab|lab|lch|color\(|color-mix)/i.test(cssText)) return cssText
        return cssText.replace(
          /(?:oklch|oklab|lab|lch|color-mix|color)\([^()]*(?:\([^()]*\)[^()]*)*\)/gi,
          match => convertCssColorToRgb(match)
        )
      }

      const origNodes = [element, ...Array.from(element.querySelectorAll("*"))] as HTMLElement[]

      const opt: any = {
        margin: [6, 6, 7, 6],
        filename,
        image: { type: "jpeg", quality: 0.98 },
        pagebreak: {
          mode: ["css", "legacy"],
          before: [".pdf-page-break"],
          after: [".pdf-cover-page"],
          avoid: ["tr", ".page-break-inside-avoid"]
        },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: "#ffffff",
          onclone: (clonedDoc: Document) => {
            clonedDoc.querySelectorAll("style").forEach(styleEl => {
              if (styleEl.textContent) {
                styleEl.textContent = replaceModernColorsInText(styleEl.textContent)
              }
            })

            const clonedRoot = clonedDoc.getElementById("teacher-progress-report-pdf")
            if (!clonedRoot) return

            const clonedNodes = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll("*"))] as HTMLElement[]
            const colorProps = [
              "color",
              "backgroundColor",
              "borderTopColor",
              "borderRightColor",
              "borderBottomColor",
              "borderLeftColor",
              "outlineColor",
              "textDecorationColor"
            ] as const

            for (let i = 0; i < clonedNodes.length; i++) {
              const origEl = origNodes[i]
              const cloneEl = clonedNodes[i]
              if (!origEl || !cloneEl || !cloneEl.style) continue

              const computed = window.getComputedStyle(origEl)
              for (const prop of colorProps) {
                const val = computed[prop]
                if (val) {
                  ;(cloneEl.style as any)[prop] = convertCssColorToRgb(val)
                }
              }
              if (computed.boxShadow && computed.boxShadow !== "none") {
                cloneEl.style.boxShadow = "none"
              }
              if (computed.backgroundImage && /(oklch|oklab|lab|lch|color)/i.test(computed.backgroundImage)) {
                cloneEl.style.backgroundImage = "none"
              }
            }

            let parent = clonedRoot.parentElement
            while (parent && parent !== clonedDoc.body) {
              parent.style.overflow = "visible"
              parent.style.maxHeight = "none"
              parent.style.height = "auto"
              parent.style.position = "static"
              parent = parent.parentElement
            }

            clonedRoot.style.width = orientation === "landscape" ? "1060px" : "750px"
            clonedRoot.style.maxWidth = orientation === "landscape" ? "1060px" : "750px"
            clonedRoot.style.margin = "0"
            clonedRoot.style.padding = "12px"
            clonedRoot.style.border = "none"
            clonedRoot.style.borderRadius = "0"
            clonedRoot.style.boxShadow = "none"
            clonedRoot.style.backgroundColor = "#ffffff"
          }
        },
        jsPDF: { unit: "mm", format: "a4", orientation }
      }

      await html2pdf().set(opt).from(element).save()
      toast.success(`Đã xuất Sổ PDF: ${filename}`, { id: toastId, duration: 4000 })
    } catch (err) {
      console.error("html2pdf error, fallback to handlePrintA4:", err)
      toast.dismiss(toastId)
      handlePrintA4()
    } finally {
      setIsDownloading(false)
    }
  }

  // Xử lý xuất Excel đồng bộ theo bộ lọc đang chọn
  const handleExportExcel = () => {
    try {
      const fileName = exportTeacherProgressReportExcel(displayTargets, {
        teacherId: activeTeacherId,
        teacherName: selectedTeacherObj?.teacherName,
        campusId: activeCampusId,
        campusName: selectedCampusObj?.campusName,
        academicYearName,
        selectedMonth: activeMonth,
        supportType
      })
      toast.success(`Đã xuất Sổ Excel: ${fileName}`)
    } catch (e: any) {
      toast.error(e?.message || "Lỗi xuất file Excel")
    }
  }

  const totalPagesEstimate =
    (includeCover ? 1 : 0) +
    (includeOverview ? 1 : 0) +
    visibleMonthlyBuckets.length +
    (includeMatrix ? 1 : 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <style>{`
        ${pdfHexStyles}
        @media print {
          body * {
            visibility: hidden;
          }
          #teacher-progress-report-pdf, #teacher-progress-report-pdf * {
            visibility: visible;
          }
          #teacher-progress-report-pdf {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 0;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
          @page {
            size: A4 ${orientation};
            margin: 7mm;
          }
        }
      `}</style>

      <div className="bg-white rounded-3xl shadow-2xl max-w-[1300px] w-full max-h-[95vh] flex flex-col overflow-hidden border border-slate-200">

        {/* =====================================================================
            MODAL CONTROL HEADER & FILTER BAR (NO-PRINT)
            ===================================================================== */}
        <div className="px-5 py-3.5 bg-[#003B3A] text-white shrink-0 no-print space-y-2.5 border-b border-teal-900">
          {/* Top Row: Title & Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-white/10 rounded-2xl border border-white/15">
                <Brain className="w-5 h-5 text-[#5EEAD4]" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold flex items-center gap-2 flex-wrap">
                  <span>{bookMainTitle} — {departmentTitle}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-[#CCFBF1] text-[11px] font-semibold">
                    {campusNameDisplay}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#00A19A]/30 text-[#5EEAD4] border border-[#00A19A]/40 text-[11px] font-semibold">
                    {teacherNameDisplay}
                  </span>
                </h2>
                <p className="text-[11px] text-teal-100/80 mt-0.5">
                  Gồm Trang Bìa, Tổng quan &amp; Biểu đồ 10 tháng, Chi tiết đánh giá từng tháng ({visibleMonthlyBuckets.length} tháng) &amp; Danh sách học sinh chấm dứt (~{totalPagesEstimate} phần in)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Khổ giấy */}
              <div className="flex items-center bg-white/10 rounded-xl p-0.5 border border-white/15 text-[11px] font-semibold text-teal-100">
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    orientation === "portrait" ? "bg-white text-[#003B3A] font-bold" : "hover:text-white"
                  }`}
                >
                  A4 Dọc
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    orientation === "landscape" ? "bg-white text-[#003B3A] font-bold" : "hover:text-white"
                  }`}
                >
                  A4 Ngang
                </button>
              </div>

              {/* Tải PDF */}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloading}
                className="px-3.5 py-2 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Tải Sổ PDF</span>
                  </>
                )}
              </button>

              {/* In / Lưu PDF */}
              <button
                type="button"
                onClick={handlePrintA4}
                className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs flex items-center gap-1.5 border border-white/20 transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#5EEAD4]" />
                <span>In / Lưu PDF</span>
              </button>

              {/* Xuất Excel */}
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
                <span>Xuất Excel</span>
              </button>

              {/* Đóng */}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-teal-100 hover:text-white transition-all cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bottom Row: Interactive Filters & Section Toggles */}
          <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[#5EEAD4] flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                Phạm vi sổ:
              </span>

              {/* 1. Giáo viên phụ trách (lấy đủ 100% số HS được gán) */}
              <div className="flex items-center bg-white/10 rounded-xl px-2.5 py-1 border border-white/15 gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <select
                  value={activeTeacherId}
                  onChange={e => {
                    setActiveTeacherId(e.target.value)
                    setActiveCampusId("ALL")
                  }}
                  className="bg-transparent text-white font-semibold text-xs focus:outline-none cursor-pointer max-w-[240px]"
                >
                  <option value="ALL" className="text-slate-900">
                    Tất cả GV ({targets.length} HS được gán)
                  </option>
                  {availableTeachers.map(t => (
                    <option key={t.teacherId} value={t.teacherId} className="text-slate-900">
                      {t.teacherName} ({t.count} HS được gán)
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Cơ sở (lọc thu hẹp tùy chọn trong số HS được gán) */}
              <div className="flex items-center bg-white/10 rounded-xl px-2.5 py-1 border border-white/15 gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <select
                  value={activeCampusId}
                  onChange={e => setActiveCampusId(e.target.value)}
                  className="bg-transparent text-white font-semibold text-xs focus:outline-none cursor-pointer"
                >
                  <option value="ALL" className="text-slate-900">
                    Tất cả cơ sở phụ trách ({teacherFilteredTargets.length} HS)
                  </option>
                  {availableCampuses.map(c => (
                    <option key={c.id} value={c.id} className="text-slate-900">
                      {c.campusName} ({c.count} HS)
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Phạm vi trang tháng */}
              <div className="flex items-center bg-white/10 rounded-xl p-0.5 border border-white/15 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMonthScope("ACTIVE_MONTHS")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    monthScope === "ACTIVE_MONTHS"
                      ? "bg-[#5EEAD4] text-[#003B3A] font-bold"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  Các tháng có dữ liệu ({allTenMonths.filter(m => m.hasActivity).length})
                </button>
                <button
                  type="button"
                  onClick={() => setMonthScope("ALL_10_MONTHS")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    monthScope === "ALL_10_MONTHS"
                      ? "bg-[#5EEAD4] text-[#003B3A] font-bold"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  Đủ 10 tháng (Th8–Th5)
                </button>
                <button
                  type="button"
                  onClick={() => setMonthScope("SINGLE_MONTH")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    monthScope === "SINGLE_MONTH"
                      ? "bg-[#5EEAD4] text-[#003B3A] font-bold"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  Chỉ 1 tháng
                </button>
              </div>

              {monthScope === "SINGLE_MONTH" && (
                <div className="flex items-center bg-white/10 rounded-xl px-2.5 py-1 border border-white/15 gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <select
                    value={activeMonth}
                    onChange={e => setActiveMonth(e.target.value)}
                    className="bg-transparent text-amber-200 font-bold text-xs focus:outline-none cursor-pointer"
                  >
                    {ACADEMIC_MONTHS.map(m => (
                      <option key={m} value={m} className="text-slate-900">
                        {m} ({MONTH_WEEKS_CONFIG[m]?.length || 4} tuần)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Section toggles */}
            <div className="flex items-center gap-3 text-[11px] font-medium text-teal-100">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeCover}
                  onChange={e => setIncludeCover(e.target.checked)}
                  className="accent-[#00A19A] rounded"
                />
                <span>Trang bìa</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeOverview}
                  onChange={e => setIncludeOverview(e.target.checked)}
                  className="accent-[#00A19A] rounded"
                />
                <span>Tổng quan &amp; Biểu đồ</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeMatrix}
                  onChange={e => setIncludeMatrix(e.target.checked)}
                  className="accent-[#00A19A] rounded"
                />
                <span>Ma trận 10 tháng</span>
              </label>
            </div>
          </div>
        </div>

        {/* =====================================================================
            MODAL BODY: MULTI-PAGE A4 DOCUMENT PREVIEW
            ===================================================================== */}
        <div className="p-3 sm:p-6 overflow-y-auto flex-1 bg-slate-200/80 flex justify-center">
          <div
            id="teacher-progress-report-pdf"
            className="bg-white text-slate-900 shadow-xl rounded-sm border border-slate-300 mx-auto"
            style={{
              width: isPortrait ? "210mm" : "297mm",
              maxWidth: "100%",
              padding: isPortrait ? "10mm 8mm" : "8mm 8mm",
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              backgroundColor: "#ffffff",
              color: "#0f172a"
            }}
          >
            {/* =================================================================
                TRANG 1: TRANG BÌA CHÍNH THỨC (COVER PAGE — CHUẨN A4)
                ================================================================= */}
            {includeCover && (
              <section
                className="pdf-cover-page relative flex flex-col justify-between overflow-hidden mb-8"
                style={{
                  minHeight: isPortrait ? "274mm" : "190mm",
                  border: "2px solid #003B3A",
                  backgroundColor: "#ffffff",
                  padding: isPortrait ? "28px 26px" : "24px 32px"
                }}
              >
                {/* Decorative Top Brand Bar */}
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "10px",
                    backgroundColor: "#003B3A"
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    top: "10px",
                    left: 0,
                    right: 0,
                    height: "4px",
                    backgroundColor: "#00A19A"
                  }}
                />
                {/* Inner Ornamental Frame */}
                <div
                  style={{
                    position: "absolute",
                    top: "18px",
                    right: "10px",
                    bottom: "10px",
                    left: "10px",
                    border: "1px solid #cbd5e1",
                    pointerEvents: "none"
                  }}
                />

                {/* Cover Header: Logo + School Identity + National Motto */}
                <div className="relative z-10 flex items-start justify-between gap-3 pt-3 pb-4" style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/logo.png"
                      alt="Sky-Line Logo"
                      style={{
                        height: isPortrait ? "40px" : "46px",
                        width: "auto",
                        objectFit: "contain",
                        backgroundColor: "#003B3A",
                        padding: "5px 8px",
                        borderRadius: "7px"
                      }}
                    />
                    <div>
                      <div className={isPortrait ? "text-[11.5px] font-black tracking-wide" : "text-[13px] font-black tracking-wide"} style={{ color: "#003B3A" }}>
                        HỆ THỐNG GIÁO DỤC SKY-LINE
                      </div>
                      <div className={isPortrait ? "text-[9.5px] font-bold" : "text-[11px] font-bold"} style={{ color: "#00736E" }}>
                        BAN KHẢO THÍ &amp; ĐẢM BẢO CHẤT LƯỢNG
                      </div>
                      <div className="text-[9px] font-semibold" style={{ color: "#475569" }}>
                        {departmentTitle.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className={isPortrait ? "text-[10px] font-black tracking-wide" : "text-[11px] font-black tracking-wider"} style={{ color: "#0f172a" }}>
                      CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                    </div>
                    <div className="text-[9.5px] font-bold italic" style={{ color: "#334155" }}>
                      Độc lập – Tự do – Hạnh phúc
                    </div>
                    <div
                      style={{
                        width: "96px",
                        height: "1.5px",
                        backgroundColor: "#003B3A",
                        marginLeft: "auto",
                        marginTop: "4px"
                      }}
                    />
                  </div>
                </div>

                {/* Cover Center: Book Title & Organization */}
                <div className="relative z-10 text-center my-auto py-6 px-4">
                  <div
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[11px] font-bold tracking-wider mb-4"
                    style={{
                      backgroundColor: "#f0fdfa",
                      color: "#003B3A",
                      border: "1px solid #99f6e4"
                    }}
                  >
                    <BookOpen className="w-3.5 h-3.5" style={{ color: "#00A19A" }} />
                    <span>{departmentTitle.toUpperCase()}</span>
                  </div>

                  <h1
                    className="font-black tracking-tight leading-tight"
                    style={{
                      fontSize: orientation === "landscape" ? "30px" : "28px",
                      color: "#003B3A"
                    }}
                  >
                    {bookMainTitle}
                  </h1>

                  <div
                    style={{
                      width: "90px",
                      height: "4px",
                      backgroundColor: "#00A19A",
                      margin: "14px auto",
                      borderRadius: "2px"
                    }}
                  />

                  <p className="text-[12.5px] font-medium max-w-[660px] mx-auto" style={{ color: "#475569" }}>
                    Báo cáo Tổng quan theo dõi số lượng học sinh từ Tháng 8 đến Tháng 5, Biểu đồ diễn biến, Kết quả đánh giá chi tiết từng học sinh theo tháng &amp; Thống kê học sinh chấm dứt hỗ trợ
                  </p>

                  {/* Cover Official Metadata Ledger Card */}
                  <div
                    className="mt-7 mx-auto max-w-[680px] rounded-xl overflow-hidden text-left"
                    style={{
                      border: "1.5px solid #003B3A",
                      backgroundColor: "#f8fafc"
                    }}
                  >
                    <div
                      className="px-4 py-2 text-[11px] font-bold flex items-center justify-between"
                      style={{ backgroundColor: "#003B3A", color: "#ffffff" }}
                    >
                      <span>Thông tin hồ sơ sổ theo dõi</span>
                      <span style={{ color: "#5EEAD4" }}>Năm học {academicYearName}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 p-4 text-[12px]">
                      <div>
                        <div className="text-[10px] font-semibold" style={{ color: "#64748b" }}>
                          Đơn vị chuyên môn
                        </div>
                        <div className="font-bold mt-0.5" style={{ color: "#0f172a" }}>
                          {departmentTitle}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold" style={{ color: "#64748b" }}>
                          Giáo viên / Chuyên viên phụ trách
                        </div>
                        <div className="font-bold mt-0.5" style={{ color: "#003B3A" }}>
                          {teacherNameDisplay}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold" style={{ color: "#64748b" }}>
                          Cơ sở đào tạo
                        </div>
                        <div className="font-bold mt-0.5" style={{ color: "#0f172a" }}>
                          {campusNameDisplay}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold" style={{ color: "#64748b" }}>
                          Năm học &amp; Kỳ theo dõi
                        </div>
                        <div className="font-bold mt-0.5" style={{ color: "#0f172a" }}>
                          Năm học {academicYearName} (Tháng 8 → Tháng 5)
                        </div>
                      </div>
                      <div className="sm:col-span-2 pt-2 mt-1 flex flex-wrap items-center gap-4 text-[11.5px]" style={{ borderTop: "1px solid #e2e8f0" }}>
                        <span>
                          Tổng hồ sơ: <strong style={{ color: "#003B3A" }}>{summary.totalStudents} học sinh</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Đang theo dõi: <strong style={{ color: "#b45309" }}>{summary.totalActive} HS</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Đã chấm dứt: <strong style={{ color: "#059669" }}>{summary.totalTerminated} HS ({summary.termRate}%)</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Diện cam kết: <strong style={{ color: "#00736E" }}>{summary.totalCommitment} HS</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cover Footer */}
                <div className="relative z-10 flex items-end justify-between pt-3 text-[10.5px]" style={{ borderTop: "1px solid #e2e8f0", color: "#475569" }}>
                  <div>
                    <div className="font-bold" style={{ color: "#003B3A" }}>
                      Hệ thống Quản lý Khảo thí &amp; Đảm bảo Chất lượng (SSM)
                    </div>
                    <div className="text-[9.5px]" style={{ color: "#64748b" }}>
                      Tài liệu lưu hành nội bộ — Bảo mật thông tin tâm lý học sinh theo quy định nhà trường
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold italic" style={{ color: "#334155" }}>
                      {formattedDateLine}
                    </div>
                    <div className="text-[9.5px]" style={{ color: "#64748b" }}>
                      Số trang tháng chi tiết: {visibleMonthlyBuckets.length} tháng
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* =================================================================
                TRANG 2: TỔNG QUAN THEO DÕI 10 THÁNG & BIỂU ĐỒ TRỰC QUAN
                ================================================================= */}
            {includeOverview && (
              <section className={includeCover ? "pdf-page-break mb-8" : "mb-8"}>
                {/* Section Masthead */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-4 pl-3"
                  style={{ borderLeft: "4px solid #003B3A", borderBottom: "1px solid #e2e8f0" }}
                >
                  <div>
                    <h2 className="text-[14px] font-black tracking-tight" style={{ color: "#003B3A" }}>
                      I. Tổng quan Theo dõi Học sinh 10 Tháng (Tháng 8 → Tháng 5) &amp; Biểu đồ Diễn biến
                    </h2>
                    <div className="text-[10px] font-medium mt-0.5" style={{ color: "#475569" }}>
                      {departmentTitle} &bull; {campusNameDisplay} &bull; GV phụ trách: <strong>{teacherNameDisplay}</strong> &bull; Năm học {academicYearName}
                    </div>
                  </div>
                  <div className="text-right text-[9.5px] font-semibold" style={{ color: "#64748b" }}>
                    {formattedDateLine}
                  </div>
                </div>

                {/* Unified Executive KPI Ledger Strip (5 Metrics) */}
                <div
                  className={`grid grid-cols-5 ${isPortrait ? "gap-1.5 mb-3 p-2" : "gap-2.5 mb-4 p-2.5"} rounded-xl page-break-inside-avoid`}
                  style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                >
                  <div className={`${isPortrait ? "p-2" : "p-2.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0", borderTop: "3px solid #003B3A" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[10px]"} font-semibold`} style={{ color: "#475569" }}>Tổng HS theo dõi</div>
                    <div className={`${isPortrait ? "text-[16px]" : "text-[20px]"} font-black leading-tight mt-0.5`} style={{ color: "#003B3A" }}>
                      {summary.totalStudents}
                    </div>
                    <div className={`${isPortrait ? "text-[8px]" : "text-[9px]"} font-medium mt-0.5`} style={{ color: "#64748b" }}>
                      {summary.totalCommitment} CKĐV ({summary.commitmentRate}%)
                    </div>
                  </div>

                  <div className={`${isPortrait ? "p-2" : "p-2.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0", borderTop: "3px solid #D97706" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[10px]"} font-semibold`} style={{ color: "#475569" }}>Đang theo dõi</div>
                    <div className={`${isPortrait ? "text-[16px]" : "text-[20px]"} font-black leading-tight mt-0.5`} style={{ color: "#b45309" }}>
                      {summary.totalActive}
                    </div>
                    <div className={`${isPortrait ? "text-[8px]" : "text-[9px]"} font-medium mt-0.5`} style={{ color: "#64748b" }}>
                      {summary.totalStudents > 0 ? 100 - summary.termRate : 0}% danh sách
                    </div>
                  </div>

                  <div className={`${isPortrait ? "p-2" : "p-2.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0", borderTop: "3px solid #059669" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[10px]"} font-semibold`} style={{ color: "#475569" }}>Đã chấm dứt</div>
                    <div className={`${isPortrait ? "text-[16px]" : "text-[20px]"} font-black leading-tight mt-0.5`} style={{ color: "#059669" }}>
                      {summary.totalTerminated}
                    </div>
                    <div className={`${isPortrait ? "text-[8px]" : "text-[9px]"} font-semibold mt-0.5`} style={{ color: "#047857" }}>
                      Đạt {summary.termRate}% xong
                    </div>
                  </div>

                  <div className={`${isPortrait ? "p-2" : "p-2.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0", borderTop: "3px solid #00A19A" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[10px]"} font-semibold`} style={{ color: "#475569" }}>Lượt đánh giá</div>
                    <div className={`${isPortrait ? "text-[16px]" : "text-[20px]"} font-black leading-tight mt-0.5`} style={{ color: "#00736E" }}>
                      {summary.totalEvaluations}
                    </div>
                    <div className={`${isPortrait ? "text-[8px]" : "text-[9px]"} font-medium mt-0.5`} style={{ color: "#64748b" }}>
                      Trên {summary.activeMonthsCount}/10 tháng
                    </div>
                  </div>

                  <div className={`${isPortrait ? "p-2" : "p-2.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0", borderTop: "3px solid #334155" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[10px]"} font-semibold`} style={{ color: "#475569" }}>GV phụ trách</div>
                    <div className={`${isPortrait ? "text-[16px]" : "text-[20px]"} font-black leading-tight mt-0.5`} style={{ color: "#0f172a" }}>
                      {teacherSummaryRows.length}
                    </div>
                    <div className={`${isPortrait ? "text-[8px]" : "text-[9px]"} font-medium mt-0.5`} style={{ color: "#64748b" }}>
                      {summary.peakTrackedMonth
                        ? `Đỉnh: ${summary.peakTrackedMonth.label.replace("Tháng ", "Th")} (${summary.peakTrackedMonth.count})`
                        : "Chưa có ĐG"}
                    </div>
                  </div>
                </div>

                {/* SVG Vector Charts Row (Stacked full-width for A4 Portrait, 8/4 split for A4 Landscape) */}
                <div className={isPortrait ? "space-y-3 mb-3.5" : "grid grid-cols-12 gap-3 mb-4 page-break-inside-avoid"}>
                  <div className={isPortrait ? "w-full" : "col-span-8"}>
                    <MonthlyTrackingComboChart months={allTenMonths} compact={isPortrait} />
                  </div>
                  <div className={isPortrait ? "w-full" : "col-span-4 flex"}>
                    <div className="w-full flex flex-col">
                      <OutcomeDistributionDonutChart
                        distribution={summary.outcomeDistribution}
                        totalStudents={summary.totalStudents}
                        termRate={summary.termRate}
                        horizontal={isPortrait}
                      />
                    </div>
                  </div>
                </div>

                {/* Table 1: 10-Month Tracking & Termination Summary Table */}
                <div className="mb-3.5 page-break-inside-avoid">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-[10.5px] font-bold flex items-center gap-1.5" style={{ color: "#003B3A" }}>
                      <BarChart3 className="w-3.5 h-3.5" style={{ color: "#00A19A" }} />
                      Bảng 1. Thống kê số lượng học sinh theo dõi, đánh giá và chấm dứt theo từng tháng
                    </h3>
                    <span className="text-[8.5px]" style={{ color: "#64748b" }}>
                      Đơn vị: Học sinh (HS)
                    </span>
                  </div>
                  <table className={`ledger-table ${isPortrait ? "text-[8.5px]" : "text-[9.5px]"}`}>
                    <thead className="ledger-head">
                      <tr>
                        <th className="px-1.5 py-1.5 text-left" style={{ width: isPortrait ? "165px" : "210px" }}>Chỉ tiêu theo dõi</th>
                        {allTenMonths.map(m => (
                          <th key={m.monthLabel} className="px-1 py-1.5 text-center" style={{ color: "#CCFBF1" }}>
                            {m.shortLabel}
                          </th>
                        ))}
                        <th className="px-1.5 py-1.5 text-center" style={{ color: "#5EEAD4", width: isPortrait ? "54px" : "68px" }}>Cả năm</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ backgroundColor: "#ffffff" }}>
                        <td className="px-2 py-1.5 font-bold" style={{ color: "#003B3A" }}>
                          1. Tổng số HS theo dõi trong tháng
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-extrabold" style={{ color: m.trackedCount > 0 ? "#003B3A" : "#cbd5e1" }}>
                            {m.trackedCount}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-black" style={{ backgroundColor: "#f8fafc", color: "#003B3A" }}>
                          {summary.totalStudents}
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#f8fafc" }}>
                        <td className="px-2 py-1.5 font-semibold" style={{ color: "#0f172a" }}>
                          2. Số HS đã được đánh giá trong tháng
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-bold" style={{ color: m.evaluatedCount > 0 ? "#00736E" : "#cbd5e1" }}>
                            {m.evaluatedCount}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-bold" style={{ backgroundColor: "#f0fdfa", color: "#00736E" }}>
                          {summary.totalEvaluations} lượt
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#ffffff" }}>
                        <td className="px-2 py-1.5 font-medium" style={{ color: "#475569" }}>
                          &nbsp;&nbsp;&nbsp;• Tỷ lệ hoàn thành đánh giá (%)
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-semibold" style={{ color: m.trackedCount > 0 ? (m.evalRate >= 80 ? "#047857" : m.evalRate > 0 ? "#b45309" : "#94a3b8") : "#cbd5e1" }}>
                            {m.trackedCount > 0 ? `${m.evalRate}%` : "—"}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-semibold" style={{ backgroundColor: "#f8fafc", color: "#475569" }}>
                          {summary.activeMonthsCount}/10 th
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#f8fafc" }}>
                        <td className="px-2 py-1.5 font-medium" style={{ color: "#047857" }}>
                          3. Kết quả Ổn định / Đạt / Có tiến bộ
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-bold" style={{ color: m.positiveCount > 0 ? "#047857" : "#cbd5e1" }}>
                            {m.positiveCount}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-bold" style={{ backgroundColor: "#f8fafc", color: "#047857" }}>
                          {summary.outcomeDistribution.positive}
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#ffffff" }}>
                        <td className="px-2 py-1.5 font-medium" style={{ color: "#be123c" }}>
                          4. Cần duy trì / Can thiệp chuyên sâu
                        </td>
                        {allTenMonths.map(m => {
                          const cnt = m.maintainCount + m.concernCount
                          return (
                            <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-bold" style={{ color: cnt > 0 ? "#be123c" : "#cbd5e1" }}>
                              {cnt}
                            </td>
                          )
                        })}
                        <td className="px-2 py-1.5 text-center font-bold" style={{ backgroundColor: "#f8fafc", color: "#be123c" }}>
                          {summary.outcomeDistribution.maintain + summary.outcomeDistribution.concern}
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#ecfdf5" }}>
                        <td className="px-2 py-1.5 font-extrabold" style={{ color: "#065f46" }}>
                          5. Số HS chấm dứt theo dõi trong tháng
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-black" style={{ color: m.terminatedInMonthCount > 0 ? "#059669" : "#94a3b8" }}>
                            {m.terminatedInMonthCount}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-black" style={{ backgroundColor: "#d1fae5", color: "#065f46" }}>
                          {summary.totalTerminated}
                        </td>
                      </tr>

                      <tr style={{ backgroundColor: "#fffbeb" }}>
                        <td className="px-2 py-1.5 font-bold" style={{ color: "#92400e" }}>
                          6. Lũy kế HS đã chấm dứt (đến cuối tháng)
                        </td>
                        {allTenMonths.map(m => (
                          <td key={m.monthLabel} className="px-1.5 py-1.5 text-center font-bold" style={{ color: m.cumulativeTerminatedCount > 0 ? "#b45309" : "#94a3b8" }}>
                            {m.cumulativeTerminatedCount}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center font-black" style={{ backgroundColor: "#fef3c7", color: "#92400e" }}>
                          {summary.termRate}%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Table 2: Compact Summary by Teacher / Counselor */}
                {teacherSummaryRows.length > 0 && (
                  <div className="page-break-inside-avoid">
                    <h3 className="text-[10.5px] font-bold flex items-center gap-1.5 mb-1" style={{ color: "#003B3A" }}>
                      <GraduationCap className="w-3.5 h-3.5" style={{ color: "#00A19A" }} />
                      Bảng 2. Phân công phụ trách &amp; Tình hình chấm dứt theo Giáo viên / Chuyên viên
                    </h3>
                    <table className={`ledger-table ${isPortrait ? "text-[8.5px]" : "text-[9.5px]"}`}>
                      <thead className="ledger-head">
                        <tr>
                          <th className="px-1 py-1.5 text-center w-7">STT</th>
                          <th className="px-1.5 py-1.5 text-left">Giáo viên / Chuyên viên</th>
                          <th className="px-1.5 py-1.5 text-left" style={{ color: "#CCFBF1" }}>Cơ sở</th>
                          <th className="px-1 py-1.5 text-center" style={{ color: "#CCFBF1" }}>Tổng</th>
                          <th className="px-1 py-1.5 text-center" style={{ color: "#CCFBF1" }}>CKĐV</th>
                          <th className="px-1 py-1.5 text-center" style={{ color: "#CCFBF1" }}>Đang TD</th>
                          <th className="px-1 py-1.5 text-center" style={{ color: "#5EEAD4" }}>Chấm dứt</th>
                          <th className="px-1 py-1.5 text-center" style={{ color: "#5EEAD4" }}>Tỷ lệ</th>
                          <th className="px-1.5 py-1.5 text-left" style={{ color: "#CCFBF1" }}>Các tháng đã ĐG</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teacherSummaryRows.map((tch, idx) => {
                          const rate = tch.total > 0 ? Math.round((tch.terminated / tch.total) * 100) : 0
                          return (
                            <tr key={tch.teacherId} style={{ backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                              <td className="px-1.5 py-1 text-center font-semibold" style={{ color: "#64748b" }}>{idx + 1}</td>
                              <td className="px-2 py-1 font-bold" style={{ color: "#0f172a" }}>{tch.teacherName}</td>
                              <td className="px-2 py-1 font-medium" style={{ color: "#334155" }}>{tch.campusList}</td>
                              <td className="px-1.5 py-1 text-center font-extrabold" style={{ color: "#003B3A" }}>{tch.total}</td>
                              <td className="px-1.5 py-1 text-center font-semibold" style={{ color: "#b45309" }}>{tch.commitment}</td>
                              <td className="px-1.5 py-1 text-center font-bold" style={{ color: "#b45309" }}>{tch.active}</td>
                              <td className="px-1.5 py-1 text-center font-extrabold" style={{ color: "#059669" }}>{tch.terminated}</td>
                              <td className="px-1.5 py-1 text-center font-bold" style={{ color: "#00736E" }}>{rate}%</td>
                              <td className="px-2 py-1 text-[9px]" style={{ color: "#475569" }}>
                                {tch.monthsListText} ({tch.totalEvals} lượt)
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Table 3: Complete List of Terminated Students & Termination Dates in Overview */}
                <div className="mt-3.5 page-break-inside-avoid">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-[10.5px] font-bold flex items-center gap-1.5" style={{ color: "#065f46" }}>
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#059669" }} />
                      Bảng 3. Danh sách Học sinh đã chấm dứt theo dõi &amp; Thời gian chấm dứt ({terminatedList.length} HS)
                    </h3>
                    <span className="text-[8.5px]" style={{ color: "#64748b" }}>
                      HS đã chấm dứt ở tháng nào sẽ không xuất hiện trong bảng theo dõi các tháng sau
                    </span>
                  </div>

                  {terminatedList.length === 0 ? (
                    <div
                      className="px-3 py-2 rounded-lg text-[9px] italic"
                      style={{ backgroundColor: "#f8fafc", border: "1px dashed #cbd5e1", color: "#64748b" }}
                    >
                      Chưa ghi nhận học sinh chấm dứt theo dõi trong phạm vi sổ này.
                    </div>
                  ) : (
                    <table className={`ledger-table ${isPortrait ? "text-[8px]" : "text-[9px]"}`}>
                      <thead className="emerald-head">
                        <tr>
                          <th className="px-1 py-1.5 text-center" style={{ width: "24px" }}>STT</th>
                          <th className="px-1.5 py-1.5 text-left" style={{ width: isPortrait ? "130px" : "165px" }}>Học sinh &amp; Mã HS</th>
                          <th className="px-1.5 py-1.5 text-left" style={{ color: "#d1fae5", width: isPortrait ? "72px" : "95px" }}>Lớp / Cơ sở</th>
                          {isAllTeacher && (
                            <th className="px-1.5 py-1.5 text-left" style={{ color: "#d1fae5", width: isPortrait ? "95px" : "120px" }}>GV phụ trách</th>
                          )}
                          <th className="px-1.5 py-1.5 text-center" style={{ color: "#a7f3d0", width: isPortrait ? "56px" : "72px" }}>Tháng dừng</th>
                          <th className="px-1.5 py-1.5 text-center" style={{ color: "#a7f3d0", width: isPortrait ? "64px" : "80px" }}>Ngày chấm dứt</th>
                          <th className="px-1.5 py-1.5 text-left">Kết quả / Ghi nhận chấm dứt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {terminatedList.map((item, tIdx) => {
                          const t = item.target
                          const sName = t.student?.studentName || t.studentName || "Không rõ"
                          const sCode = t.student?.studentCode || t.studentCode || "—"
                          const className = (t.student?.class?.className || t.className || "—").split(/[_-]/)[0]
                          const cInfo = getTargetCampusInfo(t)
                          return (
                            <tr key={t.id || tIdx} style={{ backgroundColor: tIdx % 2 === 0 ? "#ffffff" : "#f0fdf4" }}>
                              <td className="px-1 py-1 text-center font-bold" style={{ color: "#065f46" }}>{tIdx + 1}</td>
                              <td className="px-1.5 py-1">
                                <div className="font-bold leading-tight" style={{ color: "#0f172a" }}>{sName}</div>
                                <div className="text-[7.5px] font-mono" style={{ color: "#64748b" }}>{sCode}</div>
                              </td>
                              <td className="px-1.5 py-1">
                                <div className="font-semibold leading-tight" style={{ color: "#1e293b" }}>Lớp {className}</div>
                                <div className="text-[7.5px] font-semibold" style={{ color: "#00736E" }}>{cInfo.name}</div>
                              </td>
                              {isAllTeacher && (
                                <td className="px-1.5 py-1 font-medium leading-tight" style={{ color: "#334155" }}>
                                  {getTargetTeacherNames(t)}
                                </td>
                              )}
                              <td className="px-1.5 py-1 text-center font-bold" style={{ color: "#065f46" }}>
                                {item.terminatedMonthLabel}
                              </td>
                              <td className="px-1.5 py-1 text-center font-bold" style={{ color: "#059669" }}>
                                {item.terminationDateText}
                              </td>
                              <td className="px-1.5 py-1 leading-snug" style={{ color: "#1e293b", wordBreak: "break-word" }}>
                                {item.outcomeText}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}

            {/* =================================================================
                TRANG 3..N: CHI TIẾT THEO TỪNG THÁNG (MỖI THÁNG 1 TRANG RIÊNG)
                ================================================================= */}
            {visibleMonthlyBuckets.map((bucket, bIdx) => (
              <section
                key={bucket.monthLabel}
                className={includeCover || includeOverview || bIdx > 0 ? "pdf-page-break mb-8" : "mb-8"}
              >
                {/* Monthly Page Masthead */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 pl-3"
                  style={{ borderLeft: "4px solid #003B3A", borderBottom: "1px solid #e2e8f0" }}
                >
                  <div>
                    <h2 className="text-[13.5px] font-black tracking-tight" style={{ color: "#003B3A" }}>
                      II.{bIdx + 1}. Chi tiết Theo dõi &amp; Đánh giá Học sinh — {bucket.monthLabel} (Năm học {academicYearName})
                    </h2>
                    <div className="text-[10px] font-medium mt-0.5" style={{ color: "#475569" }}>
                      {departmentTitle} &bull; {campusNameDisplay} &bull; GV phụ trách: <strong>{teacherNameDisplay}</strong>
                    </div>
                  </div>
                  <div
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold"
                    style={{ backgroundColor: "#f0fdfa", color: "#003B3A", border: "1px solid #99f6e4" }}
                  >
                    {bucket.monthLabel} ({bucket.weeksList.length} tuần)
                  </div>
                </div>

                {/* Monthly KPI Strip */}
                <div
                  className={`grid grid-cols-5 ${isPortrait ? "gap-1.5 mb-3 p-1.5" : "gap-2 mb-3.5 p-2"} rounded-xl page-break-inside-avoid`}
                  style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                >
                  <div className={`${isPortrait ? "px-2 py-1" : "px-2.5 py-1.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[9.5px]"} font-semibold`} style={{ color: "#64748b" }}>HS theo dõi {bucket.shortLabel}</div>
                    <div className={`${isPortrait ? "text-[13px]" : "text-[15px]"} font-black`} style={{ color: "#003B3A" }}>{bucket.trackedCount} HS</div>
                  </div>
                  <div className={`${isPortrait ? "px-2 py-1" : "px-2.5 py-1.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[9.5px]"} font-semibold`} style={{ color: "#64748b" }}>Đã đánh giá</div>
                    <div className={`${isPortrait ? "text-[13px]" : "text-[15px]"} font-black`} style={{ color: "#00736E" }}>
                      {bucket.evaluatedCount}/{bucket.trackedCount}{" "}
                      <span className="text-[9px] font-bold">({bucket.evalRate}%)</span>
                    </div>
                  </div>
                  <div className={`${isPortrait ? "px-2 py-1" : "px-2.5 py-1.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[9.5px]"} font-semibold`} style={{ color: "#64748b" }}>Ổn định / Tiến bộ</div>
                    <div className={`${isPortrait ? "text-[13px]" : "text-[15px]"} font-black`} style={{ color: "#047857" }}>{bucket.positiveCount} HS</div>
                  </div>
                  <div className={`${isPortrait ? "px-2 py-1" : "px-2.5 py-1.5"} rounded-lg bg-white`} style={{ border: "1px solid #e2e8f0" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[9.5px]"} font-semibold`} style={{ color: "#64748b" }}>Duy trì / Can thiệp</div>
                    <div className={`${isPortrait ? "text-[13px]" : "text-[15px]"} font-black`} style={{ color: "#be123c" }}>
                      {bucket.maintainCount + bucket.concernCount} HS
                    </div>
                  </div>
                  <div className={`${isPortrait ? "px-2 py-1" : "px-2.5 py-1.5"} rounded-lg`} style={{ backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0" }}>
                    <div className={`${isPortrait ? "text-[8.5px]" : "text-[9.5px]"} font-bold`} style={{ color: "#065f46" }}>Chấm dứt {bucket.shortLabel}</div>
                    <div className={`${isPortrait ? "text-[13px]" : "text-[15px]"} font-black`} style={{ color: "#059669" }}>
                      {bucket.terminatedInMonthCount} HS{" "}
                      <span className="text-[8.5px] font-semibold" style={{ color: "#047857" }}>
                        (LK: {bucket.cumulativeTerminatedCount})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Table A: Per-Student Evaluation Details for this Month */}
                <div className="mb-3.5">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-[10.5px] font-bold" style={{ color: "#003B3A" }}>
                      A. Kết quả đánh giá từng học sinh trong {bucket.monthLabel}
                    </h3>
                    <span className="text-[8.5px]" style={{ color: "#64748b" }}>
                      Tiếp tục theo dõi cuối tháng: <strong>{bucket.remainingActiveCount} HS</strong>
                    </span>
                  </div>

                  <table className={`ledger-table ${isPortrait ? "text-[8px]" : "text-[9px]"}`}>
                    <thead className="ledger-head">
                      <tr>
                        <th className="px-1 py-1.5 text-center" style={{ width: "24px" }}>STT</th>
                        <th className="px-1.5 py-1.5 text-left" style={{ width: isPortrait ? "118px" : "155px" }}>Học sinh &amp; Mã HS</th>
                        <th className="px-1 py-1.5 text-left" style={{ color: "#CCFBF1", width: isPortrait ? "56px" : "78px" }}>Lớp / CS</th>
                        {isAllTeacher && (
                          <th className="px-1 py-1.5 text-left" style={{ color: "#CCFBF1", width: isPortrait ? "78px" : "110px" }}>GV phụ trách</th>
                        )}
                        {!isPortrait && (
                          <th className="px-1 py-1.5 text-center" style={{ color: "#CCFBF1", width: "54px" }}>Diện</th>
                        )}
                        {bucket.weeksList.map((w, wIdx) => (
                          <th
                            key={wIdx}
                            className="px-0.5 py-1.5 text-center"
                            style={{ color: "#5EEAD4", width: isPortrait ? "34px" : "52px" }}
                          >
                            {w.replace("Tuần ", "T")}
                          </th>
                        ))}
                        <th className="px-1 py-1.5 text-center" style={{ color: "#fde68a", width: isPortrait ? "54px" : "76px" }}>
                          KQ {bucket.shortLabel}
                        </th>
                        <th className="px-1 py-1.5 text-center" style={{ color: "#5EEAD4", width: isPortrait ? "58px" : "78px" }}>Trạng thái</th>
                        <th className="px-1.5 py-1.5 text-left">Nhận xét &amp; Đánh giá chuyên môn</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bucket.studentRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={bucket.weeksList.length + (isAllTeacher ? 7 : 6) + (isPortrait ? 0 : 1)}
                            className="px-3 py-4 text-center italic"
                            style={{ color: "#64748b" }}
                          >
                            Không có hồ sơ học sinh theo dõi trong {bucket.monthLabel}.
                          </td>
                        </tr>
                      ) : (
                        bucket.studentRows.map((row, rIdx) => {
                          const t = row.target
                          const sName = t.student?.studentName || t.studentName || "Không rõ"
                          const sCode = t.student?.studentCode || t.studentCode || "—"
                          const className = (t.student?.class?.className || t.className || "—").split(/[_-]/)[0]
                          const cInfo = getTargetCampusInfo(t)
                          const teacherDisplay = getTargetTeacherNames(t)
                          const isCommitment = isCommitmentTargetSafe(t)

                          return (
                            <tr
                              key={t.id || rIdx}
                              style={{
                                backgroundColor: row.isTerminatedThisMonth
                                  ? "#f0fdf4"
                                  : rIdx % 2 === 0
                                    ? "#ffffff"
                                    : "#f8fafc"
                              }}
                            >
                              <td className="px-1 py-1 text-center font-semibold" style={{ color: "#64748b" }}>
                                {rIdx + 1}
                              </td>
                              <td className="px-1.5 py-1">
                                <div className="font-bold leading-tight" style={{ color: "#0f172a" }}>{sName}</div>
                                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                  <span className="text-[7.5px] font-mono" style={{ color: "#64748b" }}>{sCode}</span>
                                  {isPortrait && isCommitment && (
                                    <span
                                      className="px-1 rounded text-[7px] font-bold"
                                      style={{ backgroundColor: "#fef3c7", color: "#92400e" }}
                                    >
                                      CKĐV
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-1 py-1">
                                <div className="font-bold leading-tight" style={{ color: "#1e293b" }}>{className}</div>
                                <div className="text-[7.5px] font-semibold" style={{ color: "#00736E" }}>{cInfo.name}</div>
                              </td>
                              {isAllTeacher && (
                                <td className="px-1 py-1 font-medium leading-tight" style={{ color: "#334155" }}>
                                  {teacherDisplay}
                                </td>
                              )}
                              {!isPortrait && (
                                <td className="px-1 py-1 text-center">
                                  {isCommitment ? (
                                    <span className="font-bold text-[8.5px]" style={{ color: "#b45309" }}>CKĐV</span>
                                  ) : (
                                    <span className="text-[8.5px]" style={{ color: "#64748b" }}>Thường kỳ</span>
                                  )}
                                </td>
                              )}
                              {row.weekEvals.map((wEv, wIdx) => (
                                <td
                                  key={wIdx}
                                  className="px-0.5 py-1 text-center"
                                  style={getLevelStyle(wEv ? wEv.trackingLevel : null)}
                                >
                                  {wEv ? formatShortLevel(wEv.trackingLevel, isPortrait) : "—"}
                                </td>
                              ))}
                              <td
                                className="px-1 py-1 text-center"
                                style={{
                                  backgroundColor: "#fffbeb",
                                  ...getLevelStyle(row.trackingLevel)
                                }}
                              >
                                {row.trackingLevel ? formatShortLevel(row.trackingLevel, isPortrait) : "Chưa ĐG"}
                              </td>
                              <td className="px-1 py-1 text-center">
                                {row.isTerminatedThisMonth ? (
                                  <span
                                    className="inline-block px-1 py-0.5 rounded text-[7.5px] font-bold leading-tight"
                                    style={{ backgroundColor: "#d1fae5", color: "#065f46" }}
                                  >
                                    Chấm dứt {bucket.shortLabel}
                                  </span>
                                ) : row.isEvaluated ? (
                                  <span className="text-[8px] font-semibold" style={{ color: "#00736E" }}>
                                    Đang TD ({row.evaluatedWeeksCount > 0 ? `${row.evaluatedWeeksCount}T` : "Th"})
                                  </span>
                                ) : (
                                  <span className="text-[8px] font-semibold" style={{ color: "#e11d48" }}>
                                    Chưa ĐG
                                  </span>
                                )}
                              </td>
                              <td className="px-1.5 py-1" style={{ color: "#334155", wordBreak: "break-word" }}>
                                <div className="leading-snug">
                                  {row.commentText}
                                </div>
                                {row.gvcnFeedback && (
                                  <div className="text-[7.5px] mt-0.5" style={{ color: "#00736E" }}>
                                    <strong>GVCN:</strong> {row.gvcnFeedback}
                                  </div>
                                )}
                                {row.phhsFeedback && (
                                  <div className="text-[7.5px] mt-0.5" style={{ color: "#b45309" }}>
                                    <strong>PHHS:</strong> {row.phhsFeedback}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Table B: Terminated Students in this Month */}
                <div className="page-break-inside-avoid">
                  <h3 className="text-[10.5px] font-bold flex items-center gap-1.5 mb-1" style={{ color: "#065f46" }}>
                    <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#059669" }} />
                    B. Danh sách học sinh chấm dứt theo dõi trong {bucket.monthLabel} ({bucket.terminatedStudents.length} HS)
                  </h3>

                  {bucket.terminatedStudents.length === 0 ? (
                    <div
                      className="px-3 py-2 rounded-lg text-[9.5px] italic"
                      style={{ backgroundColor: "#f8fafc", border: "1px dashed #cbd5e1", color: "#64748b" }}
                    >
                      Trong {bucket.monthLabel} ghi nhận <strong>0 học sinh</strong> chấm dứt theo dõi (Lũy kế đã chấm dứt tính đến hết {bucket.monthLabel}: <strong>{bucket.cumulativeTerminatedCount} HS</strong>).
                    </div>
                  ) : (
                    <table className="ledger-table text-[9px]">
                      <thead className="emerald-head">
                        <tr>
                          <th className="px-1.5 py-1.5 text-center w-8">STT</th>
                          <th className="px-2 py-1.5 text-left">Học sinh &amp; Mã HS</th>
                          <th className="px-2 py-1.5 text-left" style={{ color: "#d1fae5" }}>Lớp / Cơ sở</th>
                          <th className="px-2 py-1.5 text-left" style={{ color: "#d1fae5" }}>GV phụ trách</th>
                          <th className="px-2 py-1.5 text-center" style={{ color: "#a7f3d0" }}>Ngày chấm dứt</th>
                          <th className="px-2 py-1.5 text-left">Kết quả / Ghi nhận chấm dứt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bucket.terminatedStudents.map((item, tIdx) => {
                          const t = item.target
                          const sName = t.student?.studentName || t.studentName || "Không rõ"
                          const sCode = t.student?.studentCode || t.studentCode || "—"
                          const className = (t.student?.class?.className || t.className || "—").split(/[_-]/)[0]
                          const cInfo = getTargetCampusInfo(t)
                          return (
                            <tr key={t.id || tIdx} style={{ backgroundColor: tIdx % 2 === 0 ? "#ffffff" : "#f0fdf4" }}>
                              <td className="px-1.5 py-1 text-center font-bold" style={{ color: "#065f46" }}>{tIdx + 1}</td>
                              <td className="px-2 py-1">
                                <span className="font-bold" style={{ color: "#0f172a" }}>{sName}</span>
                                <span className="text-[8px] font-mono ml-1.5" style={{ color: "#64748b" }}>({sCode})</span>
                              </td>
                              <td className="px-2 py-1">
                                <span className="font-semibold" style={{ color: "#1e293b" }}>Lớp {className}</span>
                                <span className="text-[8.5px] ml-1" style={{ color: "#00736E" }}>• {cInfo.name}</span>
                              </td>
                              <td className="px-2 py-1 font-medium" style={{ color: "#334155" }}>
                                {getTargetTeacherNames(t)}
                              </td>
                              <td className="px-2 py-1 text-center font-bold" style={{ color: "#059669" }}>
                                {item.terminationDateText}
                              </td>
                              <td className="px-2 py-1" style={{ color: "#1e293b" }}>
                                {item.outcomeText}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            ))}

            {/* =================================================================
                TRANG CUỐI: MA TRẬN TIẾN TRÌNH 10 THÁNG & XÁC NHẬN KÝ DUYỆT
                ================================================================= */}
            <section className={includeCover || includeOverview || visibleMonthlyBuckets.length > 0 ? "pdf-page-break" : ""}>
              {includeMatrix && (
                <div className="mb-6">
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 pl-3"
                    style={{ borderLeft: "4px solid #003B3A", borderBottom: "1px solid #e2e8f0" }}
                  >
                    <div>
                      <h2 className="text-[13.5px] font-black tracking-tight flex items-center gap-1.5" style={{ color: "#003B3A" }}>
                        <Layers className="w-4 h-4" style={{ color: "#00A19A" }} />
                        III. Ma trận Tiến trình Đánh giá 10 Tháng Năm học ({academicYearName})
                      </h2>
                      <div className="text-[10px] font-medium mt-0.5" style={{ color: "#475569" }}>
                        Tổng hợp đối chiếu xuyên suốt kết quả đánh giá từng học sinh từ Tháng 8 đến Tháng 5
                      </div>
                    </div>
                  </div>

                  <table className={`ledger-table ${isPortrait ? "text-[7.5px]" : "text-[8.5px]"}`}>
                    <thead className="ledger-head">
                      <tr>
                        <th className="px-0.5 py-1.5 text-center" style={{ width: "20px" }}>STT</th>
                        <th className="px-1 py-1.5 text-left" style={{ width: isPortrait ? "102px" : "130px" }}>Học sinh</th>
                        <th className="px-1 py-1.5 text-left" style={{ color: "#CCFBF1", width: isPortrait ? "68px" : "80px" }}>
                          {isPortrait ? "Lớp / GV" : "Lớp / Cơ sở"}
                        </th>
                        {!isPortrait && (
                          <th className="px-1.5 py-1.5 text-left" style={{ color: "#CCFBF1" }}>GV phụ trách</th>
                        )}
                        {ACADEMIC_MONTHS.map(m => (
                          <th key={m} className="px-0.5 py-1.5 text-center" style={{ color: "#CCFBF1" }}>
                            {m.replace("Tháng ", "T")}
                          </th>
                        ))}
                        <th className="px-0.5 py-1.5 text-center" style={{ color: "#5EEAD4", width: "32px" }}>Số th</th>
                        <th className="px-1 py-1.5 text-center" style={{ color: "#5EEAD4", width: isPortrait ? "48px" : "66px" }}>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayTargets.map((t, idx) => {
                        const sName = t.student?.studentName || t.studentName || "Không rõ"
                        const sCode = t.student?.studentCode || t.studentCode || "—"
                        const className = (t.student?.class?.className || t.className || "—").split(/[_-]/)[0]
                        const cInfo = getTargetCampusInfo(t)
                        const teacherDisplay = getTargetTeacherNames(t)
                        const isTerm = t.terminationStatus === "TERMINATED"
                        const termInfo = isTerm ? getTargetTerminatedInfo(t) : { monthIndex: null, dateText: "" }
                        const termShortLabel =
                          termInfo.monthIndex !== null && ACADEMIC_MONTHS[termInfo.monthIndex]
                            ? ACADEMIC_MONTHS[termInfo.monthIndex].replace("Tháng ", "T")
                            : ""
                        const evals = t.evaluations || []

                        let evaluatedMonthsCount = 0
                        const monthCells = ACADEMIC_MONTHS.map((m, mIdx) => {
                          if (isTargetTerminatedBeforeMonth(t, mIdx)) {
                            return "__STOPPED__"
                          }
                          const mEvals = findMonthEvaluationsExact(evals, m)
                          if (mEvals.length > 0) {
                            evaluatedMonthsCount++
                            const latestInMonth = mEvals[mEvals.length - 1]
                            return latestInMonth.trackingLevel || "Đã ĐG"
                          }
                          return null
                        })

                        return (
                          <tr key={t.id || idx} style={{ backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f8fafc" }}>
                            <td className="px-0.5 py-1 text-center font-semibold" style={{ color: "#64748b" }}>{idx + 1}</td>
                            <td className="px-1 py-1">
                              <div className="font-bold leading-tight" style={{ color: "#0f172a" }}>{sName}</div>
                              <div className="text-[7px] font-mono" style={{ color: "#64748b" }}>{sCode}</div>
                            </td>
                            <td className="px-1 py-1">
                              <div className="font-semibold leading-tight" style={{ color: "#1e293b" }}>
                                {className} <span style={{ color: "#00736E" }}>• {cInfo.name}</span>
                              </div>
                              {isPortrait && (
                                <div className="text-[7px] truncate max-w-[74px]" style={{ color: "#475569" }}>
                                  {teacherDisplay}
                                </div>
                              )}
                            </td>
                            {!isPortrait && (
                              <td className="px-1.5 py-1 font-medium" style={{ color: "#334155" }}>
                                {teacherDisplay}
                              </td>
                            )}
                            {monthCells.map((cellVal, mIdx) => {
                              if (cellVal === "__STOPPED__") {
                                return (
                                  <td
                                    key={mIdx}
                                    className="px-0.5 py-1 text-center italic"
                                    style={{ backgroundColor: "#f0fdf4", color: "#94a3b8", fontSize: "7px" }}
                                  >
                                    Dừng
                                  </td>
                                )
                              }
                              return (
                                <td
                                  key={mIdx}
                                  className="px-0.5 py-1 text-center"
                                  style={getLevelStyle(cellVal)}
                                >
                                  {cellVal ? formatShortLevel(cellVal, isPortrait) : "—"}
                                </td>
                              )
                            })}
                            <td className="px-0.5 py-1 text-center font-extrabold" style={{ color: "#003B3A" }}>
                              {evaluatedMonthsCount}/10
                            </td>
                            <td className="px-1 py-1 text-center">
                              {isTerm ? (
                                <span className="font-extrabold text-[7.5px]" style={{ color: "#059669" }}>
                                  Dừng{termShortLabel ? ` (${termShortLabel})` : ""}
                                </span>
                              ) : (
                                <span className="font-bold text-[7.5px]" style={{ color: "#b45309" }}>Đang TD</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* PHẦN KÝ TÊN VÀ PHÊ DUYỆT */}
              <div
                className={`grid grid-cols-4 ${isPortrait ? "gap-2" : "gap-4"} text-center mt-6 pt-5 text-xs page-break-inside-avoid`}
                style={{ borderTop: "1.5px solid #cbd5e1" }}
              >
                <div className="space-y-14">
                  <div>
                    <div className={`font-bold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#0f172a" }}>Người lập sổ / GVPT</div>
                    <div className="text-[8.5px] italic" style={{ color: "#64748b" }}>(Ký, ghi rõ họ tên)</div>
                  </div>
                  <div className={`font-extrabold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#003B3A" }}>
                    {!isAllTeacher ? teacherNameDisplay : "Chuyên viên Tâm lý"}
                  </div>
                </div>

                <div className="space-y-14">
                  <div>
                    <div className={`font-bold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#0f172a" }}>Tổ trưởng Chuyên môn</div>
                    <div className="text-[8.5px] italic" style={{ color: "#64748b" }}>(Ký, xác nhận định kỳ)</div>
                  </div>
                  <div className={`font-extrabold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#003B3A" }}>
                    {departmentTitle}
                  </div>
                </div>

                <div className="space-y-14">
                  <div>
                    <div className={`font-bold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#0f172a" }}>Ban Khảo thí &amp; ĐBCL</div>
                    <div className="text-[8.5px] italic" style={{ color: "#64748b" }}>(Kiểm tra, rà soát)</div>
                  </div>
                  <div className={`font-extrabold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#003B3A" }}>
                    Ban Khảo thí &amp; ĐBCL
                  </div>
                </div>

                <div className="space-y-14">
                  <div>
                    <div className={`font-bold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#0f172a" }}>Ban Giám hiệu / GĐCS</div>
                    <div className="text-[8.5px] italic" style={{ color: "#64748b" }}>(Ký tên, đóng dấu)</div>
                  </div>
                  <div className={`font-extrabold ${isPortrait ? "text-[9.5px]" : "text-[11px]"}`} style={{ color: "#003B3A" }}>
                    {isAllCampus ? "Hệ thống Sky-Line" : campusNameDisplay}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
