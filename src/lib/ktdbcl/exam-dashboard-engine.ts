/**
 * Pure aggregation & normalization engine for SSM Exam & Achievement Dashboard.
 * Shared by backend API, CSV export, and Vitest unit tests to guarantee 100% consistency.
 */

export type StandardScopeKey = "TRUONG" | "PHUONG_XA" | "THANH_PHO" | "QUOC_GIA"
export type ScopeKey = StandardScopeKey | "CAP_KHAC" | "CHUA_PHAN_LOAI"

export type AwardTierKey =
  | "NHAT"
  | "NHI"
  | "BA"
  | "KHUYEN_KHICH"
  | "KHAC"
  | "CHUA_PHAN_LOAI"

export const STANDARD_SCOPES: { key: StandardScopeKey; label: string }[] = [
  { key: "TRUONG", label: "Trường" },
  { key: "PHUONG_XA", label: "Phường/Xã" },
  { key: "THANH_PHO", label: "Thành phố" },
  { key: "QUOC_GIA", label: "Quốc gia" },
]

export const SCOPE_LABELS: Record<ScopeKey, string> = {
  TRUONG: "Trường",
  PHUONG_XA: "Phường/Xã",
  THANH_PHO: "Thành phố",
  QUOC_GIA: "Quốc gia",
  CAP_KHAC: "Cấp khác",
  CHUA_PHAN_LOAI: "Chưa phân loại",
}

export const AWARD_TIER_META: { key: AwardTierKey; label: string }[] = [
  { key: "NHAT", label: "Giải Nhất" },
  { key: "NHI", label: "Giải Nhì" },
  { key: "BA", label: "Giải Ba" },
  { key: "KHUYEN_KHICH", label: "Khuyến khích" },
  { key: "KHAC", label: "Khác" },
  { key: "CHUA_PHAN_LOAI", label: "Chưa phân loại" },
]

export interface ExamRoundRef {
  id: string
  code: string
  name: string
}

export interface DashboardStudentMember {
  studentId: string
  studentCode: string
  studentName: string
  className: string
  grade?: string | null
  campusId: string | null
  campusName: string
}

export interface DashboardAchievementInput {
  id: string
  name: string
  type: string // "CA_NHAN" | "DONG_DOI"
  category: string
  level: string | null | undefined
  academicYearId: string
  examId: string | null
  round?: ExamRoundRef | null
  teacherName?: string | null
  status?: string | null // undefined or "OFFICIAL" | "APPROVED" = official; "DRAFT" | "PENDING" | "REJECTED" | "REVOKED" = excluded
  sourceType?: "DIRECT" | "SUPPLEMENTAL_APPROVED"
  students: DashboardStudentMember[]
}

export interface DashboardSupplementalRequestInput {
  id: string
  examId: string | null
  examName: string
  achievementId: string | null
  achievementName: string
  type: string
  category: string
  level: string | null | undefined
  academicYearId: string
  status: string // "PENDING" | "APPROVED" | "REJECTED" | "REVOKED" | "DRAFT"
  student: DashboardStudentMember | null
}

export interface DashboardExamInput {
  id: string
  code: string
  name: string
  categoryId: string
  categoryName: string
  academicYearId: string | null
  plan: string | null
  grade: string | null
  startDate: Date | string | null
  endDate: Date | string | null
  isCompleted?: boolean
  completedAt?: Date | string | null
  isPriority?: boolean
  round?: ExamRoundRef | null
  /** Optional multi-round list when an exam spans multiple rounds/scopes */
  rounds?: ExamRoundRef[]
  /** Optional explicitly declared campus IDs for exam scope; null/empty means infer from plan/registrations */
  declaredCampusIds?: string[] | null
  /** Registered student campus IDs (from ExamStudent) */
  registeredCampusIds?: string[]
  registeredCount?: number
}

export interface DashboardFilterParams {
  academicYearId?: string
  /** Effective allowed campus IDs enforced by backend RBAC (empty = full access) */
  allowedCampusIds?: string[]
  /** Selected campus filter from UI ("ALL" or specific campusId) */
  campusId?: string
  /** Selected scope filter ("ALL" or ScopeKey) */
  scope?: string
  /** Selected exam category ID */
  categoryId?: string
  /** Table-only search query (supports Vietnamese accented & unaccented) */
  search?: string
  page?: number
  pageSize?: number
}

export interface ScopeStatRow {
  key: ScopeKey
  label: string
  isStandard: boolean
  examCount: number
  studentCount: number
  awardCount: number
  subScopeLabels: string[]
}

export interface DashboardCampusRef {
  id: string
  campusCode: string
  campusName: string
}

export interface CampusStatRow {
  campusId: string
  campusCode: string
  campusName: string
  examsWithAwardsCount: number
  studentCount: number
  awardCount: number
  tierCounts: Record<AwardTierKey, number>
}

export interface AwardTierStatRow {
  key: AwardTierKey
  label: string
  count: number
  originalBreakdown: { code: string; label: string; count: number }[]
}

