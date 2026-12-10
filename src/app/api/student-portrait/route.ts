import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { ensureStudentPortraitSchema } from "@/lib/student-portrait/schemaInit"
import {
  buildTimepointOptions,
  extractNumericGrade,
  getEducationLevelFromGrade,
  parseValueCodesJson,
  sanitizeEvaluationInput,
  summarizeFiveValues,
  VALID_VALUE_CODES,
  type CoreValueCode,
  type EvidenceSourceType,
  type PortraitEvaluationRecord,
  type PortraitEvidenceRecord,
  type PortraitLevelCode,
} from "@/lib/student-portrait/constants"

const ADMIN_APPROVER_ROLES = new Set([
  "ADMIN",
  "ADMINISTRATOR",
  "KT_DBCL",
  "KHAO_THI",
  "ĐBCL",
  "DBCL",
])

const CAMPUS_ADMIN_ROLES = new Set(["GDCS", "GIAO_VU_CS", "GIAO_VU"])

interface SuggestedSourceItem {
  sourceType: EvidenceSourceType
  sourceId: string
  title: string
  description: string
  date: string | null
  evidenceUrl: string | null
  semester: "HK1" | "HK2"
  alreadyLinked: boolean
}

function resolvePermissions(roleRaw: string) {
  const role = String(roleRaw || "").toUpperCase()
  const isSystemApprover = ADMIN_APPROVER_ROLES.has(role)
  const isCampusAdmin = CAMPUS_ADMIN_ROLES.has(role)
  const isTeacher = role === "TEACHER"
  const isParent = role === "PARENT"
  const canRead = isSystemApprover || isCampusAdmin || isTeacher || isParent
  const canEdit = isSystemApprover || isCampusAdmin || isTeacher
  const canApprove = isSystemApprover
  return { role, isSystemApprover, isCampusAdmin, isTeacher, isParent, canRead, canEdit, canApprove }
}

async function resolveStudentRecord(studentId?: string | null, studentCode?: string | null, academicYearId?: string | null) {
  if (studentId) {
    const st = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        class: { select: { id: true, className: true, grade: true, homeroomTeacherId: true } },
        academicYear: { select: { id: true, name: true } },
        campus: { select: { id: true, campusName: true } },
      },
    })
    if (st) return st
  }
  if (studentCode) {
    const st = await prisma.student.findFirst({
      where: {
        studentCode,
        ...(academicYearId ? { academicYearId } : {}),
      },
      include: {
        class: { select: { id: true, className: true, grade: true, homeroomTeacherId: true } },
        academicYear: { select: { id: true, name: true } },
        campus: { select: { id: true, campusName: true } },
      },
      orderBy: { academicYear: { name: "desc" } },
    })
    if (st) return st
  }
  return null
}

async function verifyUserAccessToStudent(session: any, student: any) {
  const perms = resolvePermissions((session?.user as any)?.role || "")
  if (!perms.canRead) return { allowed: false, perms }

  const userId = (session?.user as any)?.id
  if (perms.isSystemApprover) return { allowed: true, perms }

  if (perms.isCampusAdmin) {
    if (!userId) return { allowed: false, perms }
    const assignments = await prisma.userCampusAssignment.findMany({
      where: { userId },
      select: { campusId: true },
    })
    const allowedCampuses = new Set(assignments.map((a) => a.campusId))
    return { allowed: allowedCampuses.has(student.campusId), perms }
  }

  if (perms.isTeacher) {
    if (!userId) return { allowed: false, perms }
    const teacher = await prisma.teacher.findUnique({
      where: { userId },
      select: { id: true, campusId: true },
    })
    if (!teacher) return { allowed: false, perms }
    if (student.class?.homeroomTeacherId === teacher.id) {
      return { allowed: true, perms }
    }
    const [classLink, teachingLink] = await Promise.all([
      prisma.teacherClassAssignment.findFirst({
        where: { teacherId: teacher.id, classId: student.classId },
        select: { id: true },
      }),
      prisma.teachingAssignment.findFirst({
        where: { teacherId: teacher.id, classId: student.classId },
        select: { id: true },
      }),
    ])
    return { allowed: Boolean(classLink || teachingLink), perms }
  }

  if (perms.isParent) {
    if (!userId) return { allowed: false, perms }
    const parent = await prisma.parent.findUnique({
      where: { userId },
      select: { id: true },
    })
    if (!parent) return { allowed: false, perms }
    const link = await prisma.parentStudentLink.findFirst({
      where: { parentId: parent.id, studentId: student.id },
      select: { id: true },
    })
    return { allowed: Boolean(link), perms }
  }

  return { allowed: false, perms }
}

