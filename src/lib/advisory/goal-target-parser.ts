import { matchCategoryKey } from "@/lib/advisory/advisoryWeights"

export interface ParsedSubjectTarget {
  targetScore: number
  targetSource: string
  matchedRule: string
}

export interface GoalInputRecord {
  id?: string
  category?: string | null
  targetText?: string | null
  smartSpecific?: string | null
  smartMeasurable?: string | null
  metaTargetValue?: string | null
  metaActionPlanText?: string | null
  actionTexts?: string[]
}

export interface ParsedGoalTargetsResult {
  /** Map keyed by canonical subject key (e.g. "TOAN", "TIENG_ANH") or normalized lowercase subject name */
  subjectTargets: Record<string, ParsedSubjectTarget>
  /** General GPA / target score derived from goal text (null when student only set specific subject goals) */
  generalTargetGpa: number | null
  /** Label explaining where generalTargetGpa came from */
  generalTargetSource: string
  /** True when student set specific subject goal(s) ONLY without an all-subject/GPA/rank goal */
  isSubjectScopedOnly: boolean
  /** True if at least one academic goal text was found and parsed */
  hasAcademicGoal: boolean
  /** Summary of extracted rules for UI transparency */
  extractedRulesSummary: string[]
  /** Primary verbatim academic goal text */
  primaryGoalText: string
  /** Canonical subject keys explicitly mentioned in the student's academic goal text (e.g. "thi hsg lí" -> ["VAT_LI"]) */
  mentionedSubjectKeys: string[]
}

export function stripVietnameseAccents(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
}

/**
 * Bảng định danh chuẩn các môn học phổ thông (không dấu để khớp chính xác cả Vật lí / Vật lý, Địa lí / Địa lý...)
 */
const SUBJECT_ALIASES: Array<{ canonical: string; labelVi: string; aliases: string[] }> = [
  { canonical: "TOAN", labelVi: "Toán học", aliases: ["toan hoc", "toan", "math", "mathematics"] },
  { canonical: "NGU_VAN", labelVi: "Ngữ văn", aliases: ["ngu van", "van hoc", "van", "literature"] },
  { canonical: "TIENG_ANH", labelVi: "Tiếng Anh", aliases: ["tieng anh", "anh van", "english", "ngoai ngu 1", "anh"] },
  { canonical: "VAT_LI", labelVi: "Vật lí", aliases: ["vat li", "vat ly", "physics", "ly", "li"] },
  { canonical: "HOA_HOC", labelVi: "Hóa học", aliases: ["hoa hoc", "chemistry", "hoa"] },
  { canonical: "SINH_HOC", labelVi: "Sinh học", aliases: ["sinh hoc", "biology", "sinh"] },
  { canonical: "LICH_SU", labelVi: "Lịch sử", aliases: ["lich su", "history", "su"] },
  { canonical: "DIA_LI", labelVi: "Địa lí", aliases: ["dia li", "dia ly", "geography", "dia"] },
  { canonical: "TIN_HOC", labelVi: "Tin học", aliases: ["tin hoc", "informatics", "cntt", "tin"] },
  {
    canonical: "GDCD",
    labelVi: "GDCD / GDKTPL",
    aliases: ["giao duc kinh te va phap luat", "kinh te phap luat", "gdktpl", "gdkt&pl", "ktpl", "giao duc cong dan", "gdcd"]
  },
  { canonical: "CONG_NGHE", labelVi: "Công nghệ", aliases: ["cong nghe"] },
  { canonical: "KHTN", labelVi: "Khoa học tự nhiên", aliases: ["khoa hoc tu nhien", "khtn"] },
  { canonical: "KHXH", labelVi: "Khoa học xã hội", aliases: ["khoa hoc xa hoi", "khxh"] },
  { canonical: "TIENG_NHAT", labelVi: "Tiếng Nhật", aliases: ["tieng nhat", "nhat ngu", "japanese", "nhat"] },
  { canonical: "TIENG_TRUNG", labelVi: "Tiếng Trung", aliases: ["tieng trung", "trung van", "hoa ngu", "chinese"] },
  { canonical: "TIENG_PHAP", labelVi: "Tiếng Pháp", aliases: ["tieng phap", "french"] },
  { canonical: "TIENG_HAN", labelVi: "Tiếng Hàn", aliases: ["tieng han", "korean"] }
]

const ALL_ALIAS_SORTED = SUBJECT_ALIASES.flatMap(s =>
  s.aliases.map(alias => ({ canonical: s.canonical, labelVi: s.labelVi, alias }))
).sort((a, b) => b.alias.length - a.alias.length)

