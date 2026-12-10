export type TeacherPortfolioTab =
  | "overview"
  | "info"
  | "tasks"
  | "kpis"
  | "competency"
  | "quality"
  | "nps"
  | "achievements"
  | "summary"

export type PortfolioSemesterFilter = "ALL" | "HK1" | "HK2"

export type PortfolioRoleFilter = "ALL" | "GVCN" | "GVBM" | "TTCM" | "BOTH"

export type PortfolioRoleTier =
  | "SYSTEM_ADMIN"
  | "BAN_DHCM_KTDBCL"
  | "CAMPUS_MANAGER"
  | "DEPARTMENT_HEAD"
  | "TEACHER_SELF"
  | "UNAUTHORIZED"

export interface TeacherPortfolioAccessScope {
  userId: string
  userName: string
  userEmail: string
  roleCode: string
  roleTier: PortfolioRoleTier
  roleDisplayLabel: string
  actorTeacherId: string | null
  canViewList: boolean
  canViewOwnProfile: boolean
  canViewStudentDetails: boolean
  canViewSurveyComments: boolean
  canViewManagementNotes: boolean
  canEditSummary: boolean
  canLockSummary: boolean
  canExportPdf: boolean
  canExportExcel: boolean
  isCampusRestricted: boolean
  allowedCampusIds: string[]
  isDepartmentRestricted: boolean
  allowedDepartmentIds: string[]
}

export interface PortfolioFilterOptions {
  academicYears: Array<{ id: string; name: string; status: string; startDate: string; endDate: string }>
  campuses: Array<{ id: string; campusCode: string; campusName: string }>
  levels: Array<{ code: string; label: string }>
  departments: Array<{ id: string; code: string; name: string; blockCM: string | null }>
  subjects: Array<{ id: string; subjectCode: string; subjectName: string }>
  semesters: Array<{ code: PortfolioSemesterFilter; label: string }>
  roles: Array<{ code: PortfolioRoleFilter; label: string }>
}

export interface TeacherDirectoryItem {
  teacherId: string
  teacherCode: string
  teacherName: string
  avatarUrl: string | null
  status: string
  position: string
  positions: string[]
  campusId: string
  campusCode: string
  campusName: string
  campusesInYear: Array<{ id: string; code: string; name: string }>
  primaryDepartmentId: string | null
  primaryDepartmentName: string
  departments: Array<{ id: string; code: string; name: string; position: string; isPrimary: boolean }>
  levels: string[]
  rolesInYear: string[]
  homeroomClasses: Array<{ classId: string; className: string; campusCode: string; grade: string; role: string }>
  teachingSubjects: string[]
  teachingClassCount: number
  teachingSummaryText: string
  weeklyPeriodsAssigned: number | null
  // KPI / Task / Observation summary
  tasksCompleted: number
  tasksTotal: number
  tasksOverdue: number
  tasksCompletionRate: number | null
  kpisPassed: number
  kpisEvaluated: number
  kpisTotal: number
  kpisUnmeasured: number
  observationsApproved: number
  observationsPlanned: number | null
  observationsUnit: string | null
  hasMultiOrg: boolean
  isInactiveOrTransferred: boolean
}

export interface TeacherDirectoryResponse {
  appliedFilters: {
    academicYearId: string
    academicYearName: string
    campusId: string
    level: string
    departmentId: string
    semester: PortfolioSemesterFilter
    role: PortfolioRoleFilter
    subjectId: string
    search: string
  }
  filterOptions: PortfolioFilterOptions
  summary: {
    totalUniqueTeachers: number
    activeTeachers: number
    gvcnCount: number
    gvbmCount: number
    totalOverdueTasks: number
    totalApprovedObservations: number
    teachersWithKpiData: number
  }
  items: TeacherDirectoryItem[]
  scope: {
    roleTier: PortfolioRoleTier
    roleDisplayLabel: string
    canExportExcel: boolean
    canViewList: boolean
    actorTeacherId: string | null
  }
  sourceNotes: string[]
}

