import * as XLSX from "xlsx"

export interface ExcelTeacherRef {
  id: string
  teacherCode?: string | null
  teacherName: string
  email?: string | null
  userEmail?: string | null
  teacherGroup?: string | null
}

export interface ExcelSubjectRef {
  id: string
  subjectCode?: string | null
  subjectName: string
}

export interface ExcelClassRef {
  id: string
  classCode?: string | null
  className: string
}

export interface ExportTeacherRow {
  teacherName: string
  loginName: string
  hk1Text: string
  hk2Text: string
}

export interface ParsedAssignmentToken {
  subjectRaw: string
  classRaw: string
  weeklyPeriods: number | null
}

export interface ParsedImportItem {
  teacherId: string
  teacherName: string
  classId: string
  className: string
  subjectId: string
  subjectName: string
  semester: 1 | 2
  weeklyPeriods: number | null
}

export interface ImportDiagnostic {
  rowNumber: number
  teacherLabel: string
  severity: "error" | "warning"
  message: string
}

export interface ImportTeacherSummary {
  rowNumber: number
  teacherId: string
  teacherName: string
  loginName: string
  hk1Count: number
  hk2Count: number
  hk1Preview: string
  hk2Preview: string
}

export interface TeachingAssignmentImportPreview {
  validItems: ParsedImportItem[]
  affectedTeacherIds: string[]
  teacherSummaries: ImportTeacherSummary[]
  diagnostics: ImportDiagnostic[]
  stats: {
    totalDataRows: number
    matchedTeachers: number
    unmatchedTeachers: number
    hk1Items: number
    hk2Items: number
    errorCount: number
    warningCount: number
  }
}

