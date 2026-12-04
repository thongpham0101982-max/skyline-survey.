import crypto from "crypto"
import JSZip from "jszip"
import * as XLSX from "xlsx"
import { prisma } from "@/lib/db"
import { ensureTeacherAchievementSchema } from "./schemaEnsure"
import { canAccessTargetRecord } from "./permissions"
import {
  getCompetencyCatalog,
  listStudentAchievementSources,
  listTeacherAchievements,
  resolveTeacherAssignmentsAtDate,
} from "./service"
import {
  COACHING_ROLE_OPTIONS,
  IMPORT_LIMITS,
  SKY_LINE_LEVELS,
  SKY_LINE_SCOPES,
  SKY_LINE_TYPES,
  SO_NGANH_LEVELS,
  SO_NGANH_TYPES,
  TEMPLATE_VERSION,
  type CoachingRole,
  type ImportPreviewResponse,
  type ImportPreviewRow,
  type ImportRowValidationIssue,
  type TeacherAchievementAccessScope,
  type TeacherAchievementGroup,
} from "./types"
import {
  buildBusinessDedupKey,
  buildNearDedupKey,
  formatIsoDateVi,
  generateImportBatchCode,
  generateRecordCode,
  isFormulaValue,
  normalizeCleanText,
  normalizeCode,
  normalizeViSearch,
  parseAchievementDate,
  safeExcelText,
} from "./utils"

export interface SheetColumnDef {
  key: string
  header: string
  required: boolean
  isTextCode?: boolean
}

export const SHEET_COLUMNS: Record<"SO_NGANH" | "SKY_LINE" | "BOI_DUONG", SheetColumnDef[]> = {
  SO_NGANH: [
    { key: "teacherCode", header: "Mã GV*", required: true, isTextCode: true },
    { key: "academicYear", header: "Năm học*", required: true, isTextCode: true },
    { key: "campusCode", header: "Mã cơ sở", required: false, isTextCode: true },
    { key: "departmentCode", header: "Mã tổ", required: false, isTextCode: true },
    { key: "achievementType", header: "Loại thành tích*", required: true },
    { key: "title", header: "Tên thành tích*", required: true },
    { key: "recognitionLevel", header: "Cấp công nhận*", required: true },
    { key: "organizingUnit", header: "Đơn vị tổ chức", required: false },
    { key: "recognizingUnit", header: "Đơn vị công nhận*", required: true },
    { key: "recordedDate", header: "Ngày công nhận*", required: true },
    { key: "decisionNumber", header: "Số quyết định", required: false, isTextCode: true },
    { key: "primaryCompetencyCode", header: "Mã năng lực*", required: true, isTextCode: true },
    { key: "workAndResult", header: "Phần việc và kết quả*", required: true },
  ],
  SKY_LINE: [
    { key: "teacherCode", header: "Mã GV*", required: true, isTextCode: true },
    { key: "academicYear", header: "Năm học*", required: true, isTextCode: true },
    { key: "campusCode", header: "Mã cơ sở", required: false, isTextCode: true },
    { key: "departmentCode", header: "Mã tổ", required: false, isTextCode: true },
    { key: "achievementType", header: "Loại thành tích*", required: true },
    { key: "title", header: "Tên thành tích*", required: true },
    { key: "recognitionLevel", header: "Cấp ghi nhận*", required: true },
    { key: "recognizingUnit", header: "Đơn vị xác nhận*", required: true },
    { key: "recordedDate", header: "Ngày ghi nhận*", required: true },
    { key: "applicationScope", header: "Phạm vi áp dụng*", required: true },
    { key: "primaryCompetencyCode", header: "Mã năng lực*", required: true, isTextCode: true },
    { key: "workAndResult", header: "Phần việc và kết quả*", required: true },
  ],
  BOI_DUONG: [
    { key: "sourceResultCode", header: "Mã kết quả kỳ thi*", required: true, isTextCode: true },
    { key: "teacherCode", header: "Mã GV*", required: true, isTextCode: true },
    { key: "academicYear", header: "Năm học*", required: true, isTextCode: true },
    { key: "campusCode", header: "Mã cơ sở", required: false, isTextCode: true },
    { key: "departmentCode", header: "Mã tổ", required: false, isTextCode: true },
    { key: "coachingRole", header: "Vai trò*", required: true },
    { key: "primaryCompetencyCode", header: "Mã năng lực*", required: true, isTextCode: true },
    { key: "workAndResult", header: "Phần việc và kết quả*", required: true },
  ],
}

function setTextFormatOnColumns(ws: XLSX.WorkSheet, colIndices: number[], maxRows = 500) {
  for (const colIdx of colIndices) {
    for (let r = 1; r <= maxRows; r++) {
      const addr = XLSX.utils.encode_cell({ r, c: colIdx })
      if (!ws[addr]) {
        ws[addr] = { t: "s", v: "", z: "@" }
      } else {
        ws[addr].z = "@"
      }
    }
  }
}

/**
 * Generates the official .xlsx import template workbook scoped to the logged-in account.
 */
