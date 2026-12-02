export type CurriculumGroupId = "MOET" | "BILINGUAL" | "SKL"
export type ClassProgramType = "MOET" | "BILINGUAL"
export type ReportProgramScope = "ALL" | "MOET" | "BILINGUAL" | "SKL"

export interface CurriculumGroupMeta {
  id: CurriculumGroupId
  roman: string
  label: string
  shortLabel: string
  description: string
  order: number
}

export const CURRICULUM_GROUP_ORDER: CurriculumGroupId[] = ["MOET", "BILINGUAL", "SKL"]

export const CURRICULUM_GROUP_META: Record<CurriculumGroupId, CurriculumGroupMeta> = {
  MOET: {
    id: "MOET",
    roman: "I",
    label: "Chương trình Bộ GD&ĐT",
    shortLabel: "Chương trình Bộ",
    description: "Các môn học bắt buộc & lựa chọn theo CTGDPT 2018 (Thông tư 22 / Thông tư 27)",
    order: 1,
  },
  BILINGUAL: {
    id: "BILINGUAL",
    roman: "II",
    label: "Chương trình Song ngữ & Quốc tế",
    shortLabel: "Song ngữ & Quốc tế",
    description: "Các môn chương trình Quốc tế, Cambridge, ESL, IELTS, Global Studies",
    order: 2,
  },
  SKL: {
    id: "SKL",
    roman: "III",
    label: "Các môn Đặc thù Sky-Line",
    shortLabel: "Đặc thù Sky-Line",
    description: "STEM, Cảm xúc xã hội (CXXH), Tâm lý, Hướng nghiệp, Kỹ năng & phát triển năng lực Sky-Line",
    order: 3,
  },
}

export const REPORT_PROGRAM_SCOPE_OPTIONS: Array<{
  id: ReportProgramScope
  label: string
  shortLabel: string
}> = [
  { id: "ALL", label: "Tất cả chương trình của lớp", shortLabel: "Tất cả" },
  { id: "MOET", label: "Chương trình Bộ GD&ĐT", shortLabel: "Chương trình Bộ" },
  { id: "BILINGUAL", label: "Chương trình Song ngữ & Quốc tế", shortLabel: "Song ngữ" },
  { id: "SKL", label: "Các môn Đặc thù Sky-Line", shortLabel: "Đặc thù Sky-Line" },
]

function normalizeText(value?: string | null): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
}

function parseCategoryTokens(category?: string | null): string[] {
  const raw = String(category || "").trim()
  if (!raw) return []
  return raw
    .split(",")
    .map((token) => token.trim().toUpperCase())
    .filter(Boolean)
    .map((token) => (token === "INTERNATIONAL" ? "BILINGUAL" : token))
}

const BILINGUAL_EXACT_CODES = new Set([
  "ESL",
  "INT-ENG",
  "INT-MAT",
  "INT-SCI",
  "INT-GLOBAL",
  "INT-IELTS",
  "INT-BUS",
  "INT-LIT",
  "INT-ICT",
  "MAT",
  "MATH",
  "MATHS",
  "ENG",
  "AE",
  "IELTS",
  "SAT",
  "IL",
  "GLS",
  "GP",
  "BUS",
  "ECON",
  "CS",
])

const SKL_EXACT_CODES = new Set([
  "STE",
  "STEM",
  "HNG",
  "TLY",
  "CXXH",
  "GCX",
  "SEL",
  "GDGT",
  "GDT",
  "GDTC_FIN",
  "FIN",
  "KNS",
  "CDS",
  "SKL",
  "BOI",
  "SWIM",
  "PIANO",
  "ROBOTICS",
  "AI",
])

const MOET_EXACT_CODES = new Set([
  "TOA",
  "NVA",
  "TVI",
  "TA",
  "TAV",
  "KHT",
  "KHTN",
  "LSD",
  "LSDL",
  "LSU",
  "DLI",
  "VLI",
  "HHO",
  "SHO",
  "ICT",
  "TIN",
  "TIN_HOC",
  "GDCD",
  "GCD",
  "KTPL",
  "GDKTPL",
  "CGE",
  "CNG",
  "ANA",
  "AM_NHAC",
  "MTU",
  "MY_THUAT",
  "GTC",
  "GDTC",
  "HDTN",
  "HDTNHN",
  "GDDP",
  "NDGDCDP",
  "TN-XH",
  "TNXH",
  "DDC",
  "QPAN",
  "GDQP",
])