/**
 * Chuẩn hóa tên/mã môn học từ sổ điểm (VD: "Toán học", "Vật lí", "Ngữ Văn", "Tiếng Nhật") sang canonical key
 */
export function resolveCanonicalSubjectKey(subjectName?: string | null, subjectCode?: string | null): string | null {
  const normName = stripVietnameseAccents(subjectName || "")
  const normCode = stripVietnameseAccents(subjectCode || "")

  for (const item of ALL_ALIAS_SORTED) {
    if (normName === item.alias || normCode === item.alias) return item.canonical
  }
  for (const item of ALL_ALIAS_SORTED) {
    if (item.alias.length >= 3 && (normName.includes(item.alias) || normCode.includes(item.alias))) {
      return item.canonical
    }
  }
  return null
}

function clampScore(val: number): number | null {
  if (Number.isNaN(val) || val < 5 || val > 10) return null
  return Math.round(val * 10) / 10
}

interface RawSmartTargetItem {
  subjectId?: string
  subjectName?: string
  subjectCode?: string
  overallTarget?: number
  targetScore?: number
  targetScores?: Record<string, number>
  note?: string
}

/**
 * Phân tích toàn bộ mục tiêu học tập của học sinh để xác định điểm mục tiêu từng môn và mục tiêu chung.
 */