export interface ExamDashboardTableRow {
  id: string
  code: string
  name: string
  categoryId: string
  categoryName: string
  scopes: { key: ScopeKey; label: string; originalLabel: string }[]
  primaryScopeLabel: string
  statusKey: "COMPLETED" | "ACTIVE" | "UPCOMING" | "ENDED" | "UNSCHEDULED"
  statusLabel: string
  awardedStudentCount: number
  awardCount: number
  registeredCount: number
  isPriority: boolean
  isCompleted: boolean
  hasUnclassifiedScope: boolean
  hasUnclassifiedCampusScope: boolean
}

export interface ExamDetailAwardItem {
  id: string
  name: string
  type: "CA_NHAN" | "DONG_DOI"
  typeLabel: string
  category: string
  levelCode: string
  levelOriginalLabel: string
  tierKey: AwardTierKey
  tierLabel: string
  scopeKey: ScopeKey
  scopeLabel: string
  roundName: string
  teacherName: string
  studentCount: number
  students: DashboardStudentMember[]
  sourceType: "DIRECT" | "SUPPLEMENTAL_APPROVED"
}

export interface ExamDashboardResult {
  kpis: {
    totalExams: number
    totalAwardedStudents: number
    totalAwards: number
    examsWithAwards: number
  }
  scopeStats: ScopeStatRow[]
  otherScopeStats: ScopeStatRow[]
  unclassifiedScopeStat: ScopeStatRow | null
  campusStats: CampusStatRow[]
  awardStructure: AwardTierStatRow[]
  table: {
    rows: ExamDashboardTableRow[]
    allMatchedRows: ExamDashboardTableRow[]
    total: number
    page: number
    pageSize: number
    totalPages: number
  }
  dataQuality: {
    unclassifiedScopeExamCount: number
    unclassifiedAwardTierCount: number
    unassignedCampusExamCount: number
    campusHistoryNote: string
    multiScopeExplanation: string
  }
}

export function normalizeVietnameseText(input?: string | null): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

export function resolveScopeFromCodeOrName(
  code?: string | null,
  name?: string | null
): { key: ScopeKey; label: string; originalLabel: string } {
  const rawCode = String(code || "").trim().toUpperCase()
  const rawName = String(name || "").trim()
  const normCode = normalizeVietnameseText(rawCode)
  const normName = normalizeVietnameseText(rawName)

  if (!rawCode && !rawName) {
    return { key: "CHUA_PHAN_LOAI", label: SCOPE_LABELS.CHUA_PHAN_LOAI, originalLabel: "Chưa phân loại" }
  }

  // Explicitly unclassified plan
  if (rawCode === "TU_DANG_KY") {
    return { key: "CHUA_PHAN_LOAI", label: SCOPE_LABELS.CHUA_PHAN_LOAI, originalLabel: "Tự đăng ký (chưa phân cấp)" }
  }

  // 1. Quốc gia / Toàn quốc / Bộ GD&ĐT
  if (
    rawCode === "CAP_QUOC_GIA" ||
    rawCode === "QUOC_GIA" ||
    rawCode === "TOAN_QUOC" ||
    rawCode === "BO" ||
    normName.includes("quoc gia") ||
    normName.includes("toan quoc") ||
    normName.includes("bo gd")
  ) {
    return {
      key: "QUOC_GIA",
      label: SCOPE_LABELS.QUOC_GIA,
      originalLabel: rawName || "Quốc gia",
    }
  }

  // 2. Thành phố / Tỉnh / Sở GD&ĐT
  if (
    rawCode === "CAP_THANH_PHO" ||
    rawCode === "THANH_PHO" ||
    rawCode === "CAP_TINH" ||
    rawCode === "SO" ||
    normName.includes("thanh pho") ||
    normName.includes("so gd") ||
    normName.includes("cap tinh")
  ) {
    return {
      key: "THANH_PHO",
      label: SCOPE_LABELS.THANH_PHO,
      originalLabel: rawName || "Thành phố",
    }
  }

  // 3. Phường/Xã (hoặc Quận/Huyện cũ nếu có trong dữ liệu lịch sử)
  if (
    rawCode === "CAP_PHUONG" ||
    rawCode === "PHUONG" ||
    rawCode === "PHUONG_XA" ||
    rawCode === "CAP_XA" ||
    normName.includes("phuong") ||
    normName.includes("cap xa")
  ) {
    return {
      key: "PHUONG_XA",
      label: SCOPE_LABELS.PHUONG_XA,
      originalLabel: rawName || "Phường/Xã",
    }
  }

  // 4. Trường / Hệ thống
  if (
    rawCode === "CAP_TRUONG" ||
    rawCode === "CAP_TRUONG_HT" ||
    rawCode === "TRUONG" ||
    rawCode === "HE_THONG" ||
    normName.includes("truong") ||
    normName.includes("he thong") ||
    normCode === "cap_truong"
  ) {
    return {
      key: "TRUONG",
      label: SCOPE_LABELS.TRUONG,
      originalLabel: rawName || (rawCode === "HE_THONG" ? "Hệ thống" : "Trường"),
    }
  }

  // 5. Các cấp hợp lệ ngoài 4 nhóm (Quốc tế, Khu vực, Miền Trung, Giải đấu vô địch...)
  return {
    key: "CAP_KHAC",
    label: SCOPE_LABELS.CAP_KHAC,
    originalLabel: rawName || rawCode,
  }
}

