export type CoreValueCode =
  | "CHINH_TRUC"
  | "TRACH_NHIEM"
  | "TU_CHU"
  | "DOI_MOI"
  | "THAU_CAM"

export type CheckpointType = "SEMESTER" | "END_OF_LEVEL"

export type EducationLevelCode = "TIEU_HOC" | "THCS" | "THPT"

export type PortraitLevelCode =
  | "DANG_HINH_THANH"
  | "DAT_CHUAN"
  | "NOI_BAT"

export type EvidenceSourceType =
  | "MANUAL"
  | "ACTIVITY"
  | "REFLECTION"
  | "ACHIEVEMENT"
  | "GOAL"
  | "SKYLINE_JOURNEY"

export interface CoreValueDefinition {
  code: CoreValueCode
  label: string
  shortDescription: string
  accentHex: string
  borderClass: string
  badgeBgClass: string
  badgeTextClass: string
}

export const FIVE_CORE_VALUES: CoreValueDefinition[] = [
  {
    code: "CHINH_TRUC",
    label: "Chính trực",
    shortDescription: "Trung thực trong học tập, thi cử, lời nói và hành động; dũng cảm nhận trách nhiệm.",
    accentHex: "#1E3A5F",
    borderClass: "border-t-[#1E3A5F]",
    badgeBgClass: "bg-slate-100",
    badgeTextClass: "text-[#1E3A5F]",
  },
  {
    code: "TRACH_NHIEM",
    label: "Trách nhiệm",
    shortDescription: "Hoàn thành cam kết học tập, giữ kỷ luật tập thể, có ý thức với gia đình và cộng đồng.",
    accentHex: "#2B6CB0",
    borderClass: "border-t-[#2B6CB0]",
    badgeBgClass: "bg-sky-50",
    badgeTextClass: "text-[#2B6CB0]",
  },
  {
    code: "TU_CHU",
    label: "Tự chủ",
    shortDescription: "Chủ động lập kế hoạch học tập, quản lý thời gian, tự học và tự điều chỉnh cảm xúc.",
    accentHex: "#003B3A",
    borderClass: "border-t-[#003B3A]",
    badgeBgClass: "bg-[#F0FDFA]",
    badgeTextClass: "text-[#003B3A]",
  },
  {
    code: "DOI_MOI",
    label: "Đổi mới",
    shortDescription: "Tư duy sáng tạo, đặt câu hỏi phản biện, cải tiến cách học và ứng dụng công nghệ hiệu quả.",
    accentHex: "#4D7C0F",
    borderClass: "border-t-[#4D7C0F]",
    badgeBgClass: "bg-lime-50",
    badgeTextClass: "text-[#4D7C0F]",
  },
  {
    code: "THAU_CAM",
    label: "Thấu cảm",
    shortDescription: "Biết lắng nghe, tôn trọng sự khác biệt, chia sẻ và hợp tác tích cực với bạn bè, thầy cô.",
    accentHex: "#0F766E",
    borderClass: "border-t-[#0F766E]",
    badgeBgClass: "bg-teal-50",
    badgeTextClass: "text-[#0F766E]",
  },
]

export const CORE_VALUE_MAP: Record<CoreValueCode, CoreValueDefinition> =
  FIVE_CORE_VALUES.reduce((acc, item) => {
    acc[item.code] = item
    return acc
  }, {} as Record<CoreValueCode, CoreValueDefinition>)

export const VALID_VALUE_CODES = new Set<string>(FIVE_CORE_VALUES.map((v) => v.code))

/** Ngưỡng minh chứng tối thiểu để đủ điều kiện nhận xét học kỳ hoặc xếp mức cuối cấp */
export const MIN_EVIDENCE_PER_SEMESTER = 2
export const MIN_EVIDENCE_END_OF_LEVEL = 4

export const PORTRAIT_LEVEL_OPTIONS: Array<{
  code: PortraitLevelCode
  label: string
  description: string
  badgeClass: string
}> = [
  {
    code: "DANG_HINH_THANH",
    label: "Đang hình thành",
    description: "Có biểu hiện bước đầu, cần tiếp tục rèn luyện và đồng hành ở cấp học tiếp theo.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    code: "DAT_CHUAN",
    label: "Đạt chuẩn chân dung",
    description: "Thể hiện ổn định, có minh chứng thuyết phục đáp ứng chuẩn Chân dung học sinh Sky-Line cuối cấp.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    code: "NOI_BAT",
    label: "Nổi bật",
    description: "Thể hiện xuất sắc, có sức lan tỏa tích cực trong tập thể và cộng đồng học tập.",
    badgeClass: "bg-[#F0FDFA] text-[#003B3A] border-[#00A19A]/40",
  },
]