function mapEvidenceRow(row: any): PortraitEvidenceRecord {
  return {
    id: String(row.id),
    studentId: String(row.studentId),
    studentCode: String(row.studentCode),
    academicYearId: String(row.academicYearId),
    academicYearName: row.academicYearName ? String(row.academicYearName) : null,
    grade: String(row.grade),
    semester: String(row.semester),
    valueCodes: parseValueCodesJson(row.valueCodesJson),
    title: String(row.title),
    description: row.description ? String(row.description) : null,
    evidenceDate: row.evidenceDate ? new Date(row.evidenceDate).toISOString().split("T")[0] : null,
    evidenceUrl: row.evidenceUrl ? String(row.evidenceUrl) : null,
    sourceType: (row.sourceType || "MANUAL") as EvidenceSourceType,
    sourceId: row.sourceId ? String(row.sourceId) : null,
    status: String(row.status || "VERIFIED"),
    createdByName: row.createdByName ? String(row.createdByName) : null,
    verifiedByName: row.verifiedByName ? String(row.verifiedByName) : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
  }
}

function mapEvaluationRow(row: any): PortraitEvaluationRecord {
  return {
    id: String(row.id),
    checkpointKey: String(row.checkpointKey),
    checkpointType: row.checkpointType === "END_OF_LEVEL" ? "END_OF_LEVEL" : "SEMESTER",
    valueCode: row.valueCode as CoreValueCode,
    comment: String(row.comment || ""),
    portraitLevel: (row.portraitLevel || null) as PortraitLevelCode | null,
    evidenceCountAtEval: Number(row.evidenceCountAtEval || 0),
    status: String(row.status || "DRAFT"),
    evaluatedByName: row.evaluatedByName ? String(row.evaluatedByName) : null,
    approvedByName: row.approvedByName ? String(row.approvedByName) : null,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  }
}