export async function generateImportTemplateBuffer(
  scope: TeacherAchievementAccessScope
): Promise<Buffer> {
  await ensureTeacherAchievementSchema()

  const teacherWhere: any = { status: "ACTIVE" }
  if (scope.roleTier === "TEACHER") {
    teacherWhere.id = scope.actorTeacherId || "__NONE__"
  } else if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
    teacherWhere.campusId = { in: scope.allowedCampusIds }
  } else if (scope.roleTier === "DEPARTMENT_HEAD" && scope.allowedDepartmentIds.length > 0) {
    teacherWhere.OR = [
      { departmentId: { in: scope.allowedDepartmentIds } },
      { departmentAssignments: { some: { departmentId: { in: scope.allowedDepartmentIds } } } },
    ]
  }

  const campusWhere: any = { status: "ACTIVE" }
  if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
    campusWhere.id = { in: scope.allowedCampusIds }
  }

  const deptWhere: any = { status: "ACTIVE" }
  if (scope.roleTier === "DEPARTMENT_HEAD" && scope.allowedDepartmentIds.length > 0) {
    deptWhere.id = { in: scope.allowedDepartmentIds }
  }

  const [academicYears, campuses, departments, teachers, competencies, studentResults] =
    await Promise.all([
      prisma.academicYear.findMany({
        orderBy: { startDate: "desc" },
        select: { id: true, name: true, status: true },
      }),
      prisma.campus.findMany({
        where: campusWhere,
        orderBy: { campusCode: "asc" },
        select: { campusCode: true, campusName: true },
      }),
      prisma.department.findMany({
        where: deptWhere,
        orderBy: { code: "asc" },
        select: { code: true, name: true },
      }),
      prisma.teacher.findMany({
        where: teacherWhere,
        orderBy: { teacherCode: "asc" },
        select: { teacherCode: true, teacherName: true },
        take: 1000,
      }),
      getCompetencyCatalog(),
      listStudentAchievementSources(scope, { limit: 150 }),
    ])

  const wb = XLSX.utils.book_new()

  // 1. HUONG_DAN sheet (includes version tag & safe illustrative examples so data sheets stay clean)
  const guideRows: string[][] = [
    ["MẪU NHẬP EXCEL — QUẢN LÝ KẾT QUẢ, THÀNH TÍCH GIÁO VIÊN (SKY-LINE SSM)", ""],
    ["Phiên bản mẫu (không sửa ô B2)", TEMPLATE_VERSION],
    ["Phạm vi tài khoản", `${scope.userName} (${scope.roleDisplayLabel})`],
    ["", ""],
    ["1. QUY ĐỊNH CHUNG", ""],
    ["- Định dạng file", "Chỉ chấp nhận file .xlsx không chứa macro (.xlsm bị từ chối) và không chứa công thức (=...)."],
    ["- Nộp nhiều sheet", "Có thể nhập dữ liệu vào 1, 2 hoặc cả 3 sheet nghiệp vụ: SO_NGANH, SKY_LINE, BOI_DUONG trong cùng một file."],
    ["- Dấu * ở tiêu đề cột", "Biểu thị trường bắt buộc. Không đổi tên hoặc xóa dòng tiêu đề cột (dòng 1) ở các sheet nghiệp vụ."],
    ["- Định dạng ngày", "Nhập theo dạng dd/mm/yyyy (ví dụ: 20/11/2026) hoặc ô ngày Excel chuẩn."],
    ["- Mã & Số quyết định", "Các cột Mã GV, Mã cơ sở, Mã tổ, Số quyết định, Mã kết quả kỳ thi, Mã năng lực đã định dạng Text (@) để giữ nguyên số 0 ở đầu."],
    ["- Giáo viên có nhiều phân công", "Bắt buộc điền Mã cơ sở và Mã tổ khi giáo viên có từ 2 phân công cơ sở/tổ phù hợp trong năm học."],
    ["- Khai nhiều GV bồi dưỡng 1 giải", "Ở sheet BOI_DUONG, mỗi dòng là 1 liên kết Giáo viên – Kết quả kỳ thi. Nhập nhiều dòng có CÙNG Mã kết quả kỳ thi và KHÁC Mã GV (vai trò: PHU_TRACH_CHINH hoặc PHOI_HOP)."],
    ["- Trạng thái sau khi nhập", "Tất cả bản ghi nhập Excel được tạo ở trạng thái Nháp (DRAFT) để giáo viên / quản lý kiểm tra và gửi xác nhận trên SSM."],
    ["", ""],
    ["2. VÍ DỤ MINH HỌA (CHỈ THAM KHẢO, KHÔNG NHẬP TẠI SHEET NÀY)", ""],
    ["Ví dụ SO_NGANH", "Mã GV*: 00125 | Năm học*: 2025-2026 | Loại*: DANH_HIEU | Tên*: Chiến sĩ thi đua cấp Thành phố | Cấp*: Cấp Thành phố / Tỉnh / Sở GD&ĐT | Đơn vị tổ chức: Sở GD&ĐT Đà Nẵng | Đơn vị công nhận*: UBND TP Đà Nẵng | Ngày*: 20/11/2025 | Số QĐ: 045/QĐ-UBND | Mã NL*: NL_DAY_HOC | Phần việc & KQ*: Hoàn thành xuất sắc nhiệm vụ giảng dạy, 98% HS đạt chuẩn."],
    ["Ví dụ SKY_LINE", "Mã GV*: 00125 | Năm học*: 2025-2026 | Loại*: UNG_DUNG_AI_CONG_NGHE | Tên*: Xây dựng bộ trợ lý AI chấm bài tự luận | Cấp*: Cấp Hệ thống Sky-Line | Đơn vị xác nhận*: Ban KT&ĐBCL | Ngày*: 15/03/2026 | Phạm vi*: Toàn Hệ thống Sky-Line | Mã NL*: NL_DOI_MOI_AI | Phần việc & KQ*: Giảm 40% thời gian chấm bài cho 18 GV bộ môn."],
    ["Ví dụ BOI_DUONG (2 GV cùng 1 giải)", "Dòng 1: Mã KQ*: <lấy từ sheet DANH_MUC> | Mã GV*: 00125 | Năm học*: 2025-2026 | Vai trò*: PHU_TRACH_CHINH | Mã NL*: NL_HO_TRO_HS | Phần việc*: Xây dựng lộ trình ôn luyện chính.\nDòng 2: Mã KQ*: <cùng Mã KQ trên> | Mã GV*: 00210 | Năm học*: 2025-2026 | Vai trò*: PHOI_HOP | Mã NL*: NL_HO_TRO_HS | Phần việc*: Phụ trách luyện đề thực hành."],
  ]
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows)
  wsGuide["!cols"] = [{ wch: 36 }, { wch: 110 }]
  XLSX.utils.book_append_sheet(wb, wsGuide, "HUONG_DAN")

  // 2. SO_NGANH, SKY_LINE, BOI_DUONG sheets (clean header row + Text formatting on code columns)
  for (const sheetName of ["SO_NGANH", "SKY_LINE", "BOI_DUONG"] as const) {
    const cols = SHEET_COLUMNS[sheetName]
    const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.header)])
    ws["!cols"] = cols.map((c) => ({
      wch: c.key === "workAndResult" ? 42 : c.key === "title" ? 34 : 22,
    }))
    const textColIndices = cols
      .map((c, idx) => (c.isTextCode ? idx : -1))
      .filter((idx) => idx >= 0)
    setTextFormatOnColumns(ws, textColIndices, 200)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  }

  // 3. DANH_MUC sheet (scoped lookup codes)
  const dmRows: string[][] = [
    ["LOẠI DANH MỤC", "MÃ (NHẬP VÀO EXCEL)", "NHÃN HIỂN THỊ / CHI TIẾT", "GHI CHÚ"],
    ...competencies.map((c) => ["NĂNG LỰC CHÍNH", c.code, c.name, c.description]),
    ...SO_NGANH_TYPES.map((t) => ["LOẠI THÀNH TÍCH (SỞ, NGÀNH)", t.code, t.label, "Dùng cho sheet SO_NGANH"]),
    ...SKY_LINE_TYPES.map((t) => ["LOẠI THÀNH TÍCH (SKY-LINE)", t.code, t.label, "Dùng cho sheet SKY_LINE"]),
    ...SO_NGANH_LEVELS.map((l) => ["CẤP CÔNG NHẬN (SỞ, NGÀNH)", l, l, "Dùng cho sheet SO_NGANH"]),
    ...SKY_LINE_LEVELS.map((l) => ["CẤP GHI NHẬN (SKY-LINE)", l, l, "Dùng cho sheet SKY_LINE"]),
    ...SKY_LINE_SCOPES.map((s) => ["PHẠM VI ÁP DỤNG (SKY-LINE)", s, s, "Dùng cho sheet SKY_LINE"]),
    ...COACHING_ROLE_OPTIONS.map((r) => ["VAI TRÒ BỒI DƯỠNG", r.code, r.label, "Dùng cho sheet BOI_DUONG"]),
    ...academicYears.map((y) => [
      "NĂM HỌC",
      y.name,
      y.name,
      y.status === "ACTIVE" ? "Năm học hiện hành" : "",
    ]),
    ...campuses.map((c) => ["CƠ SỞ", c.campusCode, c.campusName, ""]),
    ...departments.map((d) => ["TỔ CHUYÊN MÔN", d.code, d.name, ""]),
    ...teachers.map((t) => ["GIÁO VIÊN TRONG PHẠM VI", t.teacherCode, t.teacherName, ""]),
    ...studentResults.map((sr) => [
      "KẾT QUẢ KỲ THI HS (BOI_DUONG)",
      sr.id,
      `${sr.examName} — ${sr.awardDisplayLabel} (${sr.studentOrTeam})`,
      `Năm học: ${sr.academicYearName}`,
    ]),
  ]
  const wsDm = XLSX.utils.aoa_to_sheet(dmRows)
  wsDm["!cols"] = [{ wch: 30 }, { wch: 28 }, { wch: 48 }, { wch: 34 }]
  setTextFormatOnColumns(wsDm, [1], dmRows.length + 5)
  XLSX.utils.book_append_sheet(wb, wsDm, "DANH_MUC")

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))
}

/**
 * Inspects binary buffer to verify real .xlsx ZIP structure and reject macros (vbaProject.bin).
 */
