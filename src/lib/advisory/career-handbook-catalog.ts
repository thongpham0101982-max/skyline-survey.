import { RIASEC_PROFILES, type RiasecCode } from "@/lib/advisory/holland-skl-psych"
import ilo199Raw from "@/lib/advisory/ilo-199-careers.json"

export const HOLLAND_COUNSELING_NOTE =
  "Kết quả phản ánh nhóm sở thích nghề nghiệp của học sinh tại thời điểm khảo sát."

export interface CareerOccupationItem {
  id: string
  indexNumber?: number
  name: string
  englishName?: string
  hollandCode: string
  iscoCode?: string
  groupCode: string
  groupName: string
  riasecPrimary: RiasecCode
  essentialCompetencies?: string[]
  additionalCompetencies?: string[]
  minEducation?: string
  description: string
  mainTasks?: string[]
  trainingPath?: string[]
  specializations?: string[]
  workplaces?: string[]
  vietnamUniversities?: string[]
  pdfSourcePage?: number | null
  pdfUrl?: string | null
}

export interface CareerIndustryGroup {
  code: string
  name: string
  englishName?: string
  occupations: CareerOccupationItem[]
}

export interface RiasecHandbookGroup {
  code: RiasecCode
  shortCodeVi: string
  nameVi: string
  sectorName: string
  wheelColor: string
  wheelOuterColor: string
  description: string
  recommendedSubjects: string[]
  subjectCombinations: string[]
  industryGroups: CareerIndustryGroup[]
}

export interface RiasecDimensionRankItem {
  code: RiasecCode
  nameVi: string
  shortCodeVi: string
  score: number
  maxScore: number
  percentage: number
  rank: number
  isTied: boolean
  tiedCodes: RiasecCode[]
  isHighlighted: boolean
}

export interface ComputedHollandAnalysis {
  ranked: RiasecDimensionRankItem[]
  topGroups: RiasecDimensionRankItem[]
  displayCode: string | null
  hasSavedCode: boolean
  hasTieInTop3: boolean
  tieSummaryText: string | null
  statusLabel: "COMPLETE" | "NO_CODE_FALLBACK" | "NO_RESULT"
}

export const RIASEC_WHEEL_ORDER: RiasecCode[] = ["R", "I", "A", "S", "E", "C"]

const DIMENSION_LABELS_VI: Record<
  RiasecCode,
  {
    nameVi: string
    shortCodeVi: string
    sectorName: string
    wheelColor: string
    wheelOuterColor: string
    description: string
  }
> = {
  R: {
    nameVi: "Kỹ thuật",
    shortCodeVi: "KT (R)",
    sectorName: "(Thuộc) Kỹ thuật",
    wheelColor: "#CBD5E1",
    wheelOuterColor: "#64748B",
    description:
      "Tập trung vào vận hành phương tiện, kỹ thuật cơ khí – điện – xây dựng, nông-lâm-ngư nghiệp, an ninh và chế tạo ứng dụng thực tiễn."
  },
  I: {
    nameVi: "Nghiên cứu",
    shortCodeVi: "NC (I)",
    sectorName: "Khoa học & Công nghệ",
    wheelColor: "#7DD3FC",
    wheelOuterColor: "#0284C7",
    description:
      "Tập trung vào khoa học tự nhiên – xã hội, công nghệ thông tin, y dược, kỹ thuật công nghệ và nghiên cứu phân tích chuyên sâu."
  },
  A: {
    nameVi: "Nghệ thuật",
    shortCodeVi: "NT (A)",
    sectorName: "Nghệ thuật",
    wheelColor: "#FCD34D",
    wheelOuterColor: "#F59E0B",
    description:
      "Tập trung vào kiến trúc, thiết kế mỹ thuật, báo chí, xuất bản, ngôn ngữ, âm nhạc và các hoạt động sáng tạo giàu cảm xúc."
  },
  S: {
    nameVi: "Xã hội",
    shortCodeVi: "XH (S)",
    sectorName: "Dịch vụ Xã hội",
    wheelColor: "#6EE7B7",
    wheelOuterColor: "#10B981",
    description:
      "Tập trung vào giáo dục – đào tạo, y tế – chăm sóc sức khỏe, tâm lý, pháp lý, công tác xã hội và các dịch vụ hỗ trợ cộng đồng."
  },
  E: {
    nameVi: "Quản lý",
    shortCodeVi: "QL (E)",
    sectorName: "Quản trị & Bán hàng",
    wheelColor: "#FCA5A5",
    wheelOuterColor: "#EF4444",
    description:
      "Tập trung vào quản trị kinh doanh, điều hành, tiếp thị – quan hệ công chúng, thương mại, du lịch – khách sạn và lãnh đạo tổ chức."
  },
  C: {
    nameVi: "Nghiệp vụ",
    shortCodeVi: "NV (C)",
    sectorName: "Vận hành kinh doanh",
    wheelColor: "#C4B5FD",
    wheelOuterColor: "#8B5CF6",
    description:
      "Tập trung vào kế toán – kiểm toán, tài chính – ngân hàng, thống kê, hành chính – lưu trữ và vận hành quy trình chuẩn hóa."
  }
}

