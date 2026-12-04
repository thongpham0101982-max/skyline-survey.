import crypto from "crypto"
import type { TeacherAchievementGroup } from "./types"

/**
 * Removes Vietnamese diacritics and normalizes whitespace for accent-insensitive search.
 */
export function normalizeViSearch(input?: string | null): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Normalizes a code or text field by collapsing whitespace and trimming.
 */
export function normalizeCleanText(input?: string | null): string {
  return String(input || "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Normalizes an identifier code (preserving leading zeros, uppercasing, trimming).
 */
export function normalizeCode(input?: string | null): string {
  return normalizeCleanText(input).toUpperCase()
}

/**
 * Parses either:
 * - dd/mm/yyyy (strict calendar validation, e.g. rejects 31/02/2026)
 * - yyyy-mm-dd
 * - Excel numeric serial date
 * Returns ISO "YYYY-MM-DD" or null if invalid.
 */
export function parseAchievementDate(raw: unknown): { iso: string | null; error?: string } {
  if (raw === null || raw === undefined || raw === "") {
    return { iso: null }
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    // Excel date serial (1900 date system, accounting for Excel 1900 leap year bug)
    if (raw < 1 || raw > 100000) {
      return { iso: null, error: "Số ngày Excel ngoài phạm vi hợp lệ" }
    }
    const utcDays = Math.floor(raw - 25569)
    const d = new Date(utcDays * 86400 * 1000)
    if (Number.isNaN(d.getTime())) {
      return { iso: null, error: "Không thể đọc định dạng ngày Excel" }
    }
    const yyyy = d.getUTCFullYear()
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0")
    const dd = String(d.getUTCDate()).padStart(2, "0")
    return { iso: `${yyyy}-${mm}-${dd}` }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yyyy = raw.getFullYear()
    const mm = String(raw.getMonth() + 1).padStart(2, "0")
    const dd = String(raw.getDate()).padStart(2, "0")
    return { iso: `${yyyy}-${mm}-${dd}` }
  }

  const str = normalizeCleanText(String(raw))
  if (!str) return { iso: null }

  // dd/mm/yyyy or dd-mm-yyyy
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
  if (dmyMatch) {
    const day = Number(dmyMatch[1])
    const month = Number(dmyMatch[2])
    const year = Number(dmyMatch[3])
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
      return { iso: null, error: "Ngày không hợp lệ (cần định dạng dd/mm/yyyy)" }
    }
    const check = new Date(Date.UTC(year, month - 1, day))
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day
    ) {
      return { iso: null, error: `Ngày "${str}" không tồn tại trên lịch` }
    }
    return {
      iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    }
  }

  // yyyy-mm-dd
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymdMatch) {
    const year = Number(ymdMatch[1])
    const month = Number(ymdMatch[2])
    const day = Number(ymdMatch[3])
    const check = new Date(Date.UTC(year, month - 1, day))
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day
    ) {
      return { iso: null, error: `Ngày "${str}" không tồn tại trên lịch` }
    }
    return { iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` }
  }

  return { iso: null, error: `Định dạng ngày "${str}" không hợp lệ (yêu cầu dd/mm/yyyy)` }
}

/**
 * Formats ISO "YYYY-MM-DD" to "dd/mm/yyyy" for Vietnamese UI and Excel display.
 */
export function formatIsoDateVi(iso?: string | null): string {
  if (!iso) return "—"
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return String(iso)
  return `${m[3]}/${m[2]}/${m[1]}`
}

/**
 * Builds deterministic business deduplication key.
 * - BOI_DUONG: BOI_DUONG|<sourceStudentAchievementId>|<teacherId>
 *   (Strictly enforces 1 link per teacher per student achievement result)
 * - SO_NGANH / SKY_LINE:
 *   <group>|<teacherId>|<academicYearId>|<type>|<normTitle>|<normRecognizingUnit>|<isoDate>|<normDecisionNumber>
 */
export function buildBusinessDedupKey(params: {
  groupType: TeacherAchievementGroup
  teacherId: string
  academicYearId: string
  sourceStudentAchievementId?: string | null
  achievementType?: string | null
  title?: string | null
  recognizingUnit?: string | null
  recordedDate?: string | null
  decisionNumber?: string | null
}): string {
  if (params.groupType === "BOI_DUONG") {
    return `BOI_DUONG|${normalizeCleanText(params.sourceStudentAchievementId)}|${normalizeCleanText(params.teacherId)}`
  }
  const parts = [
    params.groupType,
    normalizeCleanText(params.teacherId),
    normalizeCleanText(params.academicYearId),
    normalizeCode(params.achievementType),
    normalizeViSearch(params.title),
    normalizeViSearch(params.recognizingUnit),
    normalizeCleanText(params.recordedDate),
    normalizeCode(params.decisionNumber),
  ]
  const raw = parts.join("|")
  // Hash suffix keeps key compact and index-friendly while deterministic
  const hash = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24)
  return `${params.groupType}_${hash}`
}

/**
 * Builds a near-duplicate key (ignoring decisionNumber) for SO_NGANH & SKY_LINE
 * so we can warn reviewers when a record matches closely except for decisionNumber.
 */
export function buildNearDedupKey(params: {
  groupType: TeacherAchievementGroup
  teacherId: string
  academicYearId: string
  achievementType?: string | null
  title?: string | null
  recognizingUnit?: string | null
  recordedDate?: string | null
}): string | null {
  if (params.groupType === "BOI_DUONG") return null
  const parts = [
    params.groupType,
    normalizeCleanText(params.teacherId),
    normalizeCleanText(params.academicYearId),
    normalizeCode(params.achievementType),
    normalizeViSearch(params.title),
    normalizeViSearch(params.recognizingUnit),
    normalizeCleanText(params.recordedDate),
  ]
  return parts.join("|")
}

/**
 * Detects Excel formula strings or dangerous formula prefixes in user-supplied import cells.
 */
export function isFormulaValue(cell: { f?: string; v?: unknown } | undefined): boolean {
  if (!cell) return false
  if (cell.f && String(cell.f).trim().length > 0) return true
  if (typeof cell.v === "string") {
    const trimmed = cell.v.trim()
    if (trimmed.startsWith("=") || trimmed.startsWith("+=") || trimmed.startsWith("-=")) {
      return true
    }
  }
  return false
}

/**
 * Neutralizes potential CSV/Excel formula injection when exporting text cells.
 */
export function safeExcelText(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val)
  if (!s) return ""
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`
  }
  return s
}

/**
 * Generates a readable unique record code: TTGV-YYYY-XXXXXX
 */
export function generateRecordCode(): string {
  const year = new Date().getFullYear()
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase()
  return `TTGV-${year}-${rand}`
}

export function generateImportBatchCode(): string {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase()
  return `IMP-TTGV-${ymd}-${rand}`
}