export async function verifySafeXlsxBuffer(
  buffer: Buffer,
  fileName: string
): Promise<{ ok: boolean; error?: string }> {
  if (!buffer || buffer.length < 4) {
    return { ok: false, error: "File rỗng hoặc không hợp lệ." }
  }
  if (buffer.length > IMPORT_LIMITS.maxFileSizeBytes) {
    return {
      ok: false,
      error: `Dung lượng file vượt quá giới hạn ${Math.round(
        IMPORT_LIMITS.maxFileSizeBytes / (1024 * 1024)
      )}MB.`,
    }
  }
  const lowerName = fileName.toLowerCase()
  if (lowerName.endsWith(".xlsm") || lowerName.endsWith(".xlsb")) {
    return { ok: false, error: "Hệ thống từ chối file chứa macro (.xlsm/.xlsb). Vui lòng dùng file .xlsx chuẩn." }
  }
  if (!lowerName.endsWith(".xlsx")) {
    return { ok: false, error: "Chỉ chấp nhận tệp định dạng .xlsx." }
  }
  // ZIP signature PK\x03\x04
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    return { ok: false, error: "Nội dung tệp không phải là định dạng .xlsx hợp lệ." }
  }

  try {
    const zip = await JSZip.loadAsync(buffer)
    const entryNames = Object.keys(zip.files).map((n) => n.toLowerCase())
    if (!entryNames.some((n) => n === "xl/workbook.xml")) {
      return { ok: false, error: "Tệp .xlsx thiếu cấu trúc workbook chuẩn." }
    }
    if (entryNames.some((n) => n.includes("vbaproject") || n.endsWith(".bin") && n.includes("vba"))) {
      return {
        ok: false,
        error: "Phát hiện macro (VBA) trong tệp Excel. Hệ thống từ chối file chứa macro vì lý do bảo mật.",
      }
    }
  } catch {
    return { ok: false, error: "Không thể giải nén tệp .xlsx. Vui lòng kiểm tra lại file." }
  }

  return { ok: true }
}

function readCellTextPreservingLeadingZeros(ws: XLSX.WorkSheet, r: number, c: number): {
  text: string
  raw: unknown
  hasFormula: boolean
} {
  const addr = XLSX.utils.encode_cell({ r, c })
  const cell = ws[addr] as XLSX.CellObject | undefined
  if (!cell) return { text: "", raw: undefined, hasFormula: false }
  const hasFormula = isFormulaValue(cell as any)
  if (cell.t === "n") {
    // Keep formatted string if available (for dates or text-formatted numbers), plus raw number
    const text = cell.w !== undefined ? String(cell.w).trim() : String(cell.v)
    return { text, raw: cell.v, hasFormula }
  }
  if (cell.t === "d" && cell.v instanceof Date) {
    return { text: cell.w || cell.v.toISOString().slice(0, 10), raw: cell.v, hasFormula }
  }
  const str = cell.v !== undefined && cell.v !== null ? String(cell.v) : ""
  return { text: normalizeCleanText(str), raw: cell.v, hasFormula }
}

function normalizeHeaderForMatch(h: string): string {
  return normalizeViSearch(h.replace(/\*/g, ""))
}

/**
 * Parses and validates an uploaded .xlsx workbook against SSM master data & permissions,
 * returning an ImportPreviewResponse and saving a PREVIEWED import log record.
 */
