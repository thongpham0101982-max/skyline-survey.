"use client"
import { confirmDialog } from "@/lib/confirmDialog";
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import { getDefaultAcademicYearClient } from "@/lib/academicYear"
import { useState, useMemo, useRef, useEffect } from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import * as XLSX from "xlsx"
import {
  User,
  RefreshCw,
  CalendarRange,
  RotateCcw,
  Save,
  FileSpreadsheet,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
  FileDown,
  Search,
  Trash2,
  SlidersHorizontal,
} from "lucide-react"
import {
  deleteAssignment,
  syncAllAssignmentsToTimetableAction,
  updateAssignmentWeeklyPeriods,
  batchSaveAssignmentsAction,
} from "./actions"
import {
  buildTeachingAssignmentsWorkbook,
  formatSemesterAssignmentsText,
  getTeacherLoginName,
} from "@/lib/timetable/teachingAssignmentExcel"
import { ImportAssignmentsModal } from "./ImportAssignmentsModal"

interface AssignmentItem {
  id: string
  teacherId: string
  classId: string
  className: string
  subjectId: string
  subjectCode?: string
  subjectName: string
  academicYearId: string
  semester: number
  weeklyPeriods?: number | null
  teacherRole?: string
}

interface SubjectGroupSummary {
  subjectName: string
  classes: Array<{ className: string; weeklyPeriods?: number | null }>
}

type SubjectCategoryKey = "MOET" | "BILINGUAL" | "SKL" | "OTHER"

const SUBJECT_CATEGORY_GROUPS: Array<{
  key: SubjectCategoryKey
  label: string
  shortLabel: string
}> = [
  { key: "MOET", label: "Chương trình Bộ GD&ĐT", shortLabel: "CT Bộ" },
  { key: "BILINGUAL", label: "Song ngữ & Quốc tế", shortLabel: "Song ngữ" },
  { key: "SKL", label: "Đặc thù Sky-Line", shortLabel: "Đặc thù" },
  { key: "OTHER", label: "Môn học khác", shortLabel: "Khác" },
]

function getSubjectCategoryKey(category?: string | null): SubjectCategoryKey {
  const tokens = String(category || "")
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
    .map((t) => (t === "INTERNATIONAL" ? "BILINGUAL" : t))
    .filter((t) => t !== "KSDV")

  if (tokens.includes("BILINGUAL")) return "BILINGUAL"
  if (tokens.includes("SKL")) return "SKL"
  if (tokens.includes("MOET") || tokens.length === 0) return "MOET"
  return "OTHER"
}

function isDualSubject(subj: any): boolean {
  if (!subj) return false
  const code = String(subj.subjectCode || "").trim().toUpperCase()
  const name = String(subj.subjectName || "").trim().toUpperCase()
  return code === "ESL" || name === "ESL" || name.includes("ENGLISH AS A SECOND LANGUAGE")
}

function slotKey(a: {
  teacherId: string
  classId: string
  subjectId: string
  academicYearId: string
  semester: number
}) {
  return `${a.teacherId}|${a.classId}|${a.subjectId}|${a.academicYearId}|${Number(a.semester)}`
}

