export type TeacherAchievementGroup = "SO_NGANH" | "SKY_LINE" | "BOI_DUONG"

export type TeacherAchievementStatus = "DRAFT" | "PENDING" | "CONFIRMED"

export type CoachingRole = "PHU_TRACH_CHINH" | "PHOI_HOP"

export type AchievementRoleTier =
  | "SYSTEM_QA_EXEC"
  | "CAMPUS_MANAGER"
  | "DEPARTMENT_HEAD"
  | "TEACHER"
  | "UNAUTHORIZED"

export const TEMPLATE_VERSION = "TTGV_V1"

export const IMPORT_LIMITS = {
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
  maxTotalRows: 2000,
}

export interface CompetencyCatalogItem {
  code: string
  name: string
  description: string
  sortOrder: number
  isActive: boolean
}

export const DEFAULT_TEACHER_COMPETENCIES: CompetencyCatalogItem[] = [
  {
    code: "NL_DAY_HOC",
    name: "Thiết kế và tổ chức dạy học",
    description: "Thiết kế kế hoạch bài dạy, tổ chức hoạt động học tập tích cực và hiệu quả.",
    sortOrder: 1,
    isActive: true,
  },
  {
    code: "NL_DANH_GIA",
    name: "Kiểm tra, đánh giá và sử dụng dữ liệu",
    description: "Xây dựng công cụ đánh giá, phân tích kết quả học tập và điều chỉnh dạy học dựa trên dữ liệu.",
    sortOrder: 2,
    isActive: true,
  },
  {
    code: "NL_HO_TRO_HS",
    name: "Hỗ trợ và phát triển học sinh",
    description: "Bồi dưỡng năng khiếu, phụ đạo, kèm cặp và thúc đẩy sự tiến bộ toàn diện của học sinh.",
    sortOrder: 3,
    isActive: true,
  },
  {
    code: "NL_CHU_NHIEM",
    name: "Chủ nhiệm và phối hợp với phụ huynh",
    description: "Quản lý lớp chủ nhiệm, xây dựng môi trường lớp học tích cực và kết nối gia đình – nhà trường.",
    sortOrder: 4,
    isActive: true,
  },
  {
    code: "NL_DOI_MOI_AI",
    name: "Đổi mới và ứng dụng AI, công nghệ",
    description: "Ứng dụng trí tuệ nhân tạo, công cụ số và sáng kiến đổi mới vào dạy học, khảo thí và vận hành.",
    sortOrder: 5,
    isActive: true,
  },
  {
    code: "NL_PHAT_TRIEN_CM",
    name: "Phát triển chuyên môn và hỗ trợ đồng nghiệp",
    description: "Chia sẻ chuyên đề, xây dựng học liệu, kèm cặp đồng nghiệp và tự bồi dưỡng năng lực nghề nghiệp.",
    sortOrder: 6,
    isActive: true,
  },
]

export const GROUP_META: Record<
  TeacherAchievementGroup,
  { code: TeacherAchievementGroup; label: string; shortLabel: string; description: string }
> = {
  SO_NGANH: {
    code: "SO_NGANH",
    label: "Thành tích Sở, ngành",
    shortLabel: "Sở, ngành",
    description: "Khen thưởng, danh hiệu, kết quả hội thi chuyên môn và sáng kiến được Sở/Ngành công nhận.",
  },
  SKY_LINE: {
    code: "SKY_LINE",
    label: "Thành tích hệ thống Sky-Line",
    shortLabel: "Sky-Line",
    description: "Vinh danh cơ sở/hệ thống, học liệu, cải tiến dạy học/khảo thí, ứng dụng AI & công nghệ, chia sẻ chuyên đề.",
  },
  BOI_DUONG: {
    code: "BOI_DUONG",
    label: "Kết quả bồi dưỡng học sinh",
    shortLabel: "Bồi dưỡng học sinh",
    description: "Liên kết trực tiếp kết quả đã xác nhận từ phân hệ Kỳ thi & Thành tích học sinh.",
  },
}

export const SO_NGANH_TYPES = [
  { code: "KHEN_THUONG", label: "Khen thưởng" },
  { code: "DANH_HIEU", label: "Danh hiệu" },
  { code: "HOI_THI_CHUYEN_MON", label: "Kết quả hội thi chuyên môn" },
  { code: "SANG_KIEN", label: "Sáng kiến được công nhận" },
] as const

export const AI_T2_ACHIEVEMENT_TYPE = "DANH_HIEU_AI_T2" as const
export const AI_T2_DEFAULT_TITLE = "T2 – Nhà giáo dẫn dắt tác động AI"

