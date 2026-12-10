/**
 * Chuẩn hóa Giới tính và Ngày sinh khi Import / Cập nhật hàng loạt học sinh từ Excel (VNEdu, SIS, mẫu SSM).
 *
 * Nguyên tắc:
 * - Tuyệt đối KHÔNG tự ép về "Nam" khi thiếu cột hoặc ô trống.
 * - Hỗ trợ cả cột "Giới tính" / "GT" / "Phái" / "Gender" lẫn định dạng VNEdu có cột "Nữ" đánh dấu x / X / ✓ / 1.
 */

export type NormalizedGender = "Nam" | "Nữ" | "Khác"

const FEMALE_MARKERS = new Set([
  "x",
  "✓",
  "✔",
  "☑",
  "v",
  "1",
  "true",
  "có",
  "co",
  "yes",
  "nữ",
  "nu",
  "f",
  "female",
])

const MALE_MARKERS = new Set([
  "x",
  "✓",
  "✔",
  "☑",
  "v",
  "1",
  "true",
  "có",
  "co",
  "yes",
  "nam",
  "m",
  "male",
])

function cleanHeaderKey(key: string): string {
  return String(key || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[*:\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Chuẩn hóa giá trị từ cột Giới tính tường minh (VD: "Nam", "Nữ", "Nu", "Female", "F", "Male", "M").
 * Trả về `null` nếu ô trống hoặc không nhận diện được (không ép mặc định thành "Nam").
 */
export function normalizeGenderValue(raw: unknown): NormalizedGender | null {
  if (raw === null || raw === undefined) return null
  const val = String(raw).normalize("NFC").trim().toLowerCase()
  if (!val || val === "-" || val === "—" || val === "--" || val === "chưa cập nhật" || val === "null") {
    return null
  }

  // Kiểm tra Nữ trước (tránh nhầm chuỗi chứa cả hai)
  if (
    val === "nữ" ||
    val === "nu" ||
    val === "f" ||
    val === "female" ||
    val === "gái" ||
    val === "gai" ||
    val === "bé gái" ||
    val === "be gai" ||
    val === "học sinh nữ" ||
    val === "hs nữ" ||
    val.startsWith("nữ ") ||
    val.endsWith(" nữ")
  ) {
    return "Nữ"
  }

  if (
    val === "nam" ||
    val === "m" ||
    val === "male" ||
    val === "trai" ||
    val === "bé trai" ||
    val === "be trai" ||
    val === "học sinh nam" ||
    val === "hs nam" ||
    val.startsWith("nam ") ||
    val.endsWith(" nam")
  ) {
    return "Nam"
  }

  if (val === "khác" || val === "khac" || val === "other") {
    return "Khác"
  }

  return null
}

function isExplicitGenderHeader(cleanedKey: string): boolean {
  if (
    cleanedKey.includes("giới tính") ||
    cleanedKey.includes("gioi tinh") ||
    cleanedKey.includes("gender") ||
    cleanedKey === "sex" ||
    cleanedKey.includes("phái") ||
    cleanedKey === "phai"
  ) {
    return true
  }
  return (
    cleanedKey === "gt" ||
    cleanedKey === "g.t" ||
    cleanedKey === "giới" ||
    cleanedKey === "gioi"
  )
}

function isFemaleCheckboxHeader(cleanedKey: string): boolean {
  return (
    cleanedKey === "nữ" ||
    cleanedKey === "nu" ||
    cleanedKey === "hs nữ" ||
    cleanedKey === "hs nu" ||
    cleanedKey === "học sinh nữ" ||
    cleanedKey === "hoc sinh nu" ||
    cleanedKey === "female" ||
    cleanedKey === "is_female"
  )
}

function isMaleCheckboxHeader(cleanedKey: string): boolean {
  return (
    cleanedKey === "nam" ||
    cleanedKey === "hs nam" ||
    cleanedKey === "học sinh nam" ||
    cleanedKey === "hoc sinh nam" ||
    cleanedKey === "male" ||
    cleanedKey === "is_male"
  )
}

/**
 * Trích xuất & chuẩn hóa Giới tính từ một dòng Excel dạng key-value (`sheet_to_json`).
 *
 * Thứ tự ưu tiên:
 * 1. Cột tường minh (`Giới tính`, `GT`, `Phái`, `Giới`, `Gender`, `Sex`):
 *    - Nếu có giá trị hợp lệ -> trả về `"Nam" | "Nữ" | "Khác"`.
 *    - Nếu ô trống -> trả về `null` (trừ khi đồng thời có cột checkbox `Nữ` được đánh dấu).
 * 2. Cột checkbox `Nữ` (định dạng xuất phổ biến của VNEdu / Sổ gọi tên ghi điểm):
 *    - Nếu ô chứa `x`, `X`, `✓`, `✔`, `1`, `true`, `Có`, `Nữ`... -> `"Nữ"`.
 *    - Nếu đồng thời có cột checkbox `Nam`: kiểm tra đánh dấu ở cột `Nam` -> `"Nam"`, ngược lại `null`.
 *    - Nếu chỉ có duy nhất cột checkbox `Nữ` và ô trống -> `"Nam"` (quy ước chuẩn của VNEdu).
 * 3. Không có cột giới tính nào -> `null`.
 */
export function extractGenderFromRow(row: Record<string, unknown>): NormalizedGender | null {
  if (!row || typeof row !== "object") return null

  const entries = Object.entries(row).map(([k, v]) => ({
    rawKey: k,
    cleanedKey: cleanHeaderKey(k),
    value: v,
  }))

  // 1. Cột Giới tính tường minh
  const explicitCols = entries.filter((e) => isExplicitGenderHeader(e.cleanedKey))
  for (const col of explicitCols) {
    const normalized = normalizeGenderValue(col.value)
    if (normalized) return normalized
  }

  // 2. Cột checkbox "Nữ" / "Nam" (kiểu xuất từ VNEdu)
  const femaleCol = entries.find((e) => isFemaleCheckboxHeader(e.cleanedKey))
  const maleCol = entries.find((e) => isMaleCheckboxHeader(e.cleanedKey))

  if (femaleCol) {
    const fVal = femaleCol.value
    const isMarkedFemale =
      fVal === true ||
      fVal === 1 ||
      FEMALE_MARKERS.has(String(fVal ?? "").normalize("NFC").trim().toLowerCase())

    if (isMarkedFemale) return "Nữ"

    if (maleCol) {
      const mVal = maleCol.value
      const isMarkedMale =
        mVal === true ||
        mVal === 1 ||
        MALE_MARKERS.has(String(mVal ?? "").normalize("NFC").trim().toLowerCase())
      return isMarkedMale ? "Nam" : null
    }

    // Định dạng VNEdu: chỉ có cột "Nữ" (đánh dấu x cho nữ, để trống cho nam)
    return "Nam"
  }

  if (maleCol) {
    const mVal = maleCol.value
    const isMarkedMale =
      mVal === true ||
      mVal === 1 ||
      MALE_MARKERS.has(String(mVal ?? "").normalize("NFC").trim().toLowerCase())
    if (isMarkedMale) return "Nam"
  }

  return null
}

/**
 * Chuẩn hóa Ngày sinh từ ô Excel (serial number, Date, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD)
 * về chuỗi ISO UTC `YYYY-MM-DDT00:00:00.000Z` để tránh lệch ngày theo múi giờ.
 */
export function parseExcelDateToIso(rawDate: unknown): string | null {
  if (rawDate === null || rawDate === undefined || rawDate === "") return null

  if (rawDate instanceof Date) {
    if (isNaN(rawDate.getTime())) return null
    const y = rawDate.getFullYear()
    const m = rawDate.getMonth()
    const d = rawDate.getDate()
    if (y < 1950 || y > 2100) return null
    return new Date(Date.UTC(y, m, d)).toISOString()
  }

  if (typeof rawDate === "number" && Number.isFinite(rawDate)) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((rawDate - 25569) * 86400 * 1000)
    const dt = new Date(utcMs)
    if (isNaN(dt.getTime())) return null
    const y = dt.getUTCFullYear()
    const m = dt.getUTCMonth()
    const d = dt.getUTCDate()
    if (y < 1950 || y > 2100) return null
    return new Date(Date.UTC(y, m, d)).toISOString()
  }

  const str = String(rawDate).trim()
  if (!str || str === "-" || str === "—") return null

  // Match YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/)
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10)
    const m = parseInt(isoMatch[2], 10)
    const d = parseInt(isoMatch[3], 10)
    if (y >= 1950 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, m - 1, d)).toISOString()
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const vnMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/)
  if (vnMatch) {
    const d = parseInt(vnMatch[1], 10)
    const m = parseInt(vnMatch[2], 10)
    let y = parseInt(vnMatch[3], 10)
    if (y < 100) y = y >= 50 ? 1900 + y : 2000 + y
    if (y >= 1950 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, m - 1, d)).toISOString()
    }
  }

  const fallback = new Date(str)
  if (!isNaN(fallback.getTime())) {
    const y = fallback.getUTCFullYear()
    if (y >= 1950 && y <= 2100) {
      return new Date(Date.UTC(y, fallback.getUTCMonth(), fallback.getUTCDate())).toISOString()
    }
  }

  return null
}