export function resolveExamScopes(
  exam: DashboardExamInput
): { key: ScopeKey; label: string; originalLabel: string }[] {
  const roundList: ExamRoundRef[] = []
  if (Array.isArray(exam.rounds) && exam.rounds.length > 0) {
    roundList.push(...exam.rounds)
  } else if (exam.round) {
    roundList.push(exam.round)
  }

  if (roundList.length > 0) {
    const seen = new Map<string, { key: ScopeKey; label: string; originalLabel: string }>()
    for (const r of roundList) {
      const resolved = resolveScopeFromCodeOrName(r.code, r.name)
      const dedupeKey = `${resolved.key}::${resolved.originalLabel}`
      if (!seen.has(dedupeKey)) {
        seen.set(dedupeKey, resolved)
      }
    }
    return Array.from(seen.values())
  }

  // Fallback to official exam-level plan field for single-level exams
  if (exam.plan && exam.plan.trim()) {
    const planDisplayMap: Record<string, string> = {
      HE_THONG: "Hệ thống",
      TRUONG: "Trường",
      PHUONG: "Phường",
      SO: "Sở GD&ĐT",
      BO: "Bộ GD&ĐT",
      TU_DANG_KY: "Tự đăng ký",
    }
    return [resolveScopeFromCodeOrName(exam.plan, planDisplayMap[exam.plan] || exam.plan)]
  }

  return [
    {
      key: "CHUA_PHAN_LOAI",
      label: SCOPE_LABELS.CHUA_PHAN_LOAI,
      originalLabel: "Chưa phân loại",
    },
  ]
}

export function resolveAwardTier(
  levelCode?: string | null,
  levelLabelMap?: Record<string, string>
): { key: AwardTierKey; label: string; originalLabel: string; code: string } {
  const rawCode = String(levelCode || "").trim()
  if (!rawCode) {
    return {
      key: "CHUA_PHAN_LOAI",
      label: "Chưa phân loại",
      originalLabel: "Chưa phân loại",
      code: "",
    }
  }

  const upperCode = rawCode.toUpperCase()
  const mappedLabel =
    levelLabelMap?.[rawCode] || levelLabelMap?.[upperCode] || rawCode
  const normLabel = normalizeVietnameseText(mappedLabel)

  // Strict mapping: only map Nhất / Nhì / Ba / Khuyến khích.
  // Vàng, Bạc, Đồng, Top 10, Giải Tư (KK), Giải chuyên đề stay in "KHAC" with original labels preserved.
  if (
    upperCode === "1" ||
    upperCode === "NHAT" ||
    upperCode === "GIAI_NHAT" ||
    normLabel === "nhat" ||
    normLabel === "giai nhat"
  ) {
    return { key: "NHAT", label: "Giải Nhất", originalLabel: mappedLabel, code: rawCode }
  }

  if (
    upperCode === "2" ||
    upperCode === "NHI" ||
    upperCode === "GIAI_NHI" ||
    normLabel === "nhi" ||
    normLabel === "giai nhi"
  ) {
    return { key: "NHI", label: "Giải Nhì", originalLabel: mappedLabel, code: rawCode }
  }

  if (
    upperCode === "3" ||
    upperCode === "BA" ||
    upperCode === "GIAI_BA" ||
    normLabel === "ba" ||
    normLabel === "giai ba"
  ) {
    return { key: "BA", label: "Giải Ba", originalLabel: mappedLabel, code: rawCode }
  }

  if (
    upperCode === "KHUYEN_KHICH" ||
    upperCode === "GIAI_KHUYEN_KHICH" ||
    normLabel.includes("khuyen khich")
  ) {
    return {
      key: "KHUYEN_KHICH",
      label: "Khuyến khích",
      originalLabel: mappedLabel,
      code: rawCode,
    }
  }

  return {
    key: "KHAC",
    label: "Khác",
    originalLabel: mappedLabel,
    code: rawCode,
  }
}

export function isOfficialAchievement(ach: DashboardAchievementInput): boolean {
  const status = String(ach.status || "OFFICIAL").trim().toUpperCase()
  if (["DRAFT", "PENDING", "REJECTED", "REVOKED", "CANCELLED"].includes(status)) {
    return false
  }
  const cat = String(ach.category || "").trim().toUpperCase()
  if (!cat || cat === "DU_THI" || cat === "PARTICIPATION" || cat === "THAM_GIA") {
    return false
  }
  return true
}

export function getExamLifecycleStatus(
  exam: Pick<DashboardExamInput, "startDate" | "endDate" | "isCompleted">,
  nowDate: Date = new Date()
): {
  key: "COMPLETED" | "ACTIVE" | "UPCOMING" | "ENDED" | "UNSCHEDULED"
  label: string
} {
  if (exam.isCompleted) {
    return { key: "COMPLETED", label: "Đã hoàn thành" }
  }
  if (!exam.startDate && !exam.endDate) {
    return { key: "UNSCHEDULED", label: "Chưa xếp lịch" }
  }
  const start = exam.startDate ? new Date(exam.startDate) : null
  const end = exam.endDate ? new Date(exam.endDate) : null

  if (start && nowDate < start) {
    return { key: "UPCOMING", label: "Sắp diễn ra" }
  }
  if (end && nowDate > end) {
    return { key: "ENDED", label: "Đã kết thúc" }
  }
  return { key: "ACTIVE", label: "Đang diễn ra" }
}