export function computeRiasecRankingAndTies(
  scores?: Partial<Record<RiasecCode, number>> | null,
  savedHollandCode?: string | null,
  maxScore = 18
): ComputedHollandAnalysis {
  const safeScores: Record<RiasecCode, number> = {
    R: Number(scores?.R ?? 0),
    I: Number(scores?.I ?? 0),
    A: Number(scores?.A ?? 0),
    S: Number(scores?.S ?? 0),
    E: Number(scores?.E ?? 0),
    C: Number(scores?.C ?? 0)
  }

  const totalSum = Object.values(safeScores).reduce((a, b) => a + b, 0)
  const cleanSavedCode = (savedHollandCode || "").trim()

  if (!scores && !cleanSavedCode) {
    return {
      ranked: [],
      topGroups: [],
      displayCode: null,
      hasSavedCode: false,
      hasTieInTop3: false,
      tieSummaryText: null,
      statusLabel: "NO_RESULT"
    }
  }

  const sortedCodes = [...RIASEC_WHEEL_ORDER].sort((a, b) => {
    const diff = safeScores[b] - safeScores[a]
    if (diff !== 0) return diff
    return RIASEC_WHEEL_ORDER.indexOf(a) - RIASEC_WHEEL_ORDER.indexOf(b)
  })

  const rankMap = new Map<RiasecCode, number>()
  sortedCodes.forEach((code, idx) => {
    if (idx === 0) {
      rankMap.set(code, 1)
    } else {
      const prevCode = sortedCodes[idx - 1]
      rankMap.set(code, safeScores[code] === safeScores[prevCode] ? rankMap.get(prevCode)! : idx + 1)
    }
  })

  const ranked: RiasecDimensionRankItem[] = sortedCodes.map(code => {
    const sc = safeScores[code]
    const tiedCodes = sortedCodes.filter(c => safeScores[c] === sc)
    const rank = rankMap.get(code) || 1
    return {
      code,
      nameVi: DIMENSION_LABELS_VI[code].nameVi,
      shortCodeVi: DIMENSION_LABELS_VI[code].shortCodeVi,
      score: sc,
      maxScore,
      percentage: maxScore > 0 ? Math.round((sc / maxScore) * 100) : 0,
      rank,
      isTied: tiedCodes.length > 1,
      tiedCodes,
      isHighlighted: totalSum > 0 && rank <= 3
    }
  })

  const topGroups = ranked.filter(r => r.isHighlighted)

  const tieGroupsInTop = new Map<number, RiasecDimensionRankItem[]>()
  for (const item of topGroups) {
    if (item.isTied && item.score > 0) {
      const list = tieGroupsInTop.get(item.rank) || []
      list.push(item)
      tieGroupsInTop.set(item.rank, list)
    }
  }

  let tieSummaryText: string | null = null
  if (tieGroupsInTop.size > 0) {
    const parts: string[] = []
    tieGroupsInTop.forEach((items, rank) => {
      const codesStr = items.map(i => i.code).join(", ")
      parts.push(`Đồng hạng #${rank}: ${codesStr} (${items[0].score}/${maxScore} — ${items[0].percentage}%)`)
    })
    tieSummaryText = parts.join(" · ")
  }

  const derivedCode = totalSum > 0 ? sortedCodes.slice(0, 3).join("") : null

  return {
    ranked,
    topGroups,
    displayCode: cleanSavedCode || derivedCode,
    hasSavedCode: Boolean(cleanSavedCode),
    hasTieInTop3: tieGroupsInTop.size > 0,
    tieSummaryText,
    statusLabel: cleanSavedCode
      ? "COMPLETE"
      : derivedCode
      ? "NO_CODE_FALLBACK"
      : "NO_RESULT"
  }
}