export interface PortfolioTaskItem {
  id: string
  taskCode: string | null
  title: string
  category: string
  taskGroupName: string | null
  teacherRole: "ASSIGNEE" | "COLLABORATOR" | "BOTH"
  assignedByName: string
  startDate: string
  endDate: string
  rawStatus: string
  statusGroup: "NOT_STARTED" | "IN_PROGRESS" | "PENDING_REVIEW" | "COMPLETED"
  statusLabel: string
  isOverdue: boolean
  isDueSoon: boolean
  isCompletedLate: boolean
  isOnTime: boolean | null
  waitingFor: "TEACHER" | "REVIEWER" | "NONE"
  progressPercent: number | null
  resultSummary: string | null
  evidenceCount: number
  updatedAt: string
  completedAt: string | null
  acceptedAt: string | null
  sourceRoute: string
  canOpen: boolean
  canUpdate: boolean
  canApprove: boolean
}

export interface PortfolioTaskSection {
  sourceConnected: boolean
  dueSoonHours: number
  appliedPeriodLabel: string
  totalValid: number
  excludedCancelledCount: number
  completedCount: number
  notStartedCount: number
  inProgressCount: number
  pendingReviewCount: number
  overdueCount: number
  dueSoonCount: number
  completedLateCount: number
  onTimeCount: number
  onTimeDenominator: number
  completionRate: number | null
  onTimeRate: number | null
  items: PortfolioTaskItem[]
  priorityItems: PortfolioTaskItem[]
}

export interface PortfolioKpiItem {
  id: string
  kpiCode: string
  name: string
  sourceType: "WORKHUB_KPI" | "OBSERVATION_TARGET"
  unit: string
  formulaDescription: string
  direction: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER" | "WITHIN_RANGE" | "QUALITATIVE"
  directionLabel: string
  weight: number | null
  targetValue: number | null
  targetDisplay: string
  actualValue: number | null
  actualDisplay: string
  numerator: number | null
  denominator: number | null
  evidenceNote: string | null
  periodKey: string
  periodLabel: string
  deadline: string | null
  evaluationStatus: "UNASSIGNED" | "NO_DATA" | "TRACKING" | "PASS" | "FAIL" | "WARNING"
  evaluationStatusLabel: string
  lockStatus: "PROVISIONAL" | "CONFIRMED" | "LOCKED"
  lockStatusLabel: string
  evaluatorName: string | null
  updatedAt: string | null
  sourceRoute: string | null
}

export interface PortfolioKpiSection {
  sourceConnected: boolean
  sourceStatusMessage: string | null
  periodLabel: string
  passedCount: number
  evaluatedCount: number
  unmeasuredCount: number
  totalAssignedCount: number
  hasConfiguredCompositeFormula: boolean
  compositeScore: number | null
  compositeScoreDisplay: string | null
  items: PortfolioKpiItem[]
  watchItems: PortfolioKpiItem[]
}

export interface PortfolioObservationRecord {
  slotId: string
  registrationId: string | null
  evaluationId: string | null
  role: "HOST" | "OBSERVER"
  date: string
  dateVi: string
  timeRange: string
  isDoublePeriod: boolean
  periodWeight: number
  campusName: string
  className: string
  subjectName: string
  topic: string
  observerName: string | null
  hostName: string
  status: string
  statusLabel: string
  isApproved: boolean
  criteriaScores: Array<{ index: number; score: number | null }>
  totalScore: number | null
  overallRating: string | null
  strengths: string | null
  improvements: string | null
  generalComment: string | null
  followUpNote: string | null
  sourceRoute: string
}

export interface PortfolioDevelopmentPlanItem {
  id: string
  improvementNeeds: string
  developmentActivity: string
  activityType: string | null
  mentorName: string | null
  dueDate: string | null
  status: string
  statusLabel: string
  applicationNotes: string | null
  outcomeRating: string | null
  nextSupportNeeds: string | null
  completedAt: string | null
  linkedObservationDate: string | null
  linkedObservationTopic: string | null
}

export interface PortfolioObservationMonthlyRow {
  monthKey: string // YYYY-MM
  monthLabel: string // "Tháng 09/2026"
  shortLabel: string // "T09"
  taughtApproved: number
  taughtPending: number
  taughtQuota: number | null
  taughtStatus: "PASS" | "SHORTFALL" | "NO_QUOTA" | "UPCOMING"
  taughtStatusLabel: string
  observedApproved: number
  observedPending: number
  observedQuota: number | null
  observedStatus: "PASS" | "SHORTFALL" | "NO_QUOTA" | "UPCOMING"
  observedStatusLabel: string
  evaluatedCount: number
  averageScore: number | null
  ratingsSummary: string
}