/**
 * Determine effective campus IDs to filter by, combining RBAC allowedCampusIds and user filter.
 */
export function resolveEffectiveCampusIds(
  allowedCampusIds?: string[],
  requestedCampusId?: string
): string[] | null {
  const rbacSet =
    Array.isArray(allowedCampusIds) && allowedCampusIds.length > 0
      ? new Set(allowedCampusIds.filter(Boolean))
      : null

  const req = requestedCampusId && requestedCampusId !== "ALL" ? requestedCampusId : null

  if (rbacSet) {
    if (req) {
      return rbacSet.has(req) ? [req] : ["__NO_ACCESS__"]
    }
    return Array.from(rbacSet)
  }

  return req ? [req] : null
}

/**
 * Merge official direct achievements with approved supplemental requests (deduplicating via achievementId).
 */
export function mergeOfficialAchievements(
  achievements: DashboardAchievementInput[],
  supplementalRequests: DashboardSupplementalRequestInput[] = []
): DashboardAchievementInput[] {
  const result: DashboardAchievementInput[] = []
  const seenAchIds = new Set<string>()

  for (const ach of achievements) {
    if (!isOfficialAchievement(ach)) continue
    if (seenAchIds.has(ach.id)) continue
    seenAchIds.add(ach.id)
    result.push({
      ...ach,
      sourceType: ach.sourceType || "DIRECT",
    })
  }

  for (const req of supplementalRequests) {
    const status = String(req.status || "").trim().toUpperCase()
    if (status !== "APPROVED") continue
    if (!req.examId) continue
    // If this approved request already materialized into an Achievement, skip to avoid double counting
    if (req.achievementId && seenAchIds.has(req.achievementId)) continue
    if (!req.student) continue

    const syntheticId = req.achievementId || `req_${req.id}`
    if (seenAchIds.has(syntheticId)) continue

    const candidate: DashboardAchievementInput = {
      id: syntheticId,
      name: req.achievementName || "Thành tích bổ sung",
      type: req.type === "DONG_DOI" ? "DONG_DOI" : "CA_NHAN",
      category: req.category,
      level: req.level,
      academicYearId: req.academicYearId,
      examId: req.examId,
      status: "APPROVED",
      sourceType: "SUPPLEMENTAL_APPROVED",
      students: [req.student],
    }

    if (!isOfficialAchievement(candidate)) continue
    seenAchIds.add(syntheticId)
    result.push(candidate)
  }

  return result
}

function examAppliesToCampuses(
  exam: DashboardExamInput,
  effectiveCampusIds: string[] | null,
  examHasScopedAward: boolean
): { applies: boolean; unclassifiedCampus: boolean } {
  if (!effectiveCampusIds) {
    return { applies: true, unclassifiedCampus: false }
  }
  const campusSet = new Set(effectiveCampusIds)

  // 1. Explicitly declared campus scope on exam
  if (Array.isArray(exam.declaredCampusIds) && exam.declaredCampusIds.length > 0) {
    return {
      applies: exam.declaredCampusIds.some((cid) => campusSet.has(cid)),
      unclassifiedCampus: false,
    }
  }

  // 2. System-wide exam (plan = HE_THONG) applies to all campuses
  if (exam.plan === "HE_THONG") {
    return { applies: true, unclassifiedCampus: false }
  }

  // 3. Exam has registered students or official awards in the filtered campus(es)
  if (examHasScopedAward) {
    return { applies: true, unclassifiedCampus: false }
  }
  if (
    Array.isArray(exam.registeredCampusIds) &&
    exam.registeredCampusIds.some((cid) => campusSet.has(cid))
  ) {
    return { applies: true, unclassifiedCampus: false }
  }

  // 4. Exam has no campus declaration and no activity in the filtered campus
  return {
    applies: false,
    unclassifiedCampus:
      (!exam.registeredCampusIds || exam.registeredCampusIds.length === 0) &&
      exam.plan !== "HE_THONG",
  }
}