const MOET_ORDER_WEIGHT: Array<[RegExp, number]> = [
  [/^(TOA|TOAN)/, 10],
  [/^(TVI|TIENG VIET)/, 12],
  [/^(NVA|NGU VAN)/, 14],
  [/^(TA|TAV|TIENG ANH)/, 16],
  [/^(KHT|KHTN|KHOA HOC TU NHIEN)/, 20],
  [/^(VLI|VAT L)/, 22],
  [/^(HHO|HOA HOC)/, 24],
  [/^(SHO|SINH HOC)/, 26],
  [/^(KHOA HOC|TN-XH|TNXH|TU NHIEN)/, 28],
  [/^(LSD|LSDL|LICH SU VA DIA L)/, 30],
  [/^(LSU|LICH SU)/, 32],
  [/^(DLI|DIA L)/, 34],
  [/^(ICT|TIN|TIN_HOC)/, 40],
  [/^(GDCD|GCD|KTPL|GDKTPL|DAO DUC|DDC)/, 44],
  [/^(CGE|CNG|CONG NGHE)/, 48],
  [/^(ANA|AM_NHAC|AM NHAC)/, 60],
  [/^(MTU|MY_THUAT|MI THUAT)/, 62],
  [/^(GTC|GDTC|GIAO DUC THE CHAT)/, 64],
  [/^(QPAN|GDQP|QUOC PHONG)/, 66],
  [/^(HDTN|HDTNHN|TRAI NGHIEM)/, 68],
  [/^(GDDP|NDGDCDP|DIA PHUONG)/, 70],
]

const BILINGUAL_ORDER_WEIGHT: Array<[RegExp, number]> = [
  [/^(ESL|ENG|INT-ENG|ENGLISH|ACADEMIC ENGLISH|AE)/, 10],
  [/^(IELTS|INT-IELTS)/, 15],
  [/^(MAT|MATH|MATHS|INT-MAT|MATHEMATICS)/, 20],
  [/^(SCI|INT-SCI|SCIENCE)/, 30],
  [/^(INT-GLOBAL|GLS|GLOBAL|GP)/, 40],
  [/^(INT-BUS|BUS|BUSINESS)/, 50],
  [/^(IL|INDEPENDENT)/, 60],
]

const SKL_ORDER_WEIGHT: Array<[RegExp, number]> = [
  [/^(STE|STEM)/, 10],
  [/^(CXXH|GCX|SEL|CAM XUC)/, 20],
  [/^(TLY|TAM LY)/, 30],
  [/^(HNG|HUONG NGHIEP)/, 40],
  [/^(GDGT|GIOI TINH)/, 50],
  [/^(FIN|TAI CHINH)/, 60],
  [/^(KNS|KY NANG)/, 70],
  [/^(CDS|CONG DAN SO)/, 80],
]

/**
 * Phân loại 1 môn học vào 1 trong 3 nhóm chương trình chuẩn Sky-Line:
 * - MOET: Chương trình Bộ GD&ĐT
 * - BILINGUAL: Chương trình Song ngữ & Quốc tế
 * - SKL: Các môn Đặc thù Sky-Line
 */
export function resolveSubjectCurriculumGroup(subject: {
  code?: string | null
  subjectCode?: string | null
  name?: string | null
  subjectName?: string | null
  category?: string | null
  curriculumGroup?: string | null
}): CurriculumGroupId {
  // 1. Respect explicit curriculumGroup if already computed
  const explicitGroup = String(subject.curriculumGroup || "").toUpperCase().trim()
  if (explicitGroup === "MOET" || explicitGroup === "BILINGUAL" || explicitGroup === "SKL") {
    return explicitGroup
  }

  const codeUpper = String(subject.subjectCode || subject.code || "").trim().toUpperCase()
  const nameRaw = String(subject.subjectName || subject.name || "").trim()
  const nameNorm = normalizeText(nameRaw)
  const tokens = parseCategoryTokens(subject.category).filter((t) => t !== "KSDV")

  // 2. Explicit non-MOET category tags in DB take strong precedence
  if (tokens.includes("BILINGUAL")) return "BILINGUAL"
  if (tokens.includes("SKL")) return "SKL"

  // 3. Code & Name heuristics (handles legacy records where Subject.category was left default "MOET")
  if (
    BILINGUAL_EXACT_CODES.has(codeUpper) ||
    codeUpper.startsWith("INT-") ||
    codeUpper.startsWith("INT_") ||
    codeUpper.startsWith("CAM-") ||
    codeUpper.startsWith("UK-")
  ) {
    return "BILINGUAL"
  }

  // Handle "SCI" carefully: "Science" => BILINGUAL, "Khoa học" (Tiểu học Bộ GD&ĐT) => MOET
  if (codeUpper === "SCI") {
    if (nameNorm.includes("science") || nameNorm.includes("cambridge") || nameNorm.includes("song ngu")) {
      return "BILINGUAL"
    }
    return "MOET"
  }

  if (
    nameNorm === "esl" ||
    nameNorm.startsWith("esl ") ||
    nameNorm === "english" ||
    nameNorm.startsWith("english ") ||
    nameNorm === "mathematics" ||
    nameNorm === "maths" ||
    nameNorm === "math" ||
    nameNorm === "science" ||
    nameNorm.includes("global studies") ||
    nameNorm.includes("global perspective") ||
    nameNorm.includes("independent learning") ||
    nameNorm.includes("business studies") ||
    nameNorm.includes("ielts") ||
    nameNorm.includes("cambridge") ||
    nameNorm.includes("academic english") ||
    nameNorm.includes("song ngu") ||
    nameNorm.includes("quoc te")
  ) {
    return "BILINGUAL"
  }

  if (SKL_EXACT_CODES.has(codeUpper)) {
    return "SKL"
  }

  if (
    nameNorm === "stem" ||
    nameNorm.startsWith("stem ") ||
    nameNorm.includes("stem/") ||
    nameNorm.includes("stem /") ||
    nameNorm.includes("huong nghiep") ||
    nameNorm.includes("tam ly") ||
    nameNorm.includes("cxxh") ||
    nameNorm.includes("cam xuc xa hoi") ||
    nameNorm.includes("giao duc gioi tinh") ||
    nameNorm.includes("giao duc tai chinh") ||
    nameNorm.includes("ky nang song") ||
    nameNorm.includes("cong dan so") ||
    nameNorm.includes("dac thu") ||
    nameNorm.includes("sky-line") ||
    nameNorm.includes("boi loi") ||
    nameNorm.includes("robotics")
  ) {
    return "SKL"
  }

  if (MOET_EXACT_CODES.has(codeUpper)) {
    return "MOET"
  }

  return "MOET"
}