export interface PortfolioObservationGrowthPoint {
  evaluationId: string
  date: string
  dateVi: string
  shortDate: string
  monthKey: string
  className: string
  subjectName: string
  topic: string
  observerName: string
  totalScore: number
  overallRating: string | null
  std1PhuongTien: number | null // max 3
  std2NoiDung: number | null // max 5
  std3PhuongPhap: number | null // max 9
  std4KetQua: number | null // max 3
}

export interface PortfolioObservationCriterionStat {
  index: number
  code: string
  shortName: string
  standardName: string
  maxScore: number
  avgScore: number | null
  achievementPercent: number | null
  earlyAvgPercent: number | null
  recentAvgPercent: number | null
  deltaPercent: number | null
  sampleCount: number
}

export interface PortfolioCompetencySection {
  hasCompetencyRubric: boolean
  competencyStatusMessage: string
  competencyLevels: Array<{
    groupName: string
    currentLevel: string
    targetLevel: string | null
    evidenceSource: string
    evaluatorName: string | null
    evaluatedAt: string | null
    recommendation: string | null
  }>
  observations: {
    plannedTaught: number | null
    plannedTaughtUnit: string | null
    plannedObserved: number | null
    plannedObservedUnit: string | null
    taughtTotalCount: number
    taughtApprovedCount: number
    observedTotalCount: number
    observedApprovedCount: number
    monthsPassedTaught: number
    monthsPassedObserved: number
    elapsedMonthsCount: number
    latestDateVi: string | null
    averageApprovedScore: number | null
    growthDeltaScore: number | null
    excellentCount: number
    goodCount: number
    monthlyStats: PortfolioObservationMonthlyRow[]
    growthSeries: PortfolioObservationGrowthPoint[]
    criteriaProfile: PortfolioObservationCriterionStat[]
    records: PortfolioObservationRecord[]
  }
  developmentPlans: PortfolioDevelopmentPlanItem[]
}

export interface PortfolioQualityStudentRow {
  studentId: string
  studentCode: string
  studentName: string
  className: string
  subjectName: string
  baselineScore: number | null
  currentScore: number | null
  delta: number | null
  trend: "IMPROVED" | "UNCHANGED" | "DECLINED" | "MISSING_PAIR"
}

export interface PortfolioQualityClassSubjectRow {
  key: string
  campusId: string
  campusCode: string
  campusName: string
  classId: string
  className: string
  grade: string
  level: string
  subjectId: string
  subjectName: string
  evaluationType: string
  assignmentContext: string
  totalStudentsInScope: number
  validResultCount: number
  standardMetCount: number
  standardMetRate: number | null
  standardMetLabel: string
  scoreDistribution: Array<{ bucketId: string; shortLabel: string; count: number; rate: number }>
  pairedCount: number
  improvedCount: number
  unchangedCount: number
  declinedCount: number
  missingPairCount: number
  improvedRate: number | null
  improvedDisplay: string
  baselineStdDev: number | null
  currentStdDev: number | null
  hasBaselineComparison: boolean
  students: PortfolioQualityStudentRow[]
}

export interface PortfolioQualitySection {
  sourceConnected: boolean
  selectedPeriod: string
  selectedPeriodLabel: string
  availablePeriods: Array<{ code: string; label: string; hasData: boolean }>
  unitLabel: "HS" | "HS–môn"
  totalValidRecords: number
  totalPaired: number
  totalImproved: number
  totalUnchanged: number
  totalDeclined: number
  totalMissingPair: number
  overallImprovedRate: number | null
  overallImprovedDisplay: string
  overallBaselineStdDev: number | null
  overallCurrentStdDev: number | null
  rows: PortfolioQualityClassSubjectRow[]
  canViewStudentDetails: boolean
  note: string | null
}

export type PortfolioAdvisoryProgressOutcome =
  | "ACHIEVED"
  | "MAKING_PROGRESS"
  | "NO_PROGRESS"
  | "INSUFFICIENT_DATA"

