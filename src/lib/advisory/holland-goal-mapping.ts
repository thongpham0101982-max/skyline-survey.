import type { RiasecCode } from "@/lib/advisory/holland-skl-psych"
import {
  RIASEC_HANDBOOK_GROUPS,
  computeRiasecRankingAndTies
} from "@/lib/advisory/career-handbook-catalog"
import type { CareerIntensiveGuidanceSummary } from "@/lib/advisory/career-intensive-sync"

export interface GoalMappingSignal {
  type: "LINKED" | "CATEGORY" | "RIASEC" | "COMBO" | "SUBJECT" | "COUNSELING"
  label: string
}

export interface MappedStudentGoal {
  id: string
  category: string
  categoryLabel: string
  semester: string
  targetText: string
  smartSummary: string | null
  teacherSupportRequest: string | null
  achievementLevel: string
  status: string
  teacherComment: string | null
  signedByTeacher: boolean
  createdAt: string
  actionsCount: number
  completedActionsCount: number
  isLinked: boolean
  isCareerRelated: boolean
  alignmentScore: number
  alignmentLevel: "HIGH" | "MEDIUM" | "UNMAPPED"
  matchedSignals: GoalMappingSignal[]
  rationale: string
}

export interface PeriodicEvaluationBasis {
  readinessLevel: "FULL" | "PARTIAL" | "MISSING"
  hasHolland: boolean
  hasCareerCounseling: boolean
  hasMappedGoals: boolean
  hollandCode: string | null
  topRiasecCodes: RiasecCode[]
  hollandSummary: string | null
  counselingSummary: string | null
  latestSessionPeriod: string | null
  latestSessionLevel: string | null
  latestSessionDiscussion: string | null
  latestSessionHomework: string | null
  recommendedCombos: string[]
  recommendedSubjects: string[]
  totalGoalCount: number
  mappedGoalCount: number
  linkedGoalCount: number
  suggestedAdvisorRemark: string
}

const CATEGORY_LABELS: Record<string, string> = {
  HOC_TAP: "Học tập",
  DINH_HUONG: "Định hướng nghề nghiệp",
  HUONG_NGHIEP: "Hướng nghiệp",
  PHAT_TRIEN: "Phát triển bản thân",
  KY_NANG_SO_THICH: "Kỹ năng & Sở thích",
  KY_NANG: "Kỹ năng sống",
  PHAM_CHAT: "Phẩm chất & Thái độ",
  THOI_QUEN_SUC_KHOE: "Thói quen & Sức khỏe",
  REN_LUYEN: "Rèn luyện & Phẩm chất",
  SUC_KHOE: "Sức khỏe & Thể chất",
  NGOAI_KHOA: "Ngoại khóa & Cộng đồng"
}

const CAREER_KEYWORDS = [
  "ngành",
  "nghề",
  "đại học",
  "tuyển sinh",
  "hướng nghiệp",
  "holland",
  "riasec",
  "tổ hợp",
  "khối",
  "kinh doanh",
  "quản trị",
  "marketing",
  "tài chính",
  "ngân hàng",
  "kỹ thuật",
  "công nghệ",
  "lập trình",
  "y khoa",
  "dược",
  "giáo dục",
  "sư phạm",
  "tâm lý",
  "luật",
  "nghệ thuật",
  "thiết kế",
  "kiến trúc",
  "truyền thông",
  "du lịch",
  "ielts",
  "sat",
  "đgnl",
  "học bổng",
  "du học",
  "chuyên ngành"
]

const SUBJECT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "Toán", regex: /\btoan\b/i },
  { label: "Ngữ văn", regex: /\b(ngu van|van)\b/i },
  { label: "Tiếng Anh", regex: /\b(tieng anh|anh van|ielts|english)\b/i },
  { label: "Vật lí", regex: /\b(vat li|vat ly|ly)\b/i },
  { label: "Hóa học", regex: /\b(hoa hoc|hoa)\b/i },
  { label: "Sinh học", regex: /\b(sinh hoc|sinh)\b/i },
  { label: "Lịch sử", regex: /\b(lich su|su)\b/i },
  { label: "Địa lí", regex: /\b(dia li|dia ly|dia)\b/i },
  { label: "Tin học", regex: /\b(tin hoc|lap trinh|cntt)\b/i },
  { label: "GDKT&PL", regex: /\b(gdkt|kinh te|phap luat|gdcd)\b/i }
]