export const EVIDENCE_SOURCE_LABELS: Record<EvidenceSourceType, string> = {
  MANUAL: "GVCN / GVBM ghi nhận",
  ACTIVITY: "Hoạt động trải nghiệm",
  REFLECTION: "Tự phản chiếu phẩm chất",
  ACHIEVEMENT: "Thành tích & Khen thưởng",
  GOAL: "Cố vấn học tập & Mục tiêu",
  SKYLINE_JOURNEY: "Hành trình Sky-Line",
}

export interface PortraitTimepointOption {
  key: string
  checkpointType: CheckpointType
  label: string
  shortLabel: string
  academicYearId: string | null
  academicYearName: string | null
  grade: string
  semester: "HK1" | "HK2" | null
  educationLevel: EducationLevelCode
  minEvidenceRequired: number
  allowsLevelRating: boolean
  modeHint: string
}

export interface PortraitEvidenceRecord {
  id: string
  studentId: string
  studentCode: string
  academicYearId: string
  academicYearName: string | null
  grade: string
  semester: string
  valueCodes: CoreValueCode[]
  title: string
  description: string | null
  evidenceDate: string | null
  evidenceUrl: string | null
  sourceType: EvidenceSourceType
  sourceId: string | null
  status: string
  createdByName: string | null
  verifiedByName: string | null
  createdAt: string
}

export interface PortraitEvaluationRecord {
  id: string
  checkpointKey: string
  checkpointType: CheckpointType
  valueCode: CoreValueCode
  comment: string
  portraitLevel: PortraitLevelCode | null
  evidenceCountAtEval: number
  status: string
  evaluatedByName: string | null
  approvedByName: string | null
  updatedAt: string
}

export interface ValueSummaryItem {
  value: CoreValueDefinition
  evidenceCount: number
  minRequired: number
  isReady: boolean
  readinessLabel: string
  evaluation: PortraitEvaluationRecord | null
}

/** Chuẩn hóa khối lớp về số chuỗi "1".."12" */
export function extractNumericGrade(rawGrade: string | number | null | undefined, className?: string): string {
  const candidates = [String(rawGrade ?? ""), String(className ?? "")]
  for (const raw of candidates) {
    const cleaned = raw.trim().replace(/^khối\s+/i, "").replace(/^lớp\s+/i, "")
    const m = cleaned.match(/^(1[0-2]|[1-9])(?:\b|[._/A-Za-z])?/)
    if (m) return m[1]
  }
  return "6"
}

export function getEducationLevelFromGrade(grade: string): {
  code: EducationLevelCode
  label: string
  endGrade: string
  grades: string[]
} {
  const n = Number(extractNumericGrade(grade))
  if (n >= 1 && n <= 5) {
    return {
      code: "TIEU_HOC",
      label: "Tiểu học",
      endGrade: "5",
      grades: ["1", "2", "3", "4", "5"],
    }
  }
  if (n >= 10 && n <= 12) {
    return {
      code: "THPT",
      label: "THPT",
      endGrade: "12",
      grades: ["10", "11", "12"],
    }
  }
  return {
    code: "THCS",
    label: "THCS",
    endGrade: "9",
    grades: ["6", "7", "8", "9"],
  }
}