export function parseStudentGoalTargets(
  allGoals: GoalInputRecord[],
  targetPeriod: string,
  checkpointCode: string,
  gradeLevel = "K12"
): ParsedGoalTargetsResult {
  const academicGoals = allGoals.filter(g => matchCategoryKey(g.category || "", gradeLevel) === "HOC_TAP")
  const subjectTargets: Record<string, ParsedSubjectTarget> = {}
  const extractedRulesSummary: string[] = []

  let generalTargetGpa: number | null = null
  let generalTargetSource = "Mặc định chuẩn trường"

  const setSubjectTarget = (
    canonicalOrKey: string,
    score: number,
    targetSource: string,
    matchedRule: string,
    overwrite = false
  ) => {
    if (!subjectTargets[canonicalOrKey] || overwrite) {
      subjectTargets[canonicalOrKey] = { targetScore: score, targetSource, matchedRule }
      if (!extractedRulesSummary.includes(matchedRule)) {
        extractedRulesSummary.push(matchedRule)
      }
    }
  }

  // 1. Ưu tiên đọc JSON cấu trúc trong smartMeasurable (nếu HS/GV đã thiết lập từng môn)
  for (const g of academicGoals) {
    if (!g.smartMeasurable) continue
    try {
      const parsed = JSON.parse(g.smartMeasurable)
      const items: RawSmartTargetItem[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { targets?: RawSmartTargetItem[] }).targets)
        ? (parsed as { targets: RawSmartTargetItem[] }).targets
        : []

      for (const item of items) {
        let score = item.overallTarget ?? item.targetScore
        if (item.targetScores && item.targetScores[targetPeriod] !== undefined) {
          score = Number(item.targetScores[targetPeriod])
        } else if (item.targetScores && item.targetScores[checkpointCode] !== undefined) {
          score = Number(item.targetScores[checkpointCode])
        }
        const valid = score !== undefined ? clampScore(Number(score)) : null
        if (valid !== null) {
          const canonical =
            resolveCanonicalSubjectKey(item.subjectName, item.subjectCode) ||
            stripVietnameseAccents(item.subjectName || item.subjectCode || item.subjectId || "")
          if (canonical) {
            setSubjectTarget(
              canonical,
              valid,
              "Mục tiêu môn (SMART)",
              `${item.subjectName || canonical}: ${valid}`,
              true
            )
          }
        }
      }

      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const gpa = clampScore(Number((parsed as { targetGpa?: number }).targetGpa))
        if (gpa !== null) {
          generalTargetGpa = gpa
          generalTargetSource = `Từ mục tiêu ĐTB (${gpa})`
          extractedRulesSummary.push(`ĐTB chung: ${gpa}`)
        }
      }
    } catch {
      // Không phải JSON — sẽ xử lý cùng văn bản tự do bên dưới
    }
  }

  // Chỉ đọc nội dung Mục tiêu (targetText, metaTargetValue, smartMeasurable dạng text) — KHÔNG đọc kế hoạch hành động/việc làm để tránh nhầm "1 tiếng", "2 bài" thành điểm!
  const academicTextParts: string[] = []
  for (const g of academicGoals) {
    if (g.targetText) academicTextParts.push(g.targetText)
    if (g.metaTargetValue && g.metaTargetValue !== g.targetText) academicTextParts.push(g.metaTargetValue)
    if (g.smartMeasurable && !g.smartMeasurable.trim().startsWith("{") && !g.smartMeasurable.trim().startsWith("[")) {
      academicTextParts.push(g.smartMeasurable)
    }
  }

  // Ngoài ra, kiểm tra nhanh chứng chỉ ngoại ngữ / điểm môn nếu HS ghi ở mục tiêu Định hướng
  const otherGoalsText = allGoals
    .filter(g => matchCategoryKey(g.category || "", gradeLevel) !== "HOC_TAP")
    .map(g => [g.targetText, g.metaTargetValue].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(" ; ")

  const combinedRaw = academicTextParts.join(" ; ")
  const combinedNorm = stripVietnameseAccents(combinedRaw)
  const combinedWithOtherNorm = stripVietnameseAccents([combinedRaw, otherGoalsText].filter(Boolean).join(" ; "))

  // 2. Nhận diện chứng chỉ ngoại ngữ TRƯỚC (để tránh "6.0 IELTS" bị hiểu nhầm là ĐTB 6.0!)
  let sanitizedNorm = combinedNorm

  // 2a. IELTS (VD: "đạt 6.0 ielts", "ielts 6.5", "ielts >= 7.0")
  const ieltsMatch =
    combinedWithOtherNorm.match(/(?:ielts)\s*(?:dat|tren|tu|>=|=>|:|=|-|\s)*(\d(?:[.,]\d)?)/i) ||
    combinedWithOtherNorm.match(/(\d(?:[.,]\d)?)\s*\+?\s*ielts\b/i)
  if (ieltsMatch) {
    const band = parseFloat(ieltsMatch[1].replace(",", "."))
    if (!Number.isNaN(band) && band >= 4.0 && band <= 9.0) {
      const mappedEn = band >= 7.0 ? 9.5 : band >= 6.0 ? 9.0 : band >= 5.0 ? 8.5 : 8.0
      setSubjectTarget(
        "TIENG_ANH",
        mappedEn,
        `Từ mục tiêu IELTS ${band}`,
        `IELTS ${band} → Tiếng Anh ${mappedEn}`
      )
    }
  }
  sanitizedNorm = sanitizedNorm
    .replace(/(?:ielts)\s*(?:dat|tren|tu|>=|=>|:|=|-|\s)*\d(?:[.,]\d)?\+?/gi, " ")
    .replace(/\d(?:[.,]\d)?\+?\s*ielts\b/gi, " ")

  // 2b. JLPT (Tiếng Nhật: N1..N5)
  const jlptMatch = combinedWithOtherNorm.match(/\b(?:jlpt\s*)?(n[1-5])\b/i)
  if (jlptMatch) {
    const lvl = jlptMatch[1].toUpperCase()
    const mappedJp = ["N1", "N2", "N3"].includes(lvl) ? 9.0 : 8.5
    setSubjectTarget("TIENG_NHAT", mappedJp, `Từ mục tiêu JLPT ${lvl}`, `JLPT ${lvl} → Tiếng Nhật ${mappedJp}`)
  }

  // 2c. HSK (Tiếng Trung: HSK 1..6)
  const hskMatch = combinedWithOtherNorm.match(/\bhsk\s*([1-6])\b/i)
  if (hskMatch) {
    const lvl = Number(hskMatch[1])
    const mappedCn = lvl >= 4 ? 9.0 : 8.5
    setSubjectTarget("TIENG_TRUNG", mappedCn, `Từ mục tiêu HSK ${lvl}`, `HSK ${lvl} → Tiếng Trung ${mappedCn}`)
  }

  // 3. Trích xuất điểm mục tiêu theo từng môn cụ thể (hỗ trợ cả liệt kê nhiều môn chung 1 mức điểm)
  // Tạo regex khớp tên môn chuẩn (có word boundary để tránh "anh" khớp "hành")
  const aliasPattern = ALL_ALIAS_SORTED.map(a => a.alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")

  // 3a. Mẫu nhiều môn hoặc 1 môn + điểm: "toan, ly, hoa >= 8.5", "toan dat 8.5", "ngu van tren 8.0"
  const multiSubRegex = new RegExp(
    `(?:^|[\\s,;.(/])((?:(?:mon\\s+)?(?:${aliasPattern}))(?:\\s*(?:,|\\/|va|&|-)\\s*(?:mon\\s+)?(?:${aliasPattern}))*)\\s*(?:dat|tren|tu|>=|=>|>|:|=|-|\\s)+(\\d{1,2}(?:[.,]\\d{1,2})?)(?:\\s*diem|\\+)?(?=$|[\\s,;.)/])`,
    "gi"
  )

  for (const m of sanitizedNorm.matchAll(multiSubRegex)) {
    const rawSubs = m[1]
    const sc = clampScore(parseFloat(m[2].replace(",", ".")))
    if (sc === null) continue
    // Tách danh sách môn
    const parts = rawSubs.split(/\s*(?:,|\/|\bva\b|&|-)\s*/i).map(s => s.replace(/^mon\s+/i, "").trim()).filter(Boolean)
    for (const p of parts) {
      const hit = ALL_ALIAS_SORTED.find(a => a.alias === p)
      if (hit) {
        setSubjectTarget(hit.canonical, sc, "Từ mục tiêu môn", `${hit.labelVi}: ${sc}`, true)
      }
    }
  }

  // 3b. Mẫu điểm đứng trước môn: "dat 8.5 mon toan", "9.0 diem tieng anh"
  const scoreBeforeSubRegex = new RegExp(
    `(?:dat|tren|tu|>=|=>|>|\\b)(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*(?:diem\\s+)?(?:mon\\s+)(${aliasPattern})(?=$|[\\s,;.)/])`,
    "gi"
  )
  for (const m of sanitizedNorm.matchAll(scoreBeforeSubRegex)) {
    const sc = clampScore(parseFloat(m[1].replace(",", ".")))
    const hit = ALL_ALIAS_SORTED.find(a => a.alias === m[2].trim())
    if (sc !== null && hit) {
      setSubjectTarget(hit.canonical, sc, "Từ mục tiêu môn", `${hit.labelVi}: ${sc}`, true)
    }
  }

  // 4. Trích xuất ĐTB / điểm mục tiêu chung từ văn bản mục tiêu học tập
  if (generalTargetGpa === null) {
    const gpaRegex =
      /(?:dtb|diem\s*trung\s*binh|diem\s*tong\s*ket|tong\s*ket|gpa|cac\s*mon|moi\s*mon|tat\s*ca\s*cac\s*mon)\s*(?:dat|tren|tu|>=|=>|>|:|=|-|\s)*(\d{1,2}(?:[.,]\d{1,2})?)/i
    const gpaMatch = sanitizedNorm.match(gpaRegex)
    if (gpaMatch) {
      const gpa = clampScore(parseFloat(gpaMatch[1].replace(",", ".")))
      if (gpa !== null) {
        generalTargetGpa = gpa
        generalTargetSource = `Từ mục tiêu ĐTB (${gpa})`
        extractedRulesSummary.push(`ĐTB chung: ${gpa}`)
      }
    }
  }

  // 5. Nhận diện danh hiệu / học lực theo Thông tư 22/2021/TT-BGDĐT từ nội dung mục tiêu
  if (generalTargetGpa === null && sanitizedNorm.length > 0) {
    if (/\b(hsxs|xuat sac|hoc sinh xuat sac)\b/i.test(sanitizedNorm)) {
      generalTargetGpa = 9.0
      generalTargetSource = "Từ mục tiêu: HS Xuất sắc"
      extractedRulesSummary.push("Danh hiệu HS Xuất sắc → mục tiêu chung 9.0")
    } else if (/\b(hsg|hoc sinh gioi|hoc luc gioi|dat gioi|muc tot|loai tot)\b/i.test(sanitizedNorm)) {
      generalTargetGpa = 8.0
      generalTargetSource = "Từ mục tiêu: HS Giỏi"
      extractedRulesSummary.push("Danh hiệu HS Giỏi → mục tiêu chung 8.0")
    } else if (/\b(hsk|hoc sinh kha|hoc luc kha|dat kha|muc kha|loai kha)\b/i.test(sanitizedNorm)) {
      generalTargetGpa = 7.0
      generalTargetSource = "Từ mục tiêu: HS Khá"
      extractedRulesSummary.push("Danh hiệu HS Khá → mục tiêu chung 7.0")
    } else if (/\b(trung binh|muc dat|len lop|do tot nghiep|dau tot nghiep)\b/i.test(sanitizedNorm)) {
      generalTargetGpa = 6.5
      generalTargetSource = "Từ mục tiêu: Mức Đạt"
      extractedRulesSummary.push("Mục tiêu mức Đạt → mục tiêu chung 6.5")
    } else if (/\b(dau dai hoc|do dai hoc|dau vao|do vao|thi dai hoc|khoi [abcd]\d{0,2})\b/i.test(sanitizedNorm)) {
      generalTargetGpa = 8.0
      generalTargetSource = "Từ mục tiêu xét tuyển ĐH"
      extractedRulesSummary.push("Mục tiêu xét tuyển ĐH → mục tiêu chung 8.0")
    }
  }

  // Nếu học sinh CHỈ đặt mục tiêu cho 1 hoặc vài môn cụ thể (VD: "Đạt 6.5 IELTS", "Toán 8.5, Lý 8.0")
  // mà KHÔNG đặt ĐTB chung / danh hiệu toàn diện, KHÔNG suy diễn điểm cho các môn khác!
  const explicitCount = Object.keys(subjectTargets).length
  const isSubjectScopedOnly = generalTargetGpa === null && explicitCount > 0

  if (generalTargetGpa === null && !isSubjectScopedOnly) {
    generalTargetGpa = 8.0
    generalTargetSource = academicGoals.length > 0 ? "Mục tiêu chung (chưa ghi điểm)" : "Mặc định chuẩn trường"
  }

  const primaryGoalText =
    academicGoals.find(g => g.targetText && g.targetText.trim().length > 0)?.targetText?.trim() ||
    "Chưa nhập mục tiêu học tập"

  // Nhận diện các môn học được nhắc đích danh trong nội dung mục tiêu (kể cả khi không ghi điểm số, VD: "thi hsg lí", "ôn thi Toán Anh")
  const mentionedSet = new Set<string>(Object.keys(subjectTargets))
  const combinedAcademicGoalText = stripVietnameseAccents(
    academicGoals
      .map(g =>
        [
          g.targetText,
          g.smartSpecific,
          g.metaTargetValue,
          g.metaActionPlanText,
          ...(g.actionTexts || [])
        ]
          .filter(Boolean)
          .join(" ")
      )
      .join(" ")
  )

  if (combinedAcademicGoalText) {
    // Tránh bắt nhầm từ phổ thông như "ly do", "tam ly", "su dung", "dia diem", "anh huong", "tin nhan", "sinh hoat", "hoa binh"
    const cleanedForMention = combinedAcademicGoalText
      .replace(/\b(ly do|tam ly|quan ly|xu ly|su dung|su kien|dia diem|dia chi|anh huong|tin nhan|thong tin|tu tin|sinh hoat|hoc sinh|thi sinh|hoa binh|van hoa|toan bo|toan dien|toan truong|van de|van dong|nhat ky|chu nhat|thu nhat)\b/gi, " ")

    for (const entry of SUBJECT_ALIASES) {
      for (const alias of entry.aliases) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i")
        if (regex.test(cleanedForMention)) {
          mentionedSet.add(entry.canonical)
          break
        }
      }
    }
  }

  return {
    subjectTargets,
    generalTargetGpa,
    generalTargetSource,
    isSubjectScopedOnly,
    hasAcademicGoal: academicGoals.length > 0,
    extractedRulesSummary,
    primaryGoalText,
    mentionedSubjectKeys: Array.from(mentionedSet)
  }
}