/**
 * Xác định chương trình của lớp học:
 * - BILINGUAL: Lớp Chương trình Song ngữ / Quốc tế / Hệ I / Song bằng (VD: 9UK_CS3, 5SB, 6I1, Hệ I...)
 * - MOET: Lớp Chương trình Bộ GD&ĐT / Hội nhập Sky-Line (Hệ S, 6/1, 9A1...)
 */
export function resolveClassProgramType(classInfo?: {
  className?: string | null
  educationSystem?: string | null
  programType?: string | null
  hasBilingualAssignmentsOrGrades?: boolean
} | null): ClassProgramType {
  if (!classInfo) return "MOET"

  const explicit = String(classInfo.programType || "").toUpperCase().trim()
  if (explicit === "BILINGUAL" || explicit === "INTERNATIONAL") return "BILINGUAL"
  if (explicit === "MOET") return "MOET"

  const eduNorm = normalizeText(classInfo.educationSystem)
  const nameUpper = String(classInfo.className || "").toUpperCase().trim()

  // Explicit educationSystem checks
  if (
    eduNorm.includes("he i") ||
    eduNorm === "i" ||
    eduNorm.includes("song ngu") ||
    eduNorm.includes("song bang") ||
    eduNorm.includes("quoc te") ||
    eduNorm.includes("bilingual") ||
    eduNorm.includes("international") ||
    eduNorm.includes("cambridge") ||
    eduNorm.includes("hng") ||
    eduNorm.includes("mng") ||
    /\buk\b/.test(eduNorm) ||
    /\bsb\b/.test(eduNorm)
  ) {
    return "BILINGUAL"
  }

  if (
    eduNorm.includes("he s") ||
    eduNorm === "s" ||
    eduNorm.includes("hoi nhap") ||
    eduNorm.includes("hns") ||
    eduNorm.includes("mns") ||
    eduNorm.includes("chuong trinh bo") ||
    eduNorm.includes("moet")
  ) {
    return "MOET"
  }

  // Fallback to className naming conventions at Sky-Line (e.g., 9UK_CS3, 5UK, 6SB, 7I1, 8QT, 4HNG)
  if (
    /(^|\d|_|\/|-)(UK|SB|QT|HNG|MNG|INT|CAM|BIL)(\d|_|\/|-|$)/.test(nameUpper) ||
    /^\d+I(\d|_|\/|-|$)/.test(nameUpper)
  ) {
    return "BILINGUAL"
  }

  if (classInfo.hasBilingualAssignmentsOrGrades) {
    return "BILINGUAL"
  }

  return "MOET"
}

export function getClassProgramLabel(programType: ClassProgramType): string {
  return programType === "BILINGUAL"
    ? "Chương trình Song ngữ & Quốc tế (Hệ I)"
    : "Chương trình Bộ GD&ĐT (Hệ S)"
}

export function getClassProgramShortLabel(programType: ClassProgramType): string {
  return programType === "BILINGUAL" ? "Song ngữ (Hệ I)" : "Chương trình Bộ (Hệ S)"
}