export const SKY_LINE_TYPES = [
  { code: "VINH_DANH_HE_THONG", label: "Vinh danh cơ sở / hệ thống" },
  { code: "DANH_HIEU_AI_T2", label: "T2 – Nhà giáo dẫn dắt tác động AI" },
  { code: "HOC_LIEU_NGAN_HANG_CH", label: "Xây dựng học liệu và ngân hàng câu hỏi" },
  { code: "CAI_TIEN_DAY_HOC_KHAO_THI", label: "Cải tiến dạy học hoặc khảo thí" },
  { code: "UNG_DUNG_AI_CONG_NGHE", label: "Ứng dụng AI và công nghệ" },
  { code: "CHIA_SE_CHUYEN_DE", label: "Chia sẻ chuyên đề và hỗ trợ đồng nghiệp" },
] as const

export const SO_NGANH_LEVELS = [
  "Cấp Quận / Huyện / Thị xã",
  "Cấp Thành phố / Tỉnh / Sở GD&ĐT",
  "Cấp Bộ / Quốc gia",
  "Cấp Khu vực / Quốc tế",
] as const

export const SKY_LINE_LEVELS = [
  "Cấp Tổ chuyên môn",
  "Cấp Cơ sở",
  "Cấp Hệ thống Sky-Line",
] as const

export const SKY_LINE_SCOPES = [
  "Trong lớp / nhóm lớp phụ trách",
  "Trong Tổ chuyên môn",
  "Toàn Cơ sở",
  "Toàn Hệ thống Sky-Line",
] as const

export const COACHING_ROLE_OPTIONS: Array<{ code: CoachingRole; label: string }> = [
  { code: "PHU_TRACH_CHINH", label: "Phụ trách chính" },
  { code: "PHOI_HOP", label: "Phối hợp" },
]

export const STATUS_META: Record<
  TeacherAchievementStatus,
  { code: TeacherAchievementStatus; label: string; colorClass: string; badgeClass: string }
> = {
  DRAFT: {
    code: "DRAFT",
    label: "Nháp",
    colorClass: "text-slate-700",
    badgeClass: "bg-slate-100 text-slate-700 border border-slate-200",
  },
  PENDING: {
    code: "PENDING",
    label: "Chờ xác nhận",
    colorClass: "text-amber-700",
    badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
  },
  CONFIRMED: {
    code: "CONFIRMED",
    label: "Đã xác nhận",
    colorClass: "text-emerald-700",
    badgeClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
  },
}

export interface TeacherAchievementAccessScope {
  userId: string
  userName: string
  userEmail: string
  roleCode: string
  roleTier: AchievementRoleTier
  roleDisplayLabel: string
  actorTeacherId: string | null
  actorTeacherCode: string | null
  canRead: boolean
  canCreate: boolean
  canEditOwnDraft: boolean
  canReviewDepartment: boolean
  canConfirm: boolean
  canReturnToDraft: boolean
  canImportExcel: boolean
  canExportExcel: boolean
  isCampusRestricted: boolean
  allowedCampusIds: string[]
  isDepartmentRestricted: boolean
  allowedDepartmentIds: string[]
}

export interface TeacherAssignmentCandidate {
  campusId: string
  campusCode: string
  campusName: string
  departmentId: string | null
  departmentCode: string | null
  departmentName: string | null
  label: string
  isPrimary: boolean
}

export interface TeacherAchievementCoCoachItem {
  id: string
  teacherId: string
  teacherCode: string
  teacherName: string
  coachingRole: CoachingRole
  coachingRoleLabel: string
  primaryCompetencyCode: string | null
  primaryCompetencyName: string | null
  workSummary: string | null
  resultSummary: string | null
  status: TeacherAchievementStatus
}

export interface TeacherAchievementHistoryItem {
  id: string
  achievementId: string
  action: string
  fromStatus: string | null
  toStatus: string | null
  reason: string | null
  actorUserId: string
  actorName: string
  actorRole: string | null
  createdAt: string
}