interface RawIloCareer {
  id: string
  indexNumber: number
  name: string
  englishName?: string
  iscoCode?: string
  iloGroupName: string
  riasecPrimary: RiasecCode
  hollandCode: string
  industryGroupId: string
  industryGroupName: string
  essentialCompetencies?: string
  additionalCompetencies?: string
  minEducation?: string
  description: string
  mainTasks?: string[]
  trainingPath?: string[]
  specializations?: string[]
  workplaces?: string[]
  vietnamUniversities?: string[]
  pdfSourcePage: number
  pdfUrl: string
}

function formatHollandSpaced(code: string): string {
  const letters = code.replace(/[^RIASEC]/gi, "").toUpperCase().split("").slice(0, 3)
  return letters.length > 0 ? letters.join(" • ") : code
}

const rawList = ilo199Raw as RawIloCareer[]

/**
 * Toàn bộ 199 nghề chuẩn từ "Sách tra cứu nghề" (ILO & Bộ GD&ĐT, 2020) kèm số trang PDF gốc.
 */
export const ALL_ILO_199_OCCUPATIONS: CareerOccupationItem[] = rawList.map(item => ({
  id: item.id,
  indexNumber: item.indexNumber,
  name: item.name,
  englishName: item.englishName || undefined,
  hollandCode: formatHollandSpaced(item.hollandCode),
  iscoCode: item.iscoCode || undefined,
  groupCode: item.industryGroupId,
  groupName: item.iloGroupName,
  riasecPrimary: item.riasecPrimary,
  essentialCompetencies: item.essentialCompetencies ? [item.essentialCompetencies] : [],
  additionalCompetencies: item.additionalCompetencies ? [item.additionalCompetencies] : [],
  minEducation: item.minEducation || undefined,
  description: item.description,
  mainTasks: item.mainTasks || [],
  trainingPath: item.trainingPath || [],
  specializations: item.specializations || [],
  workplaces: item.workplaces || [],
  vietnamUniversities: item.vietnamUniversities || [],
  pdfSourcePage: item.pdfSourcePage,
  pdfUrl: item.pdfUrl || "/docs/sach-tra-cuu-nghe-ilo.pdf"
}))

function buildHandbookGroups(): Record<RiasecCode, RiasecHandbookGroup> {
  const result = {} as Record<RiasecCode, RiasecHandbookGroup>

  for (const code of RIASEC_WHEEL_ORDER) {
    const meta = DIMENSION_LABELS_VI[code]
    const groupMap = new Map<string, CareerIndustryGroup>()

    for (const raw of rawList) {
      if (raw.riasecPrimary !== code) continue
      const occ = ALL_ILO_199_OCCUPATIONS.find(o => o.id === raw.id)!
      let ind = groupMap.get(raw.industryGroupId)
      if (!ind) {
        ind = {
          code: raw.industryGroupId,
          name: raw.industryGroupName,
          occupations: []
        }
        groupMap.set(raw.industryGroupId, ind)
      }
      ind.occupations.push(occ)
    }

    const industryGroups = Array.from(groupMap.values()).sort(
      (a, b) => b.occupations.length - a.occupations.length
    )

    result[code] = {
      code,
      shortCodeVi: meta.shortCodeVi,
      nameVi: meta.nameVi,
      sectorName: meta.sectorName,
      wheelColor: meta.wheelColor,
      wheelOuterColor: meta.wheelOuterColor,
      description: meta.description,
      recommendedSubjects: RIASEC_PROFILES[code].recommendedSubjects,
      subjectCombinations: RIASEC_PROFILES[code].skylineSubjectCombinations,
      industryGroups
    }
  }

  return result
}

export const RIASEC_HANDBOOK_GROUPS: Record<RiasecCode, RiasecHandbookGroup> = buildHandbookGroups()