export interface PortfolioAdvisoryStudentRow {
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  hasGoals: boolean
  goalCount: number
  consultationCount: number
  isConsulted: boolean
  latestConsultationDateVi: string | null
  statusColor: "GREEN" | "YELLOW" | "RED" | "UNSUBMITTED"
  progressOutcome: PortfolioAdvisoryProgressOutcome
  progressOutcomeLabel: string
  rubricLevel: number | null
  evidenceSummary: string
}

export interface PortfolioAdvisoryClassRow {
  classId: string
  className: string
  campusId: string
  campusCode: string
  campusName: string
  grade: string
  level: string
  totalStudents: number
  withGoalsCount: number
  withGoalsRate: number | null
  consultedStudentsCount: number
  consultedRate: number | null
  totalConsultationSessions: number
  // Nhóm HS đã cố vấn 1:1 (Primary metric: Tỷ lệ HS tiến bộ sau cố vấn)
  consultedEvaluatedCount: number
  consultedAchievedCount: number
  consultedMakingProgressCount: number
  consultedProgressedCount: number
  consultedNoProgressCount: number
  consultedInsufficientDataCount: number
  progressRateAfterConsultation: number | null
  progressDisplayAfterConsultation: string
  // Toàn phạm vi lớp CVHT (Secondary context)
  evaluatedCount: number
  achievedCount: number
  makingProgressCount: number
  progressedCount: number
  noProgressCount: number
  insufficientDataCount: number
  overallProgressRate: number | null
  overallProgressDisplay: string
  students: PortfolioAdvisoryStudentRow[]
}

export interface PortfolioAdvisoryProgressSection {
  isAssigned: boolean
  deployedGrades: string[]
  appliedTerm: string
  appliedTermLabel: string
  totalClasses: number
  totalStudents: number
  withGoalsCount: number
  withGoalsRate: number | null
  consultedStudentsCount: number
  consultedRate: number | null
  totalConsultationSessions: number
  // Primary metric: Tỷ lệ HS tiến bộ sau khi cố vấn 1:1
  consultedEvaluatedCount: number
  consultedAchievedCount: number
  consultedMakingProgressCount: number
  consultedProgressedCount: number
  consultedNoProgressCount: number
  consultedInsufficientDataCount: number
  progressRateAfterConsultation: number | null
  progressDisplayAfterConsultation: string
  // Secondary metric: Tỷ lệ HS tiến bộ toàn lớp CVHT đã có đánh giá
  evaluatedCount: number
  achievedCount: number
  makingProgressCount: number
  progressedCount: number
  noProgressCount: number
  insufficientDataCount: number
  overallProgressRate: number | null
  overallProgressDisplay: string
  rows: PortfolioAdvisoryClassRow[]
  canViewStudentDetails: boolean
  sourceRoute: string
  note: string | null
}

export interface PortfolioNpsBatchItem {
  periodId: string
  periodCode: string
  periodTitle: string
  semester: string
  roleType: string
  scopeLabel: string
  className: string | null
  subjectName: string | null
  responseCount: number
  minSampleSize: number
  isEligibleToShowBreakdown: boolean
  promoterCount: number
  passiveCount: number
  detractorCount: number
  promoterRate: number | null
  passiveRate: number | null
  detractorRate: number | null
  npsScore: number | null
  criteriaAverage: number | null
  comments: Array<{
    id: string
    topic: string | null
    comment: string
    createdAt: string
  }>
}

export interface PortfolioNpsSection {
  sourceConnected: boolean
  overallNps: number | null
  overallResponses: number
  overallPromoters: number
  overallPassives: number
  overallDetractors: number
  batches: PortfolioNpsBatchItem[]
  homeroomSatisfaction: Array<{
    periodId: string
    periodName: string
    className: string
    surveyedStudents: number
    totalStudents: number
    completionRate: number
    averageSatisfactionScore: number | null
    npsValue: number | null
  }>
  canViewComments: boolean
  anonymityNote: string | null
}

export interface PortfolioTeacherAiTierBadge {
  tier: "T1" | "T2" | "T3"
  title: string
  issuingAuthority: string | null
  recordedDate: string | null
}

