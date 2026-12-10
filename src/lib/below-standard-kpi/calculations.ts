import {
  ComparisonChartItem,
  CORE_SUBJECTS,
  CoreSubjectKey,
  DistinctBelowSummary,
  EducationLevelCode,
  HierarchyNodeRow,
  HierarchyNodeType,
  KPI_PERIODS,
  KPI_WAVE_MAP,
  KPI_WAVES,
  KpiPeriodCode,
  KpiWaveCode,
  OverallProgressSummary,
  PeriodTrendItem,
  StudentCoreRecordInput,
  StudentDrilldownItem,
  SubjectPeriodMetric,
  SubjectWaveProgressMetric,
} from "./types"

const EPS = 1e-9

export function round1(val: number): number {
  return Math.round((val + Number.EPSILON) * 10) / 10
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100
}

/**
 * Chuẩn đạt theo bậc học:
 * - Tiểu học (K1–K5): >= 7.0 (dưới chuẩn: < 7.0)
 * - THCS (K6–K9): >= 5.0 (dưới chuẩn: < 5.0)
 * - THPT (K10–K12): >= 5.0 (dưới chuẩn: < 5.0)
 */
export function getStandardThreshold(level: EducationLevelCode): number {
  return level === "TIEU_HOC" ? 7.0 : 5.0
}

export function isScoreBelowStandard(
  score: number | null | undefined,
  level: EducationLevelCode
): boolean {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return false
  }
  const threshold = getStandardThreshold(level)
  return Number(score) < threshold - EPS
}

export function isScoreMeetingStandard(
  score: number | null | undefined,
  level: EducationLevelCode
): boolean {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return false
  }
  const threshold = getStandardThreshold(level)
  return Number(score) >= threshold - EPS
}

/**
 * Chuẩn hóa mã kỳ đánh giá từ DB (hỗ trợ các biến thể lưu trữ).
 */