/**
 * Tra cứu Điểm Mục Tiêu cho một môn học cụ thể từ kết quả đã phân tích.
 */
export function resolveTargetForSubject(
  subjectName: string,
  subjectCode: string,
  parsed: ParsedGoalTargetsResult
): { targetScore: number | null; targetSource: string; isGoalSubject: boolean } {
  const canonical = resolveCanonicalSubjectKey(subjectName, subjectCode)
  if (canonical && parsed.subjectTargets[canonical]) {
    return {
      targetScore: parsed.subjectTargets[canonical].targetScore,
      targetSource: parsed.subjectTargets[canonical].targetSource,
      isGoalSubject: true
    }
  }

  const normName = stripVietnameseAccents(subjectName)
  const normCode = stripVietnameseAccents(subjectCode)
  for (const [key, val] of Object.entries(parsed.subjectTargets)) {
    const normKey = stripVietnameseAccents(key)
    if (normName === normKey || normCode === normKey || (normKey.length >= 3 && normName.includes(normKey))) {
      return { targetScore: val.targetScore, targetSource: val.targetSource, isGoalSubject: true }
    }
  }

  if (parsed.isSubjectScopedOnly || parsed.generalTargetGpa === null) {
    return {
      targetScore: null,
      targetSource: "Không thuộc mục tiêu",
      isGoalSubject: false
    }
  }

  return {
    targetScore: parsed.generalTargetGpa,
    targetSource: parsed.generalTargetSource,
    isGoalSubject: true
  }
}