export async function previewTeacherAchievementsImport(
  scope: TeacherAchievementAccessScope,
  buffer: Buffer,
  fileName: string
): Promise<{ preview?: ImportPreviewResponse; error?: string; statusCode?: number }> {
  await ensureTeacherAchievementSchema()
  if (!scope.canImportExcel) {
    return { error: "Bạn không có quyền nhập Excel trong phân hệ này.", statusCode: 403 }
  }

  const safety = await verifySafeXlsxBuffer(buffer, fileName)
  if (!safety.ok) {
    return { error: safety.error, statusCode: 400 }
  }

  let wb: XLSX.WorkBook
  try {
    wb = XLSX.read(buffer, { type: "buffer", cellDates: false, cellFormula: true, raw: true })
  } catch {
    return { error: "Không thể đọc nội dung tệp Excel.", statusCode: 400 }
  }

  const businessSheets = (["SO_NGANH", "SKY_LINE", "BOI_DUONG"] as const).filter((name) =>
    wb.SheetNames.includes(name)
  )
  if (businessSheets.length === 0) {
    return {
      error:
        "Tệp Excel không có sheet nghiệp vụ hợp lệ (cần ít nhất một trong các sheet: SO_NGANH, SKY_LINE, BOI_DUONG). Vui lòng tải mẫu mới nhất từ SSM.",
      statusCode: 400,
    }
  }

  // Check template version if HUONG_DAN exists
  let detectedVersion = TEMPLATE_VERSION
  if (wb.SheetNames.includes("HUONG_DAN")) {
    const wsGuide = wb.Sheets["HUONG_DAN"]
    const vCell = wsGuide["B2"]
    if (vCell && vCell.v) {
      detectedVersion = normalizeCleanText(String(vCell.v))
      if (detectedVersion !== TEMPLATE_VERSION) {
        return {
          error: `Phiên bản mẫu "${detectedVersion}" không khớp phiên bản hiện hành "${TEMPLATE_VERSION}". Vui lòng tải lại mẫu Excel mới từ SSM.`,
          statusCode: 400,
        }
      }
    }
  }

  // Validate column headers on each present business sheet
  const sheetColIndexMaps = new Map<
    "SO_NGANH" | "SKY_LINE" | "BOI_DUONG",
    Map<string, number>
  >()

  for (const sheetName of businessSheets) {
    const ws = wb.Sheets[sheetName]
    const ref = ws["!ref"]
    if (!ref) continue
    const range = XLSX.utils.decode_range(ref)
    const headerRowIdx = range.s.r
    const colMap = new Map<string, number>()

    const actualHeaders: Array<{ colIdx: number; norm: string }> = []
    for (let c = range.s.c; c <= range.e.c; c++) {
      const { text } = readCellTextPreservingLeadingZeros(ws, headerRowIdx, c)
      if (text) actualHeaders.push({ colIdx: c, norm: normalizeHeaderForMatch(text) })
    }

    const expectedCols = SHEET_COLUMNS[sheetName]
    const missingCols: string[] = []
    for (const colDef of expectedCols) {
      const targetNorm = normalizeHeaderForMatch(colDef.header)
      const found = actualHeaders.find((h) => h.norm === targetNorm)
      if (!found) {
        missingCols.push(colDef.header)
      } else {
        colMap.set(colDef.key, found.colIdx)
      }
    }

    if (missingCols.length > 0) {
      return {
        error: `Sheet ${sheetName} thiếu hoặc sai tên cột chuẩn: ${missingCols.join(", ")}. Vui lòng dùng đúng mẫu Excel tải từ SSM.`,
        statusCode: 400,
      }
    }
    sheetColIndexMaps.set(sheetName, colMap)
  }

  // Preload SSM master catalogs for fast validation
  const [academicYears, campuses, departments, teachers, competencies, studentAchievements] =
    await Promise.all([
      prisma.academicYear.findMany({ select: { id: true, name: true } }),
      prisma.campus.findMany({ select: { id: true, campusCode: true, campusName: true } }),
      prisma.department.findMany({ select: { id: true, code: true, name: true } }),
      prisma.teacher.findMany({
        select: { id: true, teacherCode: true, teacherName: true, campusId: true, departmentId: true },
      }),
      getCompetencyCatalog(),
      prisma.achievement.findMany({
        include: {
          exam: {
            select: {
              name: true,
              category: { select: { name: true } },
              round: { select: { name: true } },
            },
          },
          students: { include: { student: { select: { studentName: true } } } },
        },
      }),
    ])

  const ayByName = new Map(academicYears.map((y) => [normalizeCode(y.name), y]))
  const ayById = new Map(academicYears.map((y) => [y.id, y]))
  const campusByCode = new Map(campuses.map((c) => [normalizeCode(c.campusCode), c]))
  const deptByCode = new Map(departments.map((d) => [normalizeCode(d.code), d]))
  const teacherByCode = new Map(teachers.map((t) => [normalizeCode(t.teacherCode), t]))
  const compByCode = new Map(competencies.map((c) => [normalizeCode(c.code), c]))
  const studentAchById = new Map(studentAchievements.map((a) => [a.id, a]))

  // Existing dedup keys & near-dedup keys in SSM
  const pAny = prisma as any
  const existingRows: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT "businessDedupKey", "groupType", "teacherId", "academicYearId", "achievementType", "title", "recognizingUnit", "recordedDate", "decisionNumber" FROM "teacher_achievements"`
    )
    .catch(() => [])
  const existingDedupSet = new Set(existingRows.map((r) => String(r.businessDedupKey)))
  const existingNearSet = new Set(
    existingRows
      .map((r) =>
        buildNearDedupKey({
          groupType: r.groupType,
          teacherId: r.teacherId,
          academicYearId: r.academicYearId,
          achievementType: r.achievementType,
          title: r.title,
          recognizingUnit: r.recognizingUnit,
          recordedDate: r.recordedDate,
        })
      )
      .filter(Boolean) as string[]
  )

  const seenInFileDedup = new Set<string>()
  const seenInFileNear = new Set<string>()
  const assignmentCache = new Map<string, Awaited<ReturnType<typeof resolveTeacherAssignmentsAtDate>>>()

  const previewRows: ImportPreviewRow[] = []
  let totalDataRows = 0

  for (const sheetName of businessSheets) {
    const ws = wb.Sheets[sheetName]
    const colMap = sheetColIndexMaps.get(sheetName)
    if (!colMap || !ws["!ref"]) continue
    const range = XLSX.utils.decode_range(ws["!ref"])
    const colDefs = SHEET_COLUMNS[sheetName]

    for (let r = range.s.r + 1; r <= range.e.r; r++) {
      const rawValues: Record<string, string> = {}
      const rawObjects: Record<string, unknown> = {}
      let isCompletelyBlank = true
      const issues: ImportRowValidationIssue[] = []

      for (const colDef of colDefs) {
        const cIdx = colMap.get(colDef.key)!
        const { text, raw, hasFormula } = readCellTextPreservingLeadingZeros(ws, r, cIdx)
        rawValues[colDef.key] = text
        rawObjects[colDef.key] = raw
        if (text !== "") isCompletelyBlank = false
        if (hasFormula) {
          issues.push({
            columnKey: colDef.key,
            columnLabel: colDef.header,
            value: text,
            message: "Ô chứa công thức Excel không được phép.",
            suggestion: "Chuyển ô sang giá trị văn bản thuần (Paste Values) và nhập lại.",
            severity: "ERROR",
          })
        }
      }

      if (isCompletelyBlank) continue
      totalDataRows++
      if (totalDataRows > IMPORT_LIMITS.maxTotalRows) {
        return {
          error: `Số dòng dữ liệu vượt quá giới hạn tối đa ${IMPORT_LIMITS.maxTotalRows} dòng mỗi lượt nhập.`,
          statusCode: 400,
        }
      }

      const excelRowNumber = r + 1
      const mapped: ImportPreviewRow["mapped"] = {}

      // 1. Required fields check
      for (const colDef of colDefs) {
        if (colDef.required && !rawValues[colDef.key]) {
          issues.push({
            columnKey: colDef.key,
            columnLabel: colDef.header,
            value: "",
            message: `Thiếu trường bắt buộc "${colDef.header}".`,
            suggestion: `Điền đầy đủ giá trị cho cột ${colDef.header}.`,
            severity: "ERROR",
          })
        }
      }

      // 2. Teacher lookup
      const teacherCodeNorm = normalizeCode(rawValues.teacherCode)
      const teacher = teacherCodeNorm ? teacherByCode.get(teacherCodeNorm) : undefined
      if (rawValues.teacherCode && !teacher) {
        issues.push({
          columnKey: "teacherCode",
          columnLabel: "Mã GV*",
          value: rawValues.teacherCode,
          message: `Mã giáo viên "${rawValues.teacherCode}" không tồn tại trong SSM.`,
          suggestion: "Kiểm tra lại Mã GV ở sheet DANH_MUC (chú ý số 0 ở đầu).",
          severity: "ERROR",
        })
      } else if (teacher) {
        mapped.teacherId = teacher.id
        mapped.teacherCode = teacher.teacherCode
        mapped.teacherName = teacher.teacherName
      }

      // 3. Academic year lookup
      const ayNorm = normalizeCode(rawValues.academicYear)
      const ay = ayNorm ? ayByName.get(ayNorm) || ayById.get(rawValues.academicYear) : undefined
      if (rawValues.academicYear && !ay) {
        issues.push({
          columnKey: "academicYear",
          columnLabel: "Năm học*",
          value: rawValues.academicYear,
          message: `Năm học "${rawValues.academicYear}" không tồn tại trong SSM.`,
          suggestion: "Chọn đúng tên Năm học từ sheet DANH_MUC (ví dụ: 2025-2026).",
          severity: "ERROR",
        })
      } else if (ay) {
        mapped.academicYearId = ay.id
        mapped.academicYearName = ay.name
      }

      // 4. Date parsing (SO_NGANH, SKY_LINE)
      let isoDate: string | null = null
      if (sheetName === "SO_NGANH" || sheetName === "SKY_LINE") {
        const dateVal =
          typeof rawObjects.recordedDate === "number"
            ? rawObjects.recordedDate
            : rawValues.recordedDate
        const parsed = parseAchievementDate(dateVal)
        if (parsed.error) {
          issues.push({
            columnKey: "recordedDate",
            columnLabel: sheetName === "SO_NGANH" ? "Ngày công nhận*" : "Ngày ghi nhận*",
            value: rawValues.recordedDate,
            message: parsed.error,
            suggestion: "Nhập ngày hợp lệ theo định dạng dd/mm/yyyy (ví dụ: 20/11/2026).",
            severity: "ERROR",
          })
        } else {
          isoDate = parsed.iso
          mapped.recordedDate = isoDate
        }
      }

      // 5. Assignment resolution (campus & department) + multi-assignment check
      if (teacher && ay) {
        const cacheKey = `${teacher.id}|${ay.id}`
        let assignRes = assignmentCache.get(cacheKey)
        if (!assignRes) {
          assignRes = await resolveTeacherAssignmentsAtDate(teacher.id, ay.id, isoDate)
          assignmentCache.set(cacheKey, assignRes)
        }

        const explicitCampus = rawValues.campusCode
          ? campusByCode.get(normalizeCode(rawValues.campusCode))
          : undefined
        if (rawValues.campusCode && !explicitCampus) {
          issues.push({
            columnKey: "campusCode",
            columnLabel: "Mã cơ sở",
            value: rawValues.campusCode,
            message: `Mã cơ sở "${rawValues.campusCode}" không tồn tại.`,
            suggestion: "Kiểm tra lại Mã cơ sở ở sheet DANH_MUC.",
            severity: "ERROR",
          })
        }

        const explicitDept = rawValues.departmentCode
          ? deptByCode.get(normalizeCode(rawValues.departmentCode))
          : undefined
        if (rawValues.departmentCode && !explicitDept) {
          issues.push({
            columnKey: "departmentCode",
            columnLabel: "Mã tổ",
            value: rawValues.departmentCode,
            message: `Mã tổ chuyên môn "${rawValues.departmentCode}" không tồn tại.`,
            suggestion: "Kiểm tra lại Mã tổ ở sheet DANH_MUC.",
            severity: "ERROR",
          })
        }

        if (assignRes.requiresSelection && !explicitCampus) {
          issues.push({
            columnKey: "campusCode",
            columnLabel: "Mã cơ sở",
            value: rawValues.campusCode,
            message: `GV ${teacher.teacherName} có ${assignRes.candidates.length} phân công cơ sở/tổ phù hợp (${assignRes.candidates.map((c) => c.campusCode).join(", ")}).`,
            suggestion: "Điền rõ Mã cơ sở (và Mã tổ nếu cần) để xác định đúng phân công.",
            severity: "ERROR",
          })
        } else {
          const fallback = assignRes.candidates[0]
          const resolvedCampusId = explicitCampus?.id || fallback?.campusId || teacher.campusId
          const resolvedCampusObj =
            explicitCampus ||
            campuses.find((c) => c.id === resolvedCampusId) || {
              id: resolvedCampusId,
              campusCode: fallback?.campusCode || "",
              campusName: fallback?.campusName || "",
            }
          const resolvedDeptObj =
            explicitDept ||
            (fallback?.departmentId
              ? departments.find((d) => d.id === fallback.departmentId) || null
              : null)

          mapped.campusId = resolvedCampusObj.id
          mapped.campusCode = resolvedCampusObj.campusCode
          mapped.campusName = resolvedCampusObj.campusName
          mapped.departmentId = resolvedDeptObj?.id || null
          mapped.departmentCode = resolvedDeptObj?.code || null
          mapped.departmentName = resolvedDeptObj?.name || null
          mapped.assignmentSourceNote = explicitCampus
            ? "Xác định theo Mã cơ sở/tổ trong file Excel"
            : "Tự động ánh xạ phân công duy nhất"

          // Permission check on target teacher/campus/department
          if (
            !canAccessTargetRecord(scope, {
              teacherId: teacher.id,
              campusId: mapped.campusId,
              departmentId: mapped.departmentId,
            })
          ) {
            issues.push({
              columnKey: "teacherCode",
              columnLabel: "Mã GV*",
              value: rawValues.teacherCode,
              message: "Dòng dữ liệu nằm ngoài phạm vi quyền của tài khoản hiện tại.",
              suggestion: "Chỉ nhập dữ liệu cho giáo viên trong phạm vi cơ sở / tổ / cá nhân được phân công.",
              severity: "ERROR",
            })
          }
        }
      }

      // 6. Primary competency lookup
      const compNorm = normalizeCode(rawValues.primaryCompetencyCode)
      const comp = compNorm ? compByCode.get(compNorm) : undefined
      if (rawValues.primaryCompetencyCode && !comp) {
        issues.push({
          columnKey: "primaryCompetencyCode",
          columnLabel: "Mã năng lực*",
          value: rawValues.primaryCompetencyCode,
          message: `Mã năng lực "${rawValues.primaryCompetencyCode}" không hợp lệ.`,
          suggestion: "Chọn một trong 6 mã năng lực ở sheet DANH_MUC (VD: NL_DAY_HOC, NL_HO_TRO_HS...).",
          severity: "ERROR",
        })
      } else if (comp) {
        mapped.primaryCompetencyCode = comp.code
        mapped.primaryCompetencyName = comp.name
      }

      mapped.workSummary = rawValues.workAndResult
      mapped.resultSummary = rawValues.workAndResult

      // 7. Group-specific validation
      if (sheetName === "SO_NGANH") {
        const typeFound = SO_NGANH_TYPES.find(
          (t) =>
            t.code === normalizeCode(rawValues.achievementType) ||
            normalizeViSearch(t.label) === normalizeViSearch(rawValues.achievementType)
        )
        if (rawValues.achievementType && !typeFound) {
          issues.push({
            columnKey: "achievementType",
            columnLabel: "Loại thành tích*",
            value: rawValues.achievementType,
            message: `Loại thành tích Sở, ngành "${rawValues.achievementType}" không nằm trong danh mục.`,
            suggestion: `Sử dụng mã: ${SO_NGANH_TYPES.map((t) => t.code).join(", ")}.`,
            severity: "ERROR",
          })
        } else if (typeFound) {
          mapped.achievementType = typeFound.code
          mapped.achievementTypeLabel = typeFound.label
        }
        mapped.title = rawValues.title
        mapped.recognitionLevel = rawValues.recognitionLevel
        mapped.organizingUnit = rawValues.organizingUnit || null
        mapped.recognizingUnit = rawValues.recognizingUnit
        mapped.decisionNumber = rawValues.decisionNumber || null
      } else if (sheetName === "SKY_LINE") {
        const typeFound = SKY_LINE_TYPES.find(
          (t) =>
            t.code === normalizeCode(rawValues.achievementType) ||
            normalizeViSearch(t.label) === normalizeViSearch(rawValues.achievementType)
        )
        if (rawValues.achievementType && !typeFound) {
          issues.push({
            columnKey: "achievementType",
            columnLabel: "Loại thành tích*",
            value: rawValues.achievementType,
            message: `Loại thành tích Sky-Line "${rawValues.achievementType}" không nằm trong danh mục.`,
            suggestion: `Sử dụng mã: ${SKY_LINE_TYPES.map((t) => t.code).join(", ")}.`,
            severity: "ERROR",
          })
        } else if (typeFound) {
          mapped.achievementType = typeFound.code
          mapped.achievementTypeLabel = typeFound.label
        }
        mapped.title = rawValues.title
        mapped.recognitionLevel = rawValues.recognitionLevel
        mapped.recognizingUnit = rawValues.recognizingUnit
        mapped.applicationScope = rawValues.applicationScope
      } else if (sheetName === "BOI_DUONG") {
        const srcAch = rawValues.sourceResultCode
          ? studentAchById.get(rawValues.sourceResultCode)
          : undefined
        if (rawValues.sourceResultCode && !srcAch) {
          issues.push({
            columnKey: "sourceResultCode",
            columnLabel: "Mã kết quả kỳ thi*",
            value: rawValues.sourceResultCode,
            message: `Mã kết quả kỳ thi "${rawValues.sourceResultCode}" không tồn tại trên SSM.`,
            suggestion: "Lấy đúng Mã kết quả kỳ thi từ sheet DANH_MUC (phân hệ Kỳ thi & Thành tích học sinh).",
            severity: "ERROR",
          })
        } else if (srcAch) {
          if (ay && srcAch.academicYearId !== ay.id) {
            const srcAy = ayById.get(srcAch.academicYearId)
            issues.push({
              columnKey: "academicYear",
              columnLabel: "Năm học*",
              value: rawValues.academicYear,
              message: `Năm học "${ay.name}" không khớp với năm học của kết quả nguồn (${srcAy?.name || srcAch.academicYearId}).`,
              suggestion: `Sửa Năm học thành "${srcAy?.name || ""}" cho khớp kết quả kỳ thi.`,
              severity: "ERROR",
            })
          }
          mapped.sourceStudentAchievementId = srcAch.id
          mapped.achievementType = "BOI_DUONG_HS"
          mapped.achievementTypeLabel = "Bồi dưỡng học sinh đạt giải"
          mapped.examName = srcAch.exam?.name || srcAch.name
          mapped.examLevel = srcAch.exam?.round?.name || srcAch.exam?.category?.name || "Kỳ thi học sinh"
          const sNames = (srcAch.students || [])
            .map((s) => s.student?.studentName)
            .filter(Boolean) as string[]
          mapped.studentOrTeam =
            sNames.length > 0 ? sNames.join(", ") : srcAch.type === "DONG_DOI" ? "Đội thi" : "Học sinh"
          mapped.awardLabel = [srcAch.level, srcAch.name].filter(Boolean).join(" — ")
          mapped.title = `${mapped.examName} (${mapped.awardLabel} — ${mapped.studentOrTeam})`
          mapped.recognitionLevel = mapped.examLevel
          mapped.recognizingUnit = srcAch.exam?.category?.name || "Kỳ thi & Thành tích học sinh SSM"
          mapped.recordedDate = srcAch.createdAt.toISOString().slice(0, 10)
        }

        const roleNorm = normalizeViSearch(rawValues.coachingRole)
        let resolvedRole: CoachingRole | null = null
        if (
          normalizeCode(rawValues.coachingRole) === "PHU_TRACH_CHINH" ||
          roleNorm === "phu trach chinh" ||
          roleNorm === "gv boi duong chinh"
        ) {
          resolvedRole = "PHU_TRACH_CHINH"
        } else if (
          normalizeCode(rawValues.coachingRole) === "PHOI_HOP" ||
          roleNorm === "phoi hop" ||
          roleNorm === "dong huong dan"
        ) {
          resolvedRole = "PHOI_HOP"
        }

        if (rawValues.coachingRole && !resolvedRole) {
          issues.push({
            columnKey: "coachingRole",
            columnLabel: "Vai trò*",
            value: rawValues.coachingRole,
            message: `Vai trò "${rawValues.coachingRole}" không hợp lệ.`,
            suggestion: "Chỉ nhập PHU_TRACH_CHINH (Phụ trách chính) hoặc PHOI_HOP (Phối hợp).",
            severity: "ERROR",
          })
        } else {
          mapped.coachingRole = resolvedRole
        }
      }

      // 8. Deduplication & near-duplicate check
      const hasHardErrors = issues.some((i) => i.severity === "ERROR")
      let rowStatus: "VALID" | "ERROR" | "DUPLICATE" = hasHardErrors ? "ERROR" : "VALID"

      if (!hasHardErrors && mapped.teacherId && mapped.academicYearId) {
        const dedupKey = buildBusinessDedupKey({
          groupType: sheetName as TeacherAchievementGroup,
          teacherId: mapped.teacherId,
          academicYearId: mapped.academicYearId,
          sourceStudentAchievementId: mapped.sourceStudentAchievementId,
          achievementType: mapped.achievementType,
          title: mapped.title,
          recognizingUnit: mapped.recognizingUnit,
          recordedDate: mapped.recordedDate,
          decisionNumber: mapped.decisionNumber,
        })
        mapped.businessDedupKey = dedupKey

        if (existingDedupSet.has(dedupKey)) {
          rowStatus = "DUPLICATE"
          issues.push({
            columnKey: sheetName === "BOI_DUONG" ? "sourceResultCode" : "title",
            columnLabel: sheetName === "BOI_DUONG" ? "Mã kết quả kỳ thi*" : "Tên thành tích*",
            value: sheetName === "BOI_DUONG" ? rawValues.sourceResultCode : rawValues.title,
            message: "Bản ghi đã tồn tại trong SSM (trùng khóa nghiệp vụ).",
            suggestion: "Bỏ qua dòng này hoặc chọn 'Chỉ nhập dòng hợp lệ' để tránh tạo trùng.",
            severity: "ERROR",
          })
        } else if (seenInFileDedup.has(dedupKey)) {
          rowStatus = "DUPLICATE"
          issues.push({
            columnKey: sheetName === "BOI_DUONG" ? "sourceResultCode" : "title",
            columnLabel: sheetName === "BOI_DUONG" ? "Mã kết quả kỳ thi*" : "Tên thành tích*",
            value: sheetName === "BOI_DUONG" ? rawValues.sourceResultCode : rawValues.title,
            message: "Bản ghi bị trùng lặp với một dòng trước đó trong cùng file Excel.",
            suggestion: "Xóa dòng trùng lặp trong file Excel hoặc chọn 'Chỉ nhập dòng hợp lệ'.",
            severity: "ERROR",
          })
        } else {
          seenInFileDedup.add(dedupKey)
          // Near-duplicate warning (same core metadata, different or missing decision number)
          const nearKey = buildNearDedupKey({
            groupType: sheetName as TeacherAchievementGroup,
            teacherId: mapped.teacherId,
            academicYearId: mapped.academicYearId,
            achievementType: mapped.achievementType,
            title: mapped.title,
            recognizingUnit: mapped.recognizingUnit,
            recordedDate: mapped.recordedDate,
          })
          mapped.nearDedupKey = nearKey || undefined
          if (nearKey && (existingNearSet.has(nearKey) || seenInFileNear.has(nearKey))) {
            issues.push({
              columnKey: "decisionNumber",
              columnLabel: "Số quyết định",
              value: rawValues.decisionNumber || "(trống)",
              message: "Cảnh báo gần trùng: Cùng giáo viên, tên thành tích, đơn vị và ngày nhưng khác/thiếu số quyết định.",
              suggestion: "Rà soát kỹ trước khi xác nhận nhập để đảm bảo không phải bản ghi trùng.",
              severity: "WARNING",
            })
          }
          if (nearKey) seenInFileNear.add(nearKey)
        }
      }

      previewRows.push({
        rowKey: `${sheetName}_${excelRowNumber}`,
        sheetName,
        excelRowNumber,
        status: rowStatus,
        hasWarning: issues.some((i) => i.severity === "WARNING"),
        rawValues,
        mapped,
        issues,
      })
    }
  }

  if (previewRows.length === 0) {
    return {
      error: "Không tìm thấy dòng dữ liệu nào trong các sheet nghiệp vụ (các dòng trống đã được bỏ qua).",
      statusCode: 400,
    }
  }

  const bySheet: ImportPreviewResponse["summary"]["bySheet"] = {
    SO_NGANH: { total: 0, valid: 0, error: 0, duplicate: 0 },
    SKY_LINE: { total: 0, valid: 0, error: 0, duplicate: 0 },
    BOI_DUONG: { total: 0, valid: 0, error: 0, duplicate: 0 },
  }
  let validRows = 0
  let errorRows = 0
  let duplicateRows = 0
  let warningRows = 0

  for (const row of previewRows) {
    bySheet[row.sheetName].total++
    if (row.status === "VALID") {
      validRows++
      bySheet[row.sheetName].valid++
    } else if (row.status === "DUPLICATE") {
      duplicateRows++
      bySheet[row.sheetName].duplicate++
    } else {
      errorRows++
      bySheet[row.sheetName].error++
    }
    if (row.hasWarning) warningRows++
  }

  const previewToken = `prv_${crypto.randomBytes(12).toString("hex")}`
  const batchCode = generateImportBatchCode()
  const logId = `imp_${crypto.randomBytes(10).toString("hex")}`
  const fileSha256 = crypto.createHash("sha256").update(buffer).digest("hex")
  const nowIso = new Date().toISOString()

  const preview: ImportPreviewResponse = {
    previewToken,
    fileName,
    templateVersion: detectedVersion,
    summary: {
      totalRows: previewRows.length,
      validRows,
      errorRows,
      duplicateRows,
      warningRows,
      bySheet,
    },
    rows: previewRows,
  }

  await pAny.$executeRawUnsafe(
    `INSERT INTO "teacher_achievement_import_logs" (
      "id", "batchCode", "previewToken", "fileName", "fileSha256", "scopeSummary",
      "totalRows", "createdCount", "skippedCount", "errorCount", "duplicateCount",
      "status", "previewPayloadJson", "actorUserId", "actorName", "actorRole", "createdAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'PREVIEWED', ?, ?, ?, ?, ?)`,
    logId,
    batchCode,
    previewToken,
    fileName,
    fileSha256,
    `${scope.roleDisplayLabel} (${scope.roleTier})`,
    previewRows.length,
    errorRows,
    duplicateRows,
    JSON.stringify(previewRows),
    scope.userId,
    scope.userName,
    scope.roleDisplayLabel,
    nowIso
  )

  return { preview }
}

