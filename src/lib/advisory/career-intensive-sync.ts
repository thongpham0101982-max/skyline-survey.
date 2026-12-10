import { prisma } from "@/lib/db"
import { calculateHollandResult } from "@/lib/advisory/holland-skl-psych"
import { ensureCareerGuidanceAssignmentTable } from "@/lib/advisory/career-guidance-assignments"

export interface AssignedCareerCounselorItem {
  teacherId: string
  teacherName: string
  teacherCode: string
  scopeType: "CLASS" | "STUDENT" | "SUPPORT"
  note?: string
}

export interface CareerIntensiveSessionItem {
  id: string
  periodType: string
  periodName: string
  trackingLevel: string
  comment: string
  discussion: string
  homework: string
  tools: string[]
  updatedStatus: string
  createdAt: string
  counselorName: string
}

export interface CareerIntensiveGuidanceSummary {
  targetId: string
  studentId: string
  status: string
  terminationStatus: string
  outcome: string
  notes: string
  createdAt: string
  sessionCount: number
  latestLevel: string
  assignedCounselors: AssignedCareerCounselorItem[]
  sessions: CareerIntensiveSessionItem[]
}

export interface CompletedHollandStudentItem {
  assessmentId: string
  studentId: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  grade: string
  academicYearId: string
  hollandCode: string
  scores: { R: number; I: number; A: number; S: number; E: number; C: number }
  top3: any[]
  combinedInterpretation: string
  recommendedCareerClusters: string[]
  studentReflection: string
  submittedAt: string
}

function parseCareerCommentServer(raw: string) {
  const text = (raw || "").trim()
  if (!text) return { discussion: "", homework: "", tools: [] as string[] }

  let discussion = text
  let homework = ""
  let tools: string[] = []

  const toolsMatch = discussion.match(/(?:^|\n)Công cụ tham khảo:\s*([^\n]+)/i)
  if (toolsMatch) {
    tools = toolsMatch[1]
      .split(/[,;•]/)
      .map(s => s.trim())
      .filter(Boolean)
    discussion = discussion.replace(toolsMatch[0], "").trim()
  }

  const hwMatch = discussion.match(/(?:^|\n)Nhiệm vụ sau buổi tư vấn:\s*([\s\S]*)$/i)
  if (hwMatch) {
    homework = hwMatch[1].trim()
    discussion = discussion.replace(hwMatch[0], "").trim()
  }

  return { discussion, homework, tools }
}

function isCareerIntensiveRecord(t: any): boolean {
  if (!t) return false
  if (t.supportType === "CAREER_INTENSIVE") return true
  if (t.sourceType === "CAREER_INTENSIVE" || t.sourceType === "HUONG_NGHIEP") return true
  const isAdmission =
    t.sourceType === "ADMISSION" ||
    Boolean(t.notes && String(t.notes).includes("Cam kết Khảo sát đầu vào"))
  if (isAdmission) return false
  const r = String(t.reason || "").trim().toLowerCase()
  return r.includes("hướng nghiệp") || r.includes("huong nghiep")
}