export interface PortfolioAchievementsSection {
  teacherAwards: Array<{
    id: string
    groupType: string
    groupLabel: string
    achievementType?: string | null
    title: string
    issuingAuthority: string | null
    awardScope: string | null
    eventBatch: string | null
    recordedDate: string | null
    resultSummary: string | null
    academicYearName: string
    source: "RECOGNITION" | "BADGE"
  }>
  studentCoachingAwards: Array<{
    id: string
    dedupKey: string
    studentOrTeam: string
    examName: string
    subjectOrField: string | null
    awardLevelLabel: string
    awardTypeLabel: string
    recordedDate: string | null
    teacherRole: string
    source: "EXAM_ACHIEVEMENT" | "RECOGNITION"
  }>
}

export interface PortfolioSummaryVersionItem {
  id: string
  versionNumber: number
  revisionReason: string
  strengths: string
  improvements: string
  nextGoals: string
  createdByName: string
  createdAt: string
}

export interface PortfolioSummaryRecord {
  id: string | null
  teacherId: string
  academicYearId: string
  semester: PortfolioSemesterFilter
  status: "DRAFT" | "LOCKED"
  versionNumber: number
  strengths: string
  improvements: string
  nextGoals: string
  updatedByName: string | null
  updatedAt: string | null
  lockedByName: string | null
  lockedAt: string | null
  lockedSnapshot: Record<string, unknown> | null
  versions: PortfolioSummaryVersionItem[]
}

export interface TeacherPortfolioDetailResponse {
  academicYear: { id: string; name: string; status: string; startDate: string; endDate: string }
  availableYears: Array<{ id: string; name: string; status: string }>
  semester: PortfolioSemesterFilter
  profile: {
    teacherId: string
    userId: string
    teacherCode: string
    teacherName: string
    initials: string
    avatarUrl: string | null
    dateOfBirth: string | null
    headline: string
    bio: string
    qualification: string
    specialization: string
    certificates: string
    teachingPhilosophy: string
    email: string | null
    phone: string | null
    status: string
    position: string
    positions: string[]
    mainSubjectName: string | null
    campusId: string
    campusCode: string
    campusName: string
    primaryDepartmentId: string | null
    primaryDepartmentName: string
    departments: Array<{ id: string; code: string; name: string; position: string; isPrimary: boolean }>
    divisions: Array<{ divisionCode: string; roleInDivision: string }>
    levels: string[]
    joinDate: string | null
    joinYear: number | null
    seniorityLabel: string
    rolesInPeriod: string[]
    historyNote: string
  }
  assignments: {
    homeroom: Array<{
      id: string
      academicYearName: string
      semesterLabel: string
      campusCode: string
      campusName: string
      classId: string
      className: string
      grade: string
      level: string
      roleLabel: string
      isAdvisoryAssigned?: boolean
      effectiveFrom: string
      effectiveTo: string
      sourceRoute: string
    }>
    subjectTeaching: Array<{
      id: string
      academicYearName: string
      semester: number
      semesterLabel: string
      campusCode: string
      campusName: string
      subjectId: string
      subjectName: string
      programLabel: string
      grade: string
      classId: string
      className: string
      roleLabel: string
      weeklyPeriods: number | null
      actualMonthlyPeriods: number | null
      periodSourceLabel: string
      effectiveFrom: string
      effectiveTo: string
      sourceRoute: string
    }>
    totalWeeklyPeriods: number | null
    historyStatusNote: string
  }
  tasks: PortfolioTaskSection
  kpis: PortfolioKpiSection
  competency: PortfolioCompetencySection
  quality: PortfolioQualitySection
  advisoryProgress: PortfolioAdvisoryProgressSection
  nps: PortfolioNpsSection
  achievements: PortfolioAchievementsSection
  summary: PortfolioSummaryRecord
  permissions: {
    roleTier: PortfolioRoleTier
    roleDisplayLabel: string
    canViewStudentDetails: boolean
    canViewSurveyComments: boolean
    canViewManagementNotes: boolean
    canEditSummary: boolean
    canLockSummary: boolean
    canEditProfile: boolean
    canExportPdf: boolean
  }
  dataLimitations: string[]
  generatedAt: string
}