/**
 * Commits a previously previewed import snapshot transactionally & idempotently.
 */
export async function commitTeacherAchievementsImport(
  scope: TeacherAchievementAccessScope,
  previewToken: string,
  mode: "STRICT_ALL" | "VALID_ONLY"
): Promise<{
  result?: {
    importBatchId: string
    batchCode: string
    createdCount: number
    skippedCount: number
    errorCount: number
    duplicateCount: number
    alreadyCommitted?: boolean
  }
  error?: string
  statusCode?: number
}> {
  await ensureTeacherAchievementSchema()
  if (!scope.canImportExcel) {
    return { error: "Bạn không có quyền xác nhận nhập Excel.", statusCode: 403 }
  }

  const pAny = prisma as any
  const logs: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT * FROM "teacher_achievement_import_logs" WHERE "previewToken" = ? LIMIT 1`,
      previewToken
    )
    .catch(() => [])
  const log = logs?.[0]
  if (!log) {
    return { error: "Phiên xem trước không tồn tại hoặc đã hết hạn. Vui lòng tải lại file.", statusCode: 404 }
  }
  if (String(log.actorUserId) !== scope.userId && scope.roleTier !== "SYSTEM_QA_EXEC") {
    return { error: "Bạn không có quyền xác nhận phiên nhập của tài khoản khác.", statusCode: 403 }
  }

  // Idempotency: if already committed (e.g. double-click), return exact previous result!
  if (log.status === "COMMITTED") {
    return {
      result: {
        importBatchId: String(log.id),
        batchCode: String(log.batchCode),
        createdCount: Number(log.createdCount || 0),
        skippedCount: Number(log.skippedCount || 0),
        errorCount: Number(log.errorCount || 0),
        duplicateCount: Number(log.duplicateCount || 0),
        alreadyCommitted: true,
      },
    }
  }

  let rows: ImportPreviewRow[] = []
  try {
    rows = JSON.parse(String(log.previewPayloadJson || "[]"))
  } catch {
    return { error: "Dữ liệu xem trước không hợp lệ.", statusCode: 400 }
  }

  const validRows = rows.filter((r) => r.status === "VALID")
  const errorRowsCount = rows.filter((r) => r.status === "ERROR").length
  const dupRowsCount = rows.filter((r) => r.status === "DUPLICATE").length

  if (mode === "STRICT_ALL" && (errorRowsCount > 0 || dupRowsCount > 0)) {
    return {
      error: `File còn ${errorRowsCount} dòng lỗi và ${dupRowsCount} dòng trùng. Vui lòng sửa lỗi hoặc chọn chế độ "Chỉ nhập dòng hợp lệ".`,
      statusCode: 400,
    }
  }

  if (validRows.length === 0) {
    return { error: "Không có dòng hợp lệ nào để nhập vào hệ thống.", statusCode: 400 }
  }

  const nowIso = new Date().toISOString()
  let createdCount = 0
  let runtimeSkippedDup = 0
  let runtimeForbidden = 0

  for (const row of validRows) {
    const m = row.mapped
    if (!m.teacherId || !m.academicYearId || !m.campusId || !m.businessDedupKey) {
      runtimeForbidden++
      continue
    }

    // Re-verify permission at commit time
    if (
      !canAccessTargetRecord(scope, {
        teacherId: m.teacherId,
        campusId: m.campusId,
        departmentId: m.departmentId || null,
      })
    ) {
      runtimeForbidden++
      continue
    }

    // Re-check uniqueness right before insert (race-safe with UNIQUE constraint)
    const id = `tach_${crypto.randomBytes(10).toString("hex")}`
    const recordCode = generateRecordCode()

    try {
      await pAny.$executeRawUnsafe(
        `INSERT INTO "teacher_achievements" (
          "id", "recordCode", "groupType", "teacherId", "teacherCodeSnapshot", "teacherNameSnapshot",
          "academicYearId", "academicYearNameSnapshot", "campusId", "campusCodeSnapshot", "campusNameSnapshot",
          "departmentId", "departmentCodeSnapshot", "departmentNameSnapshot", "assignmentSourceNote",
          "achievementType", "title", "recognitionLevel", "organizingUnit", "recognizingUnit",
          "recordedDate", "decisionNumber", "applicationScope", "workSummary", "resultSummary",
          "primaryCompetencyCode", "sourceStudentAchievementId", "coachingRole",
          "examNameSnapshot", "examLevelSnapshot", "studentOrTeamSnapshot", "awardSnapshot",
          "businessDedupKey", "importBatchId", "status",
          "createdById", "createdByName", "createdAt", "updatedById", "updatedByName", "updatedAt"
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, 'DRAFT',
          ?, ?, ?, ?, ?, ?
        )`,
        id,
        recordCode,
        row.sheetName,
        m.teacherId,
        m.teacherCode || "",
        m.teacherName || "",
        m.academicYearId,
        m.academicYearName || "",
        m.campusId,
        m.campusCode || "",
        m.campusName || "",
        m.departmentId || null,
        m.departmentCode || null,
        m.departmentName || null,
        m.assignmentSourceNote || "Nhập từ Excel",
        m.achievementType || "",
        m.title || "",
        m.recognitionLevel || null,
        m.organizingUnit || null,
        m.recognizingUnit || null,
        m.recordedDate || null,
        m.decisionNumber || null,
        m.applicationScope || null,
        m.workSummary || null,
        m.resultSummary || null,
        m.primaryCompetencyCode || null,
        m.sourceStudentAchievementId || null,
        m.coachingRole || null,
        m.examName || null,
        m.examLevel || null,
        m.studentOrTeam || null,
        m.awardLabel || null,
        m.businessDedupKey,
        String(log.id),
        scope.userId,
        scope.userName,
        nowIso,
        scope.userId,
        scope.userName,
        nowIso
      )

      await pAny.$executeRawUnsafe(
        `INSERT INTO "teacher_achievement_history" (
          "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
        ) VALUES (?, ?, 'IMPORTED', NULL, 'DRAFT', ?, ?, ?, ?, ?)`,
        `thist_${crypto.randomBytes(8).toString("hex")}`,
        id,
        `Nhập từ file ${log.fileName} (Lượt ${log.batchCode}, dòng ${row.excelRowNumber})`,
        scope.userId,
        scope.userName,
        scope.roleDisplayLabel,
        nowIso
      )

      createdCount++
    } catch (err: any) {
      const msg = String(err?.message || "").toLowerCase()
      if (msg.includes("unique") || msg.includes("constraint")) {
        runtimeSkippedDup++
      } else {
        console.error("[commitTeacherAchievementsImport] row insert error:", err)
        runtimeForbidden++
      }
    }
  }

  const finalErrorCount = errorRowsCount + runtimeForbidden
  const finalDupCount = dupRowsCount + runtimeSkippedDup
  const skippedCount = finalErrorCount + finalDupCount

  await pAny.$executeRawUnsafe(
    `UPDATE "teacher_achievement_import_logs" SET
      "mode" = ?, "createdCount" = ?, "skippedCount" = ?, "errorCount" = ?, "duplicateCount" = ?,
      "status" = 'COMMITTED', "committedAt" = ?
    WHERE "id" = ?`,
    mode,
    createdCount,
    skippedCount,
    finalErrorCount,
    finalDupCount,
    nowIso,
    log.id
  )

  return {
    result: {
      importBatchId: String(log.id),
      batchCode: String(log.batchCode),
      createdCount,
      skippedCount,
      errorCount: finalErrorCount,
      duplicateCount: finalDupCount,
    },
  }
}

/**
 * Generates an .xlsx error file preserving original sheets & text codes (leading zeros)
 * plus columns for original Excel row number, error columns, and fix suggestions.
 */
export function generateImportErrorFileBuffer(rows: ImportPreviewRow[]): Buffer {
  const wb = XLSX.utils.book_new()
  const badRows = rows.filter((r) => r.status === "ERROR" || r.status === "DUPLICATE")

  for (const sheetName of ["SO_NGANH", "SKY_LINE", "BOI_DUONG"] as const) {
    const sheetRows = badRows.filter((r) => r.sheetName === sheetName)
    if (sheetRows.length === 0) continue

    const colDefs = SHEET_COLUMNS[sheetName]
    const headers = [
      ...colDefs.map((c) => c.header),
      "Dòng Excel gốc",
      "Trạng thái",
      "Cột lỗi",
      "Chi tiết lỗi & Hướng sửa",
    ]
    const aoa: string[][] = [headers]

    for (const r of sheetRows) {
      const errCols = Array.from(new Set(r.issues.map((i) => i.columnLabel))).join("; ")
      const details = r.issues
        .map((i) => `[${i.columnLabel}] ${i.message} → ${i.suggestion}`)
        .join(" | ")
      aoa.push([
        ...colDefs.map((c) => safeExcelText(r.rawValues[c.key] || "")),
        String(r.excelRowNumber),
        r.status === "DUPLICATE" ? "Trùng lặp" : "Lỗi",
        safeExcelText(errCols),
        safeExcelText(details),
      ])
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws["!cols"] = [
      ...colDefs.map((c) => ({ wch: c.key === "workAndResult" ? 36 : 20 })),
      { wch: 15 },
      { wch: 14 },
      { wch: 24 },
      { wch: 56 },
    ]
    const textCols = colDefs.map((c, idx) => (c.isTextCode ? idx : -1)).filter((i) => i >= 0)
    setTextFormatOnColumns(ws, textCols, aoa.length + 5)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  }

  if (wb.SheetNames.length === 0) {
    const ws = XLSX.utils.aoa_to_sheet([["Không có dòng lỗi hoặc trùng lặp."]])
    XLSX.utils.book_append_sheet(wb, ws, "KHONG_CO_LOI")
  }

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))
}

/**
 * Exports a filtered report workbook (.xlsx) respecting the exact same query & permission scope.
 * Clearly separates Mã kết quả nguồn and Mã giáo viên to distinguish awards from participations.
 */
export async function generateAchievementsReportBuffer(
  scope: TeacherAchievementAccessScope,
  query: Parameters<typeof listTeacherAchievements>[1]
): Promise<Buffer> {
  const data = await listTeacherAchievements(scope, {
    ...query,
    page: 1,
    pageSize: 5000,
  })

  const wb = XLSX.utils.book_new()

  // Sheet 1: Tong_hop
  const summaryRows: Array<Array<string | number>> = [
    ["BÁO CÁO QUẢN LÝ KẾT QUẢ, THÀNH TÍCH GIÁO VIÊN — SKY-LINE SSM", ""],
    ["Người xuất báo cáo", safeExcelText(`${scope.userName} (${scope.roleDisplayLabel})`)],
    ["Thời điểm xuất", formatIsoDateVi(new Date().toISOString().slice(0, 10))],
    ["", ""],
    ["CHỈ SỐ TỔNG HỢP (THEO PHẠM VI ĐANG XEM)", "GIÁ TRỊ", "ĐƠN VỊ / GHI CHÚ"],
    ["Thành tích Sở, ngành đã xác nhận", data.kpis.soNganhConfirmedCount, "thành tích (Trạng thái cố định: Đã xác nhận)"],
    ["Thành tích Sky-Line đã xác nhận", data.kpis.skyLineConfirmedCount, "thành tích (Trạng thái cố định: Đã xác nhận)"],
    ["Kết quả bồi dưỡng HS đã xác nhận (Số giải duy nhất)", data.kpis.boiDuongConfirmedUniqueResults, "kết quả (đếm theo Mã kết quả nguồn duy nhất)"],
    ["Số giáo viên bồi dưỡng HS đã xác nhận", data.kpis.boiDuongConfirmedTeachers, "giáo viên (đếm theo Mã GV duy nhất)"],
    ["Tổng lượt tham gia bồi dưỡng HS đã xác nhận", data.kpis.boiDuongConfirmedParticipations, "lượt tham gia (liên kết GV – kết quả)"],
    ["Hồ sơ đang chờ xác nhận", data.kpis.pendingConfirmationCount, "hồ sơ (Trạng thái cố định: Chờ xác nhận)"],
    ["Tổng số dòng trong danh sách chi tiết", data.items.length, "bản ghi"],
  ]
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows)
  wsSummary["!cols"] = [{ wch: 48 }, { wch: 18 }, { wch: 48 }]
  XLSX.utils.book_append_sheet(wb, wsSummary, "Tong_hop")

  // Sheet 2: Danh_sach_chi_tiet
  const detailHeaders = [
    "Mã bản ghi",
    "Nhóm thành tích",
    "Mã kết quả nguồn (Bồi dưỡng)",
    "Mã giáo viên",
    "Họ và tên giáo viên",
    "Năm học",
    "Mã cơ sở (tại thời điểm ghi nhận)",
    "Cơ sở",
    "Mã tổ",
    "Tổ chuyên môn",
    "Loại thành tích",
    "Tên thành tích / Kỳ thi",
    "Học sinh / Đội thi",
    "Giải thưởng (HS)",
    "Vai trò bồi dưỡng",
    "Số GV cùng bồi dưỡng",
    "Cấp công nhận / ghi nhận",
    "Đơn vị tổ chức",
    "Đơn vị công nhận / xác nhận",
    "Ngày công nhận / ghi nhận",
    "Số quyết định",
    "Phạm vi áp dụng",
    "Mã năng lực chính",
    "Năng lực chính",
    "Phần việc và kết quả",
    "Trạng thái",
    "Người xác nhận",
    "Thời điểm xác nhận",
  ]

  const detailAoa: string[][] = [detailHeaders]
  for (const item of data.items) {
    detailAoa.push([
      safeExcelText(item.recordCode),
      safeExcelText(item.groupLabel),
      safeExcelText(item.sourceStudentAchievementId || ""),
      safeExcelText(item.teacherCode),
      safeExcelText(item.teacherName),
      safeExcelText(item.academicYearName),
      safeExcelText(item.campusCode),
      safeExcelText(item.campusName),
      safeExcelText(item.departmentCode || ""),
      safeExcelText(item.departmentName || ""),
      safeExcelText(item.achievementTypeLabel),
      safeExcelText(item.title),
      safeExcelText(item.studentOrTeam || ""),
      safeExcelText(item.awardLabel || ""),
      safeExcelText(item.groupType === "BOI_DUONG" ? item.coachingRoleLabel || "" : ""),
      String(item.groupType === "BOI_DUONG" ? item.coCoachCount : ""),
      safeExcelText(item.recognitionLevel || ""),
      safeExcelText(item.organizingUnit || ""),
      safeExcelText(item.recognizingUnit || ""),
      formatIsoDateVi(item.recordedDate),
      safeExcelText(item.decisionNumber || ""),
      safeExcelText(item.applicationScope || ""),
      safeExcelText(item.primaryCompetencyCode || ""),
      safeExcelText(item.primaryCompetencyName || ""),
      safeExcelText(item.resultSummary || item.workSummary || ""),
      safeExcelText(item.statusLabel),
      safeExcelText(item.confirmedByName || ""),
      item.confirmedAt ? formatIsoDateVi(item.confirmedAt.slice(0, 10)) : "",
    ])
  }

  const wsDetail = XLSX.utils.aoa_to_sheet(detailAoa)
  wsDetail["!cols"] = detailHeaders.map((h) => ({
    wch: h.includes("Phần việc") || h.includes("Tên thành tích") ? 38 : 20,
  }))
  setTextFormatOnColumns(wsDetail, [0, 2, 3, 6, 8, 20, 22], detailAoa.length + 5)
  XLSX.utils.book_append_sheet(wb, wsDetail, "Danh_sach_chi_tiet")

  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))
}