const DOMAIN_TOPICS: Array<{ label: string; regex: RegExp }> = [
  { label: "Kinh doanh & Quản trị", regex: /(kinh doanh|quan tri|marketing|tai chinh|ngan hang|thuong mai|khoi nghiep)/i },
  { label: "Kỹ thuật & Công nghệ", regex: /(ky thuat|cong nghe|co khi|dien tu|lap trinh|phan mem|ai|tri tue nhan tao)/i },
  { label: "Y tế & Khoa học sức khỏe", regex: /(y khoa|bac si|duoc|dieu duong|suc khoe|y te)/i },
  { label: "Giáo dục & Tâm lý", regex: /(giao duc|su pham|tam ly|xa hoi|cong dong|tu van)/i },
  { label: "Nghệ thuật & Sáng tạo", regex: /(nghe thuat|thiet ke|do hoa|kien truc|am nhac|truyen thong|bao chi)/i },
  { label: "Tuyển sinh Đại học", regex: /(dai hoc|tuyen sinh|xet tuyen|dgnl|ielts|sat|du hoc|hoc bong)/i }
]

function normalizeVi(input: string): string {
  return (input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
}

function extractComboCodes(combos: string[]): string[] {
  const out = new Set<string>()
  for (const c of combos) {
    const m = c.match(/\b([ABCD]\d{2})\b/i)
    if (m) out.add(m[1].toUpperCase())
  }
  return Array.from(out)
}

export function mapGoalsWithHollandAndCareer(params: {
  goals: any[]
  holland: {
    hollandCode?: string | null
    scores?: Partial<Record<RiasecCode, number>> | null
    linkedGoalIds?: string[] | null
    recommendedCareerClusters?: string[] | null
  } | null
  careerGuidance: CareerIntensiveGuidanceSummary | null
}): {
  mappedGoals: MappedStudentGoal[]
  periodicEvaluationBasis: PeriodicEvaluationBasis
} {
  const { goals = [], holland, careerGuidance } = params
  const linkedSet = new Set<string>(Array.isArray(holland?.linkedGoalIds) ? holland!.linkedGoalIds! : [])

  const hasHolland = Boolean(
    holland &&
      (holland.hollandCode ||
        (holland.scores && Object.values(holland.scores).some(v => Number(v || 0) > 0)))
  )

  const analysis = hasHolland
    ? computeRiasecRankingAndTies(holland?.scores, holland?.hollandCode, 18)
    : null

  const topGroups = analysis?.topGroups || []
  const topRiasecCodes: RiasecCode[] = topGroups.map(g => g.code)

  const recommendedCombosFull = new Set<string>()
  const recommendedSubjects = new Set<string>()
  for (const code of topRiasecCodes) {
    const handbook = RIASEC_HANDBOOK_GROUPS[code]
    if (!handbook) continue
    for (const c of handbook.subjectCombinations || []) recommendedCombosFull.add(c)
    for (const s of handbook.recommendedSubjects || []) recommendedSubjects.add(s)
  }

  const comboCodes = extractComboCodes(Array.from(recommendedCombosFull))
  const recommendedSubjectList = Array.from(recommendedSubjects)

  // Extract counselor session text for cross-matching with student goals
  const sessions = careerGuidance?.sessions || []
  const hasCareerCounseling = Boolean(careerGuidance && sessions.length > 0)
  const counselorCorpusNorm = normalizeVi(
    sessions.map(s => `${s.discussion || ""} ${s.homework || ""}`).join(" ")
  )
  const counselorTopics = DOMAIN_TOPICS.filter(t => t.regex.test(counselorCorpusNorm))

  const mappedGoals: MappedStudentGoal[] = goals.map(g => {
    const isLinked = linkedSet.has(g.id)
    const cat = String(g.category || "HOC_TAP").toUpperCase()
    const categoryLabel = CATEGORY_LABELS[cat] || g.category || "Mục tiêu"
    const rawText = [
      g.targetText || "",
      g.smartSpecific || "",
      g.smartMeasurable || "",
      g.smartRelevant || "",
      g.teacherSupportRequest || "",
      g.studentCommitment || "",
      ...(Array.isArray(g.actions) ? g.actions.map((a: any) => a.actionText || "") : [])
    ].join(" ")
    const normText = normalizeVi(rawText)

    const matchedSignals: GoalMappingSignal[] = []
    let score = 0

    if (isLinked) {
      matchedSignals.push({ type: "LINKED", label: "Đã gắn kết Holland" })
      score += 55
    }

    const isOrientationCat =
      cat === "DINH_HUONG" || cat === "HUONG_NGHIEP" || cat === "PHAT_TRIEN"
    if (isOrientationCat) {
      matchedSignals.push({ type: "CATEGORY", label: categoryLabel })
      score += 30
    }

    // Match explicit RIASEC code or Holland keyword
    const hasHollandMention =
      normText.includes("holland") ||
      normText.includes("riasec") ||
      (analysis?.displayCode ? normText.includes(normalizeVi(analysis.displayCode)) : false)
    if (hasHollandMention && analysis?.displayCode) {
      matchedSignals.push({ type: "RIASEC", label: `Mã ${analysis.displayCode}` })
      score += 25
    }

    // Match subject combinations (D01, A00, B00, C00...)
    for (const code of comboCodes) {
      if (new RegExp(`\\b${code.toLowerCase()}\\b`, "i").test(normText)) {
        matchedSignals.push({ type: "COMBO", label: `Tổ hợp ${code}` })
        score += 25
      }
    }

    // Match subjects aligned with top RIASEC groups
    const matchedSubjects: string[] = []
    for (const subj of SUBJECT_PATTERNS) {
      if (subj.regex.test(normText)) {
        const isRecommended = recommendedSubjectList.some(rs =>
          normalizeVi(rs).includes(normalizeVi(subj.label))
        )
        if (isRecommended) {
          matchedSubjects.push(subj.label)
        }
      }
    }
    if (matchedSubjects.length > 0) {
      matchedSignals.push({
        type: "SUBJECT",
        label: `Môn phù hợp: ${matchedSubjects.slice(0, 3).join(", ")}`
      })
      score += Math.min(25, matchedSubjects.length * 12)
    }

    // Match career counseling topics discussed by counselor
    const matchedCounselingTopics = counselorTopics.filter(t => t.regex.test(normText))
    if (matchedCounselingTopics.length > 0) {
      matchedSignals.push({
        type: "COUNSELING",
        label: `Khớp tư vấn: ${matchedCounselingTopics[0].label}`
      })
      score += 25
    } else if (
      CAREER_KEYWORDS.some(kw => normText.includes(normalizeVi(kw))) &&
      !isOrientationCat
    ) {
      matchedSignals.push({ type: "CATEGORY", label: "Có yếu tố định hướng nghề nghiệp" })
      score += 18
    }

    const clampedScore = Math.min(100, score)
    const alignmentLevel: "HIGH" | "MEDIUM" | "UNMAPPED" =
      isLinked || clampedScore >= 45
        ? "HIGH"
        : clampedScore >= 18
        ? "MEDIUM"
        : "UNMAPPED"

    const isCareerRelated = alignmentLevel !== "UNMAPPED"

    let rationale = "Mục tiêu học tập/rèn luyện độc lập — chưa ghi nhận liên kết trực tiếp với Holland hoặc nhật ký hướng nghiệp."
    if (isLinked) {
      rationale =
        matchedCounselingTopics.length > 0
          ? `Đã gắn kết trực tiếp với mã Holland ${analysis?.displayCode || ""} và khớp chủ đề tư vấn (${matchedCounselingTopics[0].label}).`
          : `Đã được gắn kết làm mục tiêu theo dõi định kỳ từ hồ sơ Holland ${analysis?.displayCode || ""}.`
    } else if (alignmentLevel === "HIGH") {
      rationale = `Liên quan chặt chẽ đến định hướng Holland ${analysis?.displayCode || ""}${matchedSubjects.length ? ` (môn ${matchedSubjects.join(", ")})` : ""}${matchedCounselingTopics.length ? ` và buổi tư vấn chuyên sâu` : ""}. Nên gắn kết để theo dõi định kỳ.`
    } else if (alignmentLevel === "MEDIUM") {
      rationale = `Có điểm giao với nhóm môn/định hướng từ kết quả Holland${matchedSubjects.length ? ` (${matchedSubjects.join(", ")})` : ""}. Cố vấn có thể cân nhắc gắn kết.`
    }

    const actions = Array.isArray(g.actions) ? g.actions : []
    const completedActionsCount = actions.filter((a: any) => a.status === "COMPLETED").length
    const smartSummary =
      [g.smartSpecific, g.smartMeasurable, g.smartRelevant]
        .map(s => (typeof s === "string" ? s.trim() : ""))
        .filter(Boolean)
        .join(" • ") || null

    return {
      id: g.id,
      category: cat,
      categoryLabel,
      semester: g.semester || "CA_NAM",
      targetText: g.targetText || "",
      smartSummary,
      teacherSupportRequest: g.teacherSupportRequest || null,
      achievementLevel: g.achievementLevel || "DANG_TIEN_TRIEN",
      status: g.status || "IN_PROGRESS",
      teacherComment: g.teacherComment || null,
      signedByTeacher: Boolean(g.signedByTeacher),
      createdAt: g.createdAt ? new Date(g.createdAt).toISOString() : "",
      actionsCount: actions.length,
      completedActionsCount,
      isLinked,
      isCareerRelated,
      alignmentScore: clampedScore,
      alignmentLevel,
      matchedSignals,
      rationale
    }
  })

  // Sort: linked first, then higher alignmentScore, then newest
  mappedGoals.sort((a, b) => {
    if (a.isLinked !== b.isLinked) return a.isLinked ? -1 : 1
    if (b.alignmentScore !== a.alignmentScore) return b.alignmentScore - a.alignmentScore
    return b.createdAt.localeCompare(a.createdAt)
  })

  const linkedGoalCount = mappedGoals.filter(g => g.isLinked).length
  const mappedGoalCount = mappedGoals.filter(g => g.alignmentLevel !== "UNMAPPED").length
  const hasMappedGoals = mappedGoalCount > 0

  const latestSession = sessions[0] || null
  const hollandCode = analysis?.displayCode || holland?.hollandCode || null
  const hollandSummary = hasHolland
    ? `Mã Holland ${hollandCode || "RIASEC"}${
        analysis?.tieSummaryText ? ` (${analysis.tieSummaryText})` : ""
      }`
    : null

  const counselingSummary = hasCareerCounseling
    ? `${sessions.length} buổi tư vấn chuyên sâu • Trạng thái gần nhất: ${
        careerGuidance?.latestLevel || latestSession?.trackingLevel || "Đang theo dõi"
      }${latestSession?.periodName ? ` (${latestSession.periodName})` : ""}`
    : null

  const readinessLevel: "FULL" | "PARTIAL" | "MISSING" =
    hasHolland && hasCareerCounseling && hasMappedGoals
      ? "FULL"
      : hasHolland || hasCareerCounseling
      ? "PARTIAL"
      : "MISSING"

  // Synthesize suggested advisor remark for periodic evaluation
  const remarkParts: string[] = []
  if (hollandSummary) {
    remarkParts.push(
      `Về xu hướng nghề nghiệp: Học sinh có ${hollandSummary}${
        comboCodes.length > 0 ? `, phù hợp các tổ hợp môn ${comboCodes.slice(0, 4).join(", ")}` : ""
      }.`
    )
  }
  if (hasCareerCounseling && latestSession) {
    const shortDiscussion = (latestSession.discussion || "").split(/\n+/)[0]?.trim() || ""
    remarkParts.push(
      `Về tư vấn hướng nghiệp chuyên sâu (${sessions.length} buổi, gần nhất ${latestSession.periodName || "gần đây"} — mức "${
        latestSession.trackingLevel || careerGuidance?.latestLevel || "Đang theo dõi"
      }"): ${shortDiscussion ? shortDiscussion.slice(0, 220) + (shortDiscussion.length > 220 ? "..." : "") : "Đã ghi nhận tiến trình đồng hành."}`
    )
    if (latestSession.homework) {
      remarkParts.push(`Nhiệm vụ tiếp nối: ${latestSession.homework.slice(0, 160)}.`)
    }
  }
  if (mappedGoalCount > 0) {
    remarkParts.push(
      `Đối chiếu mục tiêu cá nhân: Đã xác định ${mappedGoalCount}/${mappedGoals.length} mục tiêu liên quan định hướng (${linkedGoalCount} mục tiêu đã gắn kết chính thức) làm cơ sở theo dõi và đánh giá định kỳ.`
    )
  } else if (mappedGoals.length > 0) {
    remarkParts.push(
      `Cần hướng dẫn học sinh bổ sung hoặc gắn kết ít nhất 01 mục tiêu SMART định hướng nghề nghiệp phù hợp với kết quả Holland.`
    )
  }

  return {
    mappedGoals,
    periodicEvaluationBasis: {
      readinessLevel,
      hasHolland,
      hasCareerCounseling,
      hasMappedGoals,
      hollandCode,
      topRiasecCodes,
      hollandSummary,
      counselingSummary,
      latestSessionPeriod: latestSession?.periodName || null,
      latestSessionLevel: latestSession?.trackingLevel || careerGuidance?.latestLevel || null,
      latestSessionDiscussion: latestSession?.discussion || null,
      latestSessionHomework: latestSession?.homework || null,
      recommendedCombos: Array.from(recommendedCombosFull).slice(0, 6),
      recommendedSubjects: recommendedSubjectList.slice(0, 8),
      totalGoalCount: mappedGoals.length,
      mappedGoalCount,
      linkedGoalCount,
      suggestedAdvisorRemark: remarkParts.join(" ")
    }
  }
}