export async function fetchCareerIntensiveGuidanceForStudents(
  studentIds: string[]
): Promise<CareerIntensiveGuidanceSummary | null> {
  if (!studentIds || studentIds.length === 0) return null

  const [targets, studentRows] = await Promise.all([
    prisma.learningSupportTarget
      .findMany({
        where: { studentId: { in: studentIds } },
        include: {
          createdBy: { select: { id: true, teacherName: true } },
          assignments: {
            include: {
              teacher: { select: { id: true, teacherName: true, teacherCode: true } }
            }
          },
          evaluations: { orderBy: { createdAt: "desc" } }
        },
        orderBy: { updatedAt: "desc" }
      })
      .catch(() => []),
    prisma.student
      .findMany({
        where: { id: { in: studentIds } },
        select: { id: true, classId: true }
      })
      .catch(() => [])
  ])

  const careerTargets = targets.filter(isCareerIntensiveRecord)

  // Resolve assigned career counselors from CareerGuidanceAssignment & LearningSupportAssignment
  const counselorMap = new Map<string, AssignedCareerCounselorItem>()
  for (const t of careerTargets) {
    for (const a of (t as any).assignments || []) {
      if (a?.teacher?.id && !counselorMap.has(a.teacher.id)) {
        counselorMap.set(a.teacher.id, {
          teacherId: a.teacher.id,
          teacherName: a.teacher.teacherName || "GV phụ trách hướng nghiệp",
          teacherCode: a.teacher.teacherCode || "",
          scopeType: "SUPPORT",
          note: a.notes || ""
        })
      }
    }
  }

  try {
    await ensureCareerGuidanceAssignmentTable()
    const classIds = Array.from(new Set(studentRows.map(s => s.classId).filter(Boolean))) as string[]
    const sPlaceholders = studentIds.map(() => "?").join(", ")
    const cPlaceholders = classIds.length > 0 ? classIds.map(() => "?").join(", ") : ""
    const cgaQuery =
      classIds.length > 0
        ? `SELECT * FROM "CareerGuidanceAssignment"
           WHERE "status" = 'ACTIVE'
             AND (
               ("scopeType" = 'STUDENT' AND "studentId" IN (${sPlaceholders}))
               OR ("scopeType" = 'CLASS' AND "classId" IN (${cPlaceholders}))
             )
           ORDER BY "updatedAt" DESC`
        : `SELECT * FROM "CareerGuidanceAssignment"
           WHERE "status" = 'ACTIVE'
             AND "scopeType" = 'STUDENT' AND "studentId" IN (${sPlaceholders})
           ORDER BY "updatedAt" DESC`
    const cgaRows = await prisma.$queryRawUnsafe<any[]>(
      cgaQuery,
      ...studentIds,
      ...(classIds.length > 0 ? classIds : [])
    )
    for (const r of cgaRows || []) {
      if (r?.teacherId) {
        counselorMap.set(r.teacherId, {
          teacherId: r.teacherId,
          teacherName: r.teacherName || "GV phụ trách hướng nghiệp",
          teacherCode: r.teacherCode || "",
          scopeType: r.scopeType === "STUDENT" ? "STUDENT" : "CLASS",
          note: r.note || ""
        })
      }
    }
  } catch {}

  const assignedCounselors = Array.from(counselorMap.values())

  if (careerTargets.length === 0 && assignedCounselors.length === 0) return null

  if (careerTargets.length === 0) {
    return {
      targetId: "",
      studentId: studentIds[0],
      status: "Đã phân công GV phụ trách",
      terminationStatus: "ACTIVE",
      outcome: "",
      notes: "",
      createdAt: "",
      sessionCount: 0,
      latestLevel: "Chờ buổi tư vấn đầu tiên",
      assignedCounselors,
      sessions: []
    }
  }

  const primary = careerTargets[0]

  // Collect all evaluations across matched career targets (deduplicated)
  const evalMap = new Map<string, any>()
  for (const t of careerTargets) {
    for (const ev of t.evaluations || []) {
      if (!evalMap.has(ev.id)) evalMap.set(ev.id, ev)
    }
  }
  const allEvals = Array.from(evalMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  const evaluatorIds = Array.from(
    new Set(allEvals.map(e => e.evaluatorId).filter(Boolean))
  ) as string[]

  const teacherNameMap = new Map<string, string>()
  if (evaluatorIds.length > 0) {
    const teachers = await prisma.teacher
      .findMany({
        where: {
          OR: [{ id: { in: evaluatorIds } }, { userId: { in: evaluatorIds } }]
        },
        select: { id: true, userId: true, teacherName: true }
      })
      .catch(() => [])
    for (const tc of teachers) {
      teacherNameMap.set(tc.id, tc.teacherName)
      if (tc.userId) teacherNameMap.set(tc.userId, tc.teacherName)
    }
  }

  const sessions: CareerIntensiveSessionItem[] = allEvals.map(ev => {
    const parsed = parseCareerCommentServer(ev.comment || "")
    return {
      id: ev.id,
      periodType: ev.periodType || "WEEK",
      periodName: ev.periodName || "",
      trackingLevel: ev.trackingLevel || "Duy trì",
      comment: ev.comment || "",
      discussion: parsed.discussion,
      homework: parsed.homework,
      tools: parsed.tools,
      updatedStatus: ev.updatedStatus || primary.status || "Tiếp tục theo dõi",
      createdAt: ev.createdAt ? new Date(ev.createdAt).toISOString() : "",
      counselorName:
        teacherNameMap.get(ev.evaluatorId) ||
        primary.createdBy?.teacherName ||
        "GV Tâm lý – Hướng nghiệp"
    }
  })

  const latest = sessions[0]
  return {
    targetId: primary.id,
    studentId: primary.studentId,
    status: primary.status || "Tiếp tục theo dõi",
    terminationStatus: primary.terminationStatus || "ACTIVE",
    outcome: primary.outcome || "",
    notes: primary.notes || "",
    createdAt: primary.createdAt ? new Date(primary.createdAt).toISOString() : "",
    sessionCount: sessions.length,
    latestLevel:
      primary.terminationStatus === "TERMINATED"
        ? primary.outcome || "Đã chốt định hướng"
        : latest?.trackingLevel || "Đang theo dõi",
    assignedCounselors,
    sessions
  }
}

export async function fetchAllCompletedHollandStudents(
  academicYearId?: string
): Promise<CompletedHollandStudentItem[]> {
  const [hollandRows, psychRows] = await Promise.all([
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT * FROM "StudentHollandAssessment" WHERE "status" = 'COMPLETED' ORDER BY "submittedAt" DESC, "updatedAt" DESC`
      )
      .catch(() => []),
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT * FROM "StudentPsychAssessment" WHERE "testCode" = 'HOLLAND' AND "status" = 'COMPLETED' ORDER BY "submittedAt" DESC, "updatedAt" DESC`
      )
      .catch(() => [])
  ])

  const byStudent = new Map<string, any>()

  for (const r of hollandRows || []) {
    if (!r?.studentId) continue
    if (academicYearId && r.academicYearId && r.academicYearId !== academicYearId) continue
    if (!byStudent.has(r.studentId)) {
      let reportSummary: any = null
      let top3: any[] = []
      try {
        reportSummary = r.reportSummaryJson ? JSON.parse(r.reportSummaryJson) : null
      } catch {}
      try {
        top3 = r.top3Json ? JSON.parse(r.top3Json) : []
      } catch {}
      if (!reportSummary && r.answersJson) {
        try {
          reportSummary = calculateHollandResult(JSON.parse(r.answersJson))
        } catch {}
      }
      byStudent.set(r.studentId, {
        assessmentId: r.id,
        studentId: r.studentId,
        studentCode: r.studentCode || "",
        classId: r.classId || "",
        academicYearId: r.academicYearId || "",
        hollandCode: r.hollandCode || reportSummary?.hollandCode || "",
        scores: {
          R: Number(r.scoreR || 0),
          I: Number(r.scoreI || 0),
          A: Number(r.scoreA || 0),
          S: Number(r.scoreS || 0),
          E: Number(r.scoreE || 0),
          C: Number(r.scoreC || 0)
        },
        top3,
        combinedInterpretation: reportSummary?.combinedInterpretation || "",
        recommendedCareerClusters: Array.isArray(reportSummary?.recommendedCareerClusters)
          ? reportSummary.recommendedCareerClusters
          : [],
        studentReflection: r.studentReflection || "",
        submittedAt: r.submittedAt || r.updatedAt || r.createdAt || ""
      })
    }
  }

  for (const p of psychRows || []) {
    if (!p?.studentId) continue
    if (academicYearId && p.academicYearId && p.academicYearId !== academicYearId) continue
    if (!byStudent.has(p.studentId)) {
      let scoresSummary: any = {}
      let profileAnalysis: any = {}
      try {
        scoresSummary = p.scoresSummaryJson ? JSON.parse(p.scoresSummaryJson) : {}
      } catch {}
      try {
        profileAnalysis = p.profileAnalysisJson ? JSON.parse(p.profileAnalysisJson) : {}
      } catch {}
      const sc = scoresSummary?.HOLLAND?.scores || scoresSummary?.scores || {}
      byStudent.set(p.studentId, {
        assessmentId: p.id,
        studentId: p.studentId,
        studentCode: p.studentCode || "",
        studentName: p.studentName || "",
        classId: p.classId || "",
        className: p.className || "",
        academicYearId: p.academicYearId || "",
        hollandCode: p.primaryResultCode || scoresSummary?.HOLLAND?.top3Code || "",
        scores: {
          R: Number(sc.R || 0),
          I: Number(sc.I || 0),
          A: Number(sc.A || 0),
          S: Number(sc.S || 0),
          E: Number(sc.E || 0),
          C: Number(sc.C || 0)
        },
        top3: scoresSummary?.HOLLAND?.top3 || [],
        combinedInterpretation:
          profileAnalysis?.combinedInterpretation ||
          profileAnalysis?.description ||
          profileAnalysis?.summary ||
          "",
        recommendedCareerClusters: Array.isArray(profileAnalysis?.recommendedCareerClusters)
          ? profileAnalysis.recommendedCareerClusters
          : [],
        studentReflection: p.studentReflection || "",
        submittedAt: p.submittedAt || p.updatedAt || p.createdAt || ""
      })
    }
  }

  const studentIds = Array.from(byStudent.keys())
  if (studentIds.length === 0) return []

  const students = await prisma.student
    .findMany({
      where: { id: { in: studentIds } },
      include: { class: { select: { id: true, className: true, grade: true } } }
    })
    .catch(() => [])

  const stMap = new Map<string, any>()
  for (const s of students) stMap.set(s.id, s)

  const results: CompletedHollandStudentItem[] = []
  for (const [sid, item] of byStudent.entries()) {
    const st = stMap.get(sid)
    if (st && (st.status === "TRANSFERRED_OUT" || st.status === "TRANSFERRED")) continue
    results.push({
      ...item,
      studentCode: st?.studentCode || item.studentCode || "",
      studentName: st?.studentName || item.studentName || "Học sinh",
      classId: st?.classId || item.classId || "",
      className: st?.class?.className || item.className || "—",
      grade: st?.class?.grade || ""
    })
  }

  return results
}
