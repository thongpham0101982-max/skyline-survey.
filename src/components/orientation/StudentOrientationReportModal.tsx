"use client"

import React, { useRef, useState, useEffect } from "react"
import {
  X,
  Printer,
  Download,
  HeartHandshake,
  UserCheck,
  Users,
  Compass,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BookOpen,
  Award,
  ShieldCheck,
  RefreshCw,
  Calendar,
  Brain,
  Phone,
  MapPin,
  User,
  Clock,
  Mail,
  GraduationCap,
  FileText,
  HelpCircle,
  CheckSquare,
  ClipboardCheck
} from "lucide-react"
import {
  ORIENTATION_RATING_OPTIONS,
  ORIENTATION_EVIDENCE_SOURCES,
  getGradeGroupKey,
  getOrientationGradeGroupConfig,
  RatingCode,
  EvidenceSource
} from "@/lib/orientation/criteria-config"
import { questionsData, defaultQuestions } from "@/lib/orientation/psychologyQuestions"
import {
  BM_SHEET_STATUS_OPTIONS,
  PVDH_SEED_TEMPLATES,
  getDefaultPvdhCodeForGrade,
  normalizeK12GradeNumber,
  type PvdhFieldConfig,
} from "@/lib/pvdh/constants"
import { parseTeacherSummary } from "@/lib/pvdh/validation"
import { resolveReportSigners } from "@/lib/orientation/report-signers"
import { PvdhOrientationModal } from "./PvdhOrientationModal"

interface StudentOrientationReportModalProps {
  isOpen: boolean
  onClose?: () => void
  student: any
  orientationData?: any
  initialViewMode?: "ALL" | "PSYCHOLOGY_ONLY"
  onlySubjectMode?: boolean
  embedded?: boolean
  hideToolbar?: boolean
}

