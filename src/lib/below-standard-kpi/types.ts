export type KpiPeriodCode = "KSĐN" | "GK1" | "CK1" | "GK2" | "CK2"

export type KpiWaveCode = "DOT_1" | "DOT_2" | "DOT_3" | "DOT_4"

export type CoreSubjectKey = "MATH" | "LIT" | "ENG"

export type EducationLevelCode = "TIEU_HOC" | "THCS" | "THPT"

export type LevelFilterCode = "ALL" | EducationLevelCode

export type HierarchyNodeType = "SYSTEM" | "CAMPUS" | "GRADE" | "CLASS"

export interface KpiPeriodMeta {
  code: KpiPeriodCode
  label: string
  shortLabel: string
}

export interface KpiWaveMeta {
  code: KpiWaveCode
  label: string
  shortLabel: string
  baselinePeriod: KpiPeriodCode
  targetPeriod: KpiPeriodCode
  description: string
}

export interface CoreSubjectMeta {
  key: CoreSubjectKey
  label: string
  primaryLabel: string
  secondaryLabel: string
  shortLabel: string
  color: string
}

export const KPI_PERIODS: KpiPeriodMeta[] = [
  { code: "KSĐN", label: "Khảo sát đầu năm", shortLabel: "KSĐN" },
  { code: "GK1", label: "Giữa kỳ 1", shortLabel: "GK1" },
  { code: "CK1", label: "Cuối kỳ 1", shortLabel: "CK1" },
  { code: "GK2", label: "Giữa kỳ 2", shortLabel: "GK2" },
  { code: "CK2", label: "Cuối kỳ 2", shortLabel: "CK2" },
]

export const KPI_WAVES: KpiWaveMeta[] = [
  {
    code: "DOT_1",
    label: "Đợt 1: GK1 so với KSĐN",
    shortLabel: "Đợt 1 (GK1/KSĐN)",
    baselinePeriod: "KSĐN",
    targetPeriod: "GK1",
    description: "HS dưới chuẩn ở KSĐN và vượt chuẩn ở Giữa kỳ 1",
  },
  {
    code: "DOT_2",
    label: "Đợt 2: CK1 so với KSĐN",
    shortLabel: "Đợt 2 (CK1/KSĐN)",
    baselinePeriod: "KSĐN",
    targetPeriod: "CK1",
    description: "HS dưới chuẩn ở KSĐN và vượt chuẩn ở Cuối kỳ 1",
  },
  {
    code: "DOT_3",
    label: "Đợt 3: GK2 so với CK1",
    shortLabel: "Đợt 3 (GK2/CK1)",
    baselinePeriod: "CK1",
    targetPeriod: "GK2",
    description: "HS dưới chuẩn ở Cuối kỳ 1 và vượt chuẩn ở Giữa kỳ 2",
  },
  {
    code: "DOT_4",
    label: "Đợt 4: CK2 so với CK1",
    shortLabel: "Đợt 4 (CK2/CK1)",
    baselinePeriod: "CK1",
    targetPeriod: "CK2",
    description: "HS dưới chuẩn ở Cuối kỳ 1 và vượt chuẩn ở Cuối kỳ 2",
  },
]

export const CORE_SUBJECTS: CoreSubjectMeta[] = [
  {
    key: "MATH",
    label: "Toán",
    primaryLabel: "Toán",
    secondaryLabel: "Toán",
    shortLabel: "Toán",
    color: "#003B3A",
  },
  {
    key: "LIT",
    label: "Tiếng Việt / Ngữ văn",
    primaryLabel: "Tiếng Việt",
    secondaryLabel: "Ngữ văn",
    shortLabel: "TV / Văn",
    color: "#00A19A",
  },
  {
    key: "ENG",
    label: "Tiếng Anh",
    primaryLabel: "Tiếng Anh",
    secondaryLabel: "Tiếng Anh",
    shortLabel: "T.Anh",
    color: "#D97706",
  },
]

export const KPI_WAVE_MAP: Record<KpiWaveCode, KpiWaveMeta> = {
  DOT_1: KPI_WAVES[0],
  DOT_2: KPI_WAVES[1],
  DOT_3: KPI_WAVES[2],
  DOT_4: KPI_WAVES[3],
}

export const KPI_PERIOD_MAP: Record<KpiPeriodCode, KpiPeriodMeta> = {
  KSĐN: KPI_PERIODS[0],
  GK1: KPI_PERIODS[1],
  CK1: KPI_PERIODS[2],
  GK2: KPI_PERIODS[3],
  CK2: KPI_PERIODS[4],
}

export interface SubjectPeriodMetric {
  testedCount: number
  belowCount: number
  belowRate: number | null
}

export interface SubjectWaveProgressMetric {
  baselineBelowTotal: number
  cohortCount: number
  missingTargetCount: number
  improvedCount: number
  stillBelowCount: number
  progressRate: number | null
}

export interface DistinctBelowSummary {
  totalActiveStudents: number
  testedAnyCoreCount: number
  belowAnyCount: number
  belowAnyRate: number | null
  below1SubjectCount: number
  below2SubjectsCount: number
  below3SubjectsCount: number
}