/**
 * Sắp xếp môn học khoa học trong từng nhóm chương trình
 */
export function getSubjectSortWeight(subject: {
  code?: string | null
  subjectCode?: string | null
  name?: string | null
  subjectName?: string | null
  category?: string | null
  curriculumGroup?: string | null
  orderIndex?: number | null
}): number {
  const group = resolveSubjectCurriculumGroup(subject)
  const codeUpper = String(subject.subjectCode || subject.code || "").trim().toUpperCase()
  const nameUpper = normalizeText(subject.subjectName || subject.name).toUpperCase()

  const weights =
    group === "BILINGUAL"
      ? BILINGUAL_ORDER_WEIGHT
      : group === "SKL"
        ? SKL_ORDER_WEIGHT
        : MOET_ORDER_WEIGHT

  for (const [regex, w] of weights) {
    if (regex.test(codeUpper) || regex.test(nameUpper)) {
      return w
    }
  }

  return typeof subject.orderIndex === "number" && subject.orderIndex > 0 ? 100 + subject.orderIndex : 500
}

export interface SubjectLike {
  id?: string
  code?: string | null
  subjectCode?: string | null
  name?: string | null
  subjectName?: string | null
  category?: string | null
  curriculumGroup?: string | null
  orderIndex?: number | null
}

export function sortSubjectsByCurriculum<T extends SubjectLike>(subjects: T[]): T[] {
  return [...subjects].sort((a, b) => {
    const ga = CURRICULUM_GROUP_META[resolveSubjectCurriculumGroup(a)].order
    const gb = CURRICULUM_GROUP_META[resolveSubjectCurriculumGroup(b)].order
    if (ga !== gb) return ga - gb

    const wa = getSubjectSortWeight(a)
    const wb = getSubjectSortWeight(b)
    if (wa !== wb) return wa - wb

    const na = String(a.subjectName || a.name || "")
    const nb = String(b.subjectName || b.name || "")
    return na.localeCompare(nb, "vi-VN")
  })
}

export interface GroupedSubjectsSection<T = SubjectLike> {
  groupId: CurriculumGroupId
  meta: CurriculumGroupMeta
  subjects: T[]
}

/**
 * Nhóm danh sách môn học theo 3 phân nhóm chuẩn (MOET -> BILINGUAL -> SKL),
 * hỗ trợ lọc theo phạm vi xuất (ALL / MOET / BILINGUAL / SKL).
 */
export function groupSubjectsByCurriculum<T extends SubjectLike>(
  subjects: T[],
  scope: ReportProgramScope = "ALL"
): GroupedSubjectsSection<T>[] {
  const buckets: Record<CurriculumGroupId, T[]> = {
    MOET: [],
    BILINGUAL: [],
    SKL: [],
  }

  for (const sub of subjects) {
    const groupId = resolveSubjectCurriculumGroup(sub)
    if (scope !== "ALL" && groupId !== scope) continue
    buckets[groupId].push(sub)
  }

  return CURRICULUM_GROUP_ORDER.filter((groupId) => buckets[groupId].length > 0).map((groupId) => ({
    groupId,
    meta: CURRICULUM_GROUP_META[groupId],
    subjects: sortSubjectsByCurriculum(buckets[groupId]),
  }))
}

export function countSubjectsByCurriculum(subjects: SubjectLike[]): Record<CurriculumGroupId, number> {
  const counts: Record<CurriculumGroupId, number> = { MOET: 0, BILINGUAL: 0, SKL: 0 }
  for (const sub of subjects) {
    counts[resolveSubjectCurriculumGroup(sub)] += 1
  }
  return counts
}

/**
 * Lọc danh sách môn học phù hợp với loại chương trình của lớp:
 * - Lớp Chương trình Bộ (MOET): giữ MOET + SKL; chỉ giữ môn BILINGUAL nếu lớp thực sự có phân công giảng dạy hoặc đã có điểm.
 * - Lớp Chương trình Song ngữ (BILINGUAL): giữ đầy đủ MOET + BILINGUAL + SKL.
 */
export function filterSubjectsForClassProgram<T extends SubjectLike & { id: string }>(
  subjects: T[],
  classProgramType: ClassProgramType,
  assignedOrGradedSubjectIds: Set<string>
): T[] {
  if (classProgramType === "BILINGUAL") {
    return sortSubjectsByCurriculum(subjects)
  }

  const filtered = subjects.filter((sub) => {
    const group = resolveSubjectCurriculumGroup(sub)
    if (group !== "BILINGUAL") return true
    return assignedOrGradedSubjectIds.has(sub.id)
  })

  return sortSubjectsByCurriculum(filtered)
}