export interface TeacherAchievementItem {
  id: string
  recordCode: string
  groupType: TeacherAchievementGroup
  groupLabel: string
  teacherId: string
  teacherCode: string
  teacherName: string
  academicYearId: string
  academicYearName: string
  campusId: string
  campusCode: string
  campusName: string
  departmentId: string | null
  departmentCode: string | null
  departmentName: string | null
  assignmentSourceNote: string | null
  achievementType: string
  achievementTypeLabel: string
  title: string
  recognitionLevel: string | null
  organizingUnit: string | null
  recognizingUnit: string | null
  recordedDate: string | null
  decisionNumber: string | null
  applicationScope: string | null
  workSummary: string | null
  resultSummary: string | null
  primaryCompetencyCode: string | null
  primaryCompetencyName: string | null
  linkedCoachingAchievementId: string | null
  evidenceUrl: string | null
  evidenceFileName: string | null
  sourceStudentAchievementId: string | null
  coachingRole: CoachingRole | null
  coachingRoleLabel: string | null
  examName: string | null
  examLevel: string | null
  studentOrTeam: string | null
  awardLabel: string | null
  coCoachCount: number
  coCoaches?: TeacherAchievementCoCoachItem[]
  status: TeacherAchievementStatus
  statusLabel: string
  returnReason: string | null
  importBatchId: string | null
  submittedById: string | null
  submittedByName: string | null
  submittedAt: string | null
  confirmedById: string | null
  confirmedByName: string | null
  confirmedAt: string | null
  returnedById: string | null
  returnedByName: string | null
  returnedAt: string | null
  createdById: string | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  history?: TeacherAchievementHistoryItem[]
  // Contextual permissions for current user on this row
  canEdit: boolean
  canDelete: boolean
  canSubmit: boolean
  canConfirm: boolean
  canReturn: boolean
}

export interface TeacherAchievementKpiSummary {
  soNganhConfirmedCount: number
  skyLineConfirmedCount: number
  boiDuongConfirmedUniqueResults: number
  boiDuongConfirmedTeachers: number
  boiDuongConfirmedParticipations: number
  pendingConfirmationCount: number
  totalFilteredRecords: number
}

export interface StudentAchievementSourceOption {
  id: string
  academicYearId: string
  academicYearName: string
  examId: string | null
  examCode: string | null
  examName: string
  examCategoryName: string | null
  examRoundName: string | null
  achievementName: string
  type: string // CA_NHAN | DONG_DOI
  category: string
  level: string
  awardDisplayLabel: string
  studentOrTeam: string
  studentCount: number
  primaryTeacherId: string | null
  primaryTeacherCode: string | null
  primaryTeacherName: string | null
  linkedCoachesCount: number
  recordedDate: string
}

export interface ImportRowValidationIssue {
  columnKey: string
  columnLabel: string
  value: string
  message: string
  suggestion: string
  severity: "ERROR" | "WARNING"
}

export interface ImportPreviewRow {
  rowKey: string
  sheetName: "SO_NGANH" | "SKY_LINE" | "BOI_DUONG"
  excelRowNumber: number
  status: "VALID" | "ERROR" | "DUPLICATE"
  hasWarning: boolean
  rawValues: Record<string, string>
  mapped: {
    teacherId?: string
    teacherCode?: string
    teacherName?: string
    academicYearId?: string
    academicYearName?: string
    campusId?: string
    campusCode?: string
    campusName?: string
    departmentId?: string | null
    departmentCode?: string | null
    departmentName?: string | null
    assignmentSourceNote?: string
    achievementType?: string
    achievementTypeLabel?: string
    title?: string
    recognitionLevel?: string | null
    organizingUnit?: string | null
    recognizingUnit?: string | null
    recordedDate?: string | null
    decisionNumber?: string | null
    applicationScope?: string | null
    primaryCompetencyCode?: string
    primaryCompetencyName?: string
    workSummary?: string
    resultSummary?: string
    sourceStudentAchievementId?: string | null
    coachingRole?: CoachingRole | null
    examName?: string | null
    examLevel?: string | null
    studentOrTeam?: string | null
    awardLabel?: string | null
    businessDedupKey?: string
    nearDedupKey?: string
  }
  issues: ImportRowValidationIssue[]
}

export interface ImportPreviewResponse {
  previewToken: string
  fileName: string
  templateVersion: string
  summary: {
    totalRows: number
    validRows: number
    errorRows: number
    duplicateRows: number
    warningRows: number
    bySheet: Record<"SO_NGANH" | "SKY_LINE" | "BOI_DUONG", { total: number; valid: number; error: number; duplicate: number }>
  }
  rows: ImportPreviewRow[]
}

export function getAchievementTypeLabel(groupType: TeacherAchievementGroup, code: string): string {
  if (groupType === "SO_NGANH") {
    const found = SO_NGANH_TYPES.find((t) => t.code === code || t.label.toLowerCase() === code.toLowerCase())
    return found ? found.label : code
  }
  if (groupType === "SKY_LINE") {
    const found = SKY_LINE_TYPES.find((t) => t.code === code || t.label.toLowerCase() === code.toLowerCase())
    return found ? found.label : code
  }
  return "Bồi dưỡng học sinh đạt giải"
}

export function getCoachingRoleLabel(role?: string | null): string {
  if (role === "PHU_TRACH_CHINH") return "Phụ trách chính"
  if (role === "PHOI_HOP") return "Phối hợp"
  return role || "—"
}