export function TeachingClient({
  teachers,
  classes,
  subjects,
  years,
  departments,
  campuses = [],
  initialAssignments,
}: any) {
  // Top toolbar filters
  const [selectedYear, setSelectedYear] = useState(
    () => getDefaultAcademicYearClient(years)?.id || ""
  )
  const [selectedCampusId, setSelectedCampusId] = useState("")
  const [selectedLevel, setSelectedLevel] = useState("")
  const [selectedDeptId, setSelectedDeptId] = useState("")
  const [selectedTeacherGroup, setSelectedTeacherGroup] = useState<"ALL" | "GVVN" | "GVNN">("ALL")
  const [searchTeacher, setSearchTeacher] = useState("")

  // Right panel filters & state
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(
    () => teachers?.[0]?.id || null
  )
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => subjects?.[0]?.id || ""
  )
  const [searchSubject, setSearchSubject] = useState("")
  const [selectedSubjectCategory, setSelectedSubjectCategory] = useState<"ALL" | SubjectCategoryKey>("ALL")
  const [selectedGrade, setSelectedGrade] = useState("")
  const [rightPanelTab, setRightPanelTab] = useState<"matrix" | "details">("matrix")
  const [applyFullYear, setApplyFullYear] = useState(true)
  const [customWeeklyPeriods, setCustomWeeklyPeriods] = useState("")

  // Data state (saved vs draft)
  const [savedAssignments, setSavedAssignments] = useState<AssignmentItem[]>(
    initialAssignments || []
  )
  const [draftAssignments, setDraftAssignments] = useState<AssignmentItem[]>(
    initialAssignments || []
  )

  // Async action states
  const [savingBatch, setSavingBatch] = useState(false)
  const [syncingTimetable, setSyncingTimetable] = useState(false)
  const [loadingDelete, setLoadingDelete] = useState(false)
  const [excelMenuOpen, setExcelMenuOpen] = useState(false)
  const [importModalOpen, setImportModalOpen] = useState(false)

  const excelMenuRef = useRef<HTMLDivElement | null>(null)
  const teacherRowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (excelMenuRef.current && !excelMenuRef.current.contains(e.target as Node)) {
        setExcelMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const selectedYearObj = useMemo(
    () => (years || []).find((y: any) => y.id === selectedYear),
    [years, selectedYear]
  )

  // Extract levels for selected year
  const levels = useMemo(() => {
    const set = new Set<string>()
    ;(classes || [])
      .filter((c: any) => !selectedYear || c.academicYearId === selectedYear)
      .forEach((c: any) => {
        if (c.level) {
          const lvl = c.level.trim()
          if (
            [
              "nhà trẻ",
              "mẫu giáo bé",
              "mẫu giáo nhỡ",
              "mẫu giáo lớn",
              "mầm non",
              "mam non",
            ].includes(lvl.toLowerCase())
          ) {
            set.add("Mầm non")
          } else {
            set.add(lvl)
          }
        }
      })
    const LEVEL_ORDER: Record<string, number> = {
      "mầm non": 1,
      "tiểu học": 2,
      thcs: 3,
      thpt: 4,
    }
    return Array.from(set).sort((a, b) => {
      const oa = LEVEL_ORDER[a.toLowerCase()] ?? 99
      const ob = LEVEL_ORDER[b.toLowerCase()] ?? 99
      if (oa !== ob) return oa - ob
      return a.localeCompare(b)
    })
  }, [classes, selectedYear])

  // Filtered teachers
  const filteredTeachers = useMemo(() => {
    let list = teachers || []
    if (selectedTeacherGroup !== "ALL") {
      list = list.filter((t: any) => (t.teacherGroup || "GVVN") === selectedTeacherGroup)
    }
    if (selectedCampusId) {
      list = list.filter(
        (t: any) => t.campusId === selectedCampusId || t.campus?.id === selectedCampusId
      )
    }
    if (selectedDeptId) {
      list = list.filter(
        (t: any) =>
          t.departmentId === selectedDeptId ||
          (t.departmentAssignments || []).some((da: any) => da.departmentId === selectedDeptId)
      )
    }
    if (searchTeacher.trim()) {
      const q = searchTeacher.toLowerCase().trim()
      list = list.filter(
        (t: any) =>
          (t.teacherName || "").toLowerCase().includes(q) ||
          (t.teacherCode || "").toLowerCase().includes(q) ||
          getTeacherLoginName(t).toLowerCase().includes(q)
      )
    }
    return list
  }, [teachers, selectedTeacherGroup, selectedCampusId, selectedDeptId, searchTeacher])

  // Grades based on year, campus, and level
  const grades = useMemo(() => {
    const set = new Set<string>()
    ;(classes || [])
      .filter((c: any) => {
        if (selectedYear && c.academicYearId !== selectedYear) return false
        if (selectedCampusId && c.campusId !== selectedCampusId) return false
        if (selectedLevel) {
          const cLvl = (c.level || "").toLowerCase().trim()
          const sLvl = selectedLevel.toLowerCase().trim()
          if (sLvl === "mầm non") {
            return [
              "mầm non",
              "nhà trẻ",
              "mẫu giáo bé",
              "mẫu giáo nhỡ",
              "mẫu giáo lớn",
              "mam non",
            ].includes(cLvl)
          }
          return cLvl === sLvl
        }
        return true
      })
      .forEach((c: any) => {
        const g = (c.grade || "").trim()
        if (g && g.toLowerCase() !== "ko thấy") set.add(g)
      })

    const MN_ORDER: Record<string, number> = {
      "nhà trẻ 12-18 tháng": 1,
      "12 đến 18 tháng": 1,
      "nhà trẻ 18-24 tháng": 2,
      "18 đến 24 tháng": 2,
      "nhà trẻ 24-36 tháng": 3,
      "24 đến 36 tháng": 3,
      "nhà trẻ": 4,
      "mẫu giáo bé": 5,
      "3 đến 4 tuổi": 5,
      "mẫu giáo nhỡ": 6,
      "4 đến 5 tuổi": 6,
      "mẫu giáo lớn": 7,
      "5 đến 6 tuổi": 7,
    }

    return Array.from(set).sort((a, b) => {
      const aMn = MN_ORDER[a.toLowerCase()]
      const bMn = MN_ORDER[b.toLowerCase()]
      if (aMn !== undefined && bMn !== undefined) return aMn - bMn
      if (aMn !== undefined) return -1
      if (bMn !== undefined) return 1
      const na = parseInt(a, 10)
      const nb = parseInt(b, 10)
      if (!isNaN(na) && !isNaN(nb)) return na - nb
      return String(a).localeCompare(String(b))
    })
  }, [classes, selectedYear, selectedCampusId, selectedLevel])

  // Classes shown in the right-hand checklist
  const filteredClasses = useMemo(() => {
    let list = (classes || []).filter(
      (c: any) => !selectedYear || c.academicYearId === selectedYear
    )
    if (selectedCampusId) {
      list = list.filter((c: any) => c.campusId === selectedCampusId)
    }
    if (selectedLevel) {
      const sLvl = selectedLevel.toLowerCase().trim()
      list = list.filter((c: any) => {
        const cLvl = (c.level || "").toLowerCase().trim()
        if (sLvl === "mầm non") {
          return [
            "mầm non",
            "nhà trẻ",
            "mẫu giáo bé",
            "mẫu giáo nhỡ",
            "mẫu giáo lớn",
            "mam non",
          ].includes(cLvl)
        }
        return cLvl === sLvl
      })
    }
    if (selectedGrade) {
      list = list.filter(
        (c: any) => (c.grade || "").toLowerCase().trim() === selectedGrade.toLowerCase().trim()
      )
    }
    return list
  }, [classes, selectedYear, selectedCampusId, selectedLevel, selectedGrade])

  // Year classes for Excel import matching
  const yearClasses = useMemo(
    () => (classes || []).filter((c: any) => !selectedYear || c.academicYearId === selectedYear),
    [classes, selectedYear]
  )

  // Subject category counts for quick filter tabs
  const subjectCategoryCounts = useMemo(() => {
    const counts: Record<"ALL" | SubjectCategoryKey, number> = {
      ALL: (subjects || []).length,
      MOET: 0,
      BILINGUAL: 0,
      SKL: 0,
      OTHER: 0,
    }
    for (const s of subjects || []) {
      const k = getSubjectCategoryKey(s.category)
      counts[k]++
    }
    return counts
  }, [subjects])

  // Filtered subjects in the right-hand subject list
  const filteredSubjects = useMemo(() => {
    const q = searchSubject.toLowerCase().trim()
    return (subjects || []).filter((s: any) => {
      if (selectedSubjectCategory !== "ALL" && getSubjectCategoryKey(s.category) !== selectedSubjectCategory) {
        return false
      }
      if (!q) return true
      return (
        (s.subjectName || "").toLowerCase().includes(q) ||
        (s.subjectCode || "").toLowerCase().includes(q)
      )
    })
  }, [subjects, searchSubject, selectedSubjectCategory])

  // Group filtered subjects by category according to Subject Management configuration
  const groupedFilteredSubjects = useMemo(() => {
    return SUBJECT_CATEGORY_GROUPS.map((g) => ({
      ...g,
      items: filteredSubjects.filter((s: any) => getSubjectCategoryKey(s.category) === g.key),
    })).filter((g) => g.items.length > 0)
  }, [filteredSubjects])

  const selectedTeacher = useMemo(
    () => (teachers || []).find((t: any) => t.id === selectedTeacherId) || null,
    [teachers, selectedTeacherId]
  )

  const selectedSubjectObj = useMemo(
    () => (subjects || []).find((s: any) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  )

  const teacherNameById = useMemo(
    () => new Map<string, string>((teachers || []).map((t: any) => [t.id, t.teacherName])),
    [teachers]
  )

  // Compute pending diff between savedAssignments & draftAssignments for selectedYear
  const pendingDiff = useMemo(() => {
    const savedYear = savedAssignments.filter((a) => a.academicYearId === selectedYear)
    const draftYear = draftAssignments.filter((a) => a.academicYearId === selectedYear)

    const savedMap = new Map(savedYear.map((a) => [slotKey(a), a]))
    const draftMap = new Map(draftYear.map((a) => [slotKey(a), a]))

    const additions: AssignmentItem[] = []
    const removals: AssignmentItem[] = []
    const dirtyTeacherIds = new Set<string>()

    for (const [k, item] of draftMap.entries()) {
      const orig = savedMap.get(k)
      if (!orig || (orig.weeklyPeriods ?? null) !== (item.weeklyPeriods ?? null)) {
        additions.push(item)
        dirtyTeacherIds.add(item.teacherId)
      }
    }
    for (const [k, orig] of savedMap.entries()) {
      if (!draftMap.has(k)) {
        removals.push(orig)
        dirtyTeacherIds.add(orig.teacherId)
      }
    }

    return {
      additions,
      removals,
      totalChanges: additions.length + removals.length,
      dirtyTeacherIds,
    }
  }, [savedAssignments, draftAssignments, selectedYear])

  // Year draft assignments indexed by teacherId
  const yearDraftAssignments = useMemo(
    () => draftAssignments.filter((a) => a.academicYearId === selectedYear),
    [draftAssignments, selectedYear]
  )

  const assignmentsByTeacher = useMemo(() => {
    const map = new Map<string, AssignmentItem[]>()
    for (const a of yearDraftAssignments) {
      const arr = map.get(a.teacherId) || []
      arr.push(a)
      map.set(a.teacherId, arr)
    }
    return map
  }, [yearDraftAssignments])

  // Build table rows
  const tableData = useMemo(() => {
    return filteredTeachers.map((t: any) => {
      const tAssigns = assignmentsByTeacher.get(t.id) || []
      const buildSem = (sem: number) => {
        const semAssigns = tAssigns.filter((a) => Number(a.semester) === sem)
        const groupMap = new Map<string, SubjectGroupSummary>()
        let totalExplicitPeriods = 0
        for (const a of semAssigns) {
          if (!groupMap.has(a.subjectName)) {
            groupMap.set(a.subjectName, { subjectName: a.subjectName, classes: [] })
          }
          groupMap.get(a.subjectName)!.classes.push({
            className: a.className,
            weeklyPeriods: a.weeklyPeriods,
          })
          if (a.weeklyPeriods !== null && a.weeklyPeriods !== undefined) {
            totalExplicitPeriods += Number(a.weeklyPeriods) || 0
          }
        }
        return {
          groups: Array.from(groupMap.values()),
          rawItems: semAssigns,
          totalExplicitPeriods: Math.round(totalExplicitPeriods * 100) / 100,
        }
      }
      return {
        teacher: t,
        loginName: getTeacherLoginName(t),
        hk1: buildSem(1),
        hk2: buildSem(2),
        isDirty: pendingDiff.dirtyTeacherIds.has(t.id),
      }
    })
  }, [filteredTeachers, assignmentsByTeacher, pendingDiff.dirtyTeacherIds])

  const assignedTeacherCount = useMemo(
    () => tableData.filter((r: any) => r.hk1.groups.length > 0 || r.hk2.groups.length > 0).length,
    [tableData]
  )

  // Subject assignment counts for the selected teacher
  const subjectCountsForTeacher = useMemo(() => {
    const map = new Map<string, number>()
    if (!selectedTeacherId) return map
    const tAssigns = assignmentsByTeacher.get(selectedTeacherId) || []
    const bySubjClass = new Map<string, Set<string>>()
    for (const a of tAssigns) {
      if (!bySubjClass.has(a.subjectId)) bySubjClass.set(a.subjectId, new Set())
      bySubjClass.get(a.subjectId)!.add(a.classId)
    }
    for (const [subjId, clsSet] of bySubjClass.entries()) {
      map.set(subjId, clsSet.size)
    }
    return map
  }, [selectedTeacherId, assignmentsByTeacher])

  const selectedTeacherAssigns = useMemo(
    () => (selectedTeacherId ? assignmentsByTeacher.get(selectedTeacherId) || [] : []),
    [selectedTeacherId, assignmentsByTeacher]
  )

  // Toggle a single class/semester (or both semesters when applyFullYear is ON)
  const toggleClassSemester = (classObj: any, targetSem: 1 | 2, forcedChecked?: boolean) => {
    if (!selectedTeacher || !selectedSubjectObj || !selectedYear) return

    const teacherRole = selectedTeacher.teacherGroup === "GVNN" ? "GVNN" : "GVVN"
    const cleanPeriods = customWeeklyPeriods.trim().replace(/,/g, ".")
    const parsedPeriods =
      cleanPeriods === "" || Number.isNaN(Number(cleanPeriods))
        ? null
        : Math.max(0, Math.round(Number(cleanPeriods) * 100) / 100)
    const preserveOpposite = parsedPeriods !== null || isDualSubject(selectedSubjectObj)

    const semestersToToggle: Array<1 | 2> = applyFullYear ? [1, 2] : [targetSem]

    setDraftAssignments((prev) => {
      const currentlyChecked = prev.some(
        (a) =>
          a.teacherId === selectedTeacher.id &&
          a.classId === classObj.id &&
          a.subjectId === selectedSubjectObj.id &&
          a.academicYearId === selectedYear &&
          Number(a.semester) === targetSem
      )
      const nextChecked = forcedChecked !== undefined ? forcedChecked : !currentlyChecked

      let next = [...prev]

      for (const sem of semestersToToggle) {
        if (!nextChecked) {
          // Uncheck: remove only this teacher's assignment
          next = next.filter(
            (a) =>
              !(
                a.teacherId === selectedTeacher.id &&
                a.classId === classObj.id &&
                a.subjectId === selectedSubjectObj.id &&
                a.academicYearId === selectedYear &&
                Number(a.semester) === sem
              )
          )
        } else {
          // Check: remove conflicting assignments on the same slot (respecting ESL opposite group)
          next = next.filter((a) => {
            const sameSlot =
              a.classId === classObj.id &&
              a.subjectId === selectedSubjectObj.id &&
              a.academicYearId === selectedYear &&
              Number(a.semester) === sem
            if (!sameSlot) return true
            if (a.teacherId === selectedTeacher.id) return false
            if (preserveOpposite) {
              return (a.teacherRole || "GVVN") !== teacherRole
            }
            return false
          })

          next.push({
            id: `draft-${selectedTeacher.id}-${classObj.id}-${selectedSubjectObj.id}-${selectedYear}-${sem}`,
            teacherId: selectedTeacher.id,
            classId: classObj.id,
            className: classObj.className,
            subjectId: selectedSubjectObj.id,
            subjectCode: selectedSubjectObj.subjectCode || "",
            subjectName: selectedSubjectObj.subjectName,
            academicYearId: selectedYear,
            semester: sem,
            weeklyPeriods: parsedPeriods,
            teacherRole,
          })
        }
      }
      return next
    })
  }

  // Toggle all visible classes for a semester column
  const toggleAllClassesForSemester = (targetSem: 1 | 2) => {
    if (!selectedTeacher || !selectedSubjectObj || filteredClasses.length === 0) return
    const allChecked = filteredClasses.every((c: any) =>
      yearDraftAssignments.some(
        (a) =>
          a.teacherId === selectedTeacher.id &&
          a.classId === c.id &&
          a.subjectId === selectedSubjectObj.id &&
          Number(a.semester) === targetSem
      )
    )
    const nextState = !allChecked
    for (const c of filteredClasses) {
      toggleClassSemester(c, targetSem, nextState)
    }
  }

  // Navigate prev/next teacher
  const navigateTeacher = (dir: -1 | 1) => {
    if (filteredTeachers.length === 0) return
    const curIdx = filteredTeachers.findIndex((t: any) => t.id === selectedTeacherId)
    const nextIdx =
      curIdx === -1
        ? 0
        : (curIdx + dir + filteredTeachers.length) % filteredTeachers.length
    const nextTeacher = filteredTeachers[nextIdx]
    if (nextTeacher) {
      setSelectedTeacherId(nextTeacher.id)
      const rowEl = teacherRowRefs.current[nextTeacher.id]
      if (rowEl) rowEl.scrollIntoView({ block: "nearest", behavior: "smooth" })
    }
  }

  // Select teacher and auto-focus their first assigned subject if any
  const handleSelectTeacher = (teacherId: string) => {
    setSelectedTeacherId(teacherId)
    const tAssigns = assignmentsByTeacher.get(teacherId) || []
    if (tAssigns.length > 0 && !tAssigns.some((a) => a.subjectId === selectedSubjectId)) {
      setSelectedSubjectId(tAssigns[0].subjectId)
    }
  }

  // Restore draft to saved
  const handleRestoreDraft = () => {
    if (pendingDiff.totalChanges === 0) return
    setDraftAssignments(savedAssignments)
    toast.success("Đã khôi phục về dữ liệu phân công đã lưu.")
  }

  // Batch save all draft changes
  const handleBatchSave = async () => {
    if (!selectedYear) {
      toast.error("Vui lòng chọn Năm học.")
      return
    }
    if (pendingDiff.totalChanges === 0) {
      toast("Không có thay đổi mới cần cập nhật.")
      return
    }
    setSavingBatch(true)
    const res = await batchSaveAssignmentsAction({
      academicYearId: selectedYear,
      additions: pendingDiff.additions.map((a) => ({
        teacherId: a.teacherId,
        classId: a.classId,
        subjectId: a.subjectId,
        semester: a.semester,
        weeklyPeriods: a.weeklyPeriods ?? null,
      })),
      removals: pendingDiff.removals.map((r) => ({
        teacherId: r.teacherId,
        classId: r.classId,
        subjectId: r.subjectId,
        semester: r.semester,
      })),
    })
    setSavingBatch(false)

    if (!res.success) {
      toast.error(res.error || "Không thể lưu thay đổi phân công.")
      return
    }

    const mergeYear = (prev: AssignmentItem[]) => [
      ...prev.filter((a) => a.academicYearId !== selectedYear),
      ...res.yearAssignments,
    ]
    setSavedAssignments(mergeYear)
    setDraftAssignments(mergeYear)
    toast.success(
      `Đã cập nhật phân công thành công (+${res.addedCount} thêm/cập nhật, -${res.removedCount} gỡ bỏ).`
    )
  }

  // Export Excel (actual data or blank template)
  const handleExportExcel = (templateOnly = false) => {
    setExcelMenuOpen(false)
    const yearName = selectedYearObj?.name || currentSchoolYearLabel()
    const exportRows = tableData.map((row: any) => ({
      teacherName: row.teacher.teacherName,
      loginName: row.loginName,
      hk1Text: templateOnly ? "" : formatSemesterAssignmentsText(row.hk1.rawItems),
      hk2Text: templateOnly ? "" : formatSemesterAssignmentsText(row.hk2.rawItems),
    }))

    const wb = buildTeachingAssignmentsWorkbook({
      academicYearName: yearName,
      rows: exportRows,
    })
    const safeYear = yearName.replace(/[^a-zA-Z0-9_-]/g, "_")
    const fileName = templateOnly
      ? `Mau_Phan_Cong_Giang_Day_${safeYear}.xlsx`
      : `Phan_Cong_Giang_Day_${safeYear}.xlsx`
    XLSX.writeFile(wb, fileName)
    toast.success(
      templateOnly
        ? `Đã tải file mẫu Excel (${exportRows.length} giáo viên).`
        : `Đã xuất file Excel phân công (${exportRows.length} giáo viên).`
    )
  }

  // Inline weekly period edit in Details tab
  const handleInlinePeriodUpdate = async (assignmentId: string, rawVal: string) => {
    const cleanVal = rawVal.trim().replace(/,/g, ".")
    const parsed = cleanVal === "" ? null : Math.max(0, Number(cleanVal))
    if (parsed !== null && Number.isNaN(parsed)) return

    if (assignmentId.startsWith("draft-")) {
      setDraftAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? { ...a, weeklyPeriods: parsed } : a))
      )
      toast.success("Đã cập nhật số tiết nháp (bấm Cập nhật để lưu).")
      return
    }

    const res = await updateAssignmentWeeklyPeriods(assignmentId, parsed)
    if (!res.success) {
      toast.error(res.error || "Không thể lưu số tiết.")
      return
    }
    const patch = (prev: AssignmentItem[]) =>
      prev.map((a) => (a.id === assignmentId ? { ...a, weeklyPeriods: res.weeklyPeriods } : a))
    setSavedAssignments(patch)
    setDraftAssignments(patch)
    toast.success(
      res.weeklyPeriods !== null
        ? `Đã cập nhật: ${res.weeklyPeriods} tiết/tuần.`
        : "Đã chuyển về tự động theo định mức khối."
    )
  }

  const handleDeleteDetail = async (item: AssignmentItem) => {
    if (item.id.startsWith("draft-")) {
      setDraftAssignments((prev) => prev.filter((a) => a.id !== item.id))
      return
    }
    if (!(await confirmDialog(`Gỡ phân công ${item.subjectName} - ${item.className} (HK${item.semester})?`))) return
    setLoadingDelete(true)
    const res = await deleteAssignment(item.id)
    setLoadingDelete(false)
    if (res.success) {
      setSavedAssignments((prev) => prev.filter((a) => a.id !== item.id))
      setDraftAssignments((prev) => prev.filter((a) => a.id !== item.id))
      toast.success("Đã gỡ phân công.")
    } else {
      toast.error(res.error || "Không thể xóa phân công.")
    }
  }

  const handleSyncToTimetable = async () => {
    if (!selectedYear) {
      toast.error("Vui lòng chọn Năm học cần đồng bộ.")
      return
    }
    if (pendingDiff.totalChanges > 0) {
      toast.error("Bạn có thay đổi chưa lưu. Vui lòng bấm Cập nhật trước khi đồng bộ Thời khóa biểu.")
      return
    }
    setSyncingTimetable(true)
    const res = await syncAllAssignmentsToTimetableAction(selectedYear)
    setSyncingTimetable(false)

    if (!res.success) {
      toast.error(res.error)
      return
    }
    if (res.versionCount === 0) {
      toast.success(
        "Chưa có phương án TKB nháp nào trong năm học này — dữ liệu phân công sẽ tự áp dụng ngay khi tạo nháp TKB."
      )
      return
    }
    toast.success(
      res.updatedCount > 0
        ? `Đã đồng bộ Phân công sang ${res.versionCount} phương án TKB nháp: cập nhật ${res.filledPrimaryCount} tiết chính và ${res.filledAltCount} tiết luân phiên.`
        : `Tất cả ${res.versionCount} phương án TKB nháp đều đã đồng bộ đầy đủ.`
    )
  }

  // Check if all visible classes are selected for HK1 / HK2
  const allHk1Checked =
    !!selectedTeacher &&
    !!selectedSubjectObj &&
    filteredClasses.length > 0 &&
    filteredClasses.every((c: any) =>
      yearDraftAssignments.some(
        (a) =>
          a.teacherId === selectedTeacher.id &&
          a.classId === c.id &&
          a.subjectId === selectedSubjectObj.id &&
          Number(a.semester) === 1
      )
    )
  const allHk2Checked =
    !!selectedTeacher &&
    !!selectedSubjectObj &&
    filteredClasses.length > 0 &&
    filteredClasses.every((c: any) =>
      yearDraftAssignments.some(
        (a) =>
          a.teacherId === selectedTeacher.id &&
          a.classId === c.id &&
          a.subjectId === selectedSubjectObj.id &&
          Number(a.semester) === 2
      )
    )

  return (
    <div className="space-y-3.5 tabular-nums">
      {/* TOP UNIFIED TOOLBAR (2-TIER, DESKTOP-GRADE EFFICIENCY) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-3.5 space-y-3">
        {/* Tier 1: Filters & Teacher Search Navigation */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Academic Year */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">Năm học</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value)
                setSelectedLevel("")
                setSelectedGrade("")
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00A19A] focus:bg-white"
            >
              {(years || [])
                .filter((y: any) => !y.isOff)
                .map((y: any) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Campus */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">Cơ sở</span>
            <select
              value={selectedCampusId}
              onChange={(e) => {
                setSelectedCampusId(e.target.value)
                setSelectedGrade("")
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] focus:bg-white"
            >
              <option value="">Tất cả cơ sở</option>
              {(campuses || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.campusName}
                </option>
              ))}
            </select>
          </div>

          {/* Level */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">Cấp học</span>
            <select
              value={selectedLevel}
              onChange={(e) => {
                setSelectedLevel(e.target.value)
                setSelectedGrade("")
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] focus:bg-white"
            >
              <option value="">Tất cả cấp học</option>
              {levels.map((l: string) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          {/* Department */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">Tổ bộ môn</span>
            <select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] focus:bg-white max-w-[180px]"
            >
              <option value="">Tất cả tổ chuyên môn</option>
              {(departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Search + Prev/Next teacher */}
          <div className="flex items-center gap-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm giáo viên, mã GV..."
                value={searchTeacher}
                onChange={(e) => setSearchTeacher(e.target.value)}
                className="pl-8 pr-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs outline-none w-44 focus:border-[#00A19A] focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => navigateTeacher(-1)}
              title="Giáo viên trước"
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigateTeacher(1)}
              title="Giáo viên tiếp theo"
              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* GVVN / GVNN Segmented Control */}
          <div className="flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-xl border border-[#E2E8F0] ml-auto">
            {[
              { id: "ALL", label: "Tất cả" },
              { id: "GVVN", label: "GVVN" },
              { id: "GVNN", label: "GVNN" },
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedTeacherGroup(g.id as "ALL" | "GVVN" | "GVNN")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  selectedTeacherGroup === g.id
                    ? "bg-[#003B3A] text-white"
                    : "text-slate-600 hover:text-[#003B3A]"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tier 2: Action Bar (Timetable links left | Apply CN, Restore, Excel, Save right) */}
        <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#003B3A] pr-1">
              {filteredTeachers.length} giáo viên
              <span className="text-slate-400 font-normal ml-1.5">
                (Đã phân công: <strong className="text-[#00736E]">{assignedTeacherCount}</strong>)
              </span>
            </span>

            <Link
              href={`/admin/thoi-khoa-bieu/phan-cong${
                selectedYear ? `?academicYearId=${encodeURIComponent(selectedYear)}` : ""
              }`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#059669] text-xs font-semibold hover:bg-emerald-100/70 transition-colors"
            >
              <span>Đối chiếu tiết ESL (GVVN / GVNN)</span>
            </Link>

            <button
              type="button"
              onClick={handleSyncToTimetable}
              disabled={syncingTimetable}
              title="Đồng bộ toàn bộ phân công môn chính & môn luân phiên sang các phương án Thời khóa biểu nháp"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F0FDFA] border border-teal-200 text-[#003B3A] text-xs font-semibold hover:bg-teal-100/70 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#008B85] ${syncingTimetable ? "animate-spin" : ""}`}
              />
              <span>{syncingTimetable ? "Đang đồng bộ..." : "Đồng bộ sang TKB"}</span>
            </button>

            <Link
              href={`/admin/thoi-khoa-bieu/xep-lich${
                selectedYear ? `?academicYearId=${encodeURIComponent(selectedYear)}` : ""
              }`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-slate-700 text-xs font-semibold hover:bg-[#F8FAFC] hover:text-[#003B3A] transition-colors"
            >
              <CalendarRange className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Mở Thời khóa biểu</span>
            </Link>
          </div>

          {/* Right action buttons matching reference layout */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Áp dụng cả năm (CN) */}
            <label
              title="Khi bật, chọn/bỏ chọn một lớp ở Học kỳ 1 hoặc Học kỳ 2 sẽ tự động áp dụng cho cả hai học kỳ"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer select-none transition-colors ${
                applyFullYear
                  ? "bg-[#F0FDFA] border-[#00A19A] text-[#003B3A]"
                  : "bg-white border-[#E2E8F0] text-slate-600 hover:bg-[#F8FAFC]"
              }`}
            >
              <input
                type="checkbox"
                checked={applyFullYear}
                onChange={(e) => setApplyFullYear(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#003B3A] rounded"
              />
              <span>Áp dụng cả năm (CN)</span>
            </label>

            {/* Khôi phục */}
            <button
              type="button"
              onClick={handleRestoreDraft}
              disabled={pendingDiff.totalChanges === 0 || savingBatch}
              title="Hủy các thay đổi nháp chưa lưu và khôi phục về dữ liệu đã lưu"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-slate-700 text-xs font-semibold hover:bg-[#F8FAFC] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Khôi phục</span>
            </button>

            {/* Nhập / Xuất Excel Dropdown */}
            <div className="relative" ref={excelMenuRef}>
              <button
                type="button"
                onClick={() => setExcelMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#003B3A] text-xs font-semibold hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#059669]" />
                <span>Nhập / Xuất</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {excelMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-[#E2E8F0] shadow-lg py-1.5 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setExcelMenuOpen(false)
                      setImportModalOpen(true)
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-700 hover:bg-[#F0FDFA] hover:text-[#003B3A] font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#008B85]" />
                    <span>Nhập từ file Excel...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportExcel(false)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-700 hover:bg-[#F0FDFA] hover:text-[#003B3A] font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Xuất Excel phân công</span>
                  </button>
                  <div className="my-1 border-t border-[#F1F5F9]" />
                  <button
                    type="button"
                    onClick={() => handleExportExcel(true)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A] cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-slate-400" />
                    <span>Tải file mẫu Excel</span>
                  </button>
                </div>
              )}
            </div>

            {/* Cập nhật (Save Batch) */}
            <button
              type="button"
              onClick={handleBatchSave}
              disabled={pendingDiff.totalChanges === 0 || savingBatch}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                pendingDiff.totalChanges > 0
                  ? "bg-[#003B3A] text-white hover:bg-[#005250] shadow-xs"
                  : "bg-slate-100 text-slate-400 cursor-not-allowed"
              }`}
            >
              <Save className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>
                {savingBatch
                  ? "Đang lưu..."
                  : pendingDiff.totalChanges > 0
                    ? `Cập nhật (${pendingDiff.totalChanges})`
                    : "Cập nhật"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN WORKSPACE: LEFT TEACHER TABLE + RIGHT 2-COLUMN SUBJECT/CLASS MATRIX */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        {/* LEFT: MASTER ASSIGNMENT TABLE */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs flex-1 min-w-0 overflow-hidden flex flex-col h-[72vh]">
          <div className="overflow-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#003B3A] sticky top-0 z-10 border-b border-[#003B3A]">
                <tr className="text-[11px] font-semibold whitespace-nowrap">
                  <th className="py-2.5 px-3 text-white w-[24%] min-w-[190px]">Giáo viên</th>
                  <th className="py-2.5 px-3 text-teal-100 w-[38%]">Phân công học kỳ 1</th>
                  <th className="py-2.5 px-3 text-teal-100 w-[38%]">Phân công học kỳ 2</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {tableData.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-slate-400 italic">
                      Không có giáo viên nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  tableData.map((row: any) => {
                    const isSelected = selectedTeacherId === row.teacher.id
                    const isGvnn = row.teacher.teacherGroup === "GVNN"
                    return (
                      <tr
                        key={row.teacher.id}
                        ref={(el) => {
                          teacherRowRefs.current[row.teacher.id] = el
                        }}
                        onClick={() => handleSelectTeacher(row.teacher.id)}
                        className={`cursor-pointer transition-colors align-middle ${
                          isSelected
                            ? "bg-[#F0FDFA] hover:bg-[#F0FDFA]"
                            : "hover:bg-[#F8FAFC]"
                        } ${row.isDirty ? "border-l-4 border-l-[#D97706]" : ""}`}
                      >
                        <td className="py-2 px-3 align-middle">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`font-semibold ${
                                isSelected ? "text-[#003B3A]" : "text-slate-900"
                              }`}
                            >
                              {row.teacher.teacherName}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                isGvnn
                                  ? "bg-emerald-50 text-[#059669] border-emerald-200"
                                  : "bg-[#F0FDFA] text-[#003B3A] border-teal-200"
                              }`}
                            >
                              {isGvnn ? "GVNN" : "GVVN"}
                            </span>
                          </div>
                          {row.loginName && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[210px]">
                              ({row.loginName})
                            </div>
                          )}
                        </td>

                        {/* HK1 Cell */}
                        <td className="py-2 px-3 align-middle text-slate-700 leading-relaxed">
                          {row.hk1.groups.length > 0 ? (
                            <div>
                              {row.hk1.groups.map((g: SubjectGroupSummary, gIdx: number) => (
                                <span key={g.subjectName}>
                                  {gIdx > 0 && <span className="text-slate-400">; </span>}
                                  <span className="font-semibold text-[#9F1239]">
                                    {g.subjectName}:
                                  </span>{" "}
                                  <span>
                                    {g.classes.map((c, cIdx) => (
                                      <span key={`${c.className}-${cIdx}`}>
                                        {cIdx > 0 && ", "}
                                        {c.className}
                                        {c.weeklyPeriods !== null &&
                                          c.weeklyPeriods !== undefined && (
                                            <span className="text-[#00736E] font-semibold">
                                              {" "}
                                              ({c.weeklyPeriods}t)
                                            </span>
                                          )}
                                      </span>
                                    ))}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-300 italic text-[11px]">Chưa phân công</span>
                          )}
                        </td>

                        {/* HK2 Cell */}
                        <td className="py-2 px-3 align-middle text-slate-700 leading-relaxed">
                          {row.hk2.groups.length > 0 ? (
                            <div>
                              {row.hk2.groups.map((g: SubjectGroupSummary, gIdx: number) => (
                                <span key={g.subjectName}>
                                  {gIdx > 0 && <span className="text-slate-400">; </span>}
                                  <span className="font-semibold text-[#9F1239]">
                                    {g.subjectName}:
                                  </span>{" "}
                                  <span>
                                    {g.classes.map((c, cIdx) => (
                                      <span key={`${c.className}-${cIdx}`}>
                                        {cIdx > 0 && ", "}
                                        {c.className}
                                        {c.weeklyPeriods !== null &&
                                          c.weeklyPeriods !== undefined && (
                                            <span className="text-[#00736E] font-semibold">
                                              {" "}
                                              ({c.weeklyPeriods}t)
                                            </span>
                                          )}
                                      </span>
                                    ))}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-300 italic text-[11px]">Chưa phân công</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT: 2-COLUMN SUBJECT & CLASS CHECKLIST PANEL (MATCHING REFERENCE IMAGE 1) */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs w-full lg:w-[460px] xl:w-[520px] shrink-0 flex flex-col h-[72vh] overflow-hidden">
          {/* Panel Header */}
          <div className="px-3.5 py-2.5 bg-[#003B3A] text-white flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold truncate">
                <User className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span className="truncate">
                  {selectedTeacher ? selectedTeacher.teacherName : "Chọn giáo viên bên trái"}
                </span>
              </div>
              {selectedTeacher && (
                <div className="text-[11px] text-teal-100 mt-0.5 truncate">
                  {selectedTeacher.teacherGroup === "GVNN" ? "GVNN" : "GVVN"}
                  {getTeacherLoginName(selectedTeacher)
                    ? ` · ${getTeacherLoginName(selectedTeacher)}`
                    : ""}
                </div>
              )}
            </div>

            {selectedTeacher && (
              <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-lg shrink-0 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRightPanelTab("matrix")}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    rightPanelTab === "matrix"
                      ? "bg-white text-[#003B3A]"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  Chọn nhanh
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab("details")}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    rightPanelTab === "details"
                      ? "bg-white text-[#003B3A]"
                      : "text-teal-100 hover:text-white"
                  }`}
                >
                  Tiết dạy ({selectedTeacherAssigns.length})
                </button>
              </div>
            )}
          </div>

          {!selectedTeacher ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-slate-400 text-xs">
              Vui lòng chọn một giáo viên từ bảng bên trái để phân công môn học và lớp học.
            </div>
          ) : rightPanelTab === "matrix" ? (
            <div className="flex-1 grid grid-cols-[43%_57%] min-h-0 divide-x divide-[#E2E8F0]">
              {/* SUB-COLUMN 1: SUBJECTS LIST */}
              <div className="flex flex-col min-h-0">
                <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-[#003B3A]">
                      Môn học ({filteredSubjects.length})
                    </span>
                  </div>
                  {/* Danh mục môn học theo cấu hình Quản lý môn học */}
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        { key: "ALL" as const, label: "Tất cả" },
                        { key: "MOET" as const, label: "CT Bộ" },
                        { key: "BILINGUAL" as const, label: "Song ngữ" },
                        { key: "SKL" as const, label: "Đặc thù" },
                      ] as const
                    ).map((cat) => {
                      const cnt = subjectCategoryCounts[cat.key]
                      if (cat.key !== "ALL" && cnt === 0) return null
                      const isActive = selectedSubjectCategory === cat.key
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setSelectedSubjectCategory(cat.key)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer border ${
                            isActive
                              ? "bg-[#003B3A] text-white border-[#003B3A]"
                              : "bg-white text-slate-600 border-[#E2E8F0] hover:bg-[#F0FDFA] hover:text-[#003B3A]"
                          }`}
                        >
                          {cat.label} ({cnt})
                        </button>
                      )
                    })}
                  </div>
                  <input
                    type="text"
                    value={searchSubject}
                    onChange={(e) => setSearchSubject(e.target.value)}
                    placeholder="Lọc môn học..."
                    className="w-full px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs outline-none focus:border-[#00A19A]"
                  />
                </div>
                <div className="flex-1 overflow-y-auto tabular-nums">
                  {groupedFilteredSubjects.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-slate-400">
                      Không tìm thấy môn học phù hợp.
                    </div>
                  ) : (
                    groupedFilteredSubjects.map((group) => (
                      <div key={group.key}>
                        <div className="sticky top-0 z-10 px-2.5 py-1.5 bg-[#F1F5F9] border-y border-[#E2E8F0] flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#003B3A] truncate">
                            {group.label}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                            {group.items.length}
                          </span>
                        </div>
                        <div className="divide-y divide-[#F1F5F9]">
                          {group.items.map((s: any) => {
                            const isSubjSelected = s.id === selectedSubjectId
                            const assignedCount = subjectCountsForTeacher.get(s.id) || 0
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setSelectedSubjectId(s.id)}
                                className={`w-full text-left px-2.5 py-2 text-xs flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                  isSubjSelected
                                    ? "bg-[#003B3A] text-white font-semibold"
                                    : "text-slate-700 hover:bg-[#F0FDFA]"
                                }`}
                              >
                                <span className="truncate" title={s.subjectName}>
                                  {s.subjectName}
                                </span>
                                {assignedCount > 0 && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                      isSubjSelected
                                        ? "bg-[#5EEAD4] text-[#003B3A]"
                                        : "bg-[#F0FDFA] text-[#00736E] border border-teal-200"
                                    }`}
                                  >
                                    {assignedCount}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* SUB-COLUMN 2: CLASS CHECKBOX MATRIX (HK1 | HK2) */}
              <div className="flex flex-col min-h-0">
                {/* Grade Filter & Optional Weekly Periods */}
                <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#003B3A] shrink-0">Khối:</span>
                    <select
                      value={selectedGrade}
                      onChange={(e) => setSelectedGrade(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A]"
                    >
                      <option value="">Tất cả ({filteredClasses.length} lớp)</option>
                      {grades.map((g: string) => (
                        <option key={g} value={g}>
                          {g.toLowerCase().startsWith("khối")
                            ? g
                            : !isNaN(Number(g))
                              ? `Khối ${g}`
                              : g}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Optional periods input for ESL / split subjects */}
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3 h-3 text-[#00736E] shrink-0" />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={customWeeklyPeriods}
                      onChange={(e) => {
                        const raw = e.target.value
                        if (raw !== "" && !/^[0-9]*[.,]?[0-9]*$/.test(raw)) return
                        setCustomWeeklyPeriods(raw)
                      }}
                      placeholder="Số tiết/tuần riêng (để trống = ĐM)"
                      title="Tùy chọn: nhập số tiết/tuần riêng cho giáo viên này khi tick chọn lớp (hỗ trợ ESL GVVN/GVNN)"
                      className="w-full px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[11px] outline-none focus:border-[#00A19A]"
                    />
                  </div>
                </div>

                {/* Class Table */}
                <div className="flex-1 overflow-y-auto">
                  {!selectedSubjectObj ? (
                    <div className="p-6 text-center text-xs text-slate-400 italic">
                      Chọn một môn học ở cột giữa.
                    </div>
                  ) : filteredClasses.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 italic">
                      Không có lớp học phù hợp bộ lọc Cơ sở / Cấp học / Khối.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse tabular-nums">
                      <thead className="bg-[#003B3A] sticky top-0 z-10 border-b border-[#003B3A]">
                        <tr className="text-[11px] font-semibold text-white whitespace-nowrap">
                          <th className="py-2 px-2.5 text-white">Lớp học</th>
                          <th className="py-2 px-1.5 text-center w-14 text-teal-100">
                            <label className="inline-flex flex-col items-center gap-0.5 cursor-pointer">
                              <span>HK 1</span>
                              <input
                                type="checkbox"
                                checked={allHk1Checked}
                                onChange={() => toggleAllClassesForSemester(1)}
                                title="Chọn / bỏ chọn tất cả HK1"
                                className="w-3.5 h-3.5 accent-[#00A19A] rounded cursor-pointer"
                              />
                            </label>
                          </th>
                          <th className="py-2 px-1.5 text-center w-14 text-teal-100">
                            <label className="inline-flex flex-col items-center gap-0.5 cursor-pointer">
                              <span>HK 2</span>
                              <input
                                type="checkbox"
                                checked={allHk2Checked}
                                onChange={() => toggleAllClassesForSemester(2)}
                                title="Chọn / bỏ chọn tất cả HK2"
                                className="w-3.5 h-3.5 accent-[#003B3A] rounded cursor-pointer"
                              />
                            </label>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] text-xs bg-white">
                        {filteredClasses.map((c: any) => {
                          const hasHk1 = yearDraftAssignments.some(
                            (a) =>
                              a.teacherId === selectedTeacher.id &&
                              a.classId === c.id &&
                              a.subjectId === selectedSubjectObj.id &&
                              Number(a.semester) === 1
                          )
                          const hasHk2 = yearDraftAssignments.some(
                            (a) =>
                              a.teacherId === selectedTeacher.id &&
                              a.classId === c.id &&
                              a.subjectId === selectedSubjectObj.id &&
                              Number(a.semester) === 2
                          )

                          // Check if another teacher (same group if ESL) already teaches this class+subject
                          const teacherRole =
                            selectedTeacher.teacherGroup === "GVNN" ? "GVNN" : "GVVN"
                          const isDual = isDualSubject(selectedSubjectObj)
                          const otherAssign = yearDraftAssignments.find(
                            (a) =>
                              a.teacherId !== selectedTeacher.id &&
                              a.classId === c.id &&
                              a.subjectId === selectedSubjectObj.id &&
                              (!isDual || (a.teacherRole || "GVVN") === teacherRole)
                          )
                          const otherTeacherName = otherAssign
                            ? teacherNameById.get(otherAssign.teacherId)
                            : null

                          return (
                            <tr
                              key={c.id}
                              className={`transition-colors ${
                                hasHk1 || hasHk2 ? "bg-[#F0FDFA]/60" : "hover:bg-[#F8FAFC]"
                              }`}
                            >
                              <td className="py-1.5 px-2.5 align-middle">
                                <div
                                  className={`font-semibold truncate max-w-[135px] ${
                                    hasHk1 || hasHk2 ? "text-[#003B3A]" : "text-slate-700"
                                  }`}
                                  title={c.className}
                                >
                                  {c.className}
                                </div>
                                {otherTeacherName && !hasHk1 && !hasHk2 && (
                                  <div
                                    className="text-[10px] text-amber-700 truncate max-w-[135px]"
                                    title={`Đang phân công cho: ${otherTeacherName}`}
                                  >
                                    GV: {otherTeacherName}
                                  </div>
                                )}
                              </td>
                              <td className="py-1.5 px-1.5 text-center align-middle">
                                <input
                                  type="checkbox"
                                  checked={hasHk1}
                                  onChange={() => toggleClassSemester(c, 1)}
                                  className="w-4 h-4 accent-[#003B3A] rounded cursor-pointer"
                                />
                              </td>
                              <td className="py-1.5 px-1.5 text-center align-middle">
                                <input
                                  type="checkbox"
                                  checked={hasHk2}
                                  onChange={() => toggleClassSemester(c, 2)}
                                  className="w-4 h-4 accent-[#003B3A] rounded cursor-pointer"
                                />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Footer hint inside right panel */}
                {selectedSubjectObj && isDualSubject(selectedSubjectObj) && (
                  <div className="px-2.5 py-1.5 bg-emerald-50 border-t border-emerald-200 text-[11px] text-[#059669] font-medium">
                    Môn ESL tự động giữ nguyên giáo viên{" "}
                    {selectedTeacher.teacherGroup === "GVNN" ? "GVVN" : "GVNN"} cùng lớp.
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* DETAILS TAB: Edit weeklyPeriods inline or delete */
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {selectedTeacherAssigns.length === 0 ? (
                <div className="text-center text-slate-400 py-10 text-xs italic border border-dashed border-[#E2E8F0] rounded-xl">
                  Giáo viên chưa có phân công nào trong năm học này.
                </div>
              ) : (
                selectedTeacherAssigns.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 p-2.5 bg-white border border-[#E2E8F0] rounded-xl hover:border-teal-200"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#9F1239] text-xs truncate">
                        {a.subjectName}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="font-semibold text-slate-800">{a.className}</span>
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-700">
                          HK{a.semester}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            a.teacherRole === "GVNN"
                              ? "bg-emerald-50 text-[#059669]"
                              : "bg-[#F0FDFA] text-[#00736E]"
                          }`}
                        >
                          {a.teacherRole || "GVVN"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="text"
                        inputMode="decimal"
                        defaultValue={a.weeklyPeriods ?? ""}
                        placeholder="ĐM"
                        title="Số tiết/tuần riêng cho giáo viên này (nhập rồi nhấn ra ngoài để lưu)"
                        onBlur={(e) => {
                          const curStr =
                            a.weeklyPeriods !== null && a.weeklyPeriods !== undefined
                              ? String(a.weeklyPeriods)
                              : ""
                          const nextNorm = e.target.value.trim().replace(/,/g, ".")
                          if (nextNorm !== curStr) {
                            void handleInlinePeriodUpdate(a.id, e.target.value)
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur()
                        }}
                        className="w-14 text-right px-1.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#003B3A] focus:border-[#00A19A] outline-none"
                      />
                      <span className="text-[11px] text-slate-400">tiết</span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDetail(a)}
                        disabled={loadingDelete}
                        className="p-1.5 text-slate-400 hover:text-[#E11D48] hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* EXCEL IMPORT MODAL */}
      <ImportAssignmentsModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        academicYearId={selectedYear}
        academicYearName={selectedYearObj?.name || ""}
        teachers={teachers || []}
        subjects={subjects || []}
        classes={yearClasses}
        onDownloadTemplate={() => handleExportExcel(true)}
        onImported={(yearAssignments) => {
          const mergeYear = (prev: AssignmentItem[]) => [
            ...prev.filter((a) => a.academicYearId !== selectedYear),
            ...yearAssignments,
          ]
          setSavedAssignments(mergeYear)
          setDraftAssignments(mergeYear)
        }}
      />
    </div>
  )
}