export function aggregateExamDashboard(params: {
  exams: DashboardExamInput[]
  achievements: DashboardAchievementInput[]
  supplementalRequests?: DashboardSupplementalRequestInput[]
  campuses?: DashboardCampusRef[]
  levelLabelMap?: Record<string, string>
  filters: DashboardFilterParams
  nowDate?: Date
}): ExamDashboardResult {
  const {
    exams,
    achievements,
    supplementalRequests = [],
    campuses = [],
    levelLabelMap = {},
    filters,
    nowDate = new Date(),
  } = params

  const effectiveCampusIds = resolveEffectiveCampusIds(
    filters.allowedCampusIds,
    filters.campusId
  )
  const campusSet = effectiveCampusIds ? new Set(effectiveCampusIds) : null
  const scopeFilter =
    filters.scope && filters.scope !== "ALL" ? (filters.scope as ScopeKey) : null

  // Step 1: Merge & filter official achievements
  const officialAchievements = mergeOfficialAchievements(achievements, supplementalRequests)

  // Index exams by ID after year & category filters (base pool before scope filter, for chart consistency)
  const baseExams = exams.filter((ex) => {
    if (filters.academicYearId && ex.academicYearId !== filters.academicYearId) return false
    if (filters.categoryId && ex.categoryId !== filters.categoryId) return false
    return true
  })

  const baseExamMap = new Map<string, DashboardExamInput>(baseExams.map((e) => [e.id, e]))

  // Filter achievements linked to baseExams and scoped by campus (for team awards, keep members in filtered campuses)
  interface ScopedAchievement {
    ach: DashboardAchievementInput
    exam: DashboardExamInput
    scopes: { key: ScopeKey; label: string; originalLabel: string }[]
    scopedStudents: DashboardStudentMember[]
  }

  const baseScopedAchievements: ScopedAchievement[] = []
  const examIdsWithCampusAward = new Set<string>()

  for (const ach of officialAchievements) {
    if (!ach.examId) continue
    const exam = baseExamMap.get(ach.examId)
    if (!exam) continue

    const scopedStudents = campusSet
      ? ach.students.filter((s) => s.campusId && campusSet.has(s.campusId))
      : ach.students

    // If campus filter is active, an award counts for that campus only if at least 1 member belongs to it
    if (campusSet && scopedStudents.length === 0) continue

    examIdsWithCampusAward.add(exam.id)

    const achScopes = ach.round
      ? [resolveScopeFromCodeOrName(ach.round.code, ach.round.name)]
      : resolveExamScopes(exam)

    baseScopedAchievements.push({
      ach,
      exam,
      scopes: achScopes,
      scopedStudents,
    })
  }

  // Apply campus eligibility to exams (before scope filter, so scope chart reflects year + campus + category)
  let unassignedCampusExamCount = 0
  const campusEligibleExams: DashboardExamInput[] = []
  const examScopesMap = new Map<
    string,
    { key: ScopeKey; label: string; originalLabel: string }[]
  >()

  for (const exam of baseExams) {
    const { applies, unclassifiedCampus } = examAppliesToCampuses(
      exam,
      effectiveCampusIds,
      examIdsWithCampusAward.has(exam.id)
    )
    if (unclassifiedCampus) {
      unassignedCampusExamCount++
    }
    if (!applies) continue
    campusEligibleExams.push(exam)
    examScopesMap.set(exam.id, resolveExamScopes(exam))
  }

  // Build scope stats across all scopes (year + campus + category applied; scope filter NOT hiding other bars)
  const scopeBuckets = new Map<
    ScopeKey,
    {
      examIds: Set<string>
      studentIds: Set<string>
      awardIds: Set<string>
      subLabels: Set<string>
    }
  >()

  const ensureBucket = (key: ScopeKey) => {
    let b = scopeBuckets.get(key)
    if (!b) {
      b = {
        examIds: new Set(),
        studentIds: new Set(),
        awardIds: new Set(),
        subLabels: new Set(),
      }
      scopeBuckets.set(key, b)
    }
    return b
  }

  // Ensure all 4 standard scopes always exist
  for (const std of STANDARD_SCOPES) {
    ensureBucket(std.key)
  }

  for (const exam of campusEligibleExams) {
    const scopes = examScopesMap.get(exam.id) || []
    for (const sc of scopes) {
      const b = ensureBucket(sc.key)
      b.examIds.add(exam.id)
      if (sc.key === "CAP_KHAC" && sc.originalLabel) {
        b.subLabels.add(sc.originalLabel)
      }
    }
  }

  for (const item of baseScopedAchievements) {
    for (const sc of item.scopes) {
      const b = ensureBucket(sc.key)
      b.examIds.add(item.exam.id)
      b.awardIds.add(item.ach.id)
      for (const st of item.scopedStudents) {
        b.studentIds.add(st.studentId)
      }
      if (sc.key === "CAP_KHAC" && sc.originalLabel) {
        b.subLabels.add(sc.originalLabel)
      }
    }
  }

  const scopeStats: ScopeStatRow[] = STANDARD_SCOPES.map((std) => {
    const b = ensureBucket(std.key)
    return {
      key: std.key,
      label: std.label,
      isStandard: true,
      examCount: b.examIds.size,
      studentCount: b.studentIds.size,
      awardCount: b.awardIds.size,
      subScopeLabels: [],
    }
  })

  const otherBucket = scopeBuckets.get("CAP_KHAC")
  const otherScopeStats: ScopeStatRow[] =
    otherBucket && (otherBucket.examIds.size > 0 || otherBucket.awardIds.size > 0)
      ? [
          {
            key: "CAP_KHAC",
            label: SCOPE_LABELS.CAP_KHAC,
            isStandard: false,
            examCount: otherBucket.examIds.size,
            studentCount: otherBucket.studentIds.size,
            awardCount: otherBucket.awardIds.size,
            subScopeLabels: Array.from(otherBucket.subLabels),
          },
        ]
      : []

  const unclassifiedBucket = scopeBuckets.get("CHUA_PHAN_LOAI")
  const unclassifiedScopeStat: ScopeStatRow | null =
    unclassifiedBucket &&
    (unclassifiedBucket.examIds.size > 0 || unclassifiedBucket.awardIds.size > 0)
      ? {
          key: "CHUA_PHAN_LOAI",
          label: SCOPE_LABELS.CHUA_PHAN_LOAI,
          isStandard: false,
          examCount: unclassifiedBucket.examIds.size,
          studentCount: unclassifiedBucket.studentIds.size,
          awardCount: unclassifiedBucket.awardIds.size,
          subScopeLabels: [],
        }
      : null

  // Step 2: Apply active scope filter for KPIs, award structure, and table
  const finalExams = scopeFilter
    ? campusEligibleExams.filter((ex) => {
        const scopes = examScopesMap.get(ex.id) || []
        return scopes.some((s) => s.key === scopeFilter)
      })
    : campusEligibleExams

  const finalExamIdsSet = new Set(finalExams.map((e) => e.id))

  const finalAchievements = baseScopedAchievements.filter((item) => {
    if (!finalExamIdsSet.has(item.exam.id)) return false
    if (scopeFilter) {
      return item.scopes.some((s) => s.key === scopeFilter)
    }
    return true
  })

  // Step 3: Compute deduplicated KPIs
  const uniqueAwardIds = new Set<string>()
  const uniqueAwardedStudentIds = new Set<string>()
  const uniqueExamsWithAwards = new Set<string>()

  const examAwardIdsMap = new Map<string, Set<string>>()
  const examStudentIdsMap = new Map<string, Set<string>>()

  // Award structure tiers
  const tierCounts = new Map<
    AwardTierKey,
    { count: number; breakdown: Map<string, { code: string; label: string; count: number }> }
  >()
  for (const meta of AWARD_TIER_META) {
    tierCounts.set(meta.key, { count: 0, breakdown: new Map() })
  }

  for (const item of finalAchievements) {
    const achId = item.ach.id
    const exId = item.exam.id

    uniqueExamsWithAwards.add(exId)

    let exAwards = examAwardIdsMap.get(exId)
    if (!exAwards) {
      exAwards = new Set()
      examAwardIdsMap.set(exId, exAwards)
    }
    exAwards.add(achId)

    let exStudents = examStudentIdsMap.get(exId)
    if (!exStudents) {
      exStudents = new Set()
      examStudentIdsMap.set(exId, exStudents)
    }
    for (const st of item.scopedStudents) {
      uniqueAwardedStudentIds.add(st.studentId)
      exStudents.add(st.studentId)
    }

    if (!uniqueAwardIds.has(achId)) {
      uniqueAwardIds.add(achId)
      const tier = resolveAwardTier(item.ach.level, levelLabelMap)
      const bucket = tierCounts.get(tier.key)!
      bucket.count += 1
      const bdKey = `${tier.code}::${tier.originalLabel}`
      const existing = bucket.breakdown.get(bdKey)
      if (existing) {
        existing.count += 1
      } else {
        bucket.breakdown.set(bdKey, {
          code: tier.code,
          label: tier.originalLabel,
          count: 1,
        })
      }
    }
  }

  const awardStructure: AwardTierStatRow[] = AWARD_TIER_META.map((meta) => {
    const b = tierCounts.get(meta.key)!
    return {
      key: meta.key,
      label: meta.label,
      count: b.count,
      originalBreakdown: Array.from(b.breakdown.values()).sort((a, z) => z.count - a.count),
    }
  })

  // Step 4: Build table rows & apply table-only search (Vietnamese accented + unaccented)
  const normSearch = normalizeVietnameseText(filters.search)
  const allTableRows: ExamDashboardTableRow[] = finalExams.map((exam) => {
    const scopes = examScopesMap.get(exam.id) || []
    const lifecycle = getExamLifecycleStatus(exam, nowDate)
    const uniqueScopeLabels = Array.from(new Set(scopes.map((s) => s.label)))
    return {
      id: exam.id,
      code: exam.code,
      name: exam.name,
      categoryId: exam.categoryId,
      categoryName: exam.categoryName || "—",
      scopes,
      primaryScopeLabel: uniqueScopeLabels.join(", ") || "Chưa phân loại",
      statusKey: lifecycle.key,
      statusLabel: lifecycle.label,
      awardedStudentCount: examStudentIdsMap.get(exam.id)?.size || 0,
      awardCount: examAwardIdsMap.get(exam.id)?.size || 0,
      registeredCount: exam.registeredCount || 0,
      isPriority: Boolean(exam.isPriority),
      isCompleted: Boolean(exam.isCompleted),
      hasUnclassifiedScope: scopes.some((s) => s.key === "CHUA_PHAN_LOAI"),
      hasUnclassifiedCampusScope:
        (!exam.declaredCampusIds || exam.declaredCampusIds.length === 0) &&
        exam.plan !== "HE_THONG",
    }
  })

  const matchedRows = normSearch
    ? allTableRows.filter(
        (r) =>
          normalizeVietnameseText(r.name).includes(normSearch) ||
          normalizeVietnameseText(r.code).includes(normSearch)
      )
    : allTableRows

  const pageSize = Math.max(1, Math.min(100, filters.pageSize || 20))
  const totalPages = Math.max(1, Math.ceil(matchedRows.length / pageSize))
  const page = Math.max(1, Math.min(totalPages, filters.page || 1))
  const pagedRows = matchedRows.slice((page - 1) * pageSize, page * pageSize)

  const unclassifiedScopeExamCount = finalExams.filter((ex) =>
    (examScopesMap.get(ex.id) || []).some((s) => s.key === "CHUA_PHAN_LOAI")
  ).length
  const unclassifiedAwardTierCount = tierCounts.get("CHUA_PHAN_LOAI")?.count || 0

  // Step 5: Compute per-campus comparison stats (respects year + category + scope + RBAC allowedCampusIds,
  // while keeping all RBAC-allowed campuses visible so user can click to toggle campus filter)
  const rbacAllowedSet =
    Array.isArray(filters.allowedCampusIds) && filters.allowedCampusIds.length > 0
      ? new Set(filters.allowedCampusIds.filter(Boolean))
      : null

  const campusBuckets = new Map<
    string,
    {
      campusId: string
      campusCode: string
      campusName: string
      examIds: Set<string>
      studentIds: Set<string>
      awardIds: Set<string>
      tierCounts: Record<AwardTierKey, number>
    }
  >()

  const makeEmptyTierCounts = (): Record<AwardTierKey, number> => ({
    NHAT: 0,
    NHI: 0,
    BA: 0,
    KHUYEN_KHICH: 0,
    KHAC: 0,
    CHUA_PHAN_LOAI: 0,
  })

  for (const cp of campuses) {
    if (rbacAllowedSet && !rbacAllowedSet.has(cp.id)) continue
    campusBuckets.set(cp.id, {
      campusId: cp.id,
      campusCode: cp.campusCode,
      campusName: cp.campusName,
      examIds: new Set(),
      studentIds: new Set(),
      awardIds: new Set(),
      tierCounts: makeEmptyTierCounts(),
    })
  }

  for (const ach of officialAchievements) {
    if (!ach.examId) continue
    const exam = baseExamMap.get(ach.examId)
    if (!exam) continue

    const achScopes = ach.round
      ? [resolveScopeFromCodeOrName(ach.round.code, ach.round.name)]
      : resolveExamScopes(exam)
    if (scopeFilter && !achScopes.some((s) => s.key === scopeFilter)) continue

    const tier = resolveAwardTier(ach.level, levelLabelMap)
    const touchedCampusesForAward = new Set<string>()

    for (const st of ach.students) {
      const cid = st.campusId
      if (!cid) continue
      if (rbacAllowedSet && !rbacAllowedSet.has(cid)) continue

      let bucket = campusBuckets.get(cid)
      if (!bucket) {
        bucket = {
          campusId: cid,
          campusCode: cid,
          campusName: st.campusName || "Chưa rõ cơ sở",
          examIds: new Set(),
          studentIds: new Set(),
          awardIds: new Set(),
          tierCounts: makeEmptyTierCounts(),
        }
        campusBuckets.set(cid, bucket)
      }

      bucket.examIds.add(exam.id)
      bucket.studentIds.add(st.studentId)
      if (!touchedCampusesForAward.has(cid)) {
        touchedCampusesForAward.add(cid)
        if (!bucket.awardIds.has(ach.id)) {
          bucket.awardIds.add(ach.id)
          bucket.tierCounts[tier.key] += 1
        }
      }
    }
  }

  const campusStats: CampusStatRow[] = Array.from(campusBuckets.values())
    .map((b) => ({
      campusId: b.campusId,
      campusCode: b.campusCode,
      campusName: b.campusName,
      examsWithAwardsCount: b.examIds.size,
      studentCount: b.studentIds.size,
      awardCount: b.awardIds.size,
      tierCounts: b.tierCounts,
    }))
    .sort((a, z) => {
      if (z.awardCount !== a.awardCount) return z.awardCount - a.awardCount
      if (z.studentCount !== a.studentCount) return z.studentCount - a.studentCount
      return a.campusName.localeCompare(z.campusName, "vi")
    })

  return {
    kpis: {
      totalExams: finalExams.length,
      totalAwardedStudents: uniqueAwardedStudentIds.size,
      totalAwards: uniqueAwardIds.size,
      examsWithAwards: uniqueExamsWithAwards.size,
    },
    scopeStats,
    otherScopeStats,
    unclassifiedScopeStat,
    campusStats,
    awardStructure,
    table: {
      rows: pagedRows,
      allMatchedRows: matchedRows,
      total: matchedRows.length,
      page,
      pageSize,
      totalPages,
    },
    dataQuality: {
      unclassifiedScopeExamCount,
      unclassifiedAwardTierCount,
      unassignedCampusExamCount,
      campusHistoryNote:
        "Cơ sở học sinh được xác định theo trường campusId lưu trên hồ sơ học sinh của năm học tương ứng trong SSM.",
      multiScopeExplanation:
        "KPI tổng đã loại trùng theo ID kỳ thi, ID giải và ID học sinh. Cộng các dòng cấp thi hoặc cơ sở có thể cao hơn KPI tổng khi một kỳ thi có nhiều vòng, một học sinh đạt nhiều giải ở nhiều cấp, hoặc giải đồng đội có thành viên thuộc nhiều cơ sở.",
    },
  }
}