export function normalizeTextKey(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

export function stripVietnameseDiacritics(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
}

export function normalizeLooseKey(raw: unknown): string {
  return stripVietnameseDiacritics(normalizeTextKey(raw))
    .replace(/y/g, "i")
    .replace(/[^a-z0-9\s/_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function normalizeCompactKey(raw: unknown): string {
  return stripVietnameseDiacritics(normalizeTextKey(raw)).replace(/[^a-z0-9]/g, "")
}

export function getTeacherLoginName(teacher: ExcelTeacherRef): string {
  const email = (teacher.userEmail || teacher.email || "").trim()
  if (email) {
    const atIdx = email.indexOf("@")
    if (atIdx > 0) return email.slice(0, atIdx)
    return email
  }
  return (teacher.teacherCode || "").trim()
}

export function formatSemesterAssignmentsText(
  items: Array<{
    subjectName: string
    className: string
    weeklyPeriods?: number | null
  }>
): string {
  if (!items || items.length === 0) return ""
  const grouped = new Map<string, string[]>()
  for (const item of items) {
    const subj = (item.subjectName || "").trim()
    const cls = (item.className || "").trim()
    if (!subj || !cls) continue
    if (!grouped.has(subj)) grouped.set(subj, [])
    const label =
      item.weeklyPeriods !== null &&
      item.weeklyPeriods !== undefined &&
      !Number.isNaN(Number(item.weeklyPeriods))
        ? `${cls} (${Number(item.weeklyPeriods)} tiết)`
        : cls
    const list = grouped.get(subj)!
    if (!list.includes(label)) list.push(label)
  }
  return Array.from(grouped.entries())
    .map(([subj, clsList]) => `${subj}: ${clsList.join(", ")}`)
    .join("; ")
}

/**
 * Parse a cell like:
 * "Lịch sử: 12INT_CS3, 12/1_CS1; Hoạt động trải nghiệm, hướng nghiệp: 10/2_CS1; ESL: 10/1_CS1 (4.5 tiết)"
 */
export function parseAssignmentCellText(cellText: string): {
  tokens: ParsedAssignmentToken[]
  syntaxErrors: string[]
} {
  const cleaned = String(cellText ?? "")
    .normalize("NFC")
    .replace(/\u00A0/g, " ")
    .trim()
  if (!cleaned) return { tokens: [], syntaxErrors: [] }

  const segments = cleaned
    .split(/[;\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const tokens: ParsedAssignmentToken[] = []
  const syntaxErrors: string[] = []

  for (const segment of segments) {
    const colonIdx = segment.indexOf(":")
    if (colonIdx <= 0) {
      syntaxErrors.push(`Đoạn "${segment}" thiếu dấu hai chấm (:) ngăn cách Môn học và Lớp.`)
      continue
    }
    const subjectRaw = segment.slice(0, colonIdx).trim()
    const classesPart = segment.slice(colonIdx + 1).trim()
    if (!subjectRaw) {
      syntaxErrors.push(`Đoạn "${segment}" không có tên môn học.`)
      continue
    }
    if (!classesPart) {
      syntaxErrors.push(`Môn "${subjectRaw}" chưa có danh sách lớp học.`)
      continue
    }

    const classEntries = classesPart
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)

    for (const rawEntry of classEntries) {
      // Optional trailing period hint like "10/1_CS1 (4.5 tiết)" or "10/1_CS1 (4,5t)"
      const periodMatch = rawEntry.match(
        /^(.+?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*(?:tiết|tiet|t)\s*\)$/i
      )
      if (periodMatch) {
        const classRaw = periodMatch[1].trim()
        const num = Number(periodMatch[2].replace(",", "."))
        tokens.push({
          subjectRaw,
          classRaw,
          weeklyPeriods: !Number.isNaN(num) ? Math.max(0, Math.round(num * 100) / 100) : null,
        })
      } else {
        tokens.push({
          subjectRaw,
          classRaw: rawEntry,
          weeklyPeriods: null,
        })
      }
    }
  }

  return { tokens, syntaxErrors }
}

export function buildTeachingAssignmentsWorkbook(params: {
  academicYearName: string
  rows: ExportTeacherRow[]
}): XLSX.WorkBook {
  const yearLabel = params.academicYearName
    ? `NĂM HỌC: ${params.academicYearName.replace(/-/g, " - ").replace(/\s+/g, " ").trim()}`
    : "PHÂN CÔNG GIẢNG DẠY"

  const aoa: Array<Array<string | number>> = [
    [yearLabel, "", "", "", ""],
    ["STT", "Họ tên giáo viên", "Tên đăng nhập", "Phân công học kỳ 1", "Phân công học kỳ 2"],
  ]

  params.rows.forEach((r, idx) => {
    aoa.push([idx + 1, r.teacherName, r.loginName, r.hk1Text || "", r.hk2Text || ""])
  })

  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }]
  ws["!cols"] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 24 },
    { wch: 56 },
    { wch: 56 },
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "PhanCongGiangDay")
  return wb
}

export function parseTeachingAssignmentsWorkbook(
  buffer: ArrayBuffer,
  refs: {
    teachers: ExcelTeacherRef[]
    subjects: ExcelSubjectRef[]
    classes: ExcelClassRef[]
  }
): TeachingAssignmentImportPreview {
  const wb = XLSX.read(buffer, { type: "array" })
  const firstSheetName = wb.SheetNames[0]
  const emptyResult: TeachingAssignmentImportPreview = {
    validItems: [],
    affectedTeacherIds: [],
    teacherSummaries: [],
    diagnostics: [],
    stats: {
      totalDataRows: 0,
      matchedTeachers: 0,
      unmatchedTeachers: 0,
      hk1Items: 0,
      hk2Items: 0,
      errorCount: 0,
      warningCount: 0,
    },
  }
  if (!firstSheetName) {
    emptyResult.diagnostics.push({
      rowNumber: 1,
      teacherLabel: "File Excel",
      severity: "error",
      message: "File Excel không có trang tính (sheet) nào.",
    })
    emptyResult.stats.errorCount = 1
    return emptyResult
  }

  const ws = wb.Sheets[firstSheetName]
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" })

  // Detect header row in first 15 rows
  let headerRowIdx = -1
  let colName = -1
  let colLogin = -1
  let colHk1 = -1
  let colHk2 = -1

  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const row = matrix[r] || []
    let foundName = -1
    let foundLogin = -1
    let foundHk1 = -1
    let foundHk2 = -1

    row.forEach((cell, cIdx) => {
      const k = stripVietnameseDiacritics(normalizeTextKey(cell))
      if (!k) return
      if (
        foundName === -1 &&
        (k.includes("ho ten") || k === "giao vien" || k.includes("ten giao vien"))
      ) {
        foundName = cIdx
      } else if (
        foundLogin === -1 &&
        (k.includes("ten dang nhap") ||
          k.includes("ma gv") ||
          k.includes("ma giao vien") ||
          k.includes("username") ||
          k === "email")
      ) {
        foundLogin = cIdx
      } else if (
        foundHk1 === -1 &&
        (k.includes("hoc ky 1") || k.includes("hoc ki 1") || k === "hk1" || k === "hk 1")
      ) {
        foundHk1 = cIdx
      } else if (
        foundHk2 === -1 &&
        (k.includes("hoc ky 2") || k.includes("hoc ki 2") || k === "hk2" || k === "hk 2")
      ) {
        foundHk2 = cIdx
      }
    })

    if ((foundName !== -1 || foundLogin !== -1) && (foundHk1 !== -1 || foundHk2 !== -1)) {
      headerRowIdx = r
      colName = foundName
      colLogin = foundLogin
      colHk1 = foundHk1
      colHk2 = foundHk2
      break
    }
  }

  if (headerRowIdx === -1) {
    emptyResult.diagnostics.push({
      rowNumber: 1,
      teacherLabel: "Cấu trúc file",
      severity: "error",
      message:
        'Không tìm thấy dòng tiêu đề chuẩn (cần có cột "Họ tên giáo viên" / "Tên đăng nhập" và "Phân công học kỳ 1" / "Phân công học kỳ 2").',
    })
    emptyResult.stats.errorCount = 1
    return emptyResult
  }

  // Build teacher lookup maps
  const teacherByIdentifier = new Map<string, ExcelTeacherRef>()
  const teachersByName = new Map<string, ExcelTeacherRef[]>()

  for (const t of refs.teachers) {
    const idCandidates = [t.teacherCode, t.email, t.userEmail, getTeacherLoginName(t)]
    for (const cand of idCandidates) {
      const key = normalizeTextKey(cand)
      if (key && !teacherByIdentifier.has(key)) {
        teacherByIdentifier.set(key, t)
      }
      if (key.includes("@")) {
        const prefix = key.slice(0, key.indexOf("@"))
        if (prefix && !teacherByIdentifier.has(prefix)) {
          teacherByIdentifier.set(prefix, t)
        }
      }
    }
    const nameKey = normalizeTextKey(t.teacherName)
    if (nameKey) {
      const arr = teachersByName.get(nameKey) || []
      arr.push(t)
      teachersByName.set(nameKey, arr)
    }
  }

  // Build subject lookup maps (exact name -> exact code -> loose diacritic/i-y normalized)
  const subjectExact = new Map<string, ExcelSubjectRef>()
  const subjectLoose = new Map<string, ExcelSubjectRef>()
  for (const s of refs.subjects) {
    const nKey = normalizeTextKey(s.subjectName)
    if (nKey && !subjectExact.has(nKey)) subjectExact.set(nKey, s)
    const cKey = normalizeTextKey(s.subjectCode)
    if (cKey && !subjectExact.has(cKey)) subjectExact.set(cKey, s)

    const lKey = normalizeLooseKey(s.subjectName)
    if (lKey && !subjectLoose.has(lKey)) subjectLoose.set(lKey, s)
  }

  // Build class lookup maps (exact name -> exact code -> compact alphanumeric)
  const classExact = new Map<string, ExcelClassRef>()
  const classCompact = new Map<string, ExcelClassRef>()
  for (const c of refs.classes) {
    const nKey = normalizeTextKey(c.className)
    if (nKey && !classExact.has(nKey)) classExact.set(nKey, c)
    const cKey = normalizeTextKey(c.classCode)
    if (cKey && !classExact.has(cKey)) classExact.set(cKey, c)

    const compKey = normalizeCompactKey(c.className)
    if (compKey && !classCompact.has(compKey)) classCompact.set(compKey, c)
  }

  const resolveSubject = (raw: string): ExcelSubjectRef | undefined => {
    const exact = subjectExact.get(normalizeTextKey(raw))
    if (exact) return exact
    return subjectLoose.get(normalizeLooseKey(raw))
  }

  const resolveClass = (raw: string): ExcelClassRef | undefined => {
    const exact = classExact.get(normalizeTextKey(raw))
    if (exact) return exact
    return classCompact.get(normalizeCompactKey(raw))
  }

  const dedupMap = new Map<string, ParsedImportItem>()
  const affectedTeacherSet = new Set<string>()
  const teacherSummaries: ImportTeacherSummary[] = []
  const diagnostics: ImportDiagnostic[] = []

  let totalDataRows = 0
  let matchedTeachers = 0
  let unmatchedTeachers = 0

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || []
    const excelRowNum = r + 1

    const rawName = colName >= 0 ? String(row[colName] ?? "").trim() : ""
    const rawLogin = colLogin >= 0 ? String(row[colLogin] ?? "").trim() : ""
    const rawHk1 = colHk1 >= 0 ? String(row[colHk1] ?? "").trim() : ""
    const rawHk2 = colHk2 >= 0 ? String(row[colHk2] ?? "").trim() : ""

    if (!rawName && !rawLogin && !rawHk1 && !rawHk2) continue
    totalDataRows++

    const teacherLabel = rawName || rawLogin || `Dòng ${excelRowNum}`

    // Match teacher
    let matchedTeacher: ExcelTeacherRef | undefined
    if (rawLogin) {
      const loginKey = normalizeTextKey(rawLogin)
      matchedTeacher = teacherByIdentifier.get(loginKey)
      if (!matchedTeacher && loginKey.includes("@")) {
        matchedTeacher = teacherByIdentifier.get(loginKey.slice(0, loginKey.indexOf("@")))
      }
    }

    if (!matchedTeacher && rawName) {
      const byName = teachersByName.get(normalizeTextKey(rawName)) || []
      if (byName.length === 1) {
        matchedTeacher = byName[0]
      } else if (byName.length > 1) {
        unmatchedTeachers++
        diagnostics.push({
          rowNumber: excelRowNum,
          teacherLabel,
          severity: "error",
          message: `Có ${byName.length} giáo viên trùng tên "${rawName}" và không khớp Tên đăng nhập "${rawLogin}". Vui lòng điền chính xác Mã GV hoặc Tên đăng nhập.`,
        })
        continue
      }
    }

    if (!matchedTeacher) {
      unmatchedTeachers++
      diagnostics.push({
        rowNumber: excelRowNum,
        teacherLabel,
        severity: rawHk1 || rawHk2 ? "error" : "warning",
        message: `Không tìm thấy giáo viên "${rawName || rawLogin}" (${rawLogin || "không có tên đăng nhập"}) trong hệ thống.`,
      })
      continue
    }

    matchedTeachers++
    affectedTeacherSet.add(matchedTeacher.id)

    const processSemester = (sem: 1 | 2, cellText: string) => {
      const { tokens, syntaxErrors } = parseAssignmentCellText(cellText)
      for (const err of syntaxErrors) {
        diagnostics.push({
          rowNumber: excelRowNum,
          teacherLabel: matchedTeacher!.teacherName,
          severity: "error",
          message: `[HK${sem}] ${err}`,
        })
      }

      const semItems: ParsedImportItem[] = []
      for (const tok of tokens) {
        const subj = resolveSubject(tok.subjectRaw)
        if (!subj) {
          diagnostics.push({
            rowNumber: excelRowNum,
            teacherLabel: matchedTeacher!.teacherName,
            severity: "error",
            message: `[HK${sem}] Không tìm thấy môn học "${tok.subjectRaw}" trong danh mục môn.`,
          })
          continue
        }
        const cls = resolveClass(tok.classRaw)
        if (!cls) {
          diagnostics.push({
            rowNumber: excelRowNum,
            teacherLabel: matchedTeacher!.teacherName,
            severity: "error",
            message: `[HK${sem}] Không tìm thấy lớp "${tok.classRaw}" (môn ${subj.subjectName}) trong năm học đang chọn.`,
          })
          continue
        }

        const item: ParsedImportItem = {
          teacherId: matchedTeacher!.id,
          teacherName: matchedTeacher!.teacherName,
          classId: cls.id,
          className: cls.className,
          subjectId: subj.id,
          subjectName: subj.subjectName,
          semester: sem,
          weeklyPeriods: tok.weeklyPeriods,
        }
        const dedupKey = `${item.teacherId}|${item.classId}|${item.subjectId}|${item.semester}`
        dedupMap.set(dedupKey, item)
        semItems.push(item)
      }
      return semItems
    }

    const hk1Items = processSemester(1, rawHk1)
    const hk2Items = processSemester(2, rawHk2)

    teacherSummaries.push({
      rowNumber: excelRowNum,
      teacherId: matchedTeacher.id,
      teacherName: matchedTeacher.teacherName,
      loginName: rawLogin || getTeacherLoginName(matchedTeacher),
      hk1Count: hk1Items.length,
      hk2Count: hk2Items.length,
      hk1Preview: formatSemesterAssignmentsText(hk1Items),
      hk2Preview: formatSemesterAssignmentsText(hk2Items),
    })
  }

  const validItems = Array.from(dedupMap.values())
  const hk1Total = validItems.filter((i) => i.semester === 1).length
  const hk2Total = validItems.filter((i) => i.semester === 2).length
  const errorCount = diagnostics.filter((d) => d.severity === "error").length
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length

  return {
    validItems,
    affectedTeacherIds: Array.from(affectedTeacherSet),
    teacherSummaries,
    diagnostics,
    stats: {
      totalDataRows,
      matchedTeachers,
      unmatchedTeachers,
      hk1Items: hk1Total,
      hk2Items: hk2Total,
      errorCount,
      warningCount,
    },
  }
}