export function StudentOrientationReportModal({
  isOpen,
  onClose,
  student,
  orientationData: propOrientationData,
  initialViewMode = "ALL",
  onlySubjectMode = false,
  embedded = false,
  hideToolbar = false
}: StudentOrientationReportModalProps) {
  const printRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const effectiveMode = onlySubjectMode ? "PSYCHOLOGY_ONLY" : (initialViewMode || "ALL")
  const [reportViewMode, setReportViewMode] = useState<"ALL" | "PSYCHOLOGY_ONLY" | "PVDH_A4">(effectiveMode)
  const [orientationData, setOrientationData] = useState<any>(propOrientationData || null)
  const [studentInfo, setStudentInfo] = useState<any>(student)
  const [pvdhState, setPvdhState] = useState<any>(null)
  const [isPvdhFormOpen, setIsPvdhFormOpen] = useState(false)
  const [reportRoleMeta, setReportRoleMeta] = useState<{
    assignedOrientationTeacher?: any
    assignedOrientationTeachers?: any[]
    assignedSurveyTeachers?: any[]
    assignedPsychologyTeachers?: any[]
    campusDirector?: any
    signatureUserRole?: string | null
  }>({})

  const refreshPvdhState = React.useCallback(() => {
    const sId = student?.id || ""
    const sCode = student?.studentCode || ""
    if (!sId && !sCode) return
    const qs = new URLSearchParams()
    if (sId) qs.set("studentId", sId)
    if (sCode) qs.set("studentCode", sCode)
    fetch(`/api/pvdh/records?${qs.toString()}`, { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.success) {
          setPvdhState(d)
        }
      })
      .catch(() => {})
  }, [student?.id, student?.studentCode])

  useEffect(() => {
    if (onlySubjectMode) {
      setReportViewMode("PSYCHOLOGY_ONLY")
    } else if (initialViewMode) {
      setReportViewMode(initialViewMode)
    }
  }, [initialViewMode, onlySubjectMode, isOpen, student?.id])

  // Khởi tạo và fetch dữ liệu nhanh chóng, không làm đơ giao diện
  useEffect(() => {
    if (!isOpen || !student?.id) return
    setStudentInfo(student)

    const initialData = propOrientationData || student?.orientationRecord || student?.orientationData
    if (initialData) {
      setOrientationData(initialData)
      setLoading(false)
    } else {
      setLoading(true)
    }

    let isMounted = true
    refreshPvdhState()
    const timer = setTimeout(() => {
      if (isMounted) setLoading(false)
    }, 1200)

    fetch(`/api/admin/orientation/records?studentId=${student.id}`)
      .then(res => res.json())
      .then(data => {
        if (isMounted) {
          if (data.student) {
            setStudentInfo((prev: any) => ({ ...prev, ...data.student }))
          } else if (data.data?.student) {
            setStudentInfo((prev: any) => ({ ...prev, ...data.data.student }))
          }
          if (data.success && data.data) {
            setOrientationData(data.data)
          } else if (!orientationData && (student?.orientationRecord || initialData)) {
            setOrientationData(student.orientationRecord || initialData)
          }
          setReportRoleMeta({
            assignedOrientationTeacher: data.assignedOrientationTeacher || null,
            assignedOrientationTeachers: Array.isArray(data.assignedOrientationTeachers) ? data.assignedOrientationTeachers : [],
            assignedSurveyTeachers: Array.isArray(data.assignedSurveyTeachers) ? data.assignedSurveyTeachers : [],
            assignedPsychologyTeachers: Array.isArray(data.assignedPsychologyTeachers) ? data.assignedPsychologyTeachers : [],
            campusDirector: data.campusDirector || null,
            signatureUserRole: data.signatureUserRole || null,
          })
        }
      })
      .catch(err => {
        console.error("Lỗi tải bản ghi định hướng:", err)
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [isOpen, student?.id, propOrientationData])

  if (!isOpen) return null

  const sData = studentInfo || student

  // Xuất file PDF hoặc In A4 chuẩn đa trang (Multi-page) thông qua Isolated Print Frame
  const handlePrintOrExport = (isPdfDownload = false) => {
    try {
      if (isPdfDownload) setExportingPdf(true)
      const cleanName = (sData?.fullName || student?.fullName || "HocSinh")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]/g, "_")
      const studentCode = sData?.studentCode || student?.studentCode || "HS"
      const gradeStr = (sData?.grade || student?.grade) ? `Khoi_${sData?.grade || student?.grade}` : "DinhHuong"
      const isPsychologyOnly = reportViewMode === "PSYCHOLOGY_ONLY"
      const pdfTitle = isPsychologyOnly
        ? `Phieu_KhaoSat_TamLy_${gradeStr}_${studentCode}_${cleanName}`
        : `BaoCao_DinhHuong_${gradeStr}_${studentCode}_${cleanName}`

      const printElement = printRef.current
      if (!printElement) {
        if (isPdfDownload) setExportingPdf(false)
        window.print()
        return
      }

      const existingFrame = document.getElementById("skyline-print-iframe")
      if (existingFrame) existingFrame.remove()

      const iframe = document.createElement("iframe")
      iframe.id = "skyline-print-iframe"
      iframe.style.position = "fixed"
      iframe.style.left = "-10000px"
      iframe.style.top = "0"
      iframe.style.width = "1024px"
      iframe.style.height = "100vh"
      iframe.style.border = "0"
      iframe.style.opacity = "0"
      iframe.style.pointerEvents = "none"
      document.body.appendChild(iframe)

      const iframeDoc = iframe.contentWindow?.document || iframe.contentDocument
      if (!iframeDoc) {
        if (isPdfDownload) setExportingPdf(false)
        window.print()
        return
      }

      // Chỉ lấy các stylesheet của hệ thống, loại bỏ các thẻ style global print ẩn body > *
      const styles = Array.from(
        document.querySelectorAll("link[rel='stylesheet'], style:not([data-ignore-iframe-print='true'])")
      )
        .map(node => node.outerHTML)
        .join("\n")

      iframeDoc.open()
      iframeDoc.write(`
        <!DOCTYPE html>
        <html lang="vi">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=1024">
            <title>${pdfTitle}</title>
            ${styles}
            <style>
              @page {
                size: A4 portrait;
                margin: 8mm 8mm 8mm 8mm;
              }
              @page :left {
                margin: 8mm 8mm 8mm 8mm;
              }
              @page :right {
                margin: 8mm 8mm 8mm 8mm;
              }
              .print-page-break {
                page-break-after: always !important;
                break-after: page !important;
                clear: both !important;
                display: block !important;
                height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              .print-no-break {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
              *, *:before, *:after {
                box-sizing: border-box !important;
                -webkit-box-sizing: border-box !important;
              }
              html, body {
                width: 100% !important;
                height: auto !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                color: #0f172a !important;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                overflow: visible !important;
                display: block !important;
                visibility: visible !important;
              }
              body > * {
                display: block !important;
                visibility: visible !important;
              }
              #print-direct-container, .print-container {
                display: block !important;
                visibility: visible !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 auto !important;
                padding: 0 !important;
                background: #ffffff !important;
              }
              /* Section không được ngắt trang (tiêu đề, thẻ nhỏ, chữ ký) */
              .print-section {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
                margin-bottom: 10px !important;
              }
              /* Section cho phép phân trang mượt mà (bảng dài 10 câu hỏi) */
              .print-section-flow {
                break-inside: auto !important;
                page-break-inside: auto !important;
                margin-bottom: 10px !important;
              }
              table, table.print-table {
                display: table !important;
                border-collapse: collapse !important;
                width: 100% !important;
                max-width: 100% !important;
                table-layout: fixed !important;
                margin: 0 !important;
              }
              thead {
                display: table-header-group !important;
              }
              tbody {
                display: table-row-group !important;
              }
              tr {
                display: table-row !important;
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              th, th.print-th {
                display: table-cell !important;
                word-break: break-word !important;
                overflow-wrap: break-word !important;
                white-space: normal !important;
              }
              td, td.print-td {
                display: table-cell !important;
                word-break: break-word !important;
                overflow-wrap: break-word !important;
                white-space: normal !important;
              }
              .no-print {
                display: none !important;
              }
            </style>
          </head>
          <body>
            <div id="print-direct-container" class="print-container">
              ${printElement.innerHTML}
            </div>
          </body>
        </html>
      `)
      iframeDoc.close()

      let hasPrinted = false
      const triggerPrint = () => {
        if (hasPrinted) return
        hasPrinted = true
        try {
          const originalTitle = document.title
          document.title = pdfTitle
          iframe.contentWindow?.focus()
          iframe.contentWindow?.print()
          setTimeout(() => {
            document.title = originalTitle
            if (isPdfDownload) setExportingPdf(false)
          }, 800)
        } catch (e) {
          console.error("Lỗi gọi in iframe:", e)
          if (isPdfDownload) setExportingPdf(false)
          window.print()
        }
      }

      // Chờ các link stylesheet trong iframe tải xong (tối đa 700ms) rồi mới mở hộp thoại Print/Save PDF
      const linkElements = Array.from(iframeDoc.querySelectorAll("link[rel='stylesheet']")) as HTMLLinkElement[]
      if (linkElements.length === 0) {
        setTimeout(triggerPrint, 250)
      } else {
        let loadedCount = 0
        const checkDone = () => {
          loadedCount++
          if (loadedCount >= linkElements.length) {
            setTimeout(triggerPrint, 150)
          }
        }
        linkElements.forEach(link => {
          if (link.sheet) {
            checkDone()
          } else {
            link.addEventListener("load", checkDone, { once: true })
            link.addEventListener("error", checkDone, { once: true })
          }
        })
        setTimeout(triggerPrint, 700)
      }
    } catch (err: any) {
      console.error("Lỗi khi mở lệnh in:", err)
      if (isPdfDownload) setExportingPdf(false)
      window.print()
    }
  }

  // Lấy cấu hình nhóm khối chuẩn hóa (1 trong 12 khối)
  const gradeConfig = getOrientationGradeGroupConfig(student?.grade)

  // Parse phỏng vấn chi tiết (Phần A, Phần B, Phần C, Thẩm định)
  let interviewList: any[] = []
  let parentItemsList: any[] = []
  let summary9Items: any = null
  let interviewVersion: string = "2026.3"
  let proposedPlacementRecommendation: string = ""
  let verificationInfo: any = null

  if (orientationData?.interviewData) {
    try {
      const parsed = typeof orientationData.interviewData === "string"
        ? JSON.parse(orientationData.interviewData)
        : orientationData.interviewData
      if (Array.isArray(parsed)) {
        interviewList = parsed
      } else if (parsed && typeof parsed === "object") {
        interviewList = Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed.criteriaResults) ? parsed.criteriaResults : [])
        parentItemsList = Array.isArray(parsed.parentItems) ? parsed.parentItems : []
        summary9Items = parsed.summary9Items || null
        interviewVersion = parsed.version || "2026.3"
        proposedPlacementRecommendation = parsed.proposedPlacementRecommendation || ""
        verificationInfo = parsed.verification || null
      }
    } catch (e) {
      console.warn("Lỗi parse interviewData:", e)
    }
  }

  const pvdhRec = pvdhState?.record || null
  const pvdhVerFields: any[] = Array.isArray(pvdhState?.version?.fields) ? pvdhState.version.fields : []
  const pvdhStudentFields = pvdhVerFields.filter((f: any) => f.sectionCode === "II_STUDENT").sort((a: any, b: any) => a.sortOrder - b.sortOrder)
  const pvdhParentFields = pvdhVerFields.filter((f: any) => f.sectionCode === "IV_PARENT").sort((a: any, b: any) => a.sortOrder - b.sortOrder)

  // Hợp nhất danh sách nhóm phỏng vấn Học sinh bám sát cấu hình Mẫu định hướng HS và PHHS (PVDH-01..05)
  if (pvdhStudentFields.length > 0) {
    const rawList = [...interviewList]
    interviewList = pvdhStudentFields.map((f: any, idx: number) => {
      const recVal = pvdhRec?.studentResponses?.[f.fieldKey]
      const matched = rawList[idx] || {}
      const ans = recVal?.responseText?.trim() || matched.studentNotes || matched.answer || matched.a || matched.notes || ""
      return {
        questionId: f.fieldKey,
        criterionId: f.fieldKey,
        code: f.fieldKey,
        questionText: f.label,
        category: f.sectionCode,
        categoryLabel: `${f.itemNumber || idx + 1}. ${f.label}`,
        focus: f.promptQuestion || f.guideline || "",
        rating: matched.rating || "NORMAL",
        studentNotes: ans || (recVal?.notRecorded ? `Chưa ghi nhận${recVal?.notRecordedReason ? `: ${recVal.notRecordedReason}` : ""}` : ""),
        teacherComment: matched.teacherComment || "",
        notes: ans
      }
    })
  } else if (gradeConfig?.criteria && gradeConfig.criteria.length > 0) {
    const rawList = [...interviewList]
    interviewList = gradeConfig.criteria.map((c, idx) => {
      const matched = rawList.find((it: any) =>
        it?.criterionId === c.id ||
        it?.questionId === c.id ||
        String(it?.code) === String(c.code)
      ) || rawList[idx] || {}
      return {
        questionId: c.id,
        criterionId: c.id,
        code: c.code,
        questionText: matched.questionText || matched.name || c.name,
        category: c.category,
        categoryLabel: c.categoryLabel,
        focus: c.focus,
        rating: matched.rating || "NORMAL",
        studentNotes: matched.studentNotes || matched.answer || matched.a || matched.notes || "",
        teacherComment: matched.teacherComment || (matched.notes && matched.notes !== (matched.studentNotes || matched.answer) ? matched.notes : "") || "",
        notes: matched.notes || ""
      }
    })
  }

  // Hợp nhất danh sách 5 nhóm trao đổi Phụ huynh bám sát cấu hình Mẫu định hướng HS và PHHS (PVDH-01..05)
  if (pvdhParentFields.length > 0) {
    const rawPList = [...parentItemsList]
    parentItemsList = pvdhParentFields.map((f: any, idx: number) => {
      const recVal = pvdhRec?.parentResponses?.[f.fieldKey]
      const matched = rawPList[idx] || {}
      const ans = recVal?.responseText?.trim() || matched.answer || ""
      return {
        groupId: f.fieldKey,
        code: f.fieldKey,
        category: f.sectionCode,
        categoryLabel: `${f.itemNumber || idx + 1}. ${f.label}`,
        title: f.label,
        focus: f.promptQuestion || f.guideline || "",
        answer: ans || (recVal?.notRecorded ? `Chưa ghi nhận${recVal?.notRecordedReason ? `: ${recVal.notRecordedReason}` : ""}` : ""),
        teacherNote: matched.teacherNote || ""
      }
    })
  } else if (gradeConfig?.parentGroups && gradeConfig.parentGroups.length > 0) {
    const rawPList = [...parentItemsList]
    parentItemsList = gradeConfig.parentGroups.map((p, idx) => {
      const matched = rawPList.find((it: any) =>
        it?.groupId === p.id ||
        String(it?.code) === String(p.code)
      ) || rawPList[idx] || {}
      return {
        groupId: p.id,
        code: p.code,
        category: p.category,
        categoryLabel: p.categoryLabel,
        title: matched.title || p.title,
        focus: p.focus,
        answer: matched.answer || "",
        teacherNote: matched.teacherNote || ""
      }
    })
  }

  // Fallback mục tổng hợp từ PVDH Mục III & V hoặc dữ liệu cũ
  if (!summary9Items) {
    summary9Items = {
      strongPoints: pvdhRec?.obsStrengthsInterests || pvdhRec?.planStrengthsPriority || orientationData?.studentStrengths || orientationData?.strengths || "",
      interestsMotivation: pvdhRec?.obsCommunicationStyle || orientationData?.talents || "",
      adaptabilityAutonomy: pvdhRec?.obsParticipationLevel || (orientationData?.adaptationLevel === "CONFIDENT" ? "Thích nghi nhanh, tự tin và chủ động" : ""),
      difficultiesNeeds: pvdhRec?.obsSupportNeeds || orientationData?.studentNeedsSupport || orientationData?.growthAreas || "",
      studentExpectations: "",
      parentExpectations: orientationData?.parentExpectations || "",
      alignmentDifferences: "",
      initialRecommendations: pvdhRec?.planGoalsActionsText || pvdhRec?.planHandoverNotes || orientationData?.interviewerGeneralRemark || orientationData?.proposedPlacementRecommendation || "",
      verificationItems: ""
    }
  }

  if (!proposedPlacementRecommendation && orientationData?.proposedPlacementRecommendation) {
    proposedPlacementRecommendation = orientationData.proposedPlacementRecommendation
  }

  // Parse dữ liệu khảo sát & đánh giá tâm lý học đường (psychologyData) ở phạm vi toàn modal
  let parsedPsych: any = null
  const rawPsych = orientationData?.psychologyData || (studentInfo || student)?.orientationRecord?.psychologyData
  if (rawPsych) {
    try {
      parsedPsych = typeof rawPsych === "string" ? JSON.parse(rawPsych) : rawPsych
    } catch (e) {}
  }
  const hasRealPsychData = Boolean(parsedPsych)

  // Fallback: Nếu chưa có psychologyData trên StudentOrientationRecord nhưng học sinh đã có điểm môn Tâm lý (scoreVals >= 7)
  if (!parsedPsych) {
    const candidateStudent = studentInfo || student;
    const candidateScores = Array.isArray(candidateStudent?.scores) ? candidateStudent.scores : [];
    const tlyScoreObj = candidateScores.find((sc: any) => {
      const code = String(sc?.subject?.code || "").toLowerCase();
      const name = String(sc?.subject?.name || sc?.subjectName || "").toLowerCase().normalize("NFC");
      return code.includes("tly") || name.includes("tâm lý");
    }) || null;

    const sVals = candidateStudent?.scoreVals || [];
    const cVals = candidateStudent?.commentVals || [];
    if (sVals.length >= 7 || tlyScoreObj?.scores) {
      let rawScoresJson = sVals;
      if (rawScoresJson.length === 0 && tlyScoreObj?.scores) {
        try {
          rawScoresJson = typeof tlyScoreObj.scores === "string" ? JSON.parse(tlyScoreObj.scores) : tlyScoreObj.scores;
        } catch (e) {}
      }
      let rawCommentsJson = cVals;
      if (rawCommentsJson.length === 0 && tlyScoreObj?.comments) {
        try {
          rawCommentsJson = typeof tlyScoreObj.comments === "string" ? JSON.parse(tlyScoreObj.comments) : tlyScoreObj.comments;
        } catch (e) {}
      }
      if (rawScoresJson && rawScoresJson.length >= 7) {
        const secScores = rawScoresJson.slice(0, 6).map((v: any) => Number(v) || 0);
        const totScore = Number(rawScoresJson[6]) || secScores.reduce((a: number, b: number) => a + b, 0);
        const qScores = rawScoresJson.slice(7, 27).map((v: any) => Number(v) || 0);
        const concl = rawCommentsJson?.[0] || tlyScoreObj?.comment || "Tất cả tiêu chí đều đạt. Các chỉ số tâm lý phát triển bình thường.";
        const recom = rawCommentsJson?.[1] || "";
        const qNotes = rawCommentsJson?.slice(2, 22) || [];
        const tlyTeacher = tlyScoreObj?.teacherName || orientationData?.psychologyTeacherName || "";

        parsedPsych = {
          sectionScores: secScores,
          totalScore: totScore,
          scores: qScores,
          conclusion: concl,
          recommendation: recom,
          notes: qNotes,
          evaluation: {
            level: totScore <= 15 ? "Bình thường" : totScore <= 31 ? "Dấu hiệu nhẹ" : totScore <= 47 ? "Dấu hiệu vừa" : totScore <= 63 ? "Nguy cơ cao" : "Nguy cơ rất cao",
            suggestion: totScore <= 15 ? "Ổn định, thích nghi tốt" : "Hỗ trợ học đường"
          },
          digitalSignature: {
            isSigned: Boolean(tlyTeacher),
            signedBy: tlyTeacher,
            signedAt: tlyScoreObj?.updatedAt || undefined,
            signedAtFormatted: tlyScoreObj?.updatedAt ? new Date(tlyScoreObj.updatedAt).toLocaleString("vi-VN") : undefined
          }
        };
      }
    }
  }

  const hasPsych = Boolean(
    parsedPsych ||
    (orientationData?.psychologyReferralStatus && orientationData.psychologyReferralStatus !== "NONE") ||
    orientationData?.psychologyTeacherName
  )

  const secLabels = [
    { label: "Mục I: Cảm xúc", max: 16 },
    { label: "Mục II: Hành vi", max: 12 },
    { label: "Mục III: Giao tiếp", max: 12 },
    { label: "Mục IV: Chú ý & Học tập", max: 16 },
    { label: "Mục V: Tư duy", max: 12 },
    { label: "Mục VI: Động lực", max: 12 }
  ]

  const rawGradeClean = String(sData?.grade || student?.grade || "").toLowerCase().replace("khối", "").replace("khoi", "").trim()
  const currentGradeKey = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"].includes(rawGradeClean) ? rawGradeClean : "default"
  const psychQuestionsSections = questionsData[currentGradeKey] || defaultQuestions

  // Parse điểm và nhận xét chuyên môn của tất cả các môn khảo sát thực tế tại Sky-Line
  const parseScores = () => {
    const res: Array<{ subject: string; teacherName: string; score: string | number; remark: string }> = []
    const studentScoresList = (studentInfo || student)?.scores || student?.scores || orientationData?.student?.scores || []
    const rawGrade = (studentInfo || student)?.grade
    const gradeMatch = rawGrade ? String(rawGrade).match(/\d+/) : null
    const numGrade = gradeMatch ? parseInt(gradeMatch[0], 10) : null

    if (studentScoresList && Array.isArray(studentScoresList)) {
      studentScoresList.forEach((sc: any) => {
        const subName = sc.subject?.name || sc.subjectName || "Môn khảo sát"
        const subCode = String(sc.subject?.code || "").toLowerCase()
        const sNameLower = subName.toLowerCase().normalize("NFC")
        const isTciSub = subCode.includes("tci") || subCode.includes("cpt") || sNameLower.includes("bộ chuẩn phát triển") || sNameLower.includes("chuẩn phát triển")
        const teacherName = sc.teacherName || sc.user?.fullName || "Giáo viên chấm"

        let tciMetaObj: any = null
        if (isTciSub && sc.comments) {
          try {
            const parsedC = typeof sc.comments === "string" ? JSON.parse(sc.comments) : sc.comments
            const cArr = Array.isArray(parsedC) ? parsedC : [parsedC]
            for (const item of cArr) {
              if (typeof item === "string" && item.includes('"_tciMeta"')) {
                try {
                  const m = JSON.parse(item)
                  if (m?._tciMeta) tciMetaObj = m._tciMeta
                } catch {}
              }
            }
          } catch {}
        }

        let scoreVal: any = sc.finalScore ?? sc.score ?? sc.scoreComposite ?? "—"
        let vArrForTci: any[] = []
        if (sc.scores) {
          try {
            const parsed = typeof sc.scores === "string" ? JSON.parse(sc.scores) : sc.scores
            const vArr = Array.isArray(parsed) ? parsed : [parsed]
            vArrForTci = vArr
            if (subCode.includes("tly") || sNameLower.includes("tâm lý")) {
              const scNum = parseFloat(vArr[6] ?? vArr[20] ?? vArr[0] ?? "0")
              let lvl = "Bình thường"
              if (scNum > 15 && scNum <= 31) lvl = "Dấu hiệu nhẹ"
              else if (scNum > 31 && scNum <= 47) lvl = "Dấu hiệu vừa"
              else if (scNum > 47 && scNum <= 63) lvl = "Nguy cơ cao"
              else if (scNum > 63) lvl = "Nguy cơ rất cao"
              scoreVal = `${lvl} (${scNum}đ)`
            } else if (isTciSub) {
              const passedFromArr = vArr.filter((x: any) => ["3", "Đạt", "DAT"].includes(String(x ?? "").trim())).length
              const failedFromArr = vArr.filter((x: any) => ["2", "Không đạt", "KHONG_DAT"].includes(String(x ?? "").trim())).length
              const skippedFromArr = vArr.filter((x: any) => ["1", "Không làm", "KHONG_LAM"].includes(String(x ?? "").trim())).length
              const passedCount = tciMetaObj?.countDat !== undefined ? Number(tciMetaObj.countDat) : passedFromArr
              const failedCount = tciMetaObj?.countKhongDat !== undefined ? Number(tciMetaObj.countKhongDat) : failedFromArr
              const skippedCount = tciMetaObj?.countKhongLam !== undefined ? Number(tciMetaObj.countKhongLam) : skippedFromArr
              const totalLen = vArr.length > 0 ? vArr.length : 16
              scoreVal = `${passedCount}/${totalLen} Đạt`
              if (failedCount > 0 || skippedCount > 0) {
                const extras: string[] = []
                if (failedCount > 0) extras.push(`${failedCount} KĐ`)
                if (skippedCount > 0) extras.push(`${skippedCount} KL`)
                scoreVal += ` (${extras.join(", ")})`
              }
            } else if (subCode.includes("nltd") || sNameLower.includes("năng lực tư duy")) {
              const pctVal = vArr.length >= 5 ? vArr[4] : vArr[0]
              scoreVal = (pctVal !== undefined && pctVal !== null && String(pctVal).trim() !== "") ? `${pctVal}%` : "—"
            } else {
              const firstVal = vArr.find((x: any) => x !== undefined && x !== null && String(x).trim() !== "")
              if (firstVal !== undefined) {
                scoreVal = String(firstVal)
                if (sNameLower.includes("tiếng anh") || subCode.includes("eng") || subCode.includes("esl")) {
                  const numScore = parseFloat(scoreVal)
                  if (sNameLower.includes("vấn đáp") || sNameLower.includes("nói") || subCode.includes("oral") || subCode.includes("vd")) {
                    const maxOral = (!isNaN(numScore) && numScore > 10) ? (numScore <= 30 ? 30 : 100) : 10
                    if (!scoreVal.includes("/")) scoreVal = `${scoreVal}/${maxOral}`
                  } else if (sNameLower.includes("viết") || subCode.includes("written") || subCode.includes("vt")) {
                    const maxWrit = (!isNaN(numScore) && numScore > 10) ? (numScore <= 70 ? 70 : 100) : 10
                    if (!scoreVal.includes("/")) scoreVal = `${scoreVal}/${maxWrit}`
                  }
                }
              }
            }
          } catch {
            scoreVal = sc.scores || "—"
          }
        }

        let remarkVal = sc.remarks || sc.note || ""
        if (!remarkVal && sc.comments) {
          try {
            const cArr = typeof sc.comments === "string" ? JSON.parse(sc.comments) : sc.comments
            if (Array.isArray(cArr)) {
              const humanComments = cArr.filter(
                (c: any) => c && typeof c === "string" && c.trim() !== "" && !c.includes('"_tciMeta"')
              )
              remarkVal = humanComments.join(" | ")
            } else if (typeof cArr === "string" && !cArr.includes('"_tciMeta"')) {
              remarkVal = cArr
            }
          } catch {
            const rawStr = String(sc.comments || "")
            if (!rawStr.includes('"_tciMeta"')) remarkVal = rawStr
          }
        }

        if (!remarkVal && isTciSub) {
          const pCount = tciMetaObj?.countDat ?? vArrForTci.filter((x: any) => ["3", "Đạt", "DAT"].includes(String(x ?? "").trim())).length
          const fCount = tciMetaObj?.countKhongDat ?? vArrForTci.filter((x: any) => ["2", "Không đạt", "KHONG_DAT"].includes(String(x ?? "").trim())).length
          const sCount = tciMetaObj?.countKhongLam ?? vArrForTci.filter((x: any) => ["1", "Không làm", "KHONG_LAM"].includes(String(x ?? "").trim())).length
          const uCount = Math.max(0, 16 - (pCount + fCount + sCount))
          const signedDateStr = tciMetaObj?.signedAt ? new Date(tciMetaObj.signedAt).toLocaleDateString("vi-VN") : ""
          const sigLabel =
            tciMetaObj?.signatureStatus === "SIGNED"
              ? `Đã ký xác nhận (${tciMetaObj.signerName || teacherName}${signedDateStr ? ` - ${signedDateStr}` : ""})`
              : tciMetaObj?.signatureStatus === "PENDING_RESIGN"
                ? "Chờ ký lại (sau mở khóa)"
                : "Bản nháp (Chưa ký)"
          remarkVal = `Đạt: ${pCount}/16 • Không đạt: ${fCount}/16 • Không làm: ${sCount}/16${uCount > 0 ? ` • Chưa ĐG: ${uCount}/16` : ""} — ${sigLabel}`
        }

        res.push({
          subject: subName,
          teacherName,
          score: scoreVal,
          remark: remarkVal || "—"
        })
      })
    }

    const checkAndAdd = (name: string, val: any) => {
      if (val !== undefined && val !== null && val !== "") {
        const exists = res.some(r => r.subject.toLowerCase().includes(name.toLowerCase()))
        if (!exists) {
          res.push({
            subject: name,
            teacherName: "Hội đồng Khảo sát",
            score: val,
            remark: "Điểm nhập trực tiếp"
          })
        }
      }
    }

    checkAndAdd("Tiếng Anh (Viết)", orientationData?.writtenEnglishScore ?? student?.writtenEnglishScore)
    checkAndAdd("Tiếng Anh (Vấn đáp)", orientationData?.oralEnglishScore ?? student?.oralEnglishScore)
    checkAndAdd("Toán", orientationData?.mathScore ?? student?.mathScore)
    checkAndAdd("Ngữ văn", orientationData?.literatureScore ?? student?.literatureScore)

    return res
  }

  const subjectScores = parseScores()

  const ratingLabel = (rating: string) => {
    switch (rating) {
      case "CONFIDENT":
        return { label: "Thể hiện rõ", cls: "text-teal-900 bg-teal-50 border-teal-300 font-bold" }
      case "NORMAL":
        return { label: "Đang hình thành", cls: "text-blue-900 bg-blue-50 border-blue-300 font-semibold" }
      case "NEED_SUPPORT":
        return { label: "Cần tìm hiểu thêm", cls: "text-amber-900 bg-amber-50 border-amber-300 font-bold" }
      case "SPECIAL_ATTENTION":
        return { label: "Chưa đủ thông tin", cls: "text-teal-900 bg-teal-50 border-teal-300 font-bold" }
      default:
        return { label: "Đang hình thành", cls: "text-slate-800 bg-slate-50 border-slate-200 font-semibold" }
    }
  }

  const currentDateStr = new Date().toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  })

  // Parse dữ liệu quyết định và chỉ đạo của Hội đồng Tuyển sinh / GĐCS (loại bỏ chuỗi lịch sử thô)
  const gdcsData = React.useMemo(() => {
    const raw = sData?.directorNote || orientationData?.admissionConsultantNote
    if (!raw) return null
    let cleaned = String(raw)
    if (cleaned.includes("--- LỊCH SỬ XÉT DUYỆT")) {
      cleaned = cleaned.split("--- LỊCH SỬ XÉT DUYỆT")[0].trim()
    }
    if (cleaned.includes("[HISTORY]")) {
      cleaned = cleaned.split("[HISTORY]")[0].trim()
    }
    if (cleaned.startsWith("{")) {
      try {
        return JSON.parse(cleaned)
      } catch {
        return { gdcsGeneralNote: cleaned }
      }
    }
    return { gdcsGeneralNote: cleaned }
  }, [orientationData?.admissionConsultantNote, sData?.directorNote])

  const isCuidLike = (val?: string | null) =>
    Boolean(val && /^(cm|cl)[a-z0-9]{15,}$/i.test(String(val).trim()))

  const resolveCampusDisplay = () => {
    const cCode = sData?.batch?.campus?.campusCode
    const cName = sData?.batch?.campus?.campusName
    if (cCode && !isCuidLike(cCode)) return cCode
    if (cName && !isCuidLike(cName)) return cName
    const adm = sData?.admissionCampus
    if (adm && !isCuidLike(adm)) return adm
    const reg = sData?.registeredCampus
    if (reg && !isCuidLike(reg)) return reg
    const bName = String(sData?.batch?.name || "")
    const m = bName.match(/\b(CS\d+)\b/i)
    if (m) return m[1].toUpperCase()
    return "Sky-Line"
  }

  let parsedKqHocTap: any = null
  const rawKq = sData?.kqHocTap
  if (typeof rawKq === "string" && rawKq.trim().startsWith("{")) {
    try {
      parsedKqHocTap = JSON.parse(rawKq)
    } catch (e) {}
  } else if (rawKq && typeof rawKq === "object") {
    parsedKqHocTap = rawKq
  }

  // Chỉ trích xuất điểm từ Kết quả học bạ (kqHocTap), tuyệt đối KHÔNG lấy từ điểm khảo sát đầu vào (sData.scores / mathScore / writtenEnglishScore)
  const matchTranscriptSubject = (rawName: string, keywords: string[]) => {
    const norm = String(rawName || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
    if (!norm) return false
    return keywords.some(kw => {
      if (kw === "van") {
        // Tránh khớp nhầm với "vấn đáp" (van dap)
        return /(^|\s|\/|-)van($|\s|\/|-)/.test(norm) && !norm.includes("van dap")
      }
      return norm.includes(kw)
    })
  }

  const findTranscriptSubjectScore = (keywords: string[]) => {
    if (parsedKqHocTap?.scores && typeof parsedKqHocTap.scores === "object") {
      for (const [k, v] of Object.entries(parsedKqHocTap.scores)) {
        if (matchTranscriptSubject(k, keywords) && v !== null && v !== undefined && String(v).trim() !== "") {
          return String(v).trim()
        }
      }
    }
    const subjectArrays = [
      parsedKqHocTap?.moet?.subjects,
      parsedKqHocTap?.bilingual?.moetSubjects,
      parsedKqHocTap?.bilingual?.internationalSubjects,
      parsedKqHocTap?.foreign?.subjects,
      parsedKqHocTap?.homeschool?.subjects
    ]
    for (const arr of subjectArrays) {
      if (Array.isArray(arr)) {
        for (const sub of arr) {
          const sName = String(sub?.name || sub?.id || "")
          if (matchTranscriptSubject(sName, keywords) && sub?.score !== null && sub?.score !== undefined && String(sub.score).trim() !== "") {
            return String(sub.score).trim()
          }
        }
      }
    }
    return ""
  }

  const cleanTranscriptRating = (val?: string | null) => {
    if (!val || typeof val !== "string") return ""
    let text = val.trim()
    if (!text || text.startsWith("{")) return ""
    if (text.includes("Trường cũ") || text.includes("Đối tượng:")) {
      const cleanLines = text
        .split(/[\r\n]+/)
        .map(l => l.trim())
        .filter(l => l && !l.includes("Trường cũ") && !l.includes("Đối tượng:"))
      text = cleanLines[0] || ""
    }
    return text.trim()
  }

  const campusName = resolveCampusDisplay()
  const resolvedSigners = resolveReportSigners({
    student: sData,
    orientationData,
    parsedPsych,
    hasRealPsychData,
    pvdhRecord: pvdhRec,
    verificationInfo,
    campusName,
    campusDirector: reportRoleMeta.campusDirector,
    signatureUserRole: reportRoleMeta.signatureUserRole,
    assignedOrientationTeacher: reportRoleMeta.assignedOrientationTeacher,
    assignedOrientationTeachers: reportRoleMeta.assignedOrientationTeachers,
    assignedSurveyTeachers: reportRoleMeta.assignedSurveyTeachers,
    assignedPsychologyTeachers: reportRoleMeta.assignedPsychologyTeachers,
  })
  const displayHocTap =
    cleanTranscriptRating(parsedKqHocTap?.overallRating) ||
    cleanTranscriptRating(parsedKqHocTap?.moet?.overallRating) ||
    cleanTranscriptRating(parsedKqHocTap?.bilingual?.moetRating) ||
    cleanTranscriptRating(parsedKqHocTap?.bilingual?.internationalRating) ||
    cleanTranscriptRating(parsedKqHocTap?.foreign?.gpaOrHonors) ||
    cleanTranscriptRating(parsedKqHocTap?.homeschool?.overallEvaluation) ||
    cleanTranscriptRating(parsedKqHocTap?.hocTap) ||
    cleanTranscriptRating(parsedKqHocTap?.academicRating) ||
    cleanTranscriptRating(parsedKqHocTap?.nangLuc) ||
    cleanTranscriptRating(typeof rawKq === "string" ? rawKq : "") ||
    cleanTranscriptRating(sData?.academicRating) ||
    cleanTranscriptRating(sData?.kqgdTieuHoc) ||
    "—"

  const displayRenLuyen =
    cleanTranscriptRating(parsedKqHocTap?.moet?.conductRating) ||
    cleanTranscriptRating(parsedKqHocTap?.renLuyen) ||
    cleanTranscriptRating(parsedKqHocTap?.phamChat) ||
    cleanTranscriptRating(typeof sData?.kqRenLuyen === "string" ? sData.kqRenLuyen : "") ||
    cleanTranscriptRating(sData?.conductRating) ||
    "—"

  const displayMath =
    findTranscriptSubjectScore(["toan", "math"]) ||
    "—"

  const displayLiterature =
    findTranscriptSubjectScore(["ngu van", "tieng viet", "van", "vietnamese", "literature"]) ||
    "—"

  const displayEnglish =
    findTranscriptSubjectScore(["tieng anh", "ngoai ngu", "english", "esl"]) ||
    "—"

  const gradeNumForHeader = parseInt(String(sData?.grade || "1").replace(/\D/g, ""), 10) || 1
  const vnSubjectHeaderLabel = gradeNumForHeader <= 5 ? "11. Tiếng Việt (HB)" : "11. Ngữ văn (HB)"

  return (
    <div
      id={embedded ? "orientation-report-embedded-wrapper" : "orientation-report-modal-backdrop"}
      className={
        embedded
          ? "w-full print:p-0 print:bg-white"
          : "no-print-backdrop fixed inset-0 z-[260] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:z-auto"
      }
    >
      
      {/* GLOBAL PRINT STYLES FOR DIRECT WINDOW.PRINT() OR CTRL+P (ONLY IN MODAL MODE) */}
      {!embedded && (
        <style data-ignore-iframe-print="true" dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm 8mm 8mm 8mm;
          }
          html, body {
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #orientation-report-printable,
          #orientation-report-printable * {
            visibility: visible !important;
          }
          #orientation-report-modal-backdrop {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            overflow: visible !important;
          }
          #orientation-report-main-container {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            max-height: none !important;
            height: auto !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #orientation-report-printable {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          .no-print, .no-print * {
            display: none !important;
          }
          table, table.print-table {
            display: table !important;
            border-collapse: collapse !important;
            width: 100% !important;
            max-width: 100% !important;
            table-layout: fixed !important;
            margin: 0 !important;
          }
          thead {
            display: table-header-group !important;
          }
          tbody {
            display: table-row-group !important;
          }
          tr {
            display: table-row !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          th, th.print-th {
            display: table-cell !important;
            word-break: break-word !important;
            overflow-wrap: break-word !important;
            white-space: normal !important;
          }
          td, td.print-td {
            display: table-cell !important;
            word-break: break-word !important;
            overflow-wrap: break-word !important;
            white-space: normal !important;
          }
          .print-section {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            margin-bottom: 8px !important;
          }
          .print-section-flow {
            break-inside: auto !important;
            page-break-inside: auto !important;
            margin-bottom: 8px !important;
          }
        }
      `}} />
      )}

      {/* SCREEN CONTAINER (A4 Wrapper) */}
      <div
        id="orientation-report-main-container"
        className={
          embedded
            ? "relative bg-white w-full rounded-2xl shadow-2xs border border-slate-200 flex flex-col print:border-none print:shadow-none print:rounded-none overflow-hidden"
            : "relative bg-white w-full max-w-[900px] rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[95vh] print:max-h-none print:h-auto print:border-none print:shadow-none print:rounded-none overflow-hidden"
        }
      >
        
        {/* TOP BAR (HIDDEN IN PRINT) */}
        {!hideToolbar && (
        <div className="no-print px-5 py-3.5 bg-gradient-to-r from-[#083d39] via-[#0b524d] to-[#0f6b64] text-white flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-teal-800 flex-shrink-0">
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              {reportViewMode === "PSYCHOLOGY_ONLY" ? <Brain className="w-4 h-4 text-emerald-200" /> : <Printer className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {reportViewMode === "PSYCHOLOGY_ONLY"
                  ? "Phiếu Kết Quả Khảo Sát & Đánh Giá Tâm Lý (A4)"
                  : "Báo Cáo Phỏng Vấn Định Hướng Học Sinh & Trao Đổi PHHS (A4)"}
              </h3>
              <p className="text-[11px] text-teal-200 font-medium">
                {reportViewMode === "PSYCHOLOGY_ONLY"
                  ? "Khổ giấy A4 chuẩn • Kèm Chứng nhận Chữ ký điện tử SQMS Giáo viên • Lưu trữ hồ sơ tuyển sinh"
                  : "Khổ giấy A4 chuẩn • Bảng tự động co giãn vừa trang in • Không bị tràn lề"}
              </p>
            </div>
          </div>

          {/* VIEW MODE TOGGLE (CHỈ HIỂN THỊ KHI KHÔNG Ở CHẾ ĐỘ CHUYÊN BIỆT onlySubjectMode) */}
          {hasPsych && !onlySubjectMode && (
            <div className="flex items-center p-1 bg-black/25 rounded-xl border border-teal-600/70 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportViewMode("ALL")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  reportViewMode === "ALL"
                    ? "bg-white text-[#003B3A] shadow-sm font-black"
                    : "text-teal-200 hover:text-white"
                }`}
              >
                📄 Toàn diện A4
              </button>
              <button
                type="button"
                onClick={() => setReportViewMode("PSYCHOLOGY_ONLY")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  reportViewMode === "PSYCHOLOGY_ONLY"
                    ? "bg-[#00A19A] text-white shadow-sm font-black"
                    : "text-teal-200 hover:text-white"
                }`}
              >
                <Brain size={13} />
                <span>🧠 Chỉ Phiếu Tâm Lý &amp; Ký Tên</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {/* Phím tắt: nếu đang ở chế độ Toàn diện nhưng muốn chỉ lưu PDF phiếu tâm lý */}
            {hasPsych && !onlySubjectMode && reportViewMode === "ALL" && (
              <button
                type="button"
                onClick={() => {
                  setReportViewMode("PSYCHOLOGY_ONLY");
                  setTimeout(() => handlePrintOrExport(true), 250);
                }}
                disabled={exportingPdf || loading}
                className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md cursor-pointer transition-all active:scale-[0.98]"
                title="Chỉ lưu PDF kết quả khảo sát tâm lý và ký tên"
              >
                <Brain size={13} />
                <span>Lưu PDF Tâm Lý</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handlePrintOrExport(true)}
              disabled={exportingPdf || loading}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white rounded-xl text-xs font-black shadow-md cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {exportingPdf ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang chuẩn bị PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Xuất File PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handlePrintOrExport(false)}
              disabled={loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-800/80 hover:bg-teal-700 text-teal-100 rounded-xl text-xs font-bold border border-teal-600 cursor-pointer transition-all active:scale-[0.98]"
            >
              <Printer className="w-4 h-4" />
              <span>In (A4)</span>
            </button>
            {!embedded && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-teal-200 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
        )}

        {/* THANH ĐIỀU PHỐI PHIẾU PHỎNG VẤN ĐỊNH HƯỚNG HS & TRAO ĐỔI VỚI PHỤ HUYNH (BM.KTĐBCL.31..42) */}
        {!onlySubjectMode && (() => {
          const barGradeNum = normalizeK12GradeNumber(sData?.grade || student?.grade) || "1"
          const barBmCode =
            pvdhState?.record?.templateCode ||
            pvdhState?.version?.templateCode ||
            pvdhState?.resolvedTemplate?.templateCode ||
            getDefaultPvdhCodeForGrade(sData?.grade || student?.grade) ||
            "BM.KTĐBCL.31"
          const barBmSum =
            pvdhState?.record?.teacherSummary ||
            parseTeacherSummary(pvdhState?.record?.teacherSummaryJson)
          const barSheetOpt = BM_SHEET_STATUS_OPTIONS.find(o => o.code === barBmSum.sheetStatus)
          return (
            <div className="px-4 sm:px-6 py-2.5 bg-[#F0FDFA] border-b border-teal-200/80 flex flex-wrap items-center justify-between gap-2 print:hidden tabular-nums">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <HeartHandshake className="w-4 h-4 text-[#00736E]" />
                <span className="font-bold text-[#003B3A]">
                  Phiếu phỏng vấn định hướng HS &amp; trao đổi với phụ huynh:
                </span>
                <span className="px-2 py-0.5 rounded bg-[#003B3A] text-[#5EEAD4] text-[11px] font-bold">
                  {barBmCode} • Dành cho khối {barGradeNum}
                </span>
                {pvdhState?.record ? (
                  <span className="px-2 py-0.5 rounded bg-white border border-teal-200 text-[#00736E] text-[11px] font-semibold">
                    {pvdhState.record.workflowStatus === "VERIFIED_LOCKED" || pvdhState.record.isLocked
                      ? "Đã xác nhận & khóa"
                      : barSheetOpt?.label ||
                        (pvdhState.record.workflowStatus === "RETURNED"
                          ? "Trả lại bổ sung"
                          : pvdhState.record.workflowStatus === "COMPLETED" || pvdhState.record.workflowStatus === "SUBMITTED"
                            ? "Hoàn thành"
                            : "Bản nháp")}
                  </span>
                ) : (
                  <span className="text-slate-600 text-[11px]">
                    Chưa nhập dữ liệu phiếu {barBmCode}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setReportViewMode(prev => (prev === "PVDH_A4" ? "ALL" : "PVDH_A4"))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    reportViewMode === "PVDH_A4"
                      ? "bg-[#003B3A] text-white border-[#003B3A]"
                      : "bg-white text-[#003B3A] border-[#E2E8F0] hover:border-[#00A19A]"
                  }`}
                >
                  {reportViewMode === "PVDH_A4" ? "Quay lại báo cáo tổng hợp" : `Xem phiếu A4 (${barBmCode})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const stId = pvdhState?.record?.studentId || student?.id || ""
                    const pId = pvdhState?.record?.periodId || student?.periodId || ""
                    window.open(
                      `/api/pvdh/pdf?studentId=${encodeURIComponent(stId)}&periodId=${encodeURIComponent(pId)}&format=pdf&disposition=attachment`,
                      "_blank"
                    )
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#00736E] border border-teal-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải PDF ({barBmCode})</span>
                </button>
                {(pvdhState?.student?.id || student?.id) && (
                  <button
                    type="button"
                    onClick={() => setIsPvdhFormOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{pvdhState?.record ? `Mở phiếu ${barBmCode}` : `Nhập phiếu ${barBmCode}`}</span>
                  </button>
                )}
              </div>
            </div>
          )
        })()}

        {/* PRINTABLE REPORT CONTENT (MULTI-PAGE A4 CANVAS) */}
        <div
          id="orientation-report-printable"
          ref={printRef}
          className={
            embedded
              ? "p-4 sm:p-6 text-slate-900 font-sans leading-relaxed print:overflow-visible print:p-0 print:m-0"
              : "flex-1 overflow-y-auto p-6 sm:p-8 text-slate-900 font-sans leading-relaxed print:overflow-visible print:p-0 print:m-0"
          }
        >
          {loading ? (
            <div className="py-24 text-center space-y-3">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-teal-700" />
              <p className="text-xs font-bold text-slate-500">Đang tổng hợp báo cáo nhận diện...</p>
            </div>
          ) : reportViewMode === "PVDH_A4" && pvdhState?.record ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <iframe
                title="Xem trước phiếu phỏng vấn định hướng A4"
                src={`/api/pvdh/pdf?recordId=${encodeURIComponent(pvdhState.record.id)}&format=html`}
                className="w-full h-[760px] border-0 bg-white"
              />
            </div>
          ) : reportViewMode === "PSYCHOLOGY_ONLY" ? (
            <div className="space-y-2 text-slate-900 font-sans" style={{ width: "100%", maxWidth: "100%" }}>
              
              {/* ===== TRANG 1 (PAGE 1): HEADER + THÔNG TIN + TỔNG HỢP 6 MỤC + 10 CÂU ĐẦU ===== */}
              <div className="print-section" style={{ width: "100%" }}>
                {/* 1.1 HEADER TRANG 1 */}
                <table className="print-table" style={{ width: "100%", borderCollapse: "collapse", borderBottom: "2px solid #003B3A", paddingBottom: "4px", marginBottom: "8px" }}>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                    <tr>
                      <td className="print-td" style={{ width: "60%", verticalAlign: "top", textAlign: "left" }}>
                        <div style={{ fontSize: "11px", fontWeight: "900", color: "#003B3A", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                          HỆ THỐNG GIÁO DỤC SKY-LINE
                        </div>
                        <div style={{ fontSize: "10.5px", fontWeight: "bold", color: "#1e293b", marginTop: "1px" }}>
                          Cơ sở: {campusName} &bull; Ban Khảo Thí &amp; ĐBCL
                        </div>
                        <div style={{ fontSize: "9.5px", color: "#00736E", fontWeight: "600" }}>
                          Bộ phận Khảo sát &amp; Tư vấn Tâm lý Học đường
                        </div>
                      </td>
                      <td className="print-td" style={{ width: "40%", verticalAlign: "top", textAlign: "right" }}>
                        <div style={{ fontSize: "10.5px", fontFamily: "monospace", fontWeight: "bold", color: "#003B3A" }}>
                          Mã hồ sơ: {sData?.studentCode || student?.studentCode || "HS-KSDV"}
                        </div>
                        <div style={{ fontSize: "9.5px", color: "#64748b" }}>
                          Khảo sát tuyển sinh năm học 2026 - 2027
                        </div>
                        <div style={{ fontSize: "9.5px", color: "#64748b" }}>
                          Thời gian lập: {resolvedSigners.psychology.signedAtFormatted || currentDateStr}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 1.2 TIÊU ĐỀ BÁO CÁO */}
                <div style={{ textAlign: "center", marginBottom: "8px" }}>
                  <h1 style={{ fontSize: "14.5px", fontWeight: "900", color: "#003B3A", textTransform: "uppercase", margin: 0, letterSpacing: "0.5px" }}>
                    PHIẾU KẾT QUẢ KHẢO SÁT &amp; ĐÁNH GIÁ TÂM LÝ HỌC ĐƯỜNG
                  </h1>
                  <div style={{ fontSize: "10.5px", fontWeight: "bold", color: "#00736E", marginTop: "1px" }}>
                    Áp dụng cho học sinh {gradeConfig.label || `Khối ${rawGradeClean}`} &bull; Khảo sát tâm lý đầu vào chuyên sâu
                  </div>
                  <div style={{ fontSize: "9px", fontStyle: "italic", color: "#64748b" }}>
                    (Biểu mẫu chuyên môn lưu trữ hồ sơ tâm lý và chứng nhận kết quả xét tuyển Hệ thống Sky-Line)
                  </div>
                </div>

                {/* 1.3 MỤC 1: THÔNG TIN HỌC SINH (BẢNG TABLE 4 CỘT) */}
                <div style={{ marginBottom: "8px" }}>
                  <div style={{ fontSize: "10px", fontWeight: "900", textTransform: "uppercase", color: "#003B3A", marginBottom: "3px" }}>
                    1. THÔNG TIN HỌC SINH ĐƯỢC KHẢO SÁT
                  </div>
                  <table className="print-table" style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #cbd5e1", fontSize: "9.5px", backgroundColor: "#f8fafc" }}>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr>
                        <td className="print-td" style={{ width: "25%", padding: "4px 6px", border: "1px solid #cbd5e1" }}>
                          <span style={{ fontSize: "8.5px", color: "#64748b", textTransform: "uppercase", display: "block", fontWeight: "bold" }}>Họ và tên:</span>
                          <strong style={{ color: "#003B3A", fontSize: "10.5px" }}>{sData?.fullName || student?.fullName}</strong>
                        </td>
                        <td className="print-td" style={{ width: "25%", padding: "4px 6px", border: "1px solid #cbd5e1" }}>
                          <span style={{ fontSize: "8.5px", color: "#64748b", textTransform: "uppercase", display: "block", fontWeight: "bold" }}>Mã học sinh:</span>
                          <span style={{ fontFamily: "monospace", fontWeight: "bold", color: "#1e293b" }}>{sData?.studentCode || student?.studentCode}</span>
                        </td>
                        <td className="print-td" style={{ width: "25%", padding: "4px 6px", border: "1px solid #cbd5e1" }}>
                          <span style={{ fontSize: "8.5px", color: "#64748b", textTransform: "uppercase", display: "block", fontWeight: "bold" }}>Ngày sinh / Giới tính:</span>
                          <span style={{ color: "#1e293b", fontWeight: "600" }}>
                            {sData?.dateOfBirth ? new Date(sData.dateOfBirth).toLocaleDateString("vi-VN") : "—"} ({sData?.gender || "Nam"})
                          </span>
                        </td>
                        <td className="print-td" style={{ width: "25%", padding: "4px 6px", border: "1px solid #cbd5e1" }}>
                          <span style={{ fontSize: "8.5px", color: "#64748b", textTransform: "uppercase", display: "block", fontWeight: "bold" }}>Khối / Hệ khảo sát:</span>
                          <span style={{ color: "#1e293b", fontWeight: "600" }}>
                            Khối {rawGradeClean} &bull; {sData?.surveySystem || sData?.surveyFormType || "Hệ HNS"}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 1.4 MỤC 2: TỔNG HỢP ĐIỂM SỐ 6 NHÓM TIÊU CHÍ (BẢNG TABLE 6 CỘT) */}
                <div style={{ marginBottom: "8px" }}>
                  <table className="print-table" style={{ width: "100%", borderCollapse: "collapse", marginBottom: "3px" }}>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr>
                        <td className="print-td" style={{ textAlign: "left", verticalAlign: "middle" }}>
                          <span style={{ fontSize: "10px", fontWeight: "900", textTransform: "uppercase", color: "#003B3A" }}>
                            2. TỔNG HỢP ĐIỂM SỐ 6 NHÓM TIÊU CHÍ TÂM LÝ
                          </span>
                        </td>
                        <td className="print-td" style={{ textAlign: "right", verticalAlign: "middle", fontSize: "10px" }}>
                          <span style={{ color: "#475569" }}>Tổng điểm: </span>
                          <strong style={{ color: "#059669", fontSize: "11.5px", fontWeight: "900" }} className="tabular-nums">
                            {parsedPsych?.totalScore ?? 0}/80đ
                          </strong>
                          <span style={{ marginLeft: "6px", backgroundColor: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "1px 6px", borderRadius: "9999px", fontSize: "9px", fontWeight: "bold" }}>
                            {parsedPsych?.evaluation?.level || "Bình thường"}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="print-table" style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #99f6e4", fontSize: "9px", textAlign: "center" }}>
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr style={{ backgroundColor: "#f0fdfa", color: "#003B3A", fontWeight: "bold" }}>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>I. Cảm xúc</th>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>II. Hành vi</th>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>III. Giao tiếp</th>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>IV. Chú ý &amp; Học</th>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>V. Tư duy</th>
                        <th className="print-th" style={{ width: "16.66%", padding: "3px 2px", border: "1px solid #ccfbf1" }}>VI. Động lực</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr style={{ backgroundColor: "#ffffff", fontWeight: "900", color: "#003B3A", fontSize: "10.5px" }}>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[0] ?? 0}/16đ</td>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[1] ?? 0}/12đ</td>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[2] ?? 0}/12đ</td>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[3] ?? 0}/16đ</td>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[4] ?? 0}/12đ</td>
                        <td className="print-td tabular-nums" style={{ padding: "3px 2px", border: "1px solid #ccfbf1" }}>{parsedPsych?.sectionScores?.[5] ?? 0}/12đ</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 1.5 MỤC 3: PHẦN A (10 CÂU ĐẦU TIÊN - MỤC I, II, III) */}
                <div style={{ width: "100%" }}>
                  <div style={{ fontSize: "10px", fontWeight: "900", textTransform: "uppercase", color: "#003B3A", marginBottom: "3px" }}>
                    3. KẾT QUẢ ĐÁNH GIÁ CHI TIẾT THEO TỪNG CÂU HỎI KHẢO SÁT (PHẦN 1: MỤC I &bull; II &bull; III)
                  </div>
                  <table className="print-table" style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #cbd5e1", fontSize: "9px" }}>
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr style={{ backgroundColor: "#003B3A", color: "#ffffff", fontWeight: "bold", textAlign: "center" }}>
                        <th className="print-th" style={{ width: "5%", padding: "3px", border: "1px solid #005854" }}>STT</th>
                        <th className="print-th" style={{ width: "55%", padding: "3px 6px", border: "1px solid #005854", textAlign: "left" }}>Nội dung câu hỏi / Tình huống khảo sát</th>
                        <th className="print-th" style={{ width: "15%", padding: "3px", border: "1px solid #005854" }}>Mức điểm</th>
                        <th className="print-th" style={{ width: "25%", padding: "3px 6px", border: "1px solid #005854", textAlign: "left" }}>Ghi chú quan sát thực tế</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      {(() => {
                        let qCounter = 0;
                        const firstHalfSections = psychQuestionsSections.slice(0, 3);
                        return firstHalfSections.map((sec: any, secIdx: number) => (
                          <React.Fragment key={secIdx}>
                            <tr style={{ backgroundColor: "#f1f5f9", fontWeight: "bold", color: "#003B3A" }}>
                              <td className="print-td" colSpan={4} style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", fontSize: "8.5px", textTransform: "uppercase" }}>
                                {sec.title}
                              </td>
                            </tr>
                            {sec.questions.map((q: any, qSubIdx: number) => {
                              const currentQIdx = qCounter++;
                              const scoreVal = parsedPsych?.scores?.[currentQIdx];
                              const noteVal = parsedPsych?.notes?.[currentQIdx] || "";
                              return (
                                <tr key={qSubIdx} style={{ borderBottom: "1px solid #e2e8f0" }}>
                                  <td className="print-td" style={{ padding: "2.5px 3px", border: "1px solid #cbd5e1", textAlign: "center", fontWeight: "bold", fontFamily: "monospace" }}>
                                    {currentQIdx + 1}
                                  </td>
                                  <td className="print-td" style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", lineHeight: "1.3" }}>
                                    {q.text}
                                  </td>
                                  <td className="print-td" style={{ padding: "2.5px 3px", border: "1px solid #cbd5e1", textAlign: "center", fontWeight: "bold" }}>
                                    {scoreVal !== undefined && scoreVal >= 0 ? (
                                      <span style={{ padding: "1px 4px", borderRadius: "3px", backgroundColor: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0" }} className="tabular-nums">
                                        {scoreVal} / 4đ
                                      </span>
                                    ) : (
                                      <span style={{ color: "#94a3b8" }}>—</span>
                                    )}
                                  </td>
                                  <td style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", color: "#334155", fontStyle: "italic", fontSize: "8.5px" }}>
                                    {noteVal || "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>

                <div style={{ textAlign: "right", fontSize: "8px", color: "#94a3b8", marginTop: "4px", fontStyle: "italic" }}>
                  Phiếu Khảo Sát &amp; Đánh Giá Tâm Lý Học Đường Sky-Line &bull; Trang 1/2
                </div>
              </div>

              {/* NGẮT TRANG IN CHUẨN A4 */}
              <div className="print-page-break" style={{ pageBreakAfter: "always", breakAfter: "page", height: 0, margin: 0, padding: 0 }} />

              {/* ===== TRANG 2 (PAGE 2): 10 CÂU TIẾP + KẾT LUẬN & KHUYẾN NGHỊ + KÝ TÊN SQMS ===== */}
              <div className="print-section" style={{ width: "100%", paddingTop: "4px" }}>
                {/* 2.1 SUB-HEADER TRANG 2 */}
                <table style={{ width: "100%", borderCollapse: "collapse", borderBottom: "1.5px solid #003B3A", paddingBottom: "3px", marginBottom: "6px" }}>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                    <tr>
                      <td style={{ width: "65%", verticalAlign: "middle", textAlign: "left" }}>
                        <span style={{ fontSize: "9.5px", fontWeight: "900", color: "#003B3A", textTransform: "uppercase" }}>
                          HỆ THỐNG GIÁO DỤC SKY-LINE &bull; PHIẾU KHẢO SÁT TÂM LÝ (TRANG 2/2)
                        </span>
                      </td>
                      <td style={{ width: "35%", verticalAlign: "middle", textAlign: "right", fontSize: "9.5px" }}>
                        <span style={{ color: "#475569" }}>Học sinh: </span>
                        <strong style={{ color: "#003B3A" }}>{sData?.fullName}</strong> ({sData?.studentCode})
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 2.2 MỤC 3 TIẾP: PHẦN B (10 CÂU TIẾP THEO - MỤC IV, V, VI) */}
                <div style={{ width: "100%", marginBottom: "8px" }}>
                  <div style={{ fontSize: "10px", fontWeight: "900", textTransform: "uppercase", color: "#003B3A", marginBottom: "3px" }}>
                    3. KẾT QUẢ ĐÁNH GIÁ CHI TIẾT (TIẾP THEO: MỤC IV &bull; V &bull; VI)
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #cbd5e1", fontSize: "9px" }}>
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr style={{ backgroundColor: "#003B3A", color: "#ffffff", fontWeight: "bold", textAlign: "center" }}>
                        <th style={{ width: "5%", padding: "3px", border: "1px solid #005854" }}>STT</th>
                        <th style={{ width: "55%", padding: "3px 6px", border: "1px solid #005854", textAlign: "left" }}>Nội dung câu hỏi / Tình huống khảo sát</th>
                        <th style={{ width: "15%", padding: "3px", border: "1px solid #005854" }}>Mức điểm</th>
                        <th style={{ width: "25%", padding: "3px 6px", border: "1px solid #005854", textAlign: "left" }}>Ghi chú quan sát thực tế</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      {(() => {
                        let qCounter = 10;
                        const secondHalfSections = psychQuestionsSections.slice(3);
                        return secondHalfSections.map((sec: any, secIdx: number) => (
                          <React.Fragment key={secIdx}>
                            <tr style={{ backgroundColor: "#f1f5f9", fontWeight: "bold", color: "#003B3A" }}>
                              <td colSpan={4} style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", fontSize: "8.5px", textTransform: "uppercase" }}>
                                {sec.title}
                              </td>
                            </tr>
                            {sec.questions.map((q: any, qSubIdx: number) => {
                              const currentQIdx = qCounter++;
                              const scoreVal = parsedPsych?.scores?.[currentQIdx];
                              const noteVal = parsedPsych?.notes?.[currentQIdx] || "";
                              return (
                                <tr key={qSubIdx} style={{ borderBottom: "1px solid #e2e8f0" }}>
                                  <td style={{ padding: "2.5px 3px", border: "1px solid #cbd5e1", textAlign: "center", fontWeight: "bold", fontFamily: "monospace" }}>
                                    {currentQIdx + 1}
                                  </td>
                                  <td style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", lineHeight: "1.3" }}>
                                    {q.text}
                                  </td>
                                  <td style={{ padding: "2.5px 3px", border: "1px solid #cbd5e1", textAlign: "center", fontWeight: "bold" }}>
                                    {scoreVal !== undefined && scoreVal >= 0 ? (
                                      <span style={{ padding: "1px 4px", borderRadius: "3px", backgroundColor: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0" }} className="tabular-nums">
                                        {scoreVal} / 4đ
                                      </span>
                                    ) : (
                                      <span style={{ color: "#94a3b8" }}>—</span>
                                    )}
                                  </td>
                                  <td style={{ padding: "2.5px 6px", border: "1px solid #cbd5e1", color: "#334155", fontStyle: "italic", fontSize: "8.5px" }}>
                                    {noteVal || "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>

                {/* 2.3 MỤC 4: KẾT LUẬN SƠ BỘ & KHUYẾN NGHỊ PHỐI HỢP (TABLE 2 CỘT 50-50) */}
                <div style={{ width: "100%", marginBottom: "10px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9.5px" }}>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr>
                        <td style={{ width: "50%", padding: "6px", backgroundColor: "#fffbeb", border: "1px solid #fde68a", verticalAlign: "top", borderRadius: "6px" }}>
                          <span style={{ fontWeight: "900", textTransform: "uppercase", color: "#78350f", fontSize: "8.5px", display: "block", marginBottom: "2px" }}>
                            4.1. KẾT LUẬN SƠ BỘ CỦA GIÁO VIÊN TÂM LÝ:
                          </span>
                          <p style={{ margin: 0, color: "#1e293b", lineHeight: "1.4" }}>
                            {parsedPsych?.conclusion || orientationData?.psychologyReferralReason || "Tất cả tiêu chí đều đạt. Các chỉ số tâm lý phát triển bình thường."}
                          </p>
                        </td>
                        <td style={{ width: "8px" }}></td>
                        <td style={{ width: "50%", padding: "6px", backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0", verticalAlign: "top", borderRadius: "6px" }}>
                          <span style={{ fontWeight: "900", textTransform: "uppercase", color: "#065f46", fontSize: "8.5px", display: "block", marginBottom: "2px" }}>
                            4.2. KHUYẾN NGHỊ HỖ TRỢ DÀNH CHO PHỤ HUYNH &amp; NHÀ TRƯỜNG:
                          </span>
                          <p style={{ margin: 0, color: "#1e293b", lineHeight: "1.4" }}>
                            {parsedPsych?.recommendation || parsedPsych?.evaluation?.suggestion || "Tiếp tục tạo môi trường khuyến khích học sinh giao tiếp tự tin, đồng hành cùng nhà trường trong giai đoạn đầu nhập học."}
                          </p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 2.3b PHƯƠNG ÁN LÀM VIỆC GĐCS ĐÃ XÁC NHẬN (NẾU CÓ) */}
                {parsedPsych?.gdcsResponse && (
                  <div style={{ width: "100%", marginBottom: "10px", padding: "7px 9px", backgroundColor: "#f0fdfa", border: "1px solid #99f6e4", borderLeft: "3px solid #003B3A", borderRadius: "6px", fontSize: "9.5px" }}>
                    <div style={{ fontWeight: "900", textTransform: "uppercase", color: "#003B3A", fontSize: "8.5px", marginBottom: "3px" }}>
                      4.3. PHƯƠNG ÁN LÀM VIỆC CỦA GIÁM ĐỐC CƠ SỞ (ĐÃ XÁC NHẬN): {parsedPsych.gdcsResponse.responseLabel || parsedPsych.gdcsResponse.responseType || "Đã xác nhận"}
                    </div>
                    <div style={{ color: "#1e293b", lineHeight: "1.45" }}>
                      <span><strong>GĐCS xác nhận:</strong> {parsedPsych.gdcsResponse.respondedBy || "Giám đốc Cơ sở"}</span>
                      {parsedPsych.gdcsResponse.respondedAt && (
                        <span> &bull; <strong>Thời điểm:</strong> {new Date(parsedPsych.gdcsResponse.respondedAt).toLocaleString("vi-VN")}</span>
                      )}
                      {parsedPsych.gdcsResponse.meetingTime && (
                        <div><strong>Thời gian làm việc:</strong> {parsedPsych.gdcsResponse.meetingTime}{parsedPsych.gdcsResponse.meetingLocation ? ` — Địa điểm: ${parsedPsych.gdcsResponse.meetingLocation}` : ""}</div>
                      )}
                      {parsedPsych.gdcsResponse.participants && (
                        <div><strong>Thành phần tham dự:</strong> {parsedPsych.gdcsResponse.participants}</div>
                      )}
                      {parsedPsych.gdcsResponse.delegatedTeacherName && (
                        <div><strong>GV nhận ủy quyền:</strong> {parsedPsych.gdcsResponse.delegatedTeacherName}{parsedPsych.gdcsResponse.delegationDuration ? ` (${parsedPsych.gdcsResponse.delegationDuration})` : ""}</div>
                      )}
                      {(parsedPsych.gdcsResponse.parentWorkContent || parsedPsych.gdcsResponse.agenda || parsedPsych.gdcsResponse.delegationNote || parsedPsych.gdcsResponse.generalNote) && (
                        <div><strong>Nội dung chỉ đạo:</strong> {parsedPsych.gdcsResponse.parentWorkContent || parsedPsych.gdcsResponse.agenda || parsedPsych.gdcsResponse.delegationNote || parsedPsych.gdcsResponse.generalNote}</div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2.4 MỤC 5: CHỨNG NHẬN KÝ ĐIỆN TỬ VÀ XÁC THỰC SQMS (TABLE 3 CỘT) */}
                <div style={{ width: "100%", paddingTop: "4px", borderTop: "1.5px solid #cbd5e1" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "center", fontSize: "9.5px" }}>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr>
                        <td style={{ width: "33.33%", verticalAlign: "top" }}>
                          <span style={{ fontSize: "9px", fontWeight: "900", textTransform: "uppercase", color: "#475569", display: "block", marginBottom: "4px" }}>
                            GIÁO VIÊN KHẢO SÁT &amp; ĐÁNH GIÁ TÂM LÝ
                          </span>
                          <div style={{ padding: "6px", borderRadius: "6px", border: "2px solid #059669", backgroundColor: "#f0fdf4", display: "inline-block", width: "90%", maxWidth: "190px" }}>
                            <div style={{ fontSize: "7.5px", fontWeight: "900", textTransform: "uppercase", letterSpacing: "0.5px", color: "#065f46", display: "flex", alignItems: "center", justifyContent: "center", gap: "3px" }}>
                              <ShieldCheck size={11} className="text-emerald-700" />
                              <span>CHỨNG NHẬN KÝ ĐIỆN TỬ SQMS</span>
                            </div>
                            <div style={{ fontSize: "10px", fontWeight: "900", color: "#003B3A", margin: "2px 0" }} className="truncate">
                              {resolvedSigners.psychology.teacherName}
                            </div>
                            <div style={{ fontSize: "7.5px", color: "#64748b", fontFamily: "monospace" }}>
                              Thời gian: {resolvedSigners.psychology.signedAtFormatted || "Đã xác thực"}
                            </div>
                            <div style={{ fontSize: "7px", color: "#047857", fontFamily: "monospace" }} className="truncate">
                              Mã: {resolvedSigners.psychology.signatureHash}
                            </div>
                            <div style={{ fontSize: "6.5px", color: "#065f46", fontWeight: "bold", marginTop: "1px" }}>
                              {resolvedSigners.psychology.isSigned ? "✓ ĐÃ KÝ ĐIỆN TỬ & ĐỒNG BỘ CSDL" : "CHỜ KÝ XÁC NHẬN"}
                            </div>
                          </div>
                        </td>

                        <td style={{ width: "33.33%", verticalAlign: "top" }}>
                          <span style={{ fontSize: "9px", fontWeight: "900", textTransform: "uppercase", color: "#475569", display: "block", marginBottom: "25px" }}>
                            BAN KHẢO THÍ &amp; ĐBCL (QLCM)
                          </span>
                          <div>
                            <strong style={{ color: "#0f172a", fontSize: "10px", display: "block", fontWeight: "bold" }}>
                              {resolvedSigners.qlcm.displayName}
                            </strong>
                            <span style={{ fontSize: "8.5px", color: "#94a3b8", fontStyle: "italic", display: "block" }}>
                              {resolvedSigners.qlcm.isVerified ? "Đã thẩm định lưu hồ sơ" : "Ký xác nhận lưu hồ sơ"}
                            </span>
                          </div>
                        </td>

                        <td style={{ width: "33.33%", verticalAlign: "top" }}>
                          <span style={{ fontSize: "9px", fontWeight: "900", textTransform: "uppercase", color: "#475569", display: "block", marginBottom: "25px" }}>
                            GIÁM ĐỐC CƠ SỞ / HỘI ĐỒNG TUYỂN SINH
                          </span>
                          <div>
                            <strong style={{ color: "#0f172a", fontSize: "10px", display: "block", fontWeight: "bold" }}>
                              {resolvedSigners.councilDirector.displayName}
                            </strong>
                            <span style={{ fontSize: "8.5px", color: "#94a3b8", fontStyle: "italic", display: "block" }}>
                              {resolvedSigners.councilDirector.subtitle}
                            </span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div style={{ textAlign: "center", fontSize: "8px", color: "#94a3b8", fontStyle: "italic", paddingTop: "6px", marginTop: "6px", borderTop: "1px solid #f1f5f9" }}>
                    Hệ thống Quản lý Khảo sát &amp; Định hướng Sky-Line (SQMS) &bull; Khảo sát tâm lý đầu vào chuyên sâu &bull; Mã hồ sơ: {sData?.studentCode || student?.studentCode} &bull; Trang 2/2
                  </div>
                </div>
              </div>

            </div>
          ) : (
            <div className="space-y-3">

              {/* REPORT HEADER */}
              <div className="print-section border-b-2 border-teal-900 pb-2.5 flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-black text-teal-900 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-700 inline-block"></span>
                    <span>HỆ THỐNG GIÁO DỤC SKY-LINE</span>
                  </div>
                  <div className="text-xs font-bold text-slate-800">
                    Cơ sở: {campusName}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Hội đồng Khảo sát &amp; Định hướng Đầu vào Tuyển sinh
                  </div>
                </div>

                <div className="text-right space-y-0.5">
                  <span className="text-[10px] font-mono font-bold text-teal-950 block">
                    Mã hồ sơ: {sData?.studentCode || "HS-KSDV"}
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    Phiên bản biểu mẫu: {interviewVersion}
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    Ngày lập: {currentDateStr}
                  </span>
                </div>
              </div>

              {/* REPORT TITLE */}
              <div className="print-section text-center space-y-0.5 py-0.5">
                <h1 className="text-sm sm:text-base font-black text-teal-950 uppercase tracking-tight">
                  HỒ SƠ KHẢO SÁT, PHỎNG VẤN ĐỊNH HƯỚNG &amp; XÉT DUYỆT TUYỂN SINH ĐẦU VÀO
                </h1>
                <p className="text-[11px] text-teal-800 font-bold">
                  {gradeConfig.label} &bull; Trọng tâm: {gradeConfig.focus}
                </p>
                <p className="text-[9.5px] text-slate-500 italic">
                  (Thống nhất chung: 1. Thông tin Học sinh &bull; 2. Phiếu định hướng HS&amp;PH &bull; 3. Kết quả khảo sát các môn &bull; 4. Quyết định của Hội đồng Tuyển sinh)
                </p>
              </div>

              {/* MỤC 1: THÔNG TIN HỌC SINH (BẢNG 12 CỘT CHUẨN) */}
              <div className="print-section space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-teal-700" />
                    <h2 className="text-[11px] font-black uppercase tracking-wider text-teal-950">
                      1. Thông Tin Học Sinh &amp; Kết Quả Học Bạ
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-700">
                    <span>
                      GV phỏng vấn: <strong className="text-teal-950">{orientationData?.interviewerName || "Cán bộ phỏng vấn"}</strong>
                    </span>
                    <span>&bull;</span>
                    <span>
                      Đại diện PHHS: <strong className="text-slate-900">{orientationData?.parentRepresentativeName || "Phụ huynh"}</strong>
                      {orientationData?.parentPhone ? ` (${orientationData.parentPhone})` : ""}
                    </span>
                  </div>
                </div>

                <div className="border border-teal-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left border-collapse text-[9.5px]" style={{ tableLayout: "auto", width: "100%" }}>
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr className="text-[8.5px] border-b text-[11px] font-semibold">
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">1. Mã HS</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">2. Họ và tên</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">3. Ngày sinh / Giới tính</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">4. Khối đăng ký</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">5. Hệ đào tạo</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">6. Cơ sở</th>
                        <th className="py-1 px-1.5 border-r border-white/15 font-semibold">7. Trường cũ</th>
                        <th className="py-1 px-1.5 border-r border-white/15 text-center font-semibold">8. Học tập (HB)</th>
                        <th className="py-1 px-1.5 border-r border-white/15 text-center font-semibold">9. Rèn luyện (HB)</th>
                        <th className="py-1 px-1.5 border-r border-white/15 text-center font-semibold">10. Toán (HB)</th>
                        <th className="py-1 px-1.5 border-r border-white/15 text-center font-semibold">{vnSubjectHeaderLabel}</th>
                        <th className="py-1 px-1.5 text-center font-semibold">12. Tiếng Anh (HB)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      <tr className="text-slate-900">
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 font-mono font-bold tabular-nums">
                          {sData?.studentCode || "—"}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 font-black text-teal-950">
                          {sData?.fullName || "—"}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 tabular-nums">
                          {sData?.dateOfBirth ? new Date(sData.dateOfBirth).toLocaleDateString("vi-VN") : "—"} ({sData?.gender || "Nam"})
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 font-bold text-teal-900 tabular-nums">
                          {gradeConfig.label}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 font-bold">
                          {orientationData?.proposedEduSystem || sData?.surveyFormType || sData?.surveySystem || "HNS"}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 font-bold">
                          {campusName}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70">
                          {sData?.oldSchoolName || "—"}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 text-center font-bold text-emerald-900">
                          {displayHocTap}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 text-center font-bold text-sky-900">
                          {displayRenLuyen}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 text-center font-bold tabular-nums">
                          {displayMath}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200/70 text-center font-bold tabular-nums">
                          {displayLiterature}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-bold tabular-nums">
                          {displayEnglish}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* MỤC 2: PHIẾU PHỎNG VẤN ĐỊNH HƯỚNG HỌC SINH VÀ TRAO ĐỔI VỚI PHỤ HUYNH (BM.KTĐBCL.31..42) */}
              {(() => {
                const bmGradeNum = normalizeK12GradeNumber(sData?.grade || student?.grade) || "1"
                const defaultBmCode = getDefaultPvdhCodeForGrade(sData?.grade || student?.grade) || "BM.KTĐBCL.31"
                const seedTpl =
                  PVDH_SEED_TEMPLATES.find(
                    t => t.code === (pvdhState?.version?.templateCode || pvdhState?.record?.templateCode || defaultBmCode)
                  ) ||
                  PVDH_SEED_TEMPLATES.find(t => t.code === defaultBmCode) ||
                  PVDH_SEED_TEMPLATES[0]
                const bmCode = pvdhState?.version?.templateCode || pvdhState?.record?.templateCode || seedTpl.code
                const bmFields: PvdhFieldConfig[] =
                  Array.isArray(pvdhState?.version?.fields) && pvdhState.version.fields.length > 0
                    ? pvdhState.version.fields
                    : seedTpl.fields
                const bmRec = pvdhState?.record || null
                const bmSummary =
                  bmRec?.teacherSummary ||
                  parseTeacherSummary(bmRec?.teacherSummaryJson)

                const fieldsA = bmFields
                  .filter(f => f.sectionCode === "II_STUDENT")
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                const fieldsB = bmFields
                  .filter(f => f.sectionCode === "IV_PARENT")
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                const fieldsC = bmFields
                  .filter(f => f.sectionCode === "C_PARENT_GRADE")
                  .sort((a, b) => a.sortOrder - b.sortOrder)

                const d01Val =
                  bmSummary.d01?.trim() ||
                  bmRec?.obsStrengthsInterests?.trim() ||
                  summary9Items?.strongPoints?.trim() ||
                  orientationData?.studentStrengths?.trim() ||
                  ""
                const d02Val =
                  bmSummary.d02?.trim() ||
                  bmRec?.obsSupportNeeds?.trim() ||
                  summary9Items?.difficultiesNeeds?.trim() ||
                  orientationData?.studentNeedsSupport?.trim() ||
                  ""
                const d03Val =
                  bmSummary.d03?.trim() ||
                  summary9Items?.alignmentDifferences?.trim() ||
                  orientationData?.parentExpectations?.trim() ||
                  ""
                const d04Val =
                  bmSummary.d04?.trim() ||
                  bmRec?.planGoalsActionsText?.trim() ||
                  summary9Items?.initialRecommendations?.trim() ||
                  proposedPlacementRecommendation?.trim() ||
                  orientationData?.interviewerGeneralRemark?.trim() ||
                  ""

                return (
                  <div className="space-y-2.5 pt-1">
                    {/* 2.1: MỤC A — PHỎNG VẤN ĐỊNH HƯỚNG HỌC SINH */}
                    <div className="print-section-flow space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-300 pb-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#003B3A]" />
                          <h2 className="text-[11px] font-bold text-[#003B3A]">
                            2. Phiếu phỏng vấn định hướng học sinh và trao đổi với phụ huynh ({bmCode} • Dành cho khối {bmGradeNum}) — A. Phỏng vấn định hướng học sinh
                          </h2>
                        </div>
                        <span className="text-[9.5px] font-semibold text-[#00736E]">
                          Đơn vị sở hữu: Ban Khảo thí &amp; Đảm bảo chất lượng • Không tự quy đổi thành điểm xét tuyển
                        </span>
                      </div>

                      <div className="border border-[#E2E8F0] rounded-lg overflow-hidden text-xs tabular-nums" style={{ width: "100%", maxWidth: "100%" }}>
                        <table className="w-full text-left border-collapse" style={{ tableLayout: "fixed", width: "100%" }}>
                          <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                            <tr className="text-[10.5px] font-semibold">
                              <th className="py-1.5 px-2 text-center border-r border-white/15 font-semibold" style={{ width: "9%" }}>Mã mục</th>
                              <th className="py-1.5 px-2 border-r border-white/15 font-semibold text-teal-100" style={{ width: "43%" }}>Câu hỏi phỏng vấn định hướng ({bmCode})</th>
                              <th className="py-1.5 px-2 font-semibold text-[#5EEAD4]" style={{ width: "48%" }}>Chia sẻ của học sinh &amp; ghi nhận</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] text-[10px] bg-white">
                            {fieldsA.map((field, idx) => {
                              const recItem = bmRec?.studentResponses?.[field.fieldKey]
                              const legacyItem = interviewList[idx] || {}
                              const ans =
                                recItem?.responseText?.trim() ||
                                legacyItem.studentNotes?.trim() ||
                                legacyItem.answer?.trim() ||
                                legacyItem.notes?.trim() ||
                                ""
                              return (
                                <tr key={field.fieldKey} className="hover:bg-[#F8FAFC]">
                                  <td className="py-1.5 px-2 text-center font-mono font-bold text-[#003B3A] border-r border-slate-100 align-top">
                                    {String(field.fieldKey || "").toUpperCase()}
                                  </td>
                                  <td className="py-1.5 px-2 border-r border-slate-100 align-top">
                                    <div className="font-semibold text-slate-900 leading-snug">{field.label}</div>
                                    {field.promptQuestion && (
                                      <div className="text-[9.5px] text-slate-500 mt-0.5 leading-snug">{field.promptQuestion}</div>
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-800 leading-relaxed align-top whitespace-pre-wrap">
                                    {ans ? (
                                      <span className="text-slate-900">{ans}</span>
                                    ) : recItem?.notRecorded ? (
                                      <span className="text-amber-800 font-medium">
                                        Chưa ghi nhận{recItem.notRecordedReason ? `: ${recItem.notRecordedReason}` : ""}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 italic">Chưa ghi nhận</span>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 2.2: MỤC B — TRAO ĐỔI ĐỊNH HƯỚNG VỚI PHỤ HUYNH */}
                    <div className="print-section-flow space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-300 pb-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#003B3A]" />
                          <h2 className="text-[11px] font-bold text-[#003B3A]">
                            B. Trao đổi định hướng với phụ huynh ({bmCode})
                          </h2>
                        </div>
                        <span className="text-[9.5px] text-slate-600 font-medium">
                          Phụ huynh tham gia: <strong>{bmRec?.parentFullName || sData?.parentName || "—"}</strong>
                          {bmRec?.parentRelationship ? ` (${bmRec.parentRelationship})` : ""}
                        </span>
                      </div>

                      <div className="border border-[#E2E8F0] rounded-lg overflow-hidden text-xs tabular-nums" style={{ width: "100%", maxWidth: "100%" }}>
                        <table className="w-full text-left border-collapse" style={{ tableLayout: "fixed", width: "100%" }}>
                          <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                            <tr className="text-[10.5px] font-semibold">
                              <th className="py-1.5 px-2 text-center border-r border-white/15 font-semibold" style={{ width: "9%" }}>Mã mục</th>
                              <th className="py-1.5 px-2 border-r border-white/15 font-semibold text-teal-100" style={{ width: "43%" }}>Nội dung trao đổi với phụ huynh</th>
                              <th className="py-1.5 px-2 font-semibold text-[#5EEAD4]" style={{ width: "48%" }}>Chia sẻ của phụ huynh</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] text-[10px] bg-white">
                            {fieldsB.map((field, idx) => {
                              const recItem = bmRec?.parentResponses?.[field.fieldKey]
                              const legacyP = parentItemsList[idx] || {}
                              const fallbackPAns =
                                legacyP.answer ||
                                (idx === 0
                                  ? orientationData?.parentPersonalityNotes
                                  : idx === 1
                                    ? orientationData?.parentHealthNotes
                                    : idx === 2
                                      ? orientationData?.parentSpecialRequests
                                      : idx === 3
                                        ? orientationData?.cooperationCommitment
                                        : orientationData?.parentExpectations) ||
                                ""
                              const ans = recItem?.responseText?.trim() || String(fallbackPAns).trim() || ""
                              return (
                                <tr key={field.fieldKey} className="hover:bg-[#F8FAFC]">
                                  <td className="py-1.5 px-2 text-center font-mono font-bold text-[#003B3A] border-r border-slate-100 align-top">
                                    {String(field.fieldKey || "").toUpperCase()}
                                  </td>
                                  <td className="py-1.5 px-2 border-r border-slate-100 align-top">
                                    <div className="font-semibold text-slate-900 leading-snug">{field.label}</div>
                                    {field.promptQuestion && (
                                      <div className="text-[9.5px] text-slate-500 mt-0.5 leading-snug">{field.promptQuestion}</div>
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-800 leading-relaxed align-top whitespace-pre-wrap">
                                    {ans ? (
                                      <span className="text-slate-900">{ans}</span>
                                    ) : recItem?.notRecorded ? (
                                      <span className="text-amber-800 font-medium">
                                        Chưa ghi nhận{recItem.notRecordedReason ? `: ${recItem.notRecordedReason}` : ""}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 italic">Chưa ghi nhận</span>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 2.3: MỤC C — CÂU HỎI PHÂN HÓA RIÊNG CHO KHỐI (PHỤ HUYNH) */}
                    {fieldsC.length > 0 && (
                      <div className="print-section-flow space-y-1.5 pt-1">
                        <div className="flex items-center justify-between border-b border-teal-300 pb-1">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#003B3A]" />
                            <h2 className="text-[11px] font-bold text-[#003B3A]">
                              C. Câu hỏi phân hóa riêng cho khối {bmGradeNum} (Phụ huynh)
                            </h2>
                          </div>
                          <span className="text-[9.5px] text-[#00736E] font-semibold">
                            Mã biểu mẫu: {bmCode}
                          </span>
                        </div>

                        <div className="border border-[#E2E8F0] rounded-lg overflow-hidden text-xs tabular-nums" style={{ width: "100%", maxWidth: "100%" }}>
                          <table className="w-full text-left border-collapse" style={{ tableLayout: "fixed", width: "100%" }}>
                            <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                              <tr className="text-[10.5px] font-semibold">
                                <th className="py-1.5 px-2 text-center border-r border-white/15 font-semibold" style={{ width: "9%" }}>Mã mục</th>
                                <th className="py-1.5 px-2 border-r border-white/15 font-semibold text-teal-100" style={{ width: "43%" }}>Câu hỏi phân hóa riêng khối {bmGradeNum}</th>
                                <th className="py-1.5 px-2 font-semibold text-[#5EEAD4]" style={{ width: "48%" }}>Chia sẻ của phụ huynh</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] text-[10px] bg-white">
                              {fieldsC.map(field => {
                                const recItem = bmRec?.parentResponses?.[field.fieldKey]
                                const ans = recItem?.responseText?.trim() || ""
                                return (
                                  <tr key={field.fieldKey} className="hover:bg-[#F8FAFC]">
                                    <td className="py-1.5 px-2 text-center font-mono font-bold text-[#003B3A] border-r border-slate-100 align-top">
                                      {String(field.fieldKey || "").toUpperCase()}
                                    </td>
                                    <td className="py-1.5 px-2 border-r border-slate-100 align-top">
                                      <div className="font-semibold text-slate-900 leading-snug">{field.label}</div>
                                      {field.promptQuestion && (
                                        <div className="text-[9.5px] text-slate-500 mt-0.5 leading-snug">{field.promptQuestion}</div>
                                      )}
                                    </td>
                                    <td className="py-1.5 px-2 text-slate-800 leading-relaxed align-top whitespace-pre-wrap">
                                      {ans ? (
                                        <span className="text-slate-900">{ans}</span>
                                      ) : recItem?.notRecorded ? (
                                        <span className="text-amber-800 font-medium">
                                          Chưa ghi nhận{recItem.notRecordedReason ? `: ${recItem.notRecordedReason}` : ""}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400 italic">Chưa ghi nhận</span>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* 2.4: MỤC D — TỔNG HỢP VÀ ĐỊNH HƯỚNG CỦA GIÁO VIÊN */}
                    <div className="print-section space-y-1.5 pt-1">
                      <div className="flex items-center justify-between border-b border-teal-300 pb-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#003B3A]" />
                          <h2 className="text-[11px] font-bold text-[#003B3A]">
                            D. Tổng hợp và định hướng của giáo viên ({bmCode})
                          </h2>
                        </div>
                        <span className="text-[9.5px] text-slate-600 font-medium">
                          Giáo viên thực hiện: <strong>{bmRec?.studentInterviewerName || orientationData?.interviewerName || "—"}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {[
                          { lbl: "D01. Điểm mạnh nổi bật của HS (nguồn HS / PHHS / quan sát)", val: d01Val, accent: "bg-slate-50/80 border-slate-200" },
                          { lbl: "D02. Khó khăn, nhu cầu hỗ trợ và nội dung cần xác minh", val: d02Val, accent: "bg-slate-50/80 border-slate-200" },
                          { lbl: "D03. Kỳ vọng của HS và gia đình (tương đồng / khác biệt)", val: d03Val, accent: "bg-slate-50/80 border-slate-200" },
                          { lbl: "D04. Định hướng giáo dục, phối hợp và bước tiếp theo", val: d04Val, accent: "bg-[#F0FDFA]/70 border-[#CCFBF1]" },
                        ].map(dItem => (
                          <div key={dItem.lbl} className={`p-2 rounded-xl border ${dItem.accent}`}>
                            <span className="text-[10px] font-bold text-[#003B3A] block mb-0.5">{dItem.lbl}</span>
                            <p className="text-slate-800 text-[10px] leading-relaxed whitespace-pre-wrap">
                              {dItem.val || <span className="text-slate-400 italic">Chưa ghi nhận</span>}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="px-3 py-2 bg-[#F0FDFA] rounded-xl border border-[#CCFBF1] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-bold text-[#003B3A]">Trạng thái phiếu:</span>
                          {BM_SHEET_STATUS_OPTIONS.map(opt => (
                            <span
                              key={opt.code}
                              className={bmSummary.sheetStatus === opt.code ? "font-bold text-[#003B3A]" : "text-slate-600"}
                            >
                              {bmSummary.sheetStatus === opt.code ? "☑" : "☐"} {opt.label}
                            </span>
                          ))}
                        </div>
                        <span className="font-bold text-[#003B3A]">
                          Đề nghị phỏng vấn (tâm lí): {bmSummary.psychInterviewRequested ? "☑" : "☐"}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })()}

              {/* MỤC 3: KẾT QUẢ KHẢO SÁT CÁC MÔN */}
              <div className="print-section-flow space-y-1.5 pt-2">
                <div className="flex items-center justify-between border-b border-teal-300 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
                    <h2 className="text-[11px] font-black uppercase tracking-wider text-teal-950">
                      3. Kết Quả Khảo Sát Các Môn ({subjectScores.length} Môn Đã Chấm)
                    </h2>
                  </div>
                  <span className="text-[9.5px] text-teal-700 font-semibold">
                    Điểm số, mức đạt và nhận xét chuyên môn của giáo viên từng môn
                  </span>
                </div>

                {subjectScores.length > 0 ? (
                  <div className="border border-teal-200 rounded-lg text-xs" style={{ width: "100%", maxWidth: "100%" }}>
                    <table className="w-full text-left border-collapse" style={{ tableLayout: "fixed", width: "100%" }}>
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-[9.5px] border-b text-[11px] font-semibold">
                          <th className="py-1.5 px-1 text-center font-semibold" style={{ width: "5%" }}>STT</th>
                          <th className="py-1.5 px-2 font-semibold" style={{ width: "22%" }}>Môn khảo sát</th>
                          <th className="py-1.5 px-2 font-semibold" style={{ width: "20%" }}>Giáo viên chấm</th>
                          <th className="py-1.5 px-1.5 text-center font-semibold" style={{ width: "15%" }}>Điểm / Mức đạt</th>
                          <th className="py-1.5 px-2 font-semibold" style={{ width: "38%" }}>Nhận xét chuyên môn của giáo viên</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-teal-100 text-[10px]">
                        {subjectScores.map((sc, idx) => (
                          <tr key={idx} className="hover:bg-teal-50/30">
                            <td className="py-1.5 px-1 text-center text-teal-900 font-bold align-top tabular-nums">{idx + 1}</td>
                            <td className="py-1.5 px-2 font-bold text-slate-900 align-top">{sc.subject}</td>
                            <td className="py-1.5 px-2 text-slate-700 align-top">{sc.teacherName}</td>
                            <td className="py-1.5 px-1.5 text-center font-black text-teal-900 align-top tabular-nums">
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 inline-block">
                                {sc.score}
                              </span>
                            </td>
                            <td className="py-1.5 px-2 text-slate-800 leading-relaxed align-top break-words">
                              {sc.remark && sc.remark !== "—" ? sc.remark : <span className="text-slate-400 italic">Chưa có nhận xét</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-center text-[10px] text-slate-500 italic">
                    Chưa có kết quả khảo sát môn học nào được ghi nhận.
                  </div>
                )}
              </div>

              {/* KẾT QUẢ KHẢO SÁT & ĐÁNH GIÁ TÂM LÝ HỌC ĐƯỜNG CHI TIẾT (NẾU CÓ) */}
              {(() => {
                const hasPsych = parsedPsych || (orientationData?.psychologyReferralStatus && orientationData.psychologyReferralStatus !== "NONE")
                if (!hasPsych) return null

                const secLabels = [
                  { label: "Mục I: Cảm xúc", max: 16 },
                  { label: "Mục II: Hành vi", max: 12 },
                  { label: "Mục III: Giao tiếp", max: 12 },
                  { label: "Mục IV: Chú ý & Học tập", max: 16 },
                  { label: "Mục V: Tư duy", max: 12 },
                  { label: "Mục VI: Động lực", max: 12 }
                ]

                return (
                  <div className="print-section p-2.5 bg-teal-50/40 rounded-xl border border-teal-200 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-teal-700" />
                        <h3 className="text-[10.5px] font-black uppercase text-teal-950 tracking-wider">
                          3.1. Chi Tiết Khảo Sát &amp; Đánh Giá Tâm Lý Học Đường
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[9.5px]">
                        <span className="font-bold text-teal-900">
                          GV Tâm lý phụ trách: {resolvedSigners.psychology.teacherName}
                        </span>
                        {resolvedSigners.psychology.isSigned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-[9px]">
                            <ShieldCheck size={11} className="text-emerald-700" />
                            <span>Đã ký điện tử ({resolvedSigners.psychology.signedAtFormatted || "Xác thực"})</span>
                          </span>
                        )}
                        {parsedPsych?.totalScore !== undefined && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-800 text-white font-black tabular-nums">
                            Tổng điểm: {parsedPsych.totalScore}/80đ ({parsedPsych?.evaluation?.level || "Đã đánh giá"})
                          </span>
                        )}
                      </div>
                    </div>

                    {Array.isArray(parsedPsych?.sectionScores) && parsedPsych.sectionScores.length > 0 && (
                      <div className="grid grid-cols-6 gap-1.5 text-center">
                        {secLabels.map((sec, idx) => (
                          <div key={idx} className="p-1.5 bg-white rounded-lg border border-teal-200/80">
                            <span className="text-[8.5px] font-bold text-slate-500 block">{sec.label}</span>
                            <span className="text-[10.5px] font-black text-teal-950 tabular-nums">
                              {parsedPsych.sectionScores[idx] ?? 0}/{sec.max}đ
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                      <div className="p-2 bg-white rounded-lg border border-amber-200">
                        <span className="font-black uppercase text-amber-900 text-[9px] block">Kết luận sơ bộ (Form Tâm lý):</span>
                        <p className="text-slate-800 mt-0.5">
                          {parsedPsych?.conclusion || orientationData?.psychologyReferralReason || "Đã ghi nhận khảo sát tâm lý học đường."}
                        </p>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-emerald-200">
                        <span className="font-black uppercase text-emerald-900 text-[9px] block">Khuyến nghị hỗ trợ tâm lý:</span>
                        <p className="text-slate-800 mt-0.5">
                          {parsedPsych?.recommendation || parsedPsych?.evaluation?.suggestion || "Phối hợp GVCN và Gia đình đồng hành hỗ trợ học sinh."}
                        </p>
                      </div>
                    </div>

                    {(() => {
                      const gdcsResp = parsedPsych?.gdcsResponse
                      const reportedInfo = parsedPsych?.reportedToGdcs
                      const details = gdcsResp?.details || {}
                      const respTitle =
                        gdcsResp?.responseTypeName ||
                        gdcsResp?.responseLabel ||
                        (gdcsResp?.responseType === "DIRECT_PARENT_MEETING"
                          ? "1. GĐCS Gặp trực tiếp PHHS"
                          : gdcsResp?.responseType === "DELEGATE_TEACHER"
                          ? "2. Ủy quyền cho NTCM / GV phụ trách"
                          : gdcsResp?.responseType === "SCHEDULE_MEETING"
                          ? "3. Đặt lịch hẹn với PHHS"
                          : gdcsResp?.responseType)
                      const meetingTimeDisplay = details.meetingTime || gdcsResp?.meetingTime
                      const meetingLocationDisplay = details.meetingLocation || gdcsResp?.meetingLocation
                      const participantsDisplay = details.meetingParticipants || gdcsResp?.participants
                      const delegatedNameDisplay = details.delegatedTeacherName || gdcsResp?.delegatedTeacherName
                      const delegatedRoleDisplay = details.delegatedTeacherRole || ""
                      const delegatedDurationDisplay = details.delegationDuration || gdcsResp?.delegationDuration
                      const directiveContentDisplay =
                        details.parentMeetingContent ||
                        details.meetingAgenda ||
                        details.delegationNote ||
                        gdcsResp?.generalDirectiveNote ||
                        gdcsResp?.parentWorkContent ||
                        gdcsResp?.agenda ||
                        gdcsResp?.delegationNote ||
                        gdcsResp?.generalNote

                      if (gdcsResp) {
                        return (
                          <div className="p-2.5 bg-white rounded-lg border border-[#99F6E4] border-l-4 border-l-[#003B3A] text-[10px] space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#003B3A] text-[10px]">
                                Trạng thái chỉ đạo GĐCS (Đã xác nhận): <span className="text-[#00736E]">{respTitle || "Đã xác nhận"}</span>
                              </span>
                              <span className="text-[9.5px] text-slate-500 tabular-nums">
                                {gdcsResp.directorName || gdcsResp.respondedBy || "Giám đốc Cơ sở"}
                                {gdcsResp.respondedAtFormatted
                                  ? ` • ${gdcsResp.respondedAtFormatted}`
                                  : gdcsResp.respondedAt
                                  ? ` • ${new Date(gdcsResp.respondedAt).toLocaleString("vi-VN")}`
                                  : ""}
                              </span>
                            </div>
                            {meetingTimeDisplay && (
                              <div className="text-slate-700">
                                <strong>Thời gian / Địa điểm hẹn PHHS:</strong> {meetingTimeDisplay}
                                {meetingLocationDisplay ? ` — ${meetingLocationDisplay}` : ""}
                              </div>
                            )}
                            {participantsDisplay && (
                              <div className="text-slate-700">
                                <strong>Thành phần tham dự:</strong> {participantsDisplay}
                              </div>
                            )}
                            {delegatedNameDisplay && (
                              <div className="text-slate-700">
                                <strong>NTCM / GV phụ trách được ủy quyền:</strong> {delegatedNameDisplay}
                                {delegatedRoleDisplay ? ` (${delegatedRoleDisplay})` : ""}
                                {delegatedDurationDisplay ? ` • Thời hạn: ${delegatedDurationDisplay}` : ""}
                              </div>
                            )}
                            {directiveContentDisplay && (
                              <div className="text-slate-800">
                                <strong>Nội dung chỉ đạo GĐCS:</strong> {directiveContentDisplay}
                              </div>
                            )}
                            {gdcsResp.generalDirectiveNote && gdcsResp.generalDirectiveNote !== directiveContentDisplay && (
                              <div className="text-slate-700 italic">
                                <strong>Ý kiến chung của GĐCS:</strong> &ldquo;{gdcsResp.generalDirectiveNote}&rdquo;
                              </div>
                            )}
                            {gdcsResp.delegationFeedback?.agreementContent && (
                              <div className="mt-1 pt-1 border-t border-emerald-200 text-emerald-900">
                                <strong>Kết quả trao đổi PHHS ({gdcsResp.delegationFeedback.updatedBy || "GV phụ trách"}):</strong>{" "}
                                {gdcsResp.delegationFeedback.agreementContent}
                              </div>
                            )}
                          </div>
                        )
                      }

                      if (reportedInfo || orientationData?.psychologyReferralStatus === "REQUESTED_DIRECTIVE") {
                        return (
                          <div className="p-2.5 bg-amber-50/80 rounded-lg border border-amber-200 border-l-4 border-l-[#D97706] text-[10px] space-y-0.5">
                            <div className="font-bold text-amber-900">
                              Trạng thái: Đã gửi Email báo cáo GĐCS ({reportedInfo?.gdcsName || "Ban Giám đốc Cơ sở"}) — Đang chờ GĐCS chỉ đạo
                            </div>
                            {reportedInfo?.proposedActionLabel && (
                              <div className="text-amber-800">
                                <strong>Đề xuất từ GV Tâm lý:</strong> {reportedInfo.proposedActionLabel}
                              </div>
                            )}
                          </div>
                        )
                      }

                      return null
                    })()}
                  </div>
                )
              })()}

              {/* 3.2 CHI TIẾT BỘ CHUẨN PHÁT TRIỂN TRẺ EM 5–6 TUỔI (TCI) NẾU CÓ */}
              {(() => {
                const studentScoresList = (studentInfo || student)?.scores || student?.scores || orientationData?.student?.scores || []
                if (!Array.isArray(studentScoresList)) return null
                const tciSc = studentScoresList.find((sc: any) => {
                  const subCode = String(sc.subject?.code || "").toLowerCase()
                  const sNameLower = String(sc.subject?.name || sc.subjectName || "").toLowerCase().normalize("NFC")
                  return subCode.includes("tci") || subCode.includes("cpt") || sNameLower.includes("bộ chuẩn phát triển") || sNameLower.includes("chuẩn phát triển")
                })
                if (!tciSc) return null

                let vArr: any[] = []
                try {
                  if (tciSc.scores) {
                    const p = typeof tciSc.scores === "string" ? JSON.parse(tciSc.scores) : tciSc.scores
                    vArr = Array.isArray(p) ? p : [p]
                  }
                } catch {}

                let tciMetaObj: any = null
                const humanComments: string[] = []
                try {
                  if (tciSc.comments) {
                    const cArr = typeof tciSc.comments === "string" ? JSON.parse(tciSc.comments) : tciSc.comments
                    const arr = Array.isArray(cArr) ? cArr : [cArr]
                    for (const item of arr) {
                      if (typeof item === "string" && item.includes('"_tciMeta"')) {
                        try {
                          const m = JSON.parse(item)
                          if (m?._tciMeta) tciMetaObj = m._tciMeta
                        } catch {}
                      } else if (item && typeof item === "string" && item.trim() !== "") {
                        humanComments.push(item.trim())
                      }
                    }
                  }
                } catch {}

                const passedCount = tciMetaObj?.countDat ?? vArr.filter((x: any) => ["3", "Đạt", "DAT"].includes(String(x ?? "").trim())).length
                const failedCount = tciMetaObj?.countKhongDat ?? vArr.filter((x: any) => ["2", "Không đạt", "KHONG_DAT"].includes(String(x ?? "").trim())).length
                const skippedCount = tciMetaObj?.countKhongLam ?? vArr.filter((x: any) => ["1", "Không làm", "KHONG_LAM"].includes(String(x ?? "").trim())).length
                const pendingCount = Math.max(0, 16 - (passedCount + failedCount + skippedCount))
                const isSigned = tciMetaObj?.signatureStatus === "SIGNED"
                const signedDateStr = tciMetaObj?.signedAt ? new Date(tciMetaObj.signedAt).toLocaleDateString("vi-VN") : ""
                const targetStudentId = sData?.id || student?.id || orientationData?.studentId

                return (
                  <div className="print-section p-2.5 bg-teal-50/40 rounded-xl border border-teal-200 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#003B3A]" />
                        <h3 className="text-[10.5px] font-black uppercase text-teal-950 tracking-wider">
                          3.2. Chi Tiết Khảo Sát Bộ Chuẩn Phát Triển Trẻ Em 5–6 Tuổi (TCI)
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[9.5px]">
                        <span className="font-bold text-teal-900">
                          GVBM phụ trách: {tciMetaObj?.signerName || tciSc.teacherName || "Giáo viên khảo sát"}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold text-[9px] border ${
                          isSigned
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-amber-100 text-amber-800 border-amber-300"
                        }`}>
                          <ShieldCheck size={11} className={isSigned ? "text-emerald-700" : "text-amber-700"} />
                          <span>{isSigned ? `Đã ký điện tử${signedDateStr ? ` (${signedDateStr})` : ""}` : "Bản nháp (Chưa ký)"}</span>
                        </span>
                        {targetStudentId && (
                          <a
                            href={`/api/tci/pdf?studentId=${encodeURIComponent(targetStudentId)}&format=pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="print:hidden px-2 py-0.5 rounded-full bg-[#003B3A] hover:bg-[#005250] text-white font-bold"
                          >
                            Mở PDF phiếu TCI
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                      <div className="p-1.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[8.5px] font-bold text-emerald-700 block">Tiêu chí Đạt</span>
                        <span className="text-[11px] font-black text-emerald-800">{passedCount}/16</span>
                      </div>
                      <div className="p-1.5 bg-white rounded-lg border border-rose-200">
                        <span className="text-[8.5px] font-bold text-rose-700 block">Không đạt</span>
                        <span className="text-[11px] font-black text-rose-800">{failedCount}/16</span>
                      </div>
                      <div className="p-1.5 bg-white rounded-lg border border-amber-200">
                        <span className="text-[8.5px] font-bold text-amber-700 block">Không làm</span>
                        <span className="text-[11px] font-black text-amber-800">{skippedCount}/16</span>
                      </div>
                      <div className="p-1.5 bg-white rounded-lg border border-slate-200">
                        <span className="text-[8.5px] font-bold text-slate-500 block">Chưa đánh giá</span>
                        <span className="text-[11px] font-black text-slate-700">{pendingCount}/16</span>
                      </div>
                    </div>

                    {humanComments.length > 0 && (
                      <div className="p-2 bg-white rounded-lg border border-teal-200/80 text-[10px]">
                        <span className="font-black uppercase text-teal-900 text-[9px] block">Nhận xét &amp; Đề xuất từ GVBM:</span>
                        <p className="text-slate-800 mt-0.5 break-words">{humanComments.join(" | ")}</p>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* MỤC 4: QUYẾT ĐỊNH CỦA HỘI ĐỒNG TUYỂN SINH & THẨM ĐỊNH QLCM */}
              <div className="print-section p-2.5 bg-teal-50/50 rounded-xl border border-teal-200 text-xs space-y-2 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
                    <h2 className="text-[11px] font-black uppercase text-teal-950 tracking-wider">
                      4. Quyết Định Của Hội Đồng Tuyển Sinh
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {verificationInfo && (
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[9.5px] border ${
                        verificationInfo.status === "VERIFIED"
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : verificationInfo.status === "REJECTED"
                          ? "bg-rose-100 text-rose-800 border-rose-300"
                          : "bg-amber-100 text-amber-800 border-amber-300"
                      }`}>
                        {verificationInfo.status === "VERIFIED" ? "✓ QLCM Đã Thẩm Định" : verificationInfo.status === "REJECTED" ? "✕ Yêu Cầu Bổ Sung" : "⏳ Chờ Thẩm Định"}
                      </span>
                    )}

                    <span className="px-2.5 py-0.5 rounded-full bg-teal-800 text-white font-black text-[10px]">
                      Kết quả xét tuyển: {sData?.admissionResult || "Chờ phê duyệt"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5 text-[10.5px]">
                  <div className="p-2 bg-white rounded-lg border border-teal-200/80">
                    <span className="text-slate-500 text-[9.5px] block font-semibold">Kết quả xét tuyển &amp; Người phê duyệt:</span>
                    <p className={`font-black mt-0.5 ${sData?.admissionResult ? "text-teal-950" : "text-amber-700"}`}>
                      {sData?.admissionResult || "Chờ phê duyệt"}
                    </p>
                    <span className="text-[9.5px] text-slate-600 block mt-0.5">
                      Người duyệt: <strong>{resolvedSigners.councilDirector.approverLabel}</strong>
                    </span>
                  </div>

                  <div className="p-2 bg-white rounded-lg border border-teal-200/80">
                    <span className="text-slate-500 text-[9.5px] block font-semibold uppercase">Ý kiến / Ghi chú Hội đồng Tuyển sinh:</span>
                    <p className="text-slate-900 font-medium mt-0.5">
                      {gdcsData?.gdcsGeneralNote || "Đồng ý tiếp nhận học sinh theo đúng quy chế tuyển sinh của Hệ thống Giáo dục Sky-Line."}
                    </p>
                  </div>

                  <div className="p-2 bg-white rounded-lg border border-teal-200/80">
                    <span className="text-slate-500 text-[9.5px] block font-semibold uppercase">Thẩm định Chuyên môn (QLCM):</span>
                    <p className="text-slate-900 font-medium mt-0.5">
                      {verificationInfo?.notes || "Hồ sơ khảo sát và phỏng vấn định hướng đầy đủ, đúng quy trình."}
                    </p>
                  </div>
                </div>
              </div>

              {/* REPORT FOOTER SIGNATURES */}
              <div className="print-section pt-2 border-t border-slate-300 text-xs">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="flex flex-col items-center justify-between min-h-[90px]">
                    <span className="text-[9.5px] font-black uppercase text-slate-600 block">
                      GIÁO VIÊN KHẢO SÁT / ĐỊNH HƯỚNG
                    </span>
                    {resolvedSigners.examinerOrientation.hasDigitalSign ? (
                      <div className="p-1.5 rounded-lg border-2 border-emerald-600 bg-emerald-50/60 text-center w-full max-w-[205px] shadow-2xs my-1">
                        <div className="text-[8px] font-black uppercase tracking-wider text-emerald-800 flex items-center justify-center gap-1">
                          <ShieldCheck size={11} className="text-emerald-700" />
                          <span>KÝ ĐIỆN TỬ SQMS</span>
                        </div>
                        <div className="text-[10.5px] font-black text-[#003B3A] my-0.5 truncate">
                          {resolvedSigners.examinerOrientation.digitalSignName}
                        </div>
                        <div className="text-[7.5px] text-slate-500 font-mono">
                          {resolvedSigners.examinerOrientation.digitalSignTime}
                        </div>
                        <div className="text-[7px] text-emerald-700 font-mono truncate mt-0.5">
                          {resolvedSigners.examinerOrientation.digitalSignHash}
                        </div>
                      </div>
                    ) : (
                      <div className="pt-6">
                        <strong className="text-slate-900 text-[11px] block font-bold">
                          {resolvedSigners.examinerOrientation.primaryName}
                        </strong>
                        <span className="text-[9px] text-slate-400 italic block">
                          {resolvedSigners.examinerOrientation.roleSubtitle}
                        </span>
                      </div>
                    )}
                    {resolvedSigners.examinerOrientation.additionalExaminers.length > 0 && (
                      <span className="text-[8px] text-slate-500 block mt-0.5 leading-tight">
                        Phối hợp KS: {resolvedSigners.examinerOrientation.additionalExaminers.join(", ")}
                      </span>
                    )}
                  </div>

                  <div className="space-y-10">
                    <span className="text-[9.5px] font-black uppercase text-slate-600 block">
                      QUẢN LÝ CHUYÊN MÔN
                    </span>
                    <div>
                      <strong className="text-slate-900 text-[11px] block font-bold">
                        {resolvedSigners.qlcm.displayName}
                      </strong>
                      <span className="text-[9px] text-slate-400 italic block">
                        {resolvedSigners.qlcm.subtitle}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-10">
                    <span className="text-[9.5px] font-black uppercase text-slate-600 block">
                      HỘI ĐỒNG TUYỂN SINH / GIÁM ĐỐC CƠ SỞ
                    </span>
                    <div>
                      <strong className="text-slate-900 text-[11px] block font-bold">
                        {resolvedSigners.councilDirector.displayName}
                      </strong>
                      <span className="text-[9px] text-slate-400 italic block">
                        {resolvedSigners.councilDirector.subtitle}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-center text-[8.5px] text-slate-400 italic pt-3 border-t border-slate-100 mt-2">
                  Hồ sơ khảo sát, định hướng &amp; xét duyệt đầu vào chuẩn hóa Hệ thống Giáo dục Sky-Line &bull; Phân hóa theo 12 khối lớp &bull; Mã hồ sơ: {student?.studentCode || student?.id?.substring(0, 12)}
                </div>
              </div>

            </div>
          )}
        </div>

        {isPvdhFormOpen && (
          <PvdhOrientationModal
            isOpen={isPvdhFormOpen}
            onClose={() => setIsPvdhFormOpen(false)}
            student={pvdhState?.student || sData}
            onSuccess={() => {
              refreshPvdhState()
            }}
          />
        )}
      </div>
    </div>
  )
}
