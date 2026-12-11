"use client"
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";

import React, { useState, useEffect, useMemo } from "react"
import {
  FileSpreadsheet,
  Printer,
  Search,
  ShieldCheck,
  PenTool,
  Download,
  Sliders,
  BookOpen,
  Globe2,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import * as XLSX from "xlsx"
import toast from "react-hot-toast"
import {
  StudentSurveyReportModal,
  REPORT_PERIOD_OPTIONS,
  REPORT_TEMPLATE_OPTIONS,
  ReportTemplateType,
} from "@/app/teacher/diem-lop-chu-nhiem/components/StudentSurveyReportModal"
import {
  CURRICULUM_GROUP_META,
  CurriculumGroupId,
  ReportProgramScope,
  countSubjectsByCurriculum,
  getClassProgramShortLabel,
  groupSubjectsByCurriculum,
  resolveClassProgramType,
  resolveSubjectCurriculumGroup,
} from "@/lib/gradebook/reportCardCurriculum"

interface ClassItem {
  id: string
  className: string
  grade: string
  educationSystem?: string
  academicYearId: string
  campusId: string
  campus?: { id: string; campusCode: string; campusName: string } | null
  homeroomTeacherId?: string | null
  homeroomTeacherName?: string
  studentCount?: number
}

interface XuatBangDiemAdminClientProps {
  academicYears: any[]
  activeYearId: string
  campuses: any[]
  classes: ClassItem[]
  isSubjectScoped?: boolean
}

function resolveGradeNumber(gradeStr?: string, className?: string): number {
  const fromGrade = String(gradeStr || "").match(/(\d+)/)
  if (fromGrade) return parseInt(fromGrade[1], 10)
  const fromName = String(className || "").match(/^(\d+)/)
  if (fromName) return parseInt(fromName[1], 10)
  return 0
}

function resolveLevelFromClass(cls: ClassItem): "TIEU_HOC" | "THCS" | "THPT" | "OTHER" {
  const num = resolveGradeNumber(cls.grade, cls.className)
  if (num >= 1 && num <= 5) return "TIEU_HOC"
  if (num >= 6 && num <= 9) return "THCS"
  if (num >= 10 && num <= 12) return "THPT"
  return "OTHER"
}

const GROUP_STYLES: Record<
  CurriculumGroupId,
  {
    borderAccent: string
    headerBg: string
    badgeClass: string
    pillClass: string
    icon: React.ComponentType<{ className?: string }>
  }
> = {
  MOET: {
    borderAccent: "border-l-[#003B3A]",
    headerBg: "bg-[#F1F5F9]/80",
    badgeClass: "bg-[#003B3A] text-white",
    pillClass: "bg-slate-100 text-[#003B3A] border-slate-200",
    icon: BookOpen,
  },
  BILINGUAL: {
    borderAccent: "border-l-[#008B85]",
    headerBg: "bg-[#F0FDFA]",
    badgeClass: "bg-[#008B85] text-white",
    pillClass: "bg-[#F0FDFA] text-[#00736E] border-teal-200",
    icon: Globe2,
  },
  SKL: {
    borderAccent: "border-l-[#059669]",
    headerBg: "bg-emerald-50/70",
    badgeClass: "bg-[#059669] text-white",
    pillClass: "bg-emerald-50 text-[#059669] border-emerald-200",
    icon: Sparkles,
  },
}

export function XuatBangDiemAdminClient({
  academicYears,
  activeYearId,
  campuses,
  classes,
  isSubjectScoped = false,
}: XuatBangDiemAdminClientProps) {
  const [selectedYearId, setSelectedYearId] = useState<string>("")
  const [selectedCampusId, setSelectedCampusId] = useState<string>("ALL")
  const [selectedLevel, setSelectedLevel] = useState<"ALL" | "TIEU_HOC" | "THCS" | "THPT">("ALL")
  const [selectedClassProgram, setSelectedClassProgram] = useState<"ALL" | "MOET" | "BILINGUAL">("ALL")
  const [selectedGrade, setSelectedGrade] = useState<string>("ALL")
  const [selectedClassId, setSelectedClassId] = useState<string>("")
  const [selectedPeriod, setSelectedPeriod] = useState<string>("GK1")
  const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplateType>("DETAILED_CONFIG")
  const [selectedProgramScope, setSelectedProgramScope] = useState<ReportProgramScope>("ALL")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [showSubjectConfigPanel, setShowSubjectConfigPanel] = useState<boolean>(true)

  const [loading, setLoading] = useState<boolean>(false)
  const [reportData, setReportData] = useState<any>(null)

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [modalStudentId, setModalStudentId] = useState<string>("")

  // Filter classes by year, campus, level, class program
  const classesForFilters = useMemo(() => {
    return classes.filter((cls) => {
      if (selectedYearId && cls.academicYearId && cls.academicYearId !== selectedYearId) return false
      if (selectedCampusId !== "ALL" && cls.campusId !== selectedCampusId) return false
      if (selectedLevel !== "ALL" && resolveLevelFromClass(cls) !== selectedLevel) return false
      if (selectedClassProgram !== "ALL") {
        const pType = resolveClassProgramType({
          className: cls.className,
          educationSystem: cls.educationSystem,
        })
        if (pType !== selectedClassProgram) return false
      }
      return true
    })
  }, [classes, selectedYearId, selectedCampusId, selectedLevel, selectedClassProgram])

  const availableGrades = useMemo(() => {
    const nums = new Set<number>()
    classesForFilters.forEach((cls) => {
      const n = resolveGradeNumber(cls.grade, cls.className)
      if (n >= 1 && n <= 12) nums.add(n)
    })
    return Array.from(nums).sort((a, b) => a - b)
  }, [classesForFilters])

  const filteredClasses = useMemo(() => {
    return classesForFilters.filter((cls) => {
      if (selectedGrade !== "ALL") {
        const n = resolveGradeNumber(cls.grade, cls.className)
        if (String(n) !== selectedGrade) return false
      }
      return true
    })
  }, [classesForFilters, selectedGrade])

  // Keep selectedClassId valid when filters change
  useEffect(() => {
    if (filteredClasses.length === 0) {
      setSelectedClassId("")
      return
    }
    const exists = filteredClasses.some((c) => c.id === selectedClassId)
    if (!exists) {
      setSelectedClassId(filteredClasses[0].id)
    }
  }, [filteredClasses, selectedClassId])

  // Reset program scope to ALL when switching class if current scope has 0 subjects
  useEffect(() => {
    setSelectedProgramScope("ALL")
  }, [selectedClassId])

  // Auto-switch template when period changes to HK1/HK2/CN
  const handlePeriodChange = (periodCode: string) => {
    setSelectedPeriod(periodCode)
    if (["HK1", "HK2", "CN"].includes(periodCode)) {
      setSelectedTemplate("CIRCULAR_TERM")
    } else if (selectedTemplate === "CIRCULAR_TERM") {
      setSelectedTemplate("DETAILED_CONFIG")
    }
  }

  // Fetch class report card dataset from /api/teacher/homeroom-grades
  useEffect(() => {
    if (!selectedClassId) {
      setReportData(null)
      return
    }
    let cancelled = false
    const fetchClassGrades = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          classId: selectedClassId,
          academicYearId: selectedYearId,
          evaluationPeriod: selectedPeriod,
          scope: "campus",
        })
        const res = await fetch(`/api/teacher/homeroom-grades?${params.toString()}`)
        const json = await res.json()
        if (!cancelled) {
          if (json.success) {
            setReportData(json.data || json)
          } else {
            toast.error(json.error || "Không thể tải dữ liệu bảng điểm lớp")
            setReportData(null)
          }
        }
      } catch {
        if (!cancelled) {
          toast.error("Lỗi kết nối máy chủ khi tải bảng điểm")
          setReportData(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchClassGrades()
    return () => {
      cancelled = true
    }
  }, [selectedClassId, selectedYearId, selectedPeriod])

  const currentClassObj = useMemo(
    () => filteredClasses.find((c) => c.id === selectedClassId) || null,
    [filteredClasses, selectedClassId]
  )

  const currentYearObj = useMemo(
    () => academicYears.find((y) => y.id === selectedYearId) || null,
    [academicYears, selectedYearId]
  )

  const periodOption = useMemo(
    () =>
      REPORT_PERIOD_OPTIONS.find((p) => p.code === selectedPeriod) || {
        code: selectedPeriod,
        label: `Kỳ đánh giá ${selectedPeriod}`,
      },
    [selectedPeriod]
  )

  const allSubjects: any[] = reportData?.subjects || []
  const ctqtData = reportData?.ctqtData || null
  const ctqtSubjects: any[] = Array.isArray(ctqtData?.subjects) ? ctqtData.subjects : []
  const hasCtqtSubjects = ctqtSubjects.length > 0
  const students: any[] = reportData?.studentMatrix || []
  const homeroomSignatureProfile = reportData?.homeroomSignatureProfile || null
  const homeroomTeacherName =
    reportData?.classInfo?.homeroomTeacherName ||
    reportData?.homeroomTeacher?.teacherName ||
    currentClassObj?.homeroomTeacherName ||
    "Chưa phân công GVCN"

  const classProgramType = useMemo(
    () =>
      resolveClassProgramType({
        className: reportData?.classInfo?.className || currentClassObj?.className,
        educationSystem: reportData?.classInfo?.educationSystem || currentClassObj?.educationSystem,
        programType: reportData?.classInfo?.programType,
        hasBilingualAssignmentsOrGrades:
          hasCtqtSubjects || allSubjects.some((s) => resolveSubjectCurriculumGroup(s) === "BILINGUAL"),
      }),
    [reportData, currentClassObj, allSubjects, hasCtqtSubjects]
  )

  const groupCounts = useMemo(() => {
    const base = countSubjectsByCurriculum(allSubjects)
    return {
      ...base,
      BILINGUAL: hasCtqtSubjects ? ctqtSubjects.length : base.BILINGUAL,
    }
  }, [allSubjects, hasCtqtSubjects, ctqtSubjects.length])

  const totalAllSubjectsCount = groupCounts.MOET + groupCounts.BILINGUAL + groupCounts.SKL

  const groupedSubjectSections = useMemo(() => {
    const baseSections = groupSubjectsByCurriculum(allSubjects, selectedProgramScope)
    if (!hasCtqtSubjects) return baseSections

    const withoutLegacyBilingual = baseSections.filter((s) => s.groupId !== "BILINGUAL")
    if (selectedProgramScope === "ALL" || selectedProgramScope === "BILINGUAL") {
      const ctqtSection = {
        groupId: "BILINGUAL" as CurriculumGroupId,
        meta: {
          ...CURRICULUM_GROUP_META.BILINGUAL,
          label: "Chương trình Quốc tế (Sổ điểm CTQT)",
          description: `Đồng bộ trực tiếp từ Sổ điểm CTQT — Học kỳ ${ctqtData?.semester || 1} (${ctqtData?.levelNameVi || ""})`,
        },
        subjects: ctqtSubjects.map((cSub: any) => ({
          id: `ctqt_${cSub.code}`,
          isCtqt: true,
          code: cSub.code,
          name: `${cSub.nameEn} — ${cSub.nameVi}`,
          nameEn: cSub.nameEn,
          nameVi: cSub.nameVi,
          teacherName: cSub.teacherName || "Chưa phân công",
          gradedCount: cSub.gradedCount || 0,
          totalStudents: cSub.totalStudents || students.length,
          reviewStatus: cSub.reviewStatus || "DRAFT",
          config: {
            evaluationMode: cSub.isQualitative ? "RATING_ONLY" : "SCORE",
            columnNames: Array.isArray(cSub.scoreColumns)
              ? cSub.scoreColumns.map((col: any) => col.shortLabel)
              : ["KTTX", "GK", "CK", "GPA"],
          },
        })),
      }
      const ordered = [
        ...withoutLegacyBilingual.filter((s) => s.groupId === "MOET"),
        ctqtSection,
        ...withoutLegacyBilingual.filter((s) => s.groupId === "SKL"),
      ]
      return ordered
    }
    return withoutLegacyBilingual
  }, [allSubjects, selectedProgramScope, hasCtqtSubjects, ctqtSubjects, ctqtData, students.length])

  const visibleSubjects = useMemo(
    () => groupedSubjectSections.flatMap((sec) => sec.subjects),
    [groupedSubjectSections]
  )

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (st: any) =>
        String(st.studentName || "").toLowerCase().includes(q) ||
        String(st.studentCode || "").toLowerCase().includes(q)
    )
  }, [students, searchQuery])

  const classAverageScore = useMemo(() => {
    const validAvgs = students
      .map((st: any) => st.gpa ?? st.avgScore)
      .filter((v: any) => typeof v === "number" && !isNaN(v) && v > 0)
    if (validAvgs.length === 0) return null
    return Math.round((validAvgs.reduce((a: number, b: number) => a + b, 0) / validAvgs.length) * 10) / 10
  }, [students])

  const handleOpenStudentReport = (studentId?: string) => {
    const targetId = studentId || filteredStudents[0]?.studentId || students[0]?.studentId || ""
    setModalStudentId(targetId)
    setIsModalOpen(true)
  }

  const handleExportClassExcel = () => {
    if (!reportData || students.length === 0) {
      toast.error("Chưa có dữ liệu học sinh để xuất Excel")
      return
    }

    const wb = XLSX.utils.book_new()
    const className = reportData?.classInfo?.className || currentClassObj?.className || "Lop"
    const yearName = currentYearObj?.name || currentYearObj?.yearName || currentSchoolYearLabel()
    const scopeLabel =
      selectedProgramScope === "ALL"
        ? "Đầy đủ các chương trình của lớp"
        : CURRICULUM_GROUP_META[selectedProgramScope].label

    // Sheet 1: Bảng tổng hợp điểm & nhận xét phân loại theo Nhóm chương trình
    const headerRow1 = [
      `BẢNG ĐIỂM MÔN HỌC - ${periodOption.label.toUpperCase()} | LỚP: ${className} (${getClassProgramShortLabel(classProgramType)}) | NĂM HỌC: ${yearName}`,
    ]
    const headerRow2 = [
      `GVCN: ${homeroomTeacherName} | Phạm vi xuất: ${scopeLabel} | Mẫu xuất: ${
        REPORT_TEMPLATE_OPTIONS.find((t) => t.code === selectedTemplate)?.shortLabel || ""
      }`,
    ]
    const tableHeaders: string[] = ["STT", "Mã học sinh", "Họ và tên học sinh", "Ngày sinh"]

    visibleSubjects.forEach((sub: any) => {
      const grp = CURRICULUM_GROUP_META[resolveSubjectCurriculumGroup(sub)].shortLabel
      const sName = sub.name || sub.subjectName || ""
      const gvbm = sub.teacherName || sub.config?.teacherName || "Chưa phân công"
      tableHeaders.push(`[${grp}] ${sName} (${gvbm}) - Điểm/Mức đạt`)
      tableHeaders.push(`[${grp}] ${sName} - Điểm thành phần`)
      tableHeaders.push(`[${grp}] ${sName} - Nhận xét GVBM`)
    })
    tableHeaders.push("ĐTB các môn", "Nhận xét của GVCN")

    const rows = filteredStudents.map((st: any, idx: number) => {
      const row: any[] = [
        idx + 1,
        st.studentCode || "",
        st.studentName || "",
        st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "",
      ]
      visibleSubjects.forEach((sub: any) => {
        if (sub.isCtqt) {
          const cg = st.ctqtGrades?.[sub.code]
          const mainScore =
            cg?.gpaScore ?? cg?.midTermScore ?? cg?.endTermScore ?? cg?.ieltsScore ?? null
          const progArr: any[] = Array.isArray(cg?.progressScores) ? cg.progressScores : []
          const compParts = [
            progArr.length > 0 ? `KTTX: ${progArr.join(", ")}` : "",
            cg?.midTermScore !== null && cg?.midTermScore !== undefined ? `GK: ${cg.midTermScore}` : "",
            cg?.endTermScore !== null && cg?.endTermScore !== undefined ? `CK: ${cg.endTermScore}` : "",
          ].filter(Boolean)
          const remarkStr = [cg?.commentEn, cg?.commentVi].filter(Boolean).join(" | ")
          row.push(mainScore !== null && mainScore !== undefined ? String(mainScore) : "", compParts.join(" | "), remarkStr)
          return
        }
        const sg = st.subjectGrades?.[sub.id]
        const scoreStr =
          sg?.score !== null && sg?.score !== undefined
            ? String(sg.score)
            : sg?.ratingValue
              ? String(sg.ratingValue)
              : ""
        const compStr =
          Array.isArray(sg?.formattedComponents) && sg.formattedComponents.length > 0
            ? sg.formattedComponents.map((fc: any) => `${fc.label}: ${fc.value}`).join(" | ")
            : ""
        const remarkStr = sg?.remark || ""
        row.push(scoreStr, compStr, remarkStr)
      })
      const stAvg = st.gpa ?? st.avgScore
      row.push(
        stAvg !== null && stAvg !== undefined && stAvg > 0 ? stAvg : "",
        st.teacherRemark || st.exchange?.teacherRemark || st.termSummary?.notes || st.termSummary?.generalRemark || ""
      )
      return row
    })

    const wsSummary = XLSX.utils.aoa_to_sheet([headerRow1, headerRow2, [], tableHeaders, ...rows])
    XLSX.utils.book_append_sheet(wb, wsSummary, `BangDiem_${selectedPeriod}`)

    // Sheet 2: Danh mục Môn học & GVBM giảng dạy phân loại theo Nhóm chương trình
    const subjectConfigHeaders = [
      "STT",
      "Nhóm chương trình",
      "Mã môn",
      "Tên môn học",
      "Giáo viên bộ môn (GVBM)",
      "Phương thức đánh giá kỳ này",
      "Các cột điểm thành phần",
      "Cột điểm tổng hợp",
      "Cột xếp loại / Mức đạt",
    ]
    const subjectConfigRows = visibleSubjects.map((sub: any, i: number) => {
      const cfg = sub.config || {}
      const grpMeta = CURRICULUM_GROUP_META[resolveSubjectCurriculumGroup(sub)]
      return [
        i + 1,
        grpMeta.label,
        sub.code || sub.subjectCode || "",
        sub.name || sub.subjectName || "",
        sub.teacherName || cfg.teacherName || "Chưa phân công",
        cfg.evaluationModeLabel || "Điểm số & Nhận xét",
        Array.isArray(cfg.columnNames) && cfg.columnNames.length > 0
          ? cfg.columnNames.join(", ")
          : "Theo cấu hình mặc định",
        cfg.hasCompositeColumn ? cfg.compositeColumnName || "ĐTB" : "Không dùng",
        cfg.hasRatingColumn ? cfg.ratingColumnName || "Mức đạt" : "Không dùng",
      ]
    })
    const wsSubjects = XLSX.utils.aoa_to_sheet([subjectConfigHeaders, ...subjectConfigRows])
    XLSX.utils.book_append_sheet(wb, wsSubjects, "CauHinhMon_GVBM")

    const scopeSuffix = selectedProgramScope === "ALL" ? "" : `_${selectedProgramScope}`
    XLSX.writeFile(wb, `Bang_Diem_Mon_Hoc_${className}_${selectedPeriod}${scopeSuffix}.xlsx`)
    toast.success(`Đã xuất Excel Bảng điểm lớp ${className} (${periodOption.label})`)
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-6 space-y-5">
      {/* Masthead Header — Sky-Line Academic Ledger */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-l-4 border-[#003B3A] pl-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#F0FDFA] text-[#003B3A] border border-teal-200">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#008B85]" />
                Sổ điểm - Nhận xét
              </span>
              {isSubjectScoped && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                  Phân quyền theo môn học phụ trách
                </span>
              )}
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-[#0F172A] tracking-tight mt-1">
              Xuất bảng điểm môn học & Ký số
            </h1>
            <p className="text-xs md:text-sm text-[#475569] mt-0.5">
              Phân tách rõ ràng Chương trình Bộ GD&ĐT, Chương trình Song ngữ & Quốc tế và Các môn Đặc thù Sky-Line theo từng lớp học, kèm cấu hình điểm kỳ và chữ ký số GVCN.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportClassExcel}
              disabled={loading || students.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-teal-100/80 border border-teal-200 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#008B85]" />
              Xuất Excel bảng điểm lớp
            </button>

            <button
              type="button"
              onClick={() => handleOpenStudentReport()}
              disabled={loading || students.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#004E4C] shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#5EEAD4]" />
              Xem trước, Ký số & In Bảng điểm (PDF / A4)
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Configuration Bar — Sky-Line Academic Ledger */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-4">
        {/* Row 1: Class & Program Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Năm học */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">Năm học</label>
            <select
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#008B85]"
            >
              <option value="">-- Chọn năm học --</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name || y.yearName} {y.status === "ACTIVE" ? "(Hiện tại)" : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Cơ sở */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">Cơ sở</label>
            <select
              value={selectedCampusId}
              onChange={(e) => setSelectedCampusId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#008B85]"
            >
              <option value="ALL">Toàn hệ thống</option>
              {campuses.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.campusName}
                </option>
              ))}
            </select>
          </div>

          {/* Cấp học */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">Cấp học</label>
            <div className="grid grid-cols-4 bg-[#F1F5F9] p-0.5 rounded-lg h-9">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "TIEU_HOC", label: "TH" },
                { id: "THCS", label: "THCS" },
                { id: "THPT", label: "THPT" },
              ].map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  onClick={() => {
                    setSelectedLevel(lv.id as any)
                    setSelectedGrade("ALL")
                  }}
                  className={`text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    selectedLevel === lv.id
                      ? "bg-white text-[#003B3A] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {lv.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chương trình lớp (Bộ vs Song ngữ) */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">Hệ / Chương trình lớp</label>
            <div className="grid grid-cols-3 bg-[#F1F5F9] p-0.5 rounded-lg h-9">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "MOET", label: "CT Bộ" },
                { id: "BILINGUAL", label: "Song ngữ" },
              ].map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setSelectedClassProgram(pr.id as any)
                    setSelectedGrade("ALL")
                  }}
                  className={`text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    selectedClassProgram === pr.id
                      ? "bg-white text-[#003B3A] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>

          {/* Khối lớp */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">Khối lớp</label>
            <select
              value={selectedGrade}
              onChange={(e) => setSelectedGrade(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] tabular-nums focus:outline-none focus:border-[#008B85]"
            >
              <option value="ALL">Tất cả ({availableGrades.length} khối)</option>
              {availableGrades.map((g) => (
                <option key={g} value={String(g)}>
                  Khối {g}
                </option>
              ))}
            </select>
          </div>

          {/* Lớp học */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Lớp học ({filteredClasses.length})
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#008B85]/40 bg-[#F0FDFA]/40 text-xs font-bold text-[#003B3A] tabular-nums focus:outline-none focus:border-[#008B85]"
            >
              {filteredClasses.length === 0 ? (
                <option value="">Không có lớp phù hợp</option>
              ) : (
                filteredClasses.map((cls) => {
                  const pType = resolveClassProgramType({
                    className: cls.className,
                    educationSystem: cls.educationSystem,
                  })
                  const tag = pType === "BILINGUAL" ? "Song ngữ" : "CT Bộ"
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.className} {cls.campus?.campusCode ? `(${cls.campus.campusCode})` : ""} — {tag}
                    </option>
                  )
                })
              )}
            </select>
          </div>
        </div>

        {/* Row 2: Evaluation Period + Curriculum Scope + Template */}
        <div className="pt-3 border-t border-[#F1F5F9] grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Kỳ đánh giá / Học kỳ */}
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Kỳ đánh giá / Học kỳ
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_PERIOD_OPTIONS.map((p) => {
                const active = selectedPeriod === p.code
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => handlePeriodChange(p.code)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer ${
                      active
                        ? "bg-[#003B3A] text-white border-[#003B3A]"
                        : "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#F0FDFA] hover:border-teal-300"
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Phạm vi nhóm môn xuất */}
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Phạm vi nhóm môn hiển thị & xuất
            </label>
            <div className="flex flex-wrap gap-1.5 tabular-nums">
              {(
                [
                  { id: "ALL", label: `Tất cả (${totalAllSubjectsCount})`, count: totalAllSubjectsCount },
                  { id: "MOET", label: `CT Bộ (${groupCounts.MOET})`, count: groupCounts.MOET },
                  { id: "BILINGUAL", label: `Quốc tế (${groupCounts.BILINGUAL})`, count: groupCounts.BILINGUAL },
                  { id: "SKL", label: `Đặc thù SKL (${groupCounts.SKL})`, count: groupCounts.SKL },
                ] as Array<{ id: ReportProgramScope; label: string; count: number }>
              ).map((opt) => {
                const disabled = opt.id !== "ALL" && opt.count === 0
                const active = selectedProgramScope === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedProgramScope(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? "bg-[#008B85] text-white border-[#008B85]"
                        : "bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F0FDFA] hover:border-teal-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Chọn Mẫu điểm xuất */}
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Mẫu phiếu bảng điểm
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {REPORT_TEMPLATE_OPTIONS.map((tpl) => {
                const active = selectedTemplate === tpl.code
                return (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => setSelectedTemplate(tpl.code)}
                    title={tpl.description}
                    className={`text-left px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#F0FDFA] border-[#008B85] text-[#003B3A]"
                        : "bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-snug line-clamp-2">{tpl.shortLabel}</div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Ledger Strip — Class, Program Type, GVCN, Digital Signature & Subject Breakdown */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] tabular-nums">
          <div className="p-3.5">
            <div className="text-xs text-[#64748B]">Lớp đang chọn</div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-base font-bold text-[#003B3A]">
                {reportData?.classInfo?.className || currentClassObj?.className || "—"}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                  classProgramType === "BILINGUAL"
                    ? "bg-[#F0FDFA] text-[#00736E] border-teal-200"
                    : "bg-slate-100 text-[#003B3A] border-slate-200"
                }`}
              >
                {getClassProgramShortLabel(classProgramType)}
              </span>
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {reportData?.classInfo?.campusName || currentClassObj?.campus?.campusName || "Hệ thống Sky-Line"}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-[#64748B]">Giáo viên chủ nhiệm (GVCN)</div>
            <div className="text-sm font-bold text-[#0F172A] mt-0.5 truncate" title={homeroomTeacherName}>
              {homeroomTeacherName}
            </div>
            <div className="text-[11px] text-[#00736E] mt-0.5 font-medium">
              Nhận xét chung & ký số bảng điểm
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-[#64748B]">Chữ ký số GVCN</div>
            <div className="mt-1">
              {homeroomSignatureProfile?.visualAppearanceUrl || homeroomSignatureProfile?.signatureImageUrl ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-[#059669] border border-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Đã cấu hình chữ ký số
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-[#D97706] border border-amber-200">
                  <PenTool className="w-3.5 h-3.5" />
                  Ký trực tiếp khi xuất
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-[#64748B]">Kỳ đánh giá / Học kỳ</div>
            <div className="text-sm font-bold text-[#003B3A] mt-0.5">{periodOption.label}</div>
            <div className="text-[11px] text-[#64748B] mt-0.5 truncate">
              {selectedProgramScope === "ALL"
                ? "Xuất đầy đủ các nhóm môn"
                : `Lọc: ${CURRICULUM_GROUP_META[selectedProgramScope].shortLabel}`}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-[#64748B]">Sĩ số & ĐTB lớp</div>
            <div className="text-base font-bold text-[#0F172A] mt-0.5">
              {filteredStudents.length} <span className="text-xs font-normal text-[#64748B]">/ {students.length} HS</span>
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              ĐTB kỳ:{" "}
              <span className="font-semibold text-[#003B3A]">
                {classAverageScore !== null ? classAverageScore.toFixed(1) : "—"}
              </span>
            </div>
          </div>

          <div className="p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-[#64748B]">Phân bổ môn học</span>
              <button
                type="button"
                onClick={() => setShowSubjectConfigPanel((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#008B85] hover:underline cursor-pointer"
              >
                {showSubjectConfigPanel ? (
                  <>
                    Thu gọn <ChevronUp className="w-3 h-3" />
                  </>
                ) : (
                  <>
                    Chi tiết <ChevronDown className="w-3 h-3" />
                  </>
                )}
              </button>
            </div>
            <div className="text-base font-bold text-[#003B3A] mt-0.5">
              {visibleSubjects.length} <span className="text-xs font-normal text-[#64748B]">môn hiển thị</span>
            </div>
            <div className="flex flex-wrap items-center gap-1 mt-1 text-[10.5px]">
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#003B3A] font-semibold">
                Bộ: {groupCounts.MOET}
              </span>
              {groupCounts.BILINGUAL > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#F0FDFA] text-[#00736E] font-semibold">
                  SN: {groupCounts.BILINGUAL}
                </span>
              )}
              {groupCounts.SKL > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#059669] font-semibold">
                  SKL: {groupCounts.SKL}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Categorized Subject & GVBM Configuration Panel */}
        {showSubjectConfigPanel && groupedSubjectSections.length > 0 && (
          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="text-xs font-semibold text-[#003B3A] flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#008B85]" />
                Cấu hình môn học & Giáo viên bộ môn (GVBM) phân loại theo Chương trình — {periodOption.label}
              </div>
              <span className="text-[11px] text-[#64748B]">
                Thứ tự nhóm môn trên đây đồng bộ trực tiếp với Phiếu bảng điểm A4 / PDF / Excel
              </span>
            </div>

            <div className="space-y-3">
              {groupedSubjectSections.map((section) => {
                const st = GROUP_STYLES[section.groupId]
                const IconComp = st.icon
                return (
                  <div
                    key={section.groupId}
                    className={`bg-white rounded-xl border border-[#E2E8F0] border-l-4 ${st.borderAccent} overflow-hidden`}
                  >
                    <div className={`px-3.5 py-2 ${st.headerBg} border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2`}>
                      <div className="flex items-center gap-2">
                        <IconComp className="w-3.5 h-3.5 text-[#003B3A]" />
                        <span className="text-xs font-bold text-[#0F172A]">
                          {section.meta.roman}. {section.meta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${st.badgeClass}`}>
                          {section.subjects.length} môn
                        </span>
                      </div>
                      <span className="text-[11px] text-[#64748B] hidden md:inline">
                        {section.meta.description}
                      </span>
                    </div>

                    <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {section.subjects.map((sub: any) => {
                        const cfg = sub.config || {}
                        const gvbm = sub.teacherName || cfg.teacherName || "Chưa phân công"
                        const isUnassigned = gvbm === "Chưa phân công"
                        const cols =
                          Array.isArray(cfg.columnNames) && cfg.columnNames.length > 0
                            ? cfg.columnNames.join(", ")
                            : cfg.hasCompositeColumn
                              ? cfg.compositeColumnName || "Điểm tổng hợp"
                              : "Nhận xét / Mức đạt"

                        return (
                          <div
                            key={sub.id}
                            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]/60 px-2.5 py-2 flex flex-col justify-between gap-1"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-[#0F172A] leading-tight">
                                  {sub.name || sub.subjectName}
                                </span>
                                {sub.code && (
                                  <span className="text-[10px] text-[#64748B] ml-1 font-mono">
                                    ({sub.code})
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                                  cfg.evaluationMode === "RATING_ONLY"
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-[#F0FDFA] text-[#00736E] border-teal-200"
                                }`}
                              >
                                {cfg.evaluationMode === "RATING_ONLY"
                                  ? "Nhận xét"
                                  : cfg.evaluationMode === "SCORE_AND_RATING"
                                    ? "Điểm & Mức"
                                    : "Điểm số"}
                              </span>
                            </div>
                            <div className="text-[11px] flex items-center justify-between gap-2 text-[#475569]">
                              <span className="truncate" title={`GVBM: ${gvbm}`}>
                                GVBM:{" "}
                                <strong className={isUnassigned ? "text-amber-700 font-medium" : "text-[#0F172A]"}>
                                  {gvbm}
                                </strong>
                              </span>
                              <span className="text-[10px] text-[#64748B] truncate max-w-[105px]" title={cols}>
                                {cols}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Student Report Card Ledger Table — Sky-Line Academic Ledger Table Standard */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#003B3A]">
              Danh sách học sinh & Bảng điểm môn học — {periodOption.label}
            </h2>
            <p className="text-xs text-[#64748B]">
              Nhấn &ldquo;Xem & Xuất Bảng điểm&rdquo; ở từng học sinh để xem chi tiết phiếu điểm A4 phân nhóm theo chương trình, ký số và xuất PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã hoặc họ tên học sinh..."
                className="w-full h-8.5 pl-8 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#008B85]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                <th className="py-3 px-3 text-center text-[11px] font-semibold text-white whitespace-nowrap w-12">
                  STT
                </th>
                <th className="py-3 px-3 text-left text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Mã học sinh
                </th>
                <th className="py-3 px-3 text-left text-[11px] font-semibold text-white whitespace-nowrap">
                  Họ và tên học sinh
                </th>
                <th className="py-3 px-3 text-center text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Ngày sinh
                </th>
                <th className="py-3 px-3 text-left text-[11px] font-semibold text-teal-100 whitespace-nowrap min-w-[210px]">
                  Tiến độ kết quả theo chương trình
                </th>
                <th className="py-3 px-3 text-center text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                  ĐTB kỳ đánh giá
                </th>
                <th className="py-3 px-3 text-left text-[11px] font-semibold text-teal-100 whitespace-nowrap min-w-[280px]">
                  Điểm / Mức đạt tiêu biểu ({periodOption.code})
                </th>
                <th className="py-3 px-3 text-left text-[11px] font-semibold text-teal-100 whitespace-nowrap min-w-[200px]">
                  Nhận xét của GVCN
                </th>
                <th className="py-3 px-3 text-right text-[11px] font-semibold text-white whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-xs text-[#64748B]">
                    Đang tải dữ liệu Bảng điểm môn học của lớp...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-xs text-[#64748B]">
                    Không có học sinh nào trong lớp hoặc điều kiện lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st: any, idx: number) => {
                  const perGroupStats = groupedSubjectSections.map((sec) => {
                    let done = 0
                    const gradedItems: Array<{ id: string; name: string; val: any; teacherName: string }> = []
                    sec.subjects.forEach((sub: any) => {
                      if (sub.isCtqt) {
                        const cg = st.ctqtGrades?.[sub.code]
                        const val = cg?.gpaScore ?? cg?.midTermScore ?? cg?.endTermScore ?? cg?.ieltsScore ?? null
                        const hasProg = Array.isArray(cg?.progressScores) && cg.progressScores.some((v: any) => v !== null && v !== undefined && String(v).trim() !== "")
                        if ((val !== null && val !== "") || hasProg || cg?.commentEn || cg?.commentVi) {
                          done += 1
                          if (val !== null && val !== "") {
                            gradedItems.push({
                              id: sub.id,
                              name: sub.nameEn || sub.name,
                              val,
                              teacherName: sub.teacherName || "Chưa phân công",
                            })
                          }
                        }
                        return
                      }
                      const sg = st.subjectGrades?.[sub.id]
                      const val =
                        sg?.score !== null && sg?.score !== undefined
                          ? sg.score
                          : sg?.ratingValue
                            ? sg.ratingValue
                            : null
                      if (val !== null && val !== "") {
                        done += 1
                        gradedItems.push({
                          id: sub.id,
                          name: sub.name || sub.subjectName,
                          val,
                          teacherName: sg?.teacherName || sub.teacherName || "Chưa phân công",
                        })
                      }
                    })
                    return {
                      groupId: sec.groupId,
                      shortLabel: sec.meta.shortLabel,
                      done,
                      total: sec.subjects.length,
                      gradedItems,
                    }
                  })

                  const allGradedPreview = perGroupStats.flatMap((g) => g.gradedItems)
                  const stAvg = st.gpa ?? st.avgScore
                  const gvcnRemark =
                    st.teacherRemark ||
                    st.exchange?.teacherRemark ||
                    st.termSummary?.notes ||
                    st.termSummary?.generalRemark ||
                    ""

                  return (
                    <tr key={st.studentId} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3 text-center font-medium text-[#64748B] align-middle">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-[#334155] align-middle whitespace-nowrap">
                        {st.studentCode}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#0F172A] align-middle whitespace-nowrap">
                        {st.studentName}
                      </td>
                      <td className="py-3 px-3 text-center text-[#475569] align-middle whitespace-nowrap">
                        {st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "—"}
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <div className="flex flex-wrap gap-1.5">
                          {perGroupStats.map((gs) => {
                            const isComplete = gs.total > 0 && gs.done === gs.total
                            const gStyle = GROUP_STYLES[gs.groupId]
                            return (
                              <span
                                key={gs.groupId}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                  isComplete
                                    ? "bg-emerald-50 text-[#059669] border-emerald-200"
                                    : gs.done > 0
                                      ? gStyle.pillClass
                                      : "bg-slate-50 text-[#94A3B8] border-slate-200"
                                }`}
                              >
                                <span>{gs.groupId === "MOET" ? "Bộ" : gs.groupId === "BILINGUAL" ? "Song ngữ" : "SKL"}:</span>
                                <strong>
                                  {gs.done}/{gs.total}
                                </strong>
                              </span>
                            )
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                        {stAvg !== null && stAvg !== undefined && stAvg > 0 ? (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold ${
                              stAvg >= 8
                                ? "bg-emerald-50 text-[#059669]"
                                : stAvg >= 6.5
                                  ? "bg-[#F0FDFA] text-[#00736E]"
                                  : stAvg >= 5
                                    ? "bg-amber-50 text-[#D97706]"
                                    : "bg-rose-50 text-[#E11D48]"
                            }`}
                          >
                            {Number(stAvg).toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-middle">
                        {allGradedPreview.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {allGradedPreview.slice(0, 5).map((item) => (
                              <span
                                key={item.id}
                                title={`Môn: ${item.name} | GVBM: ${item.teacherName}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]"
                              >
                                <span className="font-medium text-[#475569]">{item.name}:</span>
                                <strong className="text-[#003B3A]">{item.val}</strong>
                              </span>
                            ))}
                            {allGradedPreview.length > 5 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] bg-[#F0FDFA] text-[#00736E] font-semibold">
                                +{allGradedPreview.length - 5} môn có điểm
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8] italic text-[11px]">Chưa có điểm nhập kỳ này</span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-middle text-[#334155] max-w-xs">
                        {gvcnRemark ? (
                          <p className="line-clamp-2 text-xs leading-relaxed" title={gvcnRemark}>
                            {gvcnRemark}
                          </p>
                        ) : (
                          <span className="text-[#94A3B8] italic">Chưa có nhận xét chung</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenStudentReport(st.studentId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#004E4C] transition-colors shadow-2xs cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#5EEAD4]" />
                          Xem & Xuất Bảng điểm
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reusable Student Report Card & Digital Signature Modal */}
      {isModalOpen && reportData && (
        <StudentSurveyReportModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          initialStudentId={modalStudentId}
          students={filteredStudents.length > 0 ? filteredStudents : students}
          subjects={allSubjects}
          ctqtData={ctqtData}
          currentClass={{
            id: selectedClassId,
            className: reportData?.classInfo?.className || currentClassObj?.className || "",
            grade: reportData?.classInfo?.grade || currentClassObj?.grade || "",
            educationSystem: reportData?.classInfo?.educationSystem || currentClassObj?.educationSystem || "",
            programType: classProgramType,
            campusName: reportData?.classInfo?.campusName || currentClassObj?.campus?.campusName || "",
          }}
          teacherName={homeroomTeacherName}
          academicYearName={
            reportData?.classInfo?.academicYearName || currentYearObj?.name || currentYearObj?.yearName || currentSchoolYearLabel(" - ")
          }
          selectedPeriod={selectedPeriod}
          periodLabel={periodOption.label}
          onChangePeriod={(newP) => handlePeriodChange(newP)}
          initialTemplate={selectedTemplate}
          initialProgramScope={selectedProgramScope}
          onChangeProgramScope={(newScope) => setSelectedProgramScope(newScope)}
          homeroomSignatureProfile={homeroomSignatureProfile}
        />
      )}
    </div>
  )
}