export function buildExamDetailData(params: {
  exam: DashboardExamInput
  achievements: DashboardAchievementInput[]
  supplementalRequests?: DashboardSupplementalRequestInput[]
  levelLabelMap?: Record<string, string>
  allowedCampusIds?: string[]
  campusId?: string
  scope?: string
  canViewStudentList: boolean
}): {
  exam: {
    id: string
    code: string
    name: string
    categoryName: string
    scopes: { key: ScopeKey; label: string; originalLabel: string }[]
    statusLabel: string
    isCompleted: boolean
    registeredCount: number
  }
  summary: {
    totalAwards: number
    totalAwardedStudents: number
    individualAwards: number
    teamAwards: number
  }
  awards: ExamDetailAwardItem[]
  canViewStudentList: boolean
} {
  const {
    exam,
    achievements,
    supplementalRequests = [],
    levelLabelMap = {},
    allowedCampusIds,
    campusId,
    scope,
    canViewStudentList,
  } = params

  const effectiveCampusIds = resolveEffectiveCampusIds(allowedCampusIds, campusId)
  const campusSet = effectiveCampusIds ? new Set(effectiveCampusIds) : null
  const scopeFilter = scope && scope !== "ALL" ? (scope as ScopeKey) : null

  const official = mergeOfficialAchievements(achievements, supplementalRequests).filter(
    (a) => a.examId === exam.id
  )

  const examScopes = resolveExamScopes(exam)
  const awardItems: ExamDetailAwardItem[] = []
  const uniqueStudentIds = new Set<string>()
  let individualAwards = 0
  let teamAwards = 0

  for (const ach of official) {
    const scopedStudents = campusSet
      ? ach.students.filter((s) => s.campusId && campusSet.has(s.campusId))
      : ach.students

    if (campusSet && scopedStudents.length === 0) continue

    const resolvedScope = ach.round
      ? resolveScopeFromCodeOrName(ach.round.code, ach.round.name)
      : examScopes[0]

    if (scopeFilter && resolvedScope.key !== scopeFilter) continue

    const tier = resolveAwardTier(ach.level, levelLabelMap)
    const isTeam = ach.type === "DONG_DOI"
    if (isTeam) teamAwards++
    else individualAwards++

    for (const st of scopedStudents) {
      uniqueStudentIds.add(st.studentId)
    }

    awardItems.push({
      id: ach.id,
      name: ach.name,
      type: isTeam ? "DONG_DOI" : "CA_NHAN",
      typeLabel: isTeam ? "Đồng đội" : "Cá nhân",
      category: ach.category,
      levelCode: tier.code,
      levelOriginalLabel: tier.originalLabel,
      tierKey: tier.key,
      tierLabel: tier.label,
      scopeKey: resolvedScope.key,
      scopeLabel: resolvedScope.label,
      roundName: ach.round?.name || resolvedScope.originalLabel,
      teacherName: ach.teacherName || "—",
      studentCount: scopedStudents.length,
      students: canViewStudentList ? scopedStudents : [],
      sourceType: ach.sourceType || "DIRECT",
    })
  }

  const lifecycle = getExamLifecycleStatus(exam)

  return {
    exam: {
      id: exam.id,
      code: exam.code,
      name: exam.name,
      categoryName: exam.categoryName || "—",
      scopes: examScopes,
      statusLabel: lifecycle.label,
      isCompleted: Boolean(exam.isCompleted),
      registeredCount: exam.registeredCount || 0,
    },
    summary: {
      totalAwards: awardItems.length,
      totalAwardedStudents: uniqueStudentIds.size,
      individualAwards,
      teamAwards,
    },
    awards: awardItems,
    canViewStudentList,
  }
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "")
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function buildExamDashboardCsv(params: {
  rows: ExamDashboardTableRow[]
  academicYearName: string
  campusScopeLabel: string
  scopeFilterLabel: string
  categoryFilterLabel: string
  searchQuery?: string
}): string {
  const lines: string[] = []
  lines.push(
    [
      "Báo cáo Dashboard Kỳ thi & Thành tích học sinh",
      `Năm học: ${params.academicYearName}`,
      `Phạm vi cơ sở: ${params.campusScopeLabel}`,
      `Cấp thi: ${params.scopeFilterLabel}`,
      `Danh mục: ${params.categoryFilterLabel}`,
      params.searchQuery ? `Từ khóa: ${params.searchQuery}` : "",
    ]
      .filter(Boolean)
      .map(escapeCsvCell)
      .join(",")
  )
  lines.push("")
  lines.push(
    [
      "STT",
      "Mã kỳ thi",
      "Tên kỳ thi",
      "Danh mục",
      "Cấp thi",
      "Trạng thái",
      "Số học sinh đạt giải",
      "Số giải",
      "Năm học",
      "Phạm vi cơ sở",
    ]
      .map(escapeCsvCell)
      .join(",")
  )

  params.rows.forEach((row, index) => {
    lines.push(
      [
        index + 1,
        row.code,
        row.name,
        row.categoryName,
        row.primaryScopeLabel,
        row.statusLabel,
        row.awardedStudentCount,
        row.awardCount,
        params.academicYearName,
        params.campusScopeLabel,
      ]
        .map(escapeCsvCell)
        .join(",")
    )
  })

  return "\uFEFF" + lines.join("\r\n")
}