export function normalizeKpiPeriodCode(raw: string | null | undefined): KpiPeriodCode | null {
  const s = String(raw || "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "_")
  if (!s) return null
  if (s === "KSĐN" || s === "KSDN" || s === "DAU_NAM" || s === "ĐẦU_NĂM" || s === "KHAO_SAT_DAU_NAM") {
    return "KSĐN"
  }
  if (s === "GK1" || s === "GIUA_KY_1" || s === "GIUA_HK1") return "GK1"
  if (s === "CK1" || s === "CUOI_KY_1" || s === "CUOI_HK1") return "CK1"
  if (s === "GK2" || s === "GIUA_KY_2" || s === "GIUA_HK2") return "GK2"
  if (s === "CK2" || s === "CUOI_KY_2" || s === "CUOI_HK2") return "CK2"
  return null
}

/**
 * Nhận diện 3 môn cốt lõi: Toán (MATH), Tiếng Việt / Ngữ văn (LIT), Tiếng Anh (ENG).
 * Loại trừ các môn không phải môn văn hóa chính (ví dụ: Toán tiếng Anh CTQT riêng, Tin học...).
 */
export function classifyCoreSubject(
  subjectName: string | null | undefined,
  subjectCode?: string | null | undefined
): CoreSubjectKey | null {
  const nameRaw = String(subjectName || "").trim()
  const codeRaw = String(subjectCode || "").trim()
  const normName = nameRaw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim()
  const normCode = codeRaw.toUpperCase().trim()

  if (!normName && !normCode) return null

  // Loại trừ các môn đặc thù/tích hợp không thuộc 3 môn cơ sở chuẩn VnEdu
  if (
    normName.includes("ctqt") ||
    normName.includes("science") ||
    normName.includes("global") ||
    normName.includes("ielts") ||
    normName.includes("cambridge") ||
    normName.includes("tin hoc") ||
    normName.includes("cong nghe") ||
    normName.includes("lich su") ||
    normName.includes("dia li") ||
    normName.includes("dia ly") ||
    normName.includes("vat li") ||
    normName.includes("vat ly") ||
    normName.includes("hoa hoc") ||
    normName.includes("sinh hoc") ||
    normName.includes("khtn") ||
    normName.includes("gdcd") ||
    normName.includes("dao duc")
  ) {
    return null
  }

  // 1. Toán
  if (
    normName === "toan" ||
    normName === "toan hoc" ||
    normName.startsWith("toan ") ||
    normName.startsWith("toan-") ||
    normCode === "TOAN" ||
    normCode === "MATH" ||
    normCode === "T"
  ) {
    if (!normName.includes("tieng anh") && !normName.includes("english")) {
      return "MATH"
    }
  }

  // 2. Tiếng Việt / Ngữ văn
  if (
    normName === "tieng viet" ||
    normName.startsWith("tieng viet ") ||
    normName === "ngu van" ||
    normName.startsWith("ngu van ") ||
    normName === "van" ||
    normName === "van hoc" ||
    normCode === "TV" ||
    normCode === "TIENG_VIET" ||
    normCode === "NV" ||
    normCode === "NGU_VAN" ||
    normCode === "VAN" ||
    normCode === "LIT"
  ) {
    return "LIT"
  }

  // 3. Tiếng Anh
  if (
    normName === "tieng anh" ||
    normName.startsWith("tieng anh ") ||
    normName.startsWith("tieng anh-") ||
    normName === "ngoai ngu" ||
    normName === "ngoai ngu 1" ||
    normName === "english" ||
    normCode === "TA" ||
    normCode === "TIENG_ANH" ||
    normCode === "ENG" ||
    normCode === "NN" ||
    normCode === "NN1" ||
    normCode === "ANH"
  ) {
    return "ENG"
  }

  return null
}

export function isCampus3(
  campusCode?: string | null,
  campusName?: string | null
): boolean {
  const code = String(campusCode || "")
    .toUpperCase()
    .trim()
  const name = String(campusName || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim()
  return (
    code === "CS3" ||
    code === "CS03" ||
    name === "cs3" ||
    name.includes("co so 3") ||
    name.includes("coso3")
  )
}

export function isEslSubject(
  subjectName: string | null | undefined,
  subjectCode?: string | null | undefined
): boolean {
  const normName = String(subjectName || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim()
  const normCode = String(subjectCode || "")
    .toUpperCase()
    .trim()
  return (
    normCode === "ESL" ||
    normName === "esl" ||
    normName.startsWith("esl ") ||
    normName.startsWith("esl-")
  )
}

/**
 * Quy đổi điểm ESL (có thể lưu ở thang 10 hoặc thang 100) về thang điểm 10 thống nhất
 * để đối sánh chuẩn với môn Tiếng Anh toàn hệ thống (Tiểu học >= 7.0, THCS/THPT >= 5.0).
 */
export function normalizeScoreTo10Scale(
  rawScore: number | string | null | undefined,
  options?: { isEsl?: boolean; maxScoreHint?: number | null }
): number | null {
  if (rawScore === null || rawScore === undefined) return null
  const text = String(rawScore).trim().replace(",", ".")
  if (!text) return null
  const num = Number(text)
  if (Number.isNaN(num) || num < 0) return null

  const isEsl = Boolean(options?.isEsl)
  const maxHint = options?.maxScoreHint

  // Thang 100 -> chia 10 về thang 10 chuẩn
  if (num > 10 && num <= 100) {
    if (isEsl || (maxHint && maxHint > 10)) {
      return round2(num / 10)
    }
    return null
  }

  if (num <= 10) {
    // Trường hợp đặc biệt: nếu cấu hình rõ ràng là thang 100 nhưng không phải ESL đã composite về thang 10
    return round2(num)
  }

  return null
}

/**
 * Phân loại 3 môn cốt lõi theo quy định từng cơ sở:
 * - Cơ sở 3 (CS3): Hợp nhất môn ESL (quy đổi chuẩn thang 10, ưu tiên cao nhất) và Tiếng Anh (TA)
 *   vào chung chỉ tiêu Tiếng Anh (ENG) để đối sánh liền mạch 5 kỳ (KSĐN <-> GK1/CK1/GK2/CK2).
 * - Các cơ sở khác (CS1, CS2, CS4, CS5): Tiếng Anh lấy từ môn Tiếng Anh (TA).
 */
export function classifyCoreSubjectForCampus(
  subjectName: string | null | undefined,
  subjectCode?: string | null | undefined,
  campusCode?: string | null,
  campusName?: string | null
): CoreSubjectKey | null {
  if (isCampus3(campusCode, campusName)) {
    if (isEslSubject(subjectName, subjectCode)) return "ENG"
    return classifyCoreSubject(subjectName, subjectCode)
  }
  return classifyCoreSubject(subjectName, subjectCode)
}

export function getSubjectDisplayLabel(
  subjectKey: CoreSubjectKey,
  level?: EducationLevelCode | "ALL"
): string {
  if (subjectKey === "MATH") return "Toán"
  if (subjectKey === "ENG") return "Tiếng Anh"
  if (level === "TIEU_HOC") return "Tiếng Việt"
  if (level === "THCS" || level === "THPT") return "Ngữ văn"
  return "Tiếng Việt / Ngữ văn"
}

function computeSubjectPeriodMetricsForRecords(
  records: StudentCoreRecordInput[],
  period: KpiPeriodCode,
  subjectKey: CoreSubjectKey
): SubjectPeriodMetric {
  let testedCount = 0
  let belowCount = 0

  for (const r of records) {
    const sc = r.scores[subjectKey]?.[period]
    if (sc !== null && sc !== undefined && !Number.isNaN(Number(sc))) {
      testedCount++
      if (isScoreBelowStandard(sc, r.level)) {
        belowCount++
      }
    }
  }

  return {
    testedCount,
    belowCount,
    belowRate: testedCount > 0 ? round1((belowCount / testedCount) * 100) : null,
  }
}

/**
 * CHỈ xét học sinh có điểm môn học DƯỚI CHUẨN ở kỳ gốc (baselinePeriod),
 * và đo tỷ lệ những học sinh đó có điểm VƯỢT/ĐẠT CHUẨN (>= ngưỡng chuẩn) ở kỳ đối sánh (targetPeriod).
 */
function computeSubjectWaveProgressForRecords(
  records: StudentCoreRecordInput[],
  wave: KpiWaveCode,
  subjectKey: CoreSubjectKey
): SubjectWaveProgressMetric {
  const { baselinePeriod, targetPeriod } = KPI_WAVE_MAP[wave]
  let baselineBelowTotal = 0
  let cohortCount = 0
  let missingTargetCount = 0
  let improvedCount = 0
  let stillBelowCount = 0

  for (const r of records) {
    const baseScore = r.scores[subjectKey]?.[baselinePeriod]
    if (!isScoreBelowStandard(baseScore, r.level)) {
      continue
    }
    baselineBelowTotal++

    const targetScore = r.scores[subjectKey]?.[targetPeriod]
    if (targetScore === null || targetScore === undefined || Number.isNaN(Number(targetScore))) {
      missingTargetCount++
      continue
    }

    cohortCount++
    if (isScoreMeetingStandard(targetScore, r.level)) {
      improvedCount++
    } else {
      stillBelowCount++
    }
  }

  return {
    baselineBelowTotal,
    cohortCount,
    missingTargetCount,
    improvedCount,
    stillBelowCount,
    progressRate: cohortCount > 0 ? round1((improvedCount / cohortCount) * 100) : null,
  }
}

function computeDistinctBelowForRecords(
  records: StudentCoreRecordInput[],
  period: KpiPeriodCode
): DistinctBelowSummary {
  let testedAnyCoreCount = 0
  let belowAnyCount = 0
  let below1SubjectCount = 0
  let below2SubjectsCount = 0
  let below3SubjectsCount = 0

  for (const r of records) {
    let testedCore = false
    let belowSubjects = 0
    for (const s of CORE_SUBJECTS) {
      const sc = r.scores[s.key]?.[period]
      if (sc !== null && sc !== undefined && !Number.isNaN(Number(sc))) {
        testedCore = true
        if (isScoreBelowStandard(sc, r.level)) {
          belowSubjects++
        }
      }
    }
    if (testedCore) testedAnyCoreCount++
    if (belowSubjects > 0) {
      belowAnyCount++
      if (belowSubjects === 1) below1SubjectCount++
      else if (belowSubjects === 2) below2SubjectsCount++
      else if (belowSubjects >= 3) below3SubjectsCount++
    }
  }

  return {
    totalActiveStudents: records.length,
    testedAnyCoreCount,
    belowAnyCount,
    belowAnyRate: testedAnyCoreCount > 0 ? round1((belowAnyCount / testedAnyCoreCount) * 100) : null,
    below1SubjectCount,
    below2SubjectsCount,
    below3SubjectsCount,
  }
}

function computeOverallProgress(
  waveProgress: Record<CoreSubjectKey, SubjectWaveProgressMetric>
): OverallProgressSummary {
  let cohortEntriesCount = 0
  let improvedEntriesCount = 0
  let missingTargetEntriesCount = 0
  for (const s of CORE_SUBJECTS) {
    const m = waveProgress[s.key]
    cohortEntriesCount += m.cohortCount
    improvedEntriesCount += m.improvedCount
    missingTargetEntriesCount += m.missingTargetCount
  }
  return {
    cohortEntriesCount,
    improvedEntriesCount,
    missingTargetEntriesCount,
    progressRate:
      cohortEntriesCount > 0 ? round1((improvedEntriesCount / cohortEntriesCount) * 100) : null,
  }
}

function buildHierarchyNode(params: {
  nodeKey: string
  nodeType: HierarchyNodeType
  label: string
  parentKey: string | null
  records: StudentCoreRecordInput[]
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
  meta?: Partial<HierarchyNodeRow>
  children?: HierarchyNodeRow[]
}): HierarchyNodeRow {
  const { nodeKey, nodeType, label, parentKey, records, selectedPeriod, selectedWave, meta, children } =
    params

  const allPeriodMetrics = {} as Record<KpiPeriodCode, Record<CoreSubjectKey, SubjectPeriodMetric>>
  for (const p of KPI_PERIODS) {
    allPeriodMetrics[p.code] = {
      MATH: computeSubjectPeriodMetricsForRecords(records, p.code, "MATH"),
      LIT: computeSubjectPeriodMetricsForRecords(records, p.code, "LIT"),
      ENG: computeSubjectPeriodMetricsForRecords(records, p.code, "ENG"),
    }
  }

  const allWaveProgress = {} as Record<KpiWaveCode, Record<CoreSubjectKey, SubjectWaveProgressMetric>>
  for (const w of KPI_WAVES) {
    allWaveProgress[w.code] = {
      MATH: computeSubjectWaveProgressForRecords(records, w.code, "MATH"),
      LIT: computeSubjectWaveProgressForRecords(records, w.code, "LIT"),
      ENG: computeSubjectWaveProgressForRecords(records, w.code, "ENG"),
    }
  }

  const periodMetrics = allPeriodMetrics[selectedPeriod]
  const waveProgress = allWaveProgress[selectedWave]
  const distinctBelow = computeDistinctBelowForRecords(records, selectedPeriod)
  const overallProgress = computeOverallProgress(waveProgress)

  return {
    nodeKey,
    nodeType,
    label,
    parentKey,
    ...meta,
    activeStudentCount: records.length,
    periodMetrics,
    allPeriodMetrics,
    waveProgress,
    allWaveProgress,
    distinctBelow,
    overallProgress,
    ...(children ? { children } : {}),
  }
}

export function buildBelowStandardAnalytics(params: {
  records: StudentCoreRecordInput[]
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
}): {
  systemNode: HierarchyNodeRow
  campusRows: HierarchyNodeRow[]
  gradeRows: HierarchyNodeRow[]
  classRows: HierarchyNodeRow[]
  periodTrend: PeriodTrendItem[]
  campusComparison: ComparisonChartItem[]
  gradeComparison: ComparisonChartItem[]
} {
  const { records, selectedPeriod, selectedWave } = params

  // Group records by Campus -> Grade -> Class
  const campusMap = new Map<
    string,
    {
      campusId: string
      campusCode: string
      campusName: string
      records: StudentCoreRecordInput[]
      grades: Map<
        number,
        {
          gradeNumber: number
          grade: string
          level: EducationLevelCode
          records: StudentCoreRecordInput[]
          classes: Map<
            string,
            {
              classId: string
              classCode: string
              className: string
              homeroomTeacherName?: string | null
              subjectTeachers: Partial<Record<CoreSubjectKey, string>>
              records: StudentCoreRecordInput[]
            }
          >
        }
      >
    }
  >()

  // Also flat Grade aggregation across all campuses (for Grade-level view & chart)
  const flatGradeMap = new Map<
    number,
    {
      gradeNumber: number
      grade: string
      level: EducationLevelCode
      records: StudentCoreRecordInput[]
    }
  >()

  for (const r of records) {
    let cGroup = campusMap.get(r.campusId)
    if (!cGroup) {
      cGroup = {
        campusId: r.campusId,
        campusCode: r.campusCode,
        campusName: r.campusName,
        records: [],
        grades: new Map(),
      }
      campusMap.set(r.campusId, cGroup)
    }
    cGroup.records.push(r)

    let gGroup = cGroup.grades.get(r.gradeNumber)
    if (!gGroup) {
      gGroup = {
        gradeNumber: r.gradeNumber,
        grade: `Khối ${r.gradeNumber}`,
        level: r.level,
        records: [],
        classes: new Map(),
      }
      cGroup.grades.set(r.gradeNumber, gGroup)
    }
    gGroup.records.push(r)

    let clsGroup = gGroup.classes.get(r.classId)
    if (!clsGroup) {
      clsGroup = {
        classId: r.classId,
        classCode: r.classCode,
        className: r.className,
        homeroomTeacherName: r.homeroomTeacherName,
        subjectTeachers: r.subjectTeachers,
        records: [],
      }
      gGroup.classes.set(r.classId, clsGroup)
    }
    clsGroup.records.push(r)

    let fg = flatGradeMap.get(r.gradeNumber)
    if (!fg) {
      fg = {
        gradeNumber: r.gradeNumber,
        grade: `Khối ${r.gradeNumber}`,
        level: r.level,
        records: [],
      }
      flatGradeMap.set(r.gradeNumber, fg)
    }
    fg.records.push(r)
  }

  const campusRows: HierarchyNodeRow[] = []
  const classRows: HierarchyNodeRow[] = []

  const sortedCampuses = Array.from(campusMap.values()).sort((a, b) =>
    a.campusCode.localeCompare(b.campusCode, "vi")
  )

  for (const cGroup of sortedCampuses) {
    const campusNodeKey = `CAMPUS::${cGroup.campusId}`
    const gradeChildren: HierarchyNodeRow[] = []

    const sortedGrades = Array.from(cGroup.grades.values()).sort(
      (a, b) => a.gradeNumber - b.gradeNumber
    )

    for (const gGroup of sortedGrades) {
      const gradeNodeKey = `GRADE::${cGroup.campusId}::${gGroup.gradeNumber}`
      const classChildren: HierarchyNodeRow[] = []

      const sortedClasses = Array.from(gGroup.classes.values()).sort((a, b) =>
        a.className.localeCompare(b.className, "vi", { numeric: true })
      )

      for (const clsGroup of sortedClasses) {
        const classNode = buildHierarchyNode({
          nodeKey: `CLASS::${clsGroup.classId}`,
          nodeType: "CLASS",
          label: clsGroup.className,
          parentKey: gradeNodeKey,
          records: clsGroup.records,
          selectedPeriod,
          selectedWave,
          meta: {
            campusId: cGroup.campusId,
            campusCode: cGroup.campusCode,
            campusName: cGroup.campusName,
            level: gGroup.level,
            grade: gGroup.grade,
            gradeNumber: gGroup.gradeNumber,
            classId: clsGroup.classId,
            classCode: clsGroup.classCode,
            className: clsGroup.className,
            homeroomTeacherName: clsGroup.homeroomTeacherName,
            subjectTeachers: clsGroup.subjectTeachers,
          },
        })
        classChildren.push(classNode)
        classRows.push(classNode)
      }

      const gradeNode = buildHierarchyNode({
        nodeKey: gradeNodeKey,
        nodeType: "GRADE",
        label: gGroup.grade,
        parentKey: campusNodeKey,
        records: gGroup.records,
        selectedPeriod,
        selectedWave,
        meta: {
          campusId: cGroup.campusId,
          campusCode: cGroup.campusCode,
          campusName: cGroup.campusName,
          level: gGroup.level,
          grade: gGroup.grade,
          gradeNumber: gGroup.gradeNumber,
        },
        children: classChildren,
      })
      gradeChildren.push(gradeNode)
    }

    const campusNode = buildHierarchyNode({
      nodeKey: campusNodeKey,
      nodeType: "CAMPUS",
      label: cGroup.campusName,
      parentKey: "SYSTEM",
      records: cGroup.records,
      selectedPeriod,
      selectedWave,
      meta: {
        campusId: cGroup.campusId,
        campusCode: cGroup.campusCode,
        campusName: cGroup.campusName,
      },
      children: gradeChildren,
    })
    campusRows.push(campusNode)
  }

  const systemNode = buildHierarchyNode({
    nodeKey: "SYSTEM",
    nodeType: "SYSTEM",
    label: "Toàn hệ thống Sky-Line",
    parentKey: null,
    records,
    selectedPeriod,
    selectedWave,
    children: campusRows,
  })

  // Flat grade rows (system-wide or filtered campus)
  const gradeRows: HierarchyNodeRow[] = Array.from(flatGradeMap.values())
    .sort((a, b) => a.gradeNumber - b.gradeNumber)
    .map((fg) =>
      buildHierarchyNode({
        nodeKey: `FLAT_GRADE::${fg.gradeNumber}`,
        nodeType: "GRADE",
        label: fg.grade,
        parentKey: "SYSTEM",
        records: fg.records,
        selectedPeriod,
        selectedWave,
        meta: {
          level: fg.level,
          grade: fg.grade,
          gradeNumber: fg.gradeNumber,
        },
      })
    )

  // Period trend (5 periods)
  const periodTrend: PeriodTrendItem[] = KPI_PERIODS.map((p) => {
    const pm = systemNode.allPeriodMetrics[p.code]
    const distinct = computeDistinctBelowForRecords(records, p.code)
    return {
      period: p.code,
      label: p.label,
      shortLabel: p.shortLabel,
      MATH_belowRate: pm.MATH.belowRate,
      MATH_belowCount: pm.MATH.belowCount,
      MATH_testedCount: pm.MATH.testedCount,
      LIT_belowRate: pm.LIT.belowRate,
      LIT_belowCount: pm.LIT.belowCount,
      LIT_testedCount: pm.LIT.testedCount,
      ENG_belowRate: pm.ENG.belowRate,
      ENG_belowCount: pm.ENG.belowCount,
      ENG_testedCount: pm.ENG.testedCount,
      distinctBelowCount: distinct.belowAnyCount,
      distinctBelowRate: distinct.belowAnyRate,
    }
  })

  const toComparisonItem = (row: HierarchyNodeRow, subLabel?: string): ComparisonChartItem => ({
    key: row.nodeKey,
    label: row.campusCode && row.nodeType === "CAMPUS" ? row.campusCode : row.label,
    subLabel: subLabel || row.label,
    MATH_progressRate: row.waveProgress.MATH.progressRate,
    MATH_improved: row.waveProgress.MATH.improvedCount,
    MATH_cohort: row.waveProgress.MATH.cohortCount,
    LIT_progressRate: row.waveProgress.LIT.progressRate,
    LIT_improved: row.waveProgress.LIT.improvedCount,
    LIT_cohort: row.waveProgress.LIT.cohortCount,
    ENG_progressRate: row.waveProgress.ENG.progressRate,
    ENG_improved: row.waveProgress.ENG.improvedCount,
    ENG_cohort: row.waveProgress.ENG.cohortCount,
    MATH_belowRate: row.periodMetrics.MATH.belowRate,
    LIT_belowRate: row.periodMetrics.LIT.belowRate,
    ENG_belowRate: row.periodMetrics.ENG.belowRate,
  })

  const campusComparison = campusRows.map((c) => toComparisonItem(c, c.campusName))
  const gradeComparison = gradeRows.map((g) => toComparisonItem(g, g.label))

  return {
    systemNode,
    campusRows,
    gradeRows,
    classRows,
    periodTrend,
    campusComparison,
    gradeComparison,
  }
}

export function buildStudentDrilldownList(params: {
  records: StudentCoreRecordInput[]
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
  subjectKey?: CoreSubjectKey | "ALL"
  mode: "BELOW_PERIOD" | "WAVE_COHORT" | "WAVE_IMPROVED" | "WAVE_STILL_BELOW"
  campusId?: string
  gradeNumber?: number
  classId?: string
}): StudentDrilldownItem[] {
  const { records, selectedPeriod, selectedWave, subjectKey = "ALL", mode, campusId, gradeNumber, classId } =
    params
  const { baselinePeriod, targetPeriod } = KPI_WAVE_MAP[selectedWave]
  const subjectsToCheck: CoreSubjectKey[] =
    subjectKey === "ALL" ? ["MATH", "LIT", "ENG"] : [subjectKey]

  const items: StudentDrilldownItem[] = []

  for (const r of records) {
    if (campusId && campusId !== "ALL" && r.campusId !== campusId) continue
    if (gradeNumber !== undefined && r.gradeNumber !== gradeNumber) continue
    if (classId && classId !== "ALL" && r.classId !== classId) continue

    const threshold = getStandardThreshold(r.level)

    for (const sKey of subjectsToCheck) {
      const sScores = r.scores[sKey]
      const selectedPeriodScore = sScores[selectedPeriod]
      const isBelowSelected = isScoreBelowStandard(selectedPeriodScore, r.level)

      const baseScore = sScores[baselinePeriod]
      const targetScore = sScores[targetPeriod]
      const isBaseBelow = isScoreBelowStandard(baseScore, r.level)

      let waveStatus: StudentDrilldownItem["waveStatus"] = "NOT_IN_COHORT"
      if (isBaseBelow) {
        if (targetScore === null || targetScore === undefined || Number.isNaN(Number(targetScore))) {
          waveStatus = "MISSING_TARGET"
        } else if (isScoreMeetingStandard(targetScore, r.level)) {
          waveStatus = "IMPROVED"
        } else {
          waveStatus = "STILL_BELOW"
        }
      }

      if (mode === "BELOW_PERIOD" && !isBelowSelected) continue
      if (mode === "WAVE_COHORT" && !isBaseBelow) continue
      if (mode === "WAVE_IMPROVED" && waveStatus !== "IMPROVED") continue
      if (mode === "WAVE_STILL_BELOW" && waveStatus !== "STILL_BELOW") continue

      const delta =
        baseScore !== null &&
        baseScore !== undefined &&
        targetScore !== null &&
        targetScore !== undefined
          ? round2(targetScore - baseScore)
          : null

      items.push({
        studentId: r.studentId,
        studentCode: r.studentCode,
        studentName: r.studentName,
        classId: r.classId,
        className: r.className,
        grade: r.grade,
        level: r.level,
        threshold,
        campusId: r.campusId,
        campusCode: r.campusCode,
        campusName: r.campusName,
        subjectKey: sKey,
        subjectLabel: getSubjectDisplayLabel(sKey, r.level),
        subjectTeacherName: r.subjectTeachers[sKey] || "Chưa phân công",
        scores: sScores,
        selectedPeriodScore,
        isBelowInSelectedPeriod: isBelowSelected,
        baselineScore: baseScore,
        targetScore,
        delta,
        waveStatus,
      })
    }
  }

  return items.sort((a, b) => {
    const cmpCampus = a.campusCode.localeCompare(b.campusCode, "vi")
    if (cmpCampus !== 0) return cmpCampus
    const cmpClass = a.className.localeCompare(b.className, "vi", { numeric: true })
    if (cmpClass !== 0) return cmpClass
    const cmpName = a.studentName.localeCompare(b.studentName, "vi")
    if (cmpName !== 0) return cmpName
    return a.subjectKey.localeCompare(b.subjectKey)
  })
}
