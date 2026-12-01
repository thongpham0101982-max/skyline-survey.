import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getStudentSession } from "@/lib/student-session"
import { matchCategoryKey } from "@/lib/advisory/advisoryWeights"
import {
  parseStudentGoalTargets,
  resolveCanonicalSubjectKey,
  resolveTargetForSubject,
  type GoalInputRecord
} from "@/lib/advisory/goal-target-parser"

export const dynamic = "force-dynamic"

function jsonResponse(data: unknown, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

// Map giữa Checkpoint Cố Vấn và EvaluationPeriod Sổ Điểm
const PERIOD_MAPPING: Record<string, { periodCode: string; periodLabel: string; checkpointCode: string; checkpointLabel: string }> = {
  "DAU_NAM": { periodCode: "KSĐN", periodLabel: "Khảo sát đầu năm", checkpointCode: "DAU_NAM", checkpointLabel: "Mốc Đầu Năm Học" },
  "KSĐN": { periodCode: "KSĐN", periodLabel: "Khảo sát đầu năm", checkpointCode: "DAU_NAM", checkpointLabel: "Mốc Đầu Năm Học" },
  "KSDN": { periodCode: "KSĐN", periodLabel: "Khảo sát đầu năm", checkpointCode: "DAU_NAM", checkpointLabel: "Mốc Đầu Năm Học" },

  "GIUA_KY_1": { periodCode: "GK1", periodLabel: "Giữa Học Kỳ 1", checkpointCode: "GIUA_KY_1", checkpointLabel: "Mốc Giữa Kỳ 1" },
  "GK1": { periodCode: "GK1", periodLabel: "Giữa Học Kỳ 1", checkpointCode: "GIUA_KY_1", checkpointLabel: "Mốc Giữa Kỳ 1" },

  "CUOI_KY_1": { periodCode: "CK1", periodLabel: "Cuối Học Kỳ 1", checkpointCode: "CUOI_KY_1", checkpointLabel: "Mốc Cuối Kỳ 1" },
  "CK1": { periodCode: "CK1", periodLabel: "Cuối Học Kỳ 1", checkpointCode: "CUOI_KY_1", checkpointLabel: "Mốc Cuối Kỳ 1" },

  "GIUA_KY_2": { periodCode: "GK2", periodLabel: "Giữa Học Kỳ 2", checkpointCode: "GIUA_KY_2", checkpointLabel: "Mốc Giữa Kỳ 2" },
  "GK2": { periodCode: "GK2", periodLabel: "Giữa Học Kỳ 2", checkpointCode: "GIUA_KY_2", checkpointLabel: "Mốc Giữa Kỳ 2" },

  "CUOI_NAM": { periodCode: "CK2", periodLabel: "Cuối Năm Học", checkpointCode: "CUOI_NAM", checkpointLabel: "Mốc Cuối Năm Học" },
  "CK2": { periodCode: "CK2", periodLabel: "Cuối Năm Học", checkpointCode: "CUOI_NAM", checkpointLabel: "Mốc Cuối Năm Học" },
  "CUOI_KY_2": { periodCode: "CK2", periodLabel: "Cuối Năm Học", checkpointCode: "CUOI_NAM", checkpointLabel: "Mốc Cuối Năm Học" }
}

const ALL_PERIODS = [
  { code: "KSĐN", label: "Khảo sát đầu năm", checkpoint: "DAU_NAM" },
  { code: "GK1", label: "Giữa kỳ 1", checkpoint: "GIUA_KY_1" },
  { code: "CK1", label: "Cuối kỳ 1", checkpoint: "CUOI_KY_1" },
  { code: "GK2", label: "Giữa kỳ 2", checkpoint: "GIUA_KY_2" },
  { code: "CK2", label: "Cuối kỳ 2", checkpoint: "CUOI_NAM" }
]

interface SubjectTargetItem {
  subjectId?: string
  subjectName?: string
  subjectCode?: string
  overallTarget?: number
  targetScore?: number
  targetScores?: Record<string, number>
  note?: string
}

interface PeriodScoresMap {
  KSĐN: number | null
  GK1: number | null
  CK1: number | null
  GK2: number | null
  CK2: number | null
}

interface ComparisonResult {
  subjectId: string
  subjectName: string
  subjectCode: string
  targetScore: number | null
  targetSource: string
  actualScore: number | null
  periodScores: PeriodScoresMap
  periodDelta: number | null
  periodDeltaLabel: string | null
  isExplicitGoalSubject: boolean
  componentScores: unknown[]
  benchmarkScore: number
  delta: number | null
  status: "SURPASSED" | "ACHIEVED" | "NEED_EFFORT" | "ALERT" | "NO_DATA"
  statusLabel: string
  statusBadge: string
  teacherRemark: string | null
}

export async function GET(request: Request) {
  try {
    const studentSess = await getStudentSession().catch(() => null)

    const { searchParams } = new URL(request.url)
    const rawStudentId = searchParams.get("studentId") || studentSess?.studentId
    const rawStudentCode = searchParams.get("studentCode")
    const rawPeriod = searchParams.get("evaluationPeriod") || searchParams.get("checkPoint") || "GK1"
    let academicYearId = searchParams.get("academicYearId") || ""

    if (!rawStudentId && !rawStudentCode) {
      return jsonResponse({ error: "Thiếu studentId hoặc studentCode" }, 400)
    }

    // Xác định kỳ đối sánh hiện tại
    const normalizedPeriodKey = rawPeriod.toUpperCase().trim()
    const periodConfig = PERIOD_MAPPING[normalizedPeriodKey] || PERIOD_MAPPING["GK1"]
    const targetPeriod = periodConfig.periodCode

    // 1. Tìm thông tin học sinh
    let student = null
    let targetStudentIds: string[] = []

    if (rawStudentId) {
      student = await prisma.student.findUnique({
        where: { id: rawStudentId },
        include: {
          class: {
            include: { academicYear: true, campus: true }
          }
        }
      }).catch(() => null)
    }

    if (!student && rawStudentCode) {
      student = await prisma.student.findFirst({
        where: { studentCode: rawStudentCode },
        include: {
          class: {
            include: { academicYear: true, campus: true }
          }
        }
      }).catch(() => null)
    }

    if (!student) {
      return jsonResponse({ error: "Không tìm thấy thông tin học sinh" }, 404)
    }

    // Hỗ trợ map nếu HS có nhiều record cùng studentCode
    if (student.studentCode) {
      const peers = await prisma.student.findMany({
        where: { studentCode: student.studentCode },
        select: { id: true }
      }).catch(() => [])
      targetStudentIds = peers.map(p => p.id)
    } else {
      targetStudentIds = [student.id]
    }

    if (!academicYearId) {
      academicYearId = student.academicYearId || student.class?.academicYearId || ""
    }

    // 2. Lấy toàn bộ Mục tiêu của học sinh (chuẩn hóa category qua matchCategoryKey để không bỏ sót "1. Mục tiêu học tập", "Mục tiêu học tập", "HOC_TAP"...)
    let allStudentGoals = await prisma.studentGoal.findMany({
      where: {
        studentId: { in: targetStudentIds },
        ...(academicYearId ? { academicYearId } : {})
      },
      include: { actions: true },
      orderBy: { createdAt: "desc" }
    }).catch(() => [])

    if (allStudentGoals.length === 0 && academicYearId) {
      allStudentGoals = await prisma.studentGoal.findMany({
        where: { studentId: { in: targetStudentIds } },
        include: { actions: true },
        orderBy: { createdAt: "desc" }
      }).catch(() => [])
    }

    // Đọc thêm StudentGoalMeta (targetValue, actionPlanText) nếu có
    const goalMetaMap = new Map<string, { targetValue?: string | null; actionPlanText?: string | null }>()
    if (allStudentGoals.length > 0) {
      const goalIds = allStudentGoals.map(g => g.id)
      const placeholders = goalIds.map(() => "?").join(",")
      const metaRows = await prisma.$queryRawUnsafe<
        Array<{ goalId: string; targetValue?: string | null; actionPlanText?: string | null }>
      >(
        `SELECT "goalId", "targetValue", "actionPlanText" FROM "StudentGoalMeta" WHERE "goalId" IN (${placeholders})`,
        ...goalIds
      ).catch(() => [])
      for (const m of metaRows) {
        if (m?.goalId) goalMetaMap.set(m.goalId, m)
      }
    }

    const studentGradeLevel = String(student.grade || student.class?.grade || "K12")
    const academicGoals = allStudentGoals.filter(
      g => matchCategoryKey(g.category || "", studentGradeLevel) === "HOC_TAP"
    )

    const goalInputs: GoalInputRecord[] = allStudentGoals.map(g => {
      const meta = goalMetaMap.get(g.id)
      return {
        id: g.id,
        category: g.category,
        targetText: g.targetText,
        smartSpecific: g.smartSpecific,
        smartMeasurable: g.smartMeasurable,
        metaTargetValue: meta?.targetValue || null,
        metaActionPlanText: meta?.actionPlanText || null,
        actionTexts: (g.actions || []).map(a => a.actionText).filter(Boolean)
      }
    })

    const parsedGoals = parseStudentGoalTargets(
      goalInputs,
      targetPeriod,
      periodConfig.checkpointCode,
      studentGradeLevel
    )
    const generalTargetGpa = parsedGoals.generalTargetGpa

    // 3. Lấy tất cả điểm kiểm tra định kỳ của học sinh từ SubjectGradeEntry
    const gradeEntries = await prisma.subjectGradeEntry.findMany({
      where: {
        studentId: { in: targetStudentIds },
        ...(academicYearId ? { academicYearId } : {})
      },
      include: {
        subject: true
      },
      orderBy: { createdAt: "desc" }
    }).catch(() => [])

    // Lấy Benchmarks nếu có
    const benchmarks = await prisma.subjectBenchmarkConfig.findMany({
      where: {
        ...(academicYearId ? { academicYearId } : {})
      }
    }).catch(() => [])

    // Tập hợp danh sách các môn học xuất hiện
    interface SubjectInfo {
      id: string
      subjectName?: string | null
      name?: string | null
      subjectCode?: string | null
      code?: string | null
    }
    const subjectMap = new Map<string, SubjectInfo>()

    // Đưa môn từ gradeEntries vào map
    gradeEntries.forEach(entry => {
      if (entry.subject && !subjectMap.has(entry.subject.id)) {
        subjectMap.set(entry.subject.id, entry.subject)
      }
    })

    // Nếu không có gradeEntries, lấy danh sách môn học từ SubjectGradeConfig của lớp/khối
    if (subjectMap.size === 0 && student.classId) {
      const configs = await prisma.subjectGradeConfig.findMany({
        where: {
          academicYearId,
          subjectId: { not: null },
          status: "ACTIVE"
        },
        include: { subject: true }
      }).catch(() => [])
      configs.forEach(c => {
        if (c.subject && !subjectMap.has(c.subject.id)) {
          subjectMap.set(c.subject.id, c.subject)
        }
      })
    }

    // 4. Xây dựng ma trận so sánh theo kỳ hiện tại
    const currentPeriodEntries = gradeEntries.filter(e => {
      const ep = (e.evaluationPeriod || "").toUpperCase()
      return ep === targetPeriod || ep === periodConfig.checkpointCode
    })

    const comparisons: ComparisonResult[] = []
    let totalActualScore = 0
    let countActualScore = 0
    let totalTargetScore = 0
    let countTargetScore = 0

    let achievedCount = 0
    let needEffortCount = 0
    let alertCount = 0
    let surpassedCount = 0

    // Duyệt qua từng môn học để map (chỉ lấy đúng các môn thuộc mục tiêu khi HS chỉ đặt mục tiêu môn cụ thể)
    const includedSubjectIds = new Set<string>()
    subjectMap.forEach((sub, subId) => {
      const entry = currentPeriodEntries.find(e => e.subjectId === subId)
      const subName = sub.subjectName || sub.name || "Môn học"
      const subCode = sub.subjectCode || sub.code || ""

      // Xác định Điểm Mục Tiêu căn cứ từ Nội dung mục tiêu của học sinh
      const resolved = resolveTargetForSubject(subName, subCode, parsedGoals)
      if (!resolved.isGoalSubject) {
        return
      }
      includedSubjectIds.add(subId)
      const targetScore: number | null = resolved.targetScore
      const targetSource = resolved.targetSource

      const actualScore = entry?.compositeScore != null ? Number(entry.compositeScore) : null
      let delta: number | null = null
      let status: "SURPASSED" | "ACHIEVED" | "NEED_EFFORT" | "ALERT" | "NO_DATA" = "NO_DATA"
      let statusLabel = "Chưa có điểm"
      let statusBadge = "bg-slate-100 text-slate-600 border-slate-200"

      // Tìm benchmark của môn
      const bm = benchmarks.find(b => b.subjectId === subId || b.subjectId === "ALL")
      const benchmarkScore = bm?.benchmarkScore ?? 6.0

      if (actualScore != null && targetScore != null) {
        delta = Math.round((actualScore - targetScore) * 10) / 10
        totalActualScore += actualScore
        countActualScore++
        totalTargetScore += targetScore
        countTargetScore++

        if (delta >= 0.5) {
          status = "SURPASSED"
          statusLabel = "Vượt mục tiêu 🌟"
          statusBadge = "bg-emerald-100 text-emerald-800 border-emerald-300"
          surpassedCount++
          achievedCount++
        } else if (delta >= 0) {
          status = "ACHIEVED"
          statusLabel = "Đạt mục tiêu ✅"
          statusBadge = "bg-teal-100 text-teal-800 border-teal-300"
          achievedCount++
        } else if (delta >= -0.9) {
          status = "NEED_EFFORT"
          statusLabel = "Cần nỗ lực ⚠️"
          statusBadge = "bg-amber-100 text-amber-900 border-amber-300"
          needEffortCount++
        } else {
          status = "ALERT"
          statusLabel = "Báo động hụt chuẩn 🚨"
          statusBadge = "bg-rose-100 text-rose-800 border-rose-300"
          alertCount++
        }

        // Bổ sung nếu thấp hơn benchmark của nhà trường
        if (actualScore < benchmarkScore && status !== "ALERT") {
          status = "ALERT"
          statusLabel = "Dưới Benchmark trường 🚨"
          statusBadge = "bg-rose-100 text-rose-800 border-rose-300"
          alertCount++
          if (needEffortCount > 0) needEffortCount--
        }
      }

      // Đọc componentScores
      let parsedComponentScores: unknown[] = []
      if (entry?.componentScores) {
        try {
          parsedComponentScores = typeof entry.componentScores === "string" ? JSON.parse(entry.componentScores) : (entry.componentScores as unknown[])
        } catch {
          parsedComponentScores = []
        }
      }

      // Đọc điểm của đầy đủ 5 đợt kiểm tra (KSĐN, GK1, CK1, GK2, CK2) cho môn học này
      const getScoreForPeriod = (periodCode: string, checkpointCode: string): number | null => {
        const matched = gradeEntries.find(e => {
          if (e.subjectId !== subId) return false
          const ep = (e.evaluationPeriod || "").toUpperCase().trim()
          return (
            ep === periodCode ||
            ep === checkpointCode ||
            (periodCode === "KSĐN" && ep === "KSDN") ||
            (periodCode === "CK2" && ep === "CUOI_KY_2")
          )
        })
        if (matched?.compositeScore == null || Number.isNaN(Number(matched.compositeScore))) return null
        return Math.round(Number(matched.compositeScore) * 10) / 10
      }

      const periodScores: PeriodScoresMap = {
        KSĐN: getScoreForPeriod("KSĐN", "DAU_NAM"),
        GK1: getScoreForPeriod("GK1", "GIUA_KY_1"),
        CK1: getScoreForPeriod("CK1", "CUOI_KY_1"),
        GK2: getScoreForPeriod("GK2", "GIUA_KY_2"),
        CK2: getScoreForPeriod("CK2", "CUOI_NAM")
      }

      // Tính Độ lệch (Δ) dựa vào 2 kỳ gần nhất có điểm của môn học
      const chronologicalScored: Array<{ code: string; score: number }> = []
      const periodOrder: Array<keyof PeriodScoresMap> = ["KSĐN", "GK1", "CK1", "GK2", "CK2"]
      for (const pCode of periodOrder) {
        const val = periodScores[pCode]
        if (val != null) {
          chronologicalScored.push({ code: pCode, score: val })
        }
      }

      let periodDelta: number | null = null
      let periodDeltaLabel: string | null = null
      if (chronologicalScored.length >= 2) {
        const latest = chronologicalScored[chronologicalScored.length - 1]
        const prev = chronologicalScored[chronologicalScored.length - 2]
        periodDelta = Math.round((latest.score - prev.score) * 10) / 10
        periodDeltaLabel = `${latest.code} vs ${prev.code}`
      } else if (chronologicalScored.length === 1) {
        periodDeltaLabel = `Mới có ${chronologicalScored[0].code}`
      }

      // Xác định môn có gắn trực tiếp với mục tiêu học tập của HS hay không (để highlight nổi bật)
      const canonicalKey = resolveCanonicalSubjectKey(subName, subCode)
      const isExplicitGoalSubject = Boolean(
        (canonicalKey && parsedGoals.mentionedSubjectKeys.includes(canonicalKey)) ||
          (canonicalKey && parsedGoals.subjectTargets[canonicalKey])
      )

      comparisons.push({
        subjectId: sub.id,
        subjectName: sub.subjectName || sub.name || "Môn học",
        subjectCode: sub.subjectCode || sub.code || "",
        targetScore,
        targetSource,
        actualScore,
        periodScores,
        periodDelta,
        periodDeltaLabel,
        isExplicitGoalSubject,
        componentScores: parsedComponentScores,
        benchmarkScore,
        delta,
        status,
        statusLabel,
        statusBadge,
        teacherRemark: entry?.remark || null
      })
    })

    // Sắp xếp: ưu tiên môn gắn trực tiếp với mục tiêu học tập lên đầu, sau đó theo mức ưu tiên cố vấn
    comparisons.sort((a, b) => {
      if (a.isExplicitGoalSubject !== b.isExplicitGoalSubject) {
        return a.isExplicitGoalSubject ? -1 : 1
      }
      const order: Record<string, number> = { ALERT: 1, NEED_EFFORT: 2, NO_DATA: 3, ACHIEVED: 4, SURPASSED: 5 }
      return (order[a.status] || 99) - (order[b.status] || 99)
    })

    // 5. Thống kê theo lịch sử tất cả các đợt (Trend Timeline — chỉ tính trên các môn thuộc mục tiêu)
    const historyTimeline = ALL_PERIODS.map(p => {
      const pEntries = gradeEntries.filter(e => {
        const ep = (e.evaluationPeriod || "").toUpperCase()
        const periodMatch = ep === p.code || ep === p.checkpoint
        const subjectMatch = includedSubjectIds.size === 0 || includedSubjectIds.has(e.subjectId)
        return periodMatch && subjectMatch
      })
      const validScores = pEntries.map(e => e.compositeScore).filter(sc => sc != null && !isNaN(Number(sc))) as number[]
      const avg = validScores.length > 0 ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10 : null

      return {
        periodCode: p.code,
        periodLabel: p.label,
        checkpoint: p.checkpoint,
        hasData: validScores.length > 0,
        subjectsCount: validScores.length,
        averageScore: avg,
        targetGpa: countTargetScore > 0 ? Math.round((totalTargetScore / countTargetScore) * 10) / 10 : generalTargetGpa
      }
    })

    // 6. Tính tổng kết đợt hiện tại
    const avgActual = countActualScore > 0 ? Math.round((totalActualScore / countActualScore) * 10) / 10 : null
    const avgTarget = countTargetScore > 0 ? Math.round((totalTargetScore / countTargetScore) * 10) / 10 : generalTargetGpa
    const overallDelta = avgActual != null && avgTarget != null ? Math.round((avgActual - avgTarget) * 10) / 10 : null
    const totalCount = countActualScore
    const achievedRate = totalCount > 0 ? Math.round((achievedCount / totalCount) * 100) : 0

    // Gợi ý đánh giá và lời khuyên cố vấn
    let suggestedAdvisoryStatus: "DAT" | "TIEN_TRIEN" | "CHUA_DAT" = "TIEN_TRIEN"
    let advisoryNotes = ""

    if (totalCount === 0) {
      advisoryNotes = "Chưa có kết quả kiểm tra định kỳ của đợt này. Học sinh tiếp tục bám sát kế hoạch rèn luyện."
      suggestedAdvisoryStatus = "TIEN_TRIEN"
    } else if (achievedRate >= 80) {
      suggestedAdvisoryStatus = "DAT"
      advisoryNotes = `Xuất sắc! Đạt ${achievedRate}% số môn mục tiêu (ĐTB: ${avgActual}/${avgTarget}). Khen ngợi tinh thần tự chủ và nỗ lực học tập của em.`
    } else if (achievedRate >= 50) {
      suggestedAdvisoryStatus = "TIEN_TRIEN"
      const alertSubs = comparisons.filter(c => c.status === "ALERT" || c.status === "NEED_EFFORT").map(c => c.subjectName).join(", ")
      advisoryNotes = `Đang có tiến triển (Đạt ${achievedRate}% mục tiêu). Cần tập trung tăng tốc và phân bổ thêm thời gian ôn tập cho môn: ${alertSubs || "các môn dưới chuẩn"}.`
    } else {
      suggestedAdvisoryStatus = "CHUA_DAT"
      const alertSubs = comparisons.filter(c => c.status === "ALERT").map(c => c.subjectName).join(", ")
      advisoryNotes = `Cần hỗ trợ học tập khẩn cấp! Tỷ lệ đạt mục tiêu chỉ ${achievedRate}%. Cần mở phiên tư vấn 1-1 với GVBM và GVCN cho các môn: ${alertSubs || "các môn chính"}.`
    }

    return jsonResponse({
      student: {
        id: student.id,
        studentCode: student.studentCode,
        studentName: student.studentName,
        className: student.class?.className || "",
        grade: student.grade || student.class?.grade || ""
      },
      period: {
        currentPeriod: targetPeriod,
        periodLabel: periodConfig.periodLabel,
        checkpoint: periodConfig.checkpointCode,
        checkpointLabel: periodConfig.checkpointLabel
      },
      summary: {
        averageActual: avgActual,
        averageTarget: avgTarget,
        overallDelta,
        totalSubjects: comparisons.length,
        evaluatedSubjects: countActualScore,
        achievedCount,
        surpassedCount,
        needEffortCount,
        alertCount,
        achievedRate,
        suggestedAdvisoryStatus,
        advisoryNotes
      },
      comparisons,
      historyTimeline,
      studentAcademicGoal: {
        goalsCount: academicGoals.length,
        primaryGoalText: parsedGoals.primaryGoalText,
        generalTargetGpa: parsedGoals.generalTargetGpa,
        generalTargetSource: parsedGoals.generalTargetSource,
        extractedRulesSummary: parsedGoals.extractedRulesSummary,
        studentCommitment: academicGoals[0]?.studentCommitment || "",
        teacherSupportRequest: academicGoals[0]?.teacherSupportRequest || "",
        parentSupportRequest: academicGoals[0]?.parentSupportRequest || ""
      }
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal server error"
    console.error("GET /api/advisory/academic-comparison error:", error)
    return jsonResponse({ error: message }, 500)
  }
}