export function buildTimepointOptions(params: {
  grade: string
  academicYearId: string
  academicYearName?: string | null
}): PortraitTimepointOption[] {
  const numericGrade = extractNumericGrade(params.grade)
  const levelInfo = getEducationLevelFromGrade(numericGrade)
  const yearLabel = params.academicYearName ? ` (${params.academicYearName})` : ""

  return [
    {
      key: `SEMESTER:${params.academicYearId}:${numericGrade}:HK1`,
      checkpointType: "SEMESTER",
      label: `Học kỳ I lớp ${numericGrade}: nhận xét, không xếp mức${yearLabel}`,
      shortLabel: `HK I lớp ${numericGrade}`,
      academicYearId: params.academicYearId,
      academicYearName: params.academicYearName || null,
      grade: numericGrade,
      semester: "HK1",
      educationLevel: levelInfo.code,
      minEvidenceRequired: MIN_EVIDENCE_PER_SEMESTER,
      allowsLevelRating: false,
      modeHint: "Mốc học kỳ: chỉ nhận xét định tính theo 5 giá trị, không xếp mức.",
    },
    {
      key: `SEMESTER:${params.academicYearId}:${numericGrade}:HK2`,
      checkpointType: "SEMESTER",
      label: `Học kỳ II lớp ${numericGrade}: nhận xét, không xếp mức${yearLabel}`,
      shortLabel: `HK II lớp ${numericGrade}`,
      academicYearId: params.academicYearId,
      academicYearName: params.academicYearName || null,
      grade: numericGrade,
      semester: "HK2",
      educationLevel: levelInfo.code,
      minEvidenceRequired: MIN_EVIDENCE_PER_SEMESTER,
      allowsLevelRating: false,
      modeHint: "Mốc học kỳ: chỉ nhận xét định tính theo 5 giá trị, không xếp mức.",
    },
    {
      key: `END_OF_LEVEL:${levelInfo.code}:${levelInfo.endGrade}`,
      checkpointType: "END_OF_LEVEL",
      label: `Mốc cuối lớp ${levelInfo.endGrade} (${levelInfo.label}): xếp mức chân dung`,
      shortLabel: `Cuối lớp ${levelInfo.endGrade}`,
      academicYearId: null,
      academicYearName: null,
      grade: levelInfo.endGrade,
      semester: null,
      educationLevel: levelInfo.code,
      minEvidenceRequired: MIN_EVIDENCE_END_OF_LEVEL,
      allowsLevelRating: true,
      modeHint: `Mốc cuối cấp ${levelInfo.label}: tổng hợp toàn bộ minh chứng từ lớp ${levelInfo.grades[0]} đến lớp ${levelInfo.endGrade} để xếp mức so với Chân dung.`,
    },
  ]
}

export function parseValueCodesJson(raw: string | null | undefined): CoreValueCode[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((c): c is CoreValueCode => typeof c === "string" && VALID_VALUE_CODES.has(c))
  } catch {
    return []
  }
}

export function summarizeFiveValues(
  evidences: PortraitEvidenceRecord[],
  evaluations: PortraitEvaluationRecord[],
  timepoint: PortraitTimepointOption
): ValueSummaryItem[] {
  const evalMap = new Map<CoreValueCode, PortraitEvaluationRecord>()
  for (const ev of evaluations) {
    evalMap.set(ev.valueCode, ev)
  }

  return FIVE_CORE_VALUES.map((val) => {
    const count = evidences.filter((e) => e.valueCodes.includes(val.code)).length
    const isReady = count >= timepoint.minEvidenceRequired
    const readinessLabel = isReady
      ? timepoint.allowsLevelRating
        ? "Đủ để xếp mức"
        : "Đủ để nhận xét"
      : "Cần thêm minh chứng"

    const rawEval = evalMap.get(val.code) || null
    // Đảm bảo quy tắc nghiệp vụ: mốc học kỳ không bao giờ trả về portraitLevel
    const normalizedEval = rawEval
      ? {
          ...rawEval,
          portraitLevel: timepoint.allowsLevelRating ? rawEval.portraitLevel : null,
        }
      : null

    return {
      value: val,
      evidenceCount: count,
      minRequired: timepoint.minEvidenceRequired,
      isReady,
      readinessLabel,
      evaluation: normalizedEval,
    }
  })
}

export function sanitizeEvaluationInput(params: {
  checkpointType: CheckpointType
  valueCode: string
  comment: string
  portraitLevel?: string | null
}): {
  ok: true
  valueCode: CoreValueCode
  comment: string
  portraitLevel: PortraitLevelCode | null
} | {
  ok: false
  error: string
} {
  if (!VALID_VALUE_CODES.has(params.valueCode)) {
    return { ok: false, error: "Mã giá trị cốt lõi không hợp lệ." }
  }
  const trimmedComment = (params.comment || "").trim()

  if (params.checkpointType === "SEMESTER") {
    // Mốc học kỳ: chỉ nhận xét, tuyệt đối không lưu xếp mức
    return {
      ok: true,
      valueCode: params.valueCode as CoreValueCode,
      comment: trimmedComment,
      portraitLevel: null,
    }
  }

  const validLevels = new Set<string>(PORTRAIT_LEVEL_OPTIONS.map((o) => o.code))
  const lvl = params.portraitLevel ? String(params.portraitLevel).trim() : null
  if (lvl && !validLevels.has(lvl)) {
    return { ok: false, error: "Mức xếp loại chân dung cuối cấp không hợp lệ." }
  }

  return {
    ok: true,
    valueCode: params.valueCode as CoreValueCode,
    comment: trimmedComment,
    portraitLevel: (lvl as PortraitLevelCode | null) || null,
  }
}