async function loadSuggestedSources(
  student: any,
  linkedSourceKeys: Set<string>
): Promise<SuggestedSourceItem[]> {
  const suggestions: SuggestedSourceItem[] = []

  const [activities, achievements, reflections, goals, quests] = await Promise.all([
    prisma.activityParticipant
      .findMany({
        where: { studentId: student.id },
        include: {
          record: {
            include: {
              catalog: { select: { name: true } },
              evidences: { take: 1, orderBy: { createdAt: "desc" } },
            },
          },
        },
        take: 15,
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    prisma.studentAchievement
      .findMany({
        where: { studentId: student.id },
        include: { achievement: true },
        take: 15,
      })
      .catch(() => []),
    prisma.studentQualityReflection
      .findMany({
        where: { studentId: student.id, academicYearId: student.academicYearId },
        take: 6,
        orderBy: { updatedAt: "desc" },
      })
      .catch(() => []),
    prisma.studentGoalTrackingLog
      .findMany({
        where: { studentId: student.id, academicYearId: student.academicYearId },
        take: 10,
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    prisma.skylineQuestProgress
      .findMany({
        where: {
          studentId: student.id,
          academicYearId: student.academicYearId,
          stageStatus: "COMPLETED",
        },
        take: 10,
        orderBy: { completedAt: "desc" },
      })
      .catch(() => []),
  ])

  for (const act of activities as any[]) {
    const rec = act.record
    if (!rec) continue
    const sourceId = act.id
    const sem: "HK1" | "HK2" = rec.semester === 2 ? "HK2" : "HK1"
    const title = rec.name || rec.catalog?.name || "Hoạt động trải nghiệm"
    const descParts = [act.note ? `Ghi chú: ${act.note}` : "", rec.evidences?.[0]?.description || ""].filter(Boolean)
    suggestions.push({
      sourceType: "ACTIVITY",
      sourceId,
      title,
      description: descParts.join(" — ") || "Tham gia hoạt động trải nghiệm theo kế hoạch nhà trường.",
      date: rec.date ? new Date(rec.date).toISOString().split("T")[0] : null,
      evidenceUrl: rec.evidences?.[0]?.url || null,
      semester: sem,
      alreadyLinked: linkedSourceKeys.has(`ACTIVITY:${sourceId}`),
    })
  }

  for (const achLink of achievements as any[]) {
    const ach = achLink.achievement
    if (!ach) continue
    const sourceId = achLink.id
    suggestions.push({
      sourceType: "ACHIEVEMENT",
      sourceId,
      title: ach.title || ach.examName || "Thành tích học sinh",
      description: [ach.prize, ach.level, ach.description].filter(Boolean).join(" — ") || "Thành tích khen thưởng ghi nhận trên hệ thống.",
      date: ach.date ? new Date(ach.date).toISOString().split("T")[0] : null,
      evidenceUrl: null,
      semester: "HK2",
      alreadyLinked: linkedSourceKeys.has(`ACHIEVEMENT:${sourceId}`),
    })
  }

  for (const ref of reflections as any[]) {
    const sourceId = ref.id
    const sem: "HK1" | "HK2" = String(ref.semester || "").toUpperCase().includes("2") ? "HK2" : "HK1"
    const text = [ref.evidenceText, ref.achievementsReflection, ref.gvcnStrengthsNote]
      .filter(Boolean)
      .join(" | ")
      .slice(0, 280)
    if (!text) continue
    suggestions.push({
      sourceType: "REFLECTION",
      sourceId,
      title: `Tự phản chiếu phẩm chất (${sem})`,
      description: text,
      date: ref.submittedAt ? new Date(ref.submittedAt).toISOString().split("T")[0] : null,
      evidenceUrl: null,
      semester: sem,
      alreadyLinked: linkedSourceKeys.has(`REFLECTION:${sourceId}`),
    })
  }

  for (const g of goals as any[]) {
    const sourceId = g.id
    const sem: "HK1" | "HK2" = String(g.checkPoint || "").includes("2") ? "HK2" : "HK1"
    suggestions.push({
      sourceType: "GOAL",
      sourceId,
      title: `Mục tiêu ${g.category || "cá nhân"}: ${(g.targetText || "").slice(0, 80)}`,
      description: [g.teacherNotes, `Trạng thái: ${g.progressStatus}`].filter(Boolean).join(" — "),
      date: g.createdAt ? new Date(g.createdAt).toISOString().split("T")[0] : null,
      evidenceUrl: null,
      semester: sem,
      alreadyLinked: linkedSourceKeys.has(`GOAL:${sourceId}`),
    })
  }

  for (const q of quests as any[]) {
    const sourceId = q.id
    suggestions.push({
      sourceType: "SKYLINE_JOURNEY",
      sourceId,
      title: `Hành trình Sky-Line — Chặng ${q.lessonCode}`,
      description: q.practicalActionText || q.teacherFeedback || "Hoàn thành thử thách thực hành Hành trình Sky-Line.",
      date: q.completedAt ? new Date(q.completedAt).toISOString().split("T")[0] : null,
      evidenceUrl: null,
      semester: "HK2",
      alreadyLinked: linkedSourceKeys.has(`SKYLINE_JOURNEY:${sourceId}`),
    })
  }

  return suggestions
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 })
    }

    await ensureStudentPortraitSchema()

    const { searchParams } = new URL(req.url)
    const studentId = searchParams.get("studentId")
    const studentCode = searchParams.get("studentCode")
    const academicYearId = searchParams.get("academicYearId")
    const requestedTimepointKey = searchParams.get("timepointKey")

    const student = await resolveStudentRecord(studentId, studentCode, academicYearId)
    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy học sinh" }, { status: 404 })
    }

    const access = await verifyUserAccessToStudent(session, student)
    if (!access.allowed) {
      return NextResponse.json({ error: "Không có quyền truy cập hồ sơ học sinh này" }, { status: 403 })
    }

    const numericGrade = extractNumericGrade(student.class?.grade, student.class?.className)
    const levelInfo = getEducationLevelFromGrade(numericGrade)

    const timepoints = buildTimepointOptions({
      grade: numericGrade,
      academicYearId: student.academicYearId,
      academicYearName: student.academicYear?.name || null,
    })

    const activeTimepoint =
      timepoints.find((tp) => tp.key === requestedTimepointKey) ||
      timepoints.find((tp) => tp.semester === "HK2") ||
      timepoints[0]

    // Truy vấn minh chứng theo phạm vi Thời điểm
    let rawEvidences: any[] = []
    if (activeTimepoint.checkpointType === "END_OF_LEVEL") {
      const gradePlaceholders = levelInfo.grades.map(() => "?").join(", ")
      rawEvidences = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_portrait_evidences"
         WHERE "studentCode" = ? AND "grade" IN (${gradePlaceholders})
         ORDER BY COALESCE("evidenceDate", "createdAt") DESC`,
        student.studentCode,
        ...levelInfo.grades
      )
    } else {
      rawEvidences = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_portrait_evidences"
         WHERE "studentCode" = ? AND "academicYearId" = ? AND "semester" = ?
         ORDER BY COALESCE("evidenceDate", "createdAt") DESC`,
        student.studentCode,
        activeTimepoint.academicYearId || student.academicYearId,
        activeTimepoint.semester || "HK2"
      )
    }

    const [rawEvaluations, allLinkedForStudent] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_value_evaluations"
         WHERE "studentCode" = ? AND "checkpointKey" = ?`,
        student.studentCode,
        activeTimepoint.key
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT "sourceType", "sourceId" FROM "student_portrait_evidences"
         WHERE "studentCode" = ? AND "sourceId" IS NOT NULL`,
        student.studentCode
      ),
    ])

    const evidences = rawEvidences.map(mapEvidenceRow)
    const evaluations = rawEvaluations.map(mapEvaluationRow)
    const valueSummaries = summarizeFiveValues(evidences, evaluations, activeTimepoint)

    const linkedSourceKeys = new Set(
      allLinkedForStudent
        .filter((r) => r.sourceId)
        .map((r) => `${r.sourceType}:${r.sourceId}`)
    )

    const suggestedSources = access.perms.canEdit
      ? await loadSuggestedSources(student, linkedSourceKeys)
      : []

    return NextResponse.json({
      success: true,
      data: {
        student: {
          id: student.id,
          studentCode: student.studentCode,
          studentName: student.studentName,
          className: student.class?.className || "",
          grade: numericGrade,
          educationLevel: levelInfo.code,
          educationLevelLabel: levelInfo.label,
          academicYearId: student.academicYearId,
          academicYearName: student.academicYear?.name || "",
        },
        timepoints,
        activeTimepoint,
        valueSummaries,
        evidences,
        suggestedSources,
        permissions: {
          canEdit: access.perms.canEdit,
          canApprove: access.perms.canApprove,
        },
      },
    })
  } catch (error: any) {
    console.error("[GET /api/student-portrait] error:", error)
    return NextResponse.json(
      { error: "Lỗi tải hồ sơ chân dung học sinh: " + (error?.message || "Unknown") },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 })
    }

    await ensureStudentPortraitSchema()

    const body = await req.json()
    const action = String(body?.action || "")
    const student = await resolveStudentRecord(body?.studentId, body?.studentCode, body?.academicYearId)
    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy học sinh" }, { status: 404 })
    }

    const access = await verifyUserAccessToStudent(session, student)
    if (!access.allowed || !access.perms.canEdit) {
      return NextResponse.json({ error: "Bạn không có quyền cập nhật hồ sơ chân dung học sinh này" }, { status: 403 })
    }

    const userId = String((session.user as any)?.id || "")
    const userName = String((session.user as any)?.name || (session.user as any)?.fullName || (session.user as any)?.email || "Giáo viên")
    const nowIso = new Date().toISOString()

    if (action === "createEvidence") {
      const title = String(body?.title || "").trim()
      if (!title) {
        return NextResponse.json({ error: "Vui lòng nhập tiêu đề minh chứng." }, { status: 400 })
      }

      const rawCodes: string[] = Array.isArray(body?.valueCodes) ? body.valueCodes : []
      const valueCodes = Array.from(
        new Set(rawCodes.filter((c) => typeof c === "string" && VALID_VALUE_CODES.has(c)))
      )
      if (valueCodes.length === 0) {
        return NextResponse.json({ error: "Vui lòng chọn ít nhất 1 trong 5 giá trị cốt lõi." }, { status: 400 })
      }

      const semester = body?.semester === "HK1" ? "HK1" : "HK2"
      const grade = extractNumericGrade(body?.grade || student.class?.grade, student.class?.className)
      const sourceType = String(body?.sourceType || "MANUAL").toUpperCase()
      const sourceId = body?.sourceId ? String(body.sourceId) : null

      if (sourceId) {
        const existing = await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id" FROM "student_portrait_evidences"
           WHERE "studentCode" = ? AND "sourceType" = ? AND "sourceId" = ?
           LIMIT 1`,
          student.studentCode,
          sourceType,
          sourceId
        )
        if (existing.length > 0) {
          return NextResponse.json(
            { error: "Minh chứng từ nguồn này đã được gắn vào hồ sơ học sinh." },
            { status: 409 }
          )
        }
      }

      const newId = `spe_${crypto.randomUUID().replace(/-/g, "")}`
      const evidenceDateIso = body?.evidenceDate ? new Date(body.evidenceDate).toISOString() : nowIso
      const description = body?.description ? String(body.description).trim() : null
      const evidenceUrl = body?.evidenceUrl ? String(body.evidenceUrl).trim() : null
      const valueCodesJson = JSON.stringify(valueCodes)

      await prisma.$executeRawUnsafe(
        `INSERT INTO "student_portrait_evidences" (
          "id", "studentId", "studentCode", "academicYearId", "academicYearName",
          "grade", "semester", "valueCodesJson", "title", "description",
          "evidenceDate", "evidenceUrl", "sourceType", "sourceId", "status",
          "createdById", "createdByName", "verifiedById", "verifiedByName", "verifiedAt",
          "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId,
        student.id,
        student.studentCode,
        student.academicYearId,
        student.academicYear?.name || null,
        grade,
        semester,
        valueCodesJson,
        title,
        description,
        evidenceDateIso,
        evidenceUrl,
        sourceType,
        sourceId,
        "VERIFIED",
        userId || null,
        userName,
        userId || null,
        userName,
        nowIso,
        nowIso,
        nowIso
      )

      const rows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_portrait_evidences" WHERE "id" = ? LIMIT 1`,
        newId
      )
      return NextResponse.json({ success: true, data: rows[0] ? mapEvidenceRow(rows[0]) : null })
    }

    if (action === "deleteEvidence") {
      const evidenceId = String(body?.evidenceId || "")
      if (!evidenceId) {
        return NextResponse.json({ error: "Thiếu mã minh chứng." }, { status: 400 })
      }
      const rows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_portrait_evidences" WHERE "id" = ? LIMIT 1`,
        evidenceId
      )
      const existing = rows[0]
      if (!existing || existing.studentCode !== student.studentCode) {
        return NextResponse.json({ error: "Không tìm thấy minh chứng." }, { status: 404 })
      }
      if (existing.status === "LOCKED" && !access.perms.canApprove) {
        return NextResponse.json({ error: "Minh chứng đã khóa bởi Ban Khảo thí, không thể xóa." }, { status: 403 })
      }

      await prisma.$executeRawUnsafe(
        `DELETE FROM "student_portrait_evidences" WHERE "id" = ?`,
        evidenceId
      )
      return NextResponse.json({ success: true })
    }

    if (action === "saveEvaluation") {
      const checkpointKey = String(body?.checkpointKey || "").trim()
      const checkpointType = body?.checkpointType === "END_OF_LEVEL" ? "END_OF_LEVEL" : "SEMESTER"
      if (!checkpointKey) {
        return NextResponse.json({ error: "Thiếu thông tin thời điểm đánh giá." }, { status: 400 })
      }

      const validated = sanitizeEvaluationInput({
        checkpointType,
        valueCode: String(body?.valueCode || ""),
        comment: String(body?.comment || ""),
        portraitLevel: body?.portraitLevel ?? null,
      })

      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 })
      }

      const numericGrade = extractNumericGrade(body?.grade || student.class?.grade, student.class?.className)
      const levelInfo = getEducationLevelFromGrade(numericGrade)

      let targetStatus = String(body?.status || "SUBMITTED").toUpperCase()
      if (!["DRAFT", "SUBMITTED", "APPROVED"].includes(targetStatus)) {
        targetStatus = "SUBMITTED"
      }
      if (targetStatus === "APPROVED" && !access.perms.canApprove) {
        targetStatus = "SUBMITTED"
      }

      const evidenceCountAtEval = Number.isFinite(Number(body?.evidenceCountAtEval))
        ? Math.max(0, Math.floor(Number(body.evidenceCountAtEval)))
        : 0

      const existingRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "id" FROM "student_value_evaluations"
         WHERE "studentCode" = ? AND "checkpointKey" = ? AND "valueCode" = ?
         LIMIT 1`,
        student.studentCode,
        checkpointKey,
        validated.valueCode
      )

      let evalId = existingRows[0]?.id as string | undefined
      if (evalId) {
        await prisma.$executeRawUnsafe(
          `UPDATE "student_value_evaluations"
           SET "comment" = ?,
               "portraitLevel" = ?,
               "evidenceCountAtEval" = ?,
               "status" = ?,
               "evaluatedById" = ?,
               "evaluatedByName" = ?,
               "approvedById" = CASE WHEN ? = 'APPROVED' THEN ? ELSE "approvedById" END,
               "approvedByName" = CASE WHEN ? = 'APPROVED' THEN ? ELSE "approvedByName" END,
               "approvedAt" = CASE WHEN ? = 'APPROVED' THEN ? ELSE "approvedAt" END,
               "updatedAt" = ?
           WHERE "id" = ?`,
          validated.comment,
          validated.portraitLevel,
          evidenceCountAtEval,
          targetStatus,
          userId || null,
          userName,
          targetStatus,
          userId || null,
          targetStatus,
          userName,
          targetStatus,
          nowIso,
          nowIso,
          evalId
        )
      } else {
        evalId = `sve_${crypto.randomUUID().replace(/-/g, "")}`
        await prisma.$executeRawUnsafe(
          `INSERT INTO "student_value_evaluations" (
            "id", "studentId", "studentCode", "academicYearId", "grade",
            "checkpointKey", "checkpointType", "semester", "educationLevel",
            "valueCode", "comment", "portraitLevel", "evidenceCountAtEval",
            "citedEvidenceIdsJson", "status", "evaluatedById", "evaluatedByName",
            "approvedById", "approvedByName", "approvedAt", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          evalId,
          student.id,
          student.studentCode,
          checkpointType === "SEMESTER" ? student.academicYearId : null,
          checkpointType === "END_OF_LEVEL" ? levelInfo.endGrade : numericGrade,
          checkpointKey,
          checkpointType,
          checkpointType === "SEMESTER" ? (body?.semester === "HK1" ? "HK1" : "HK2") : null,
          levelInfo.code,
          validated.valueCode,
          validated.comment,
          validated.portraitLevel,
          evidenceCountAtEval,
          "[]",
          targetStatus,
          userId || null,
          userName,
          targetStatus === "APPROVED" ? userId || null : null,
          targetStatus === "APPROVED" ? userName : null,
          targetStatus === "APPROVED" ? nowIso : null,
          nowIso,
          nowIso
        )
      }

      const savedRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "student_value_evaluations" WHERE "id" = ? LIMIT 1`,
        evalId
      )
      return NextResponse.json({ success: true, data: savedRows[0] ? mapEvaluationRow(savedRows[0]) : null })
    }

    return NextResponse.json({ error: "Hành động không được hỗ trợ." }, { status: 400 })
  } catch (error: any) {
    console.error("[POST /api/student-portrait] error:", error)
    return NextResponse.json(
      { error: "Lỗi lưu dữ liệu chân dung học sinh: " + (error?.message || "Unknown") },
      { status: 500 }
    )
  }
}