export interface OverallProgressSummary {
  cohortEntriesCount: number
  improvedEntriesCount: number
  missingTargetEntriesCount: number
  progressRate: number | null
}

export interface HierarchyNodeRow {
  nodeKey: string
  nodeType: HierarchyNodeType
  label: string
  parentKey: string | null
  campusId?: string
  campusCode?: string
  campusName?: string
  level?: EducationLevelCode
  grade?: string
  gradeNumber?: number
  classId?: string
  className?: string
  classCode?: string
  homeroomTeacherName?: string | null
  subjectTeachers?: Partial<Record<CoreSubjectKey, string>>
  activeStudentCount: number
  /** Below-standard metrics for the currently selected evaluation period */
  periodMetrics: Record<CoreSubjectKey, SubjectPeriodMetric>
  /** Below-standard metrics for all 5 periods (used for charts & Excel export) */
  allPeriodMetrics: Record<KpiPeriodCode, Record<CoreSubjectKey, SubjectPeriodMetric>>
  /** Progress KPI metrics for the currently selected wave */
  waveProgress: Record<CoreSubjectKey, SubjectWaveProgressMetric>
  /** Progress KPI metrics for all 4 waves */
  allWaveProgress: Record<KpiWaveCode, Record<CoreSubjectKey, SubjectWaveProgressMetric>>
  /** Distinct student count below standard in >= 1 core subject for selected period */
  distinctBelow: DistinctBelowSummary
  /** Aggregated progress across all 3 core subjects for selected wave */
  overallProgress: OverallProgressSummary
  children?: HierarchyNodeRow[]
}

export interface PeriodTrendItem {
  period: KpiPeriodCode
  label: string
  shortLabel: string
  MATH_belowRate: number | null
  MATH_belowCount: number
  MATH_testedCount: number
  LIT_belowRate: number | null
  LIT_belowCount: number
  LIT_testedCount: number
  ENG_belowRate: number | null
  ENG_belowCount: number
  ENG_testedCount: number
  distinctBelowCount: number
  distinctBelowRate: number | null
}

export interface ComparisonChartItem {
  key: string
  label: string
  subLabel?: string
  MATH_progressRate: number | null
  MATH_improved: number
  MATH_cohort: number
  LIT_progressRate: number | null
  LIT_improved: number
  LIT_cohort: number
  ENG_progressRate: number | null
  ENG_improved: number
  ENG_cohort: number
  MATH_belowRate: number | null
  LIT_belowRate: number | null
  ENG_belowRate: number | null
}

export interface StudentCoreRecordInput {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  classCode: string
  className: string
  grade: string
  gradeNumber: number
  level: EducationLevelCode
  campusId: string
  campusCode: string
  campusName: string
  homeroomTeacherName?: string | null
  subjectTeachers: Partial<Record<CoreSubjectKey, string>>
  /** scores[subjectKey][periodCode] = numeric score or null */
  scores: Record<CoreSubjectKey, Record<KpiPeriodCode, number | null>>
}

export interface StudentDrilldownItem {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  grade: string
  level: EducationLevelCode
  threshold: number
  campusId: string
  campusCode: string
  campusName: string
  subjectKey: CoreSubjectKey
  subjectLabel: string
  subjectTeacherName: string
  scores: Record<KpiPeriodCode, number | null>
  selectedPeriodScore: number | null
  isBelowInSelectedPeriod: boolean
  baselineScore: number | null
  targetScore: number | null
  delta: number | null
  waveStatus: "IMPROVED" | "STILL_BELOW" | "MISSING_TARGET" | "NOT_IN_COHORT"
}

export interface BelowStandardKpiFilterInput {
  academicYearId?: string
  campusId?: string
  level?: LevelFilterCode
  grade?: string
  classId?: string
  evaluationPeriod?: KpiPeriodCode
  wave?: KpiWaveCode
  kpiTarget?: number
}

export interface BelowStandardKpiPayload {
  filters: {
    academicYearId: string
    academicYearName: string
    campusId: string
    level: LevelFilterCode
    grade: string
    classId: string
    evaluationPeriod: KpiPeriodCode
    wave: KpiWaveCode
    kpiTarget: number
  }
  availableFilters: {
    academicYears: Array<{ id: string; name: string; status: string }>
    campuses: Array<{ id: string; campusCode: string; campusName: string }>
    grades: Array<{ value: string; label: string; level: EducationLevelCode }>
    classes: Array<{
      id: string
      classCode: string
      className: string
      grade: string
      level: EducationLevelCode
      campusId: string
      campusCode: string
    }>
  }
  scope: {
    roleTier: string
    roleDisplayLabel: string
    isCampusRestricted: boolean
    canExportExcel: boolean
  }
  computedAt: string
  systemNode: HierarchyNodeRow
  campusRows: HierarchyNodeRow[]
  gradeRows: HierarchyNodeRow[]
  classRows: HierarchyNodeRow[]
  periodTrend: PeriodTrendItem[]
  campusComparison: ComparisonChartItem[]
  gradeComparison: ComparisonChartItem[]
}
