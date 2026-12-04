export type ScoreBucketId =
  | "EXACT_0"
  | "GT0_LT2"
  | "GE2_LT4"
  | "GE4_LT5"
  | "GE5_LT7"
  | "GE7_LT8"
  | "GE8_LT10"
  | "EXACT_10"

export interface ScoreBucketDefinition {
  id: ScoreBucketId
  label: string
  shortLabel: string
  isBelowFive: boolean
  isSevenOrAbove: boolean
  isTen: boolean
}

export interface ScoreBucketStat {
  id: ScoreBucketId
  label: string
  shortLabel: string
  count: number
  denominator: number
  percent: number | null
  percentDisplay: string
  isBelowFive: boolean
  isSevenOrAbove: boolean
}

export type BaselineMatchStatus =
  | "PAIRED_IMPROVED"
  | "PAIRED_EQUAL"
  | "PAIRED_DECREASED"
  | "MISSING_BASELINE"

export interface StudentScoreRecord {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  campusId: string
  campusCode: string
  campusName: string
  level: "TIEU_HOC" | "THCS" | "THPT"
  gradeNumber: number
  gradeLabel: string
  subjectId: string
  subjectCode: string
  subjectName: string
  departmentId: string
  departmentName: string
  teacherId: string // "__UNASSIGNED__" when no teacher resolved
  teacherCode: string
  teacherName: string
  currentScore: number
  baselineScore: number | null
  scoreDelta: number | null
  baselineStatus: BaselineMatchStatus
  bucketId: ScoreBucketId
  isCoTeaching?: boolean
}

export interface ModeStat {
  scores: number[]
  count: number
  display: string
}

export interface QualityMetricsSummary {
  validCount: number
  classCount: number
  teacherCount: number
  median: number | null
  medianDisplay: string
  mode: ModeStat | null
  belowFiveCount: number
  belowFiveRate: number | null
  belowFiveDisplay: string
  sevenOrAboveCount: number
  sevenOrAboveRate: number | null
  sevenOrAboveDisplay: string
  scoreTenCount: number
  pairedCount: number
  missingPairCount: number
  improvedCount: number
  improvedRate: number | null
  improvedDisplay: string
  stdDevBaseline: number | null
  stdDevBaselineDisplay: string
  stdDevCurrent: number | null
  stdDevCurrentDisplay: string
  buckets: ScoreBucketStat[]
}

export interface ClassDrilldownNode {
  classId: string
  className: string
  campusId: string
  campusCode: string
  campusName: string
  teacherId: string
  teacherName: string
  metrics: QualityMetricsSummary
  students: StudentScoreRecord[]
}

export interface CampusDrilldownNode {
  campusId: string
  campusCode: string
  campusName: string
  metrics: QualityMetricsSummary
  classes: ClassDrilldownNode[]
}

export interface TeacherQualityRow {
  rowType: "DEPARTMENT_TOTAL" | "TEACHER"
  teacherId: string
  teacherCode: string
  teacherName: string
  isUnassigned: boolean
  classCount: number
  classNames: string[]
  campusNames: string[]
  canDrilldown: boolean
  metrics: QualityMetricsSummary
  campuses: CampusDrilldownNode[]
}

export interface SubjectGradeGroupReport {
  groupKey: string // `${subjectId}::${gradeNumber}`
  subjectId: string
  subjectCode: string
  subjectName: string
  gradeNumber: number
  gradeLabel: string
  level: "TIEU_HOC" | "THCS" | "THPT"
  hasBaselineMilestone: boolean
  baselineNotice: string | null
  /** Toàn tổ benchmark strictly from general filters (unchanged by detail teacher/class filter) */
  departmentTotal: TeacherQualityRow
  /** Filtered selection benchmark (when a teacher or class is chosen in detail filters) */
  selectedComparison: {
    label: string
    metrics: QualityMetricsSummary
  } | null
  teacherRows: TeacherQualityRow[]
}

export type DepartmentQualityRoleTier =
  | "SYSTEM_QA_EXEC"
  | "CAMPUS_MANAGER"
  | "DEPARTMENT_HEAD"
  | "TEACHER_SCOPED"
  | "UNAUTHORIZED"

export interface DepartmentQualityAccessScope {
  userId: string
  userEmail: string
  userName: string
  roleCode: string
  roleTier: DepartmentQualityRoleTier
  roleDisplayLabel: string
  canViewReport: boolean
  canViewDepartmentSummary: boolean
  canDrilldownAllTeachers: boolean
  canSendEmail: boolean
  isDepartmentRestricted: boolean
  allowedDepartmentIds: string[]
  isCampusRestricted: boolean
  allowedCampusIds: string[]
  isSubjectRestricted: boolean
  allowedSubjectIds: string[]
  isClassRestricted: boolean
  allowedClassIds: string[]
  teacherId: string | null
}

export interface DepartmentQualityFilterInput {
  academicYearId?: string
  departmentId?: string
  campusId?: string
  level?: string
  subjectId?: string
  grade?: string
  evaluationPeriod?: string
  teacherId?: string
  classId?: string
}

export interface TtcmRecipientInfo {
  departmentId: string
  departmentCode: string
  departmentName: string
  campusId: string | null
  campusName: string
  teacherId: string | null
  teacherName: string | null
  email: string | null
  position: string | null
  missingReason: string | null
}

export interface EmailTeacherRowSummary {
  teacherId: string
  teacherName: string
  isUnassigned: boolean
  campusNames: string[]
  classNames: string[]
  classCount: number
  validCount: number
  medianDisplay: string
  belowFiveCount: number
  belowFiveDisplay: string
  sevenOrAboveDisplay: string
  scoreTenCount: number
  pairedCount: number
  missingPairCount: number
  improvedDisplay: string
  stdDevBaselineDisplay: string
  stdDevCurrentDisplay: string
}

export interface EmailPreviewItem {
  departmentId: string
  departmentName: string
  campusScopeLabel: string
  recipients: TtcmRecipientInfo[]
  missingRecipients: TtcmRecipientInfo[]
  subjectLine: string
  reportLink: string
  academicYearName: string
  evaluationPeriod: string
  evaluationPeriodLabel: string
  scopeSummary: string
  groups: Array<{
    groupKey: string
    subjectName: string
    gradeLabel: string
    validCount: number
    classCount: number
    teacherCount: number
    medianDisplay: string
    modeDisplay: string
    belowFiveCount: number
    belowFiveDisplay: string
    sevenOrAboveDisplay: string
    scoreTenCount: number
    improvedDisplay: string
    pairedCount: number
    missingPairCount: number
    stdDevBaselineDisplay: string
    stdDevCurrentDisplay: string
    hasBaselineMilestone: boolean
    buckets: ScoreBucketStat[]
    teacherRows: EmailTeacherRowSummary[]
  }>
}

export interface DepartmentQualityEmailLogRecord {
  id: string
  idempotencyKey: string | null
  academicYearId: string
  academicYearName: string | null
  evaluationPeriod: string
  departmentId: string
  departmentName: string
  campusId: string
  campusName: string | null
  level: string
  subjectId: string
  grade: string
  scopeSummary: string | null
  senderUserId: string
  senderName: string | null
  senderEmail: string | null
  recipientTeacherId: string | null
  recipientName: string | null
  recipientEmail: string | null
  subjectLine: string
  bodySummaryJson: string | null
  reportLink: string | null
  status: "SENT" | "FAILED" | "SKIPPED" | "MISSING_RECIPIENT"
  provider: string | null
  messageId: string | null
  errorMessage: string | null
  retryOfId: string | null
  sentAt: string
  createdAt: string
}
