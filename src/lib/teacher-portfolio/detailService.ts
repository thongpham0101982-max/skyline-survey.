import { prisma } from "@/lib/db"
import {
  getEvaluationPeriodLabel,
  resolveOfficialScoreFromEntries,
  type RawGradeEntryCandidate,
} from "@/lib/department-quality/calculations"
import { extractGradeNumber } from "@/lib/grading/vnedu-config-types"
import { getAdvisoryDeploymentConfig, normalizeGradeToken } from "@/lib/advisory/deployment-config"
import { ensureTeacherQualitySchema } from "@/lib/teacher-quality/schemaEnsure"
import { getConfirmedAchievementsForPortfolio } from "@/lib/teacher-achievements/service"
import { ensureWorkHubSchema, safeJsonParse } from "@/lib/workhub/schemaInit"
import {
  computeAdvisoryProgressSection,
  computeNpsMetrics,
  computeObservationMonthlyAndGrowth,
  computePortfolioTasksSummary,
  computeQualityProgressMetrics,
  computeSeniorityAsOf,
  deduplicateByKey,
  evaluateKpiStatusByDirection,
  getTeacherInitials,
  isPreschoolAdvisoryClass,
  summarizePortfolioKpis,
  type PairedScoreInput,
  type RawAdvisoryClassInput,
  type RawAdvisoryStudentInput,
  type RawPortfolioTaskInput,
} from "./calculations"
import { canAccessTeacherPortfolio } from "./permissions"
import { ensureTeacherPortfolioSchema } from "./schemaEnsure"
import type {
  PortfolioAchievementsSection,
  PortfolioCompetencySection,
  PortfolioDevelopmentPlanItem,
  PortfolioKpiItem,
  PortfolioNpsBatchItem,
  PortfolioObservationRecord,
  PortfolioQualityClassSubjectRow,
  PortfolioSemesterFilter,
  PortfolioSummaryRecord,
  TeacherPortfolioAccessScope,
  TeacherPortfolioDetailResponse,
} from "./types"

export class PortfolioAccessError extends Error {
  statusCode: number
  constructor(message: string, statusCode = 403) {
    super(message)
    this.name = "PortfolioAccessError"
    this.statusCode = statusCode
  }
}

const RECOGNITION_GROUP_LABELS: Record<string, string> = {
  DEPT_AWARD: "Khen thưởng Sở / Ngành",
  SYSTEM_AWARD: "Khen thưởng Hệ thống Sky-Line",
  STUDENT_COMPETITION: "Bồi dưỡng học sinh đạt giải",
  AI_TECH: "Đổi mới sáng tạo / AI & Công nghệ",
  PARENT_NPS: "Tín nhiệm PHHS (NPS)",
}

const ACHIEVEMENT_LEVEL_LABELS: Record<string, string> = {
  NHAT: "Giải Nhất",
  NHI: "Giải Nhì",
  BA: "Giải Ba",
  KHUYEN_KHICH: "Giải Khuyến khích",
  VANG: "Huy chương Vàng",
  BAC: "Huy chương Bạc",
  DONG: "Huy chương Đồng",
  KHAC: "Giải khác",
}

const QUALITY_PERIOD_OPTIONS = [
  { code: "GK1", label: "Giữa học kỳ I (GK1)" },
  { code: "CK1", label: "Cuối học kỳ I (CK1)" },
  { code: "GK2", label: "Giữa học kỳ II (GK2)" },
  { code: "CK2", label: "Cuối học kỳ II (CK2)" },
]

function formatDateVi(d?: Date | string | null): string {
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  const dd = String(dt.getDate()).padStart(2, "0")
  const mm = String(dt.getMonth() + 1).padStart(2, "0")
  const yyyy = dt.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function parsePositions(position?: string | null, positionsJson?: string | null): string[] {
  const set = new Set<string>()
  if (position && position.trim()) set.add(position.trim())
  if (positionsJson) {
    try {
      const parsed = JSON.parse(positionsJson)
      if (Array.isArray(parsed)) {
        parsed.forEach((p) => {
          if (typeof p === "string" && p.trim()) set.add(p.trim())
        })
      }
    } catch {
      positionsJson
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((p) => set.add(p))
    }
  }
  return Array.from(set)
}

export async function getTeacherPortfolioDetail(params: {
  teacherId: string
  academicYearId?: string | null
  semester?: string | null
  qualityPeriod?: string | null
  scope: TeacherPortfolioAccessScope
}): Promise<TeacherPortfolioDetailResponse> {
  const { teacherId, scope } = params

  await Promise.all([
    ensureTeacherPortfolioSchema().catch(() => {}),
    ensureTeacherQualitySchema().catch(() => {}),
    ensureWorkHubSchema().catch(() => {}),
  ])

  const [teacher, academicYears] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: teacherId },
      include: {
        user: { select: { id: true, email: true, role: true, status: true } },
        campus: { select: { id: true, campusCode: true, campusName: true } },
        departmentRel: { select: { id: true, code: true, name: true, blockCM: true } },
        departmentAssignments: {
          include: { department: { select: { id: true, code: true, name: true, blockCM: true } } },
        },
        divisionAssignments: true,
        mainSubjectRel: { select: { id: true, subjectCode: true, subjectName: true } },
      },
    }),
    prisma.academicYear.findMany({
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, status: true, startDate: true, endDate: true, isOff: true },
    }),
  ])

  if (!teacher) {
    throw new PortfolioAccessError("Không tìm thấy hồ sơ giáo viên yêu cầu.", 404)
  }

  const selectedYear =
    (params.academicYearId && academicYears.find((y) => y.id === params.academicYearId)) ||
    academicYears.find((y) => y.status === "ACTIVE" && !y.isOff) ||
    academicYears.find((y) => !y.isOff) ||
    academicYears[0]

  if (!selectedYear) {
    throw new PortfolioAccessError("Hệ thống chưa cấu hình năm học.", 404)
  }

  const academicYearId = selectedYear.id
  const semester: PortfolioSemesterFilter =
    params.semester === "HK1" || params.semester === "HK2" ? params.semester : "ALL"
  const semNums = semester === "HK1" ? [1] : semester === "HK2" ? [2] : [1, 2]

  // Fetch year-scoped homeroom & teaching assignments first so we know all campuses/orgs in this year for RBAC
  const [homeroomClasses, teachingAssignments] = await Promise.all([
    prisma.class.findMany({
      where: {
        academicYearId,
        OR: [
          { homeroomTeacherId: teacher.id },
          { homeroomTeacherId: { contains: teacher.id } },
          { teachers: { some: { teacherId: teacher.id } } },
        ],
      },
      include: {
        campus: { select: { id: true, campusCode: true, campusName: true } },
        teachers: { where: { teacherId: teacher.id } },
      },
    }),
    prisma.teachingAssignment.findMany({
      where: { teacherId: teacher.id, academicYearId, semester: { in: semNums } },
      include: {
        class: {
          include: { campus: { select: { id: true, campusCode: true, campusName: true } } },
        },
        subject: { select: { id: true, subjectCode: true, subjectName: true, evaluationType: true } },
      },
    }),
  ])

  // Build org context for RBAC check
  const campusIdSet = new Set<string>([teacher.campusId])
  homeroomClasses.forEach((c) => campusIdSet.add(c.campusId))
  teachingAssignments.forEach((ta) => {
    if (ta.class?.campusId) campusIdSet.add(ta.class.campusId)
  })

  const deptMap = new Map<string, { id: string; code: string; name: string; position: string; isPrimary: boolean; blockCM?: string | null }>()
  if (teacher.departmentRel) {
    deptMap.set(teacher.departmentRel.id, {
      id: teacher.departmentRel.id,
      code: teacher.departmentRel.code,
      name: teacher.departmentRel.name,
      position: teacher.position || "GV",
      isPrimary: true,
      blockCM: teacher.departmentRel.blockCM,
    })
  }
  for (const da of teacher.departmentAssignments || []) {
    if (da.department) {
      deptMap.set(da.department.id, {
        id: da.department.id,
        code: da.department.code,
        name: da.department.name,
        position: da.position || teacher.position || "GV",
        isPrimary: da.isPrimary || da.departmentId === teacher.departmentId,
        blockCM: da.department.blockCM,
      })
    }
  }
  const departments = Array.from(deptMap.values())
  const primaryDept = departments.find((d) => d.isPrimary) || departments[0] || null

  const access = canAccessTeacherPortfolio(scope, {
    teacherId: teacher.id,
    campusIds: Array.from(campusIdSet),
    departmentIds: departments.map((d) => d.id),
  })
  if (!access.allowed) {
    throw new PortfolioAccessError(access.reason || "Bạn không có quyền xem hồ sơ này.", 403)
  }

  const dataLimitations: string[] = []
  const now = new Date()

  // Parallel load all remaining sections from real SSM tables
  const [
    timetableSlots,
    workTasks,
    reminderRows,
    workhubMetaRows,
    workhubKpiDefs,
    workhubKpiEvals,
    obsTarget,
    hostObsSlots,
    observerRegs,
    devPlans,
    npsAssignments,
    npsResponses,
    homeroomSummaries,
    recognitions,
    teacherBadges,
    examAchievements,
    summaryRows,
    avatarRows,
    bioRows,
  ] = await Promise.all([
    prisma.timetableSlot
      .findMany({
        where: {
          academicYearId,
          semester: { in: semNums },
          teacherId: teacher.id,
        },
        select: { classId: true, subjectId: true, semester: true, weekType: true },
      })
      .catch(() => []),
    prisma.workTask
      .findMany({
        where: {
          AND: [
            {
              OR: [
                { academicYearId },
                {
                  academicYearId: null,
                  endDate: { gte: selectedYear.startDate, lte: selectedYear.endDate },
                },
              ],
            },
            {
              OR: [
                { assignedToUserId: teacher.userId },
                { collaborators: { contains: teacher.userId } },
              ],
            },
          ],
        },
        include: {
          assignedBy: { select: { fullName: true } },
          taskGroup: { select: { name: true } },
          attachments: { select: { id: true } },
        },
      })
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT dueSoonHours FROM "workhub_reminder_settings" LIMIT 1`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(
        `SELECT taskId, taskCode, workStatus, collaboratorIdsJson, progressPercent, resultSummary, evidenceLinksJson FROM "workhub_task_meta"`
      )
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT * FROM "workhub_kpi_definitions" WHERE isActive = 1`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(
        `SELECT * FROM "workhub_kpi_evaluations" WHERE targetEntityId IN (?, ?)`,
        teacher.userId,
        teacher.id
      )
      .catch(() => []),
    prisma.teacherAcademicYearTarget
      .findUnique({
        where: { teacherId_academicYearId: { teacherId: teacher.id, academicYearId } },
      })
      .catch(() => null),
    prisma.observationSlot
      .findMany({
        where: { teacherId: teacher.id, academicYearId, status: { notIn: ["CANCELLED", "REJECTED"] } },
        include: {
          registrations: {
            include: {
              teacher: { select: { teacherName: true } },
              evaluation: true,
            },
          },
        },
        orderBy: { date: "desc" },
      })
      .catch(() => []),
    prisma.observationRegistration
      .findMany({
        where: {
          teacherId: teacher.id,
          slot: { academicYearId, status: { notIn: ["CANCELLED", "REJECTED"] } },
        },
        include: {
          slot: {
            include: { teacher: { select: { teacherName: true } } },
          },
          evaluation: true,
        },
        orderBy: { registeredAt: "desc" },
      })
      .catch(() => []),
    prisma.teacherDevelopmentPlan
      .findMany({
        where: { teacherId: teacher.id, OR: [{ academicYearId }, { academicYearId: null }] },
        include: {
          mentorTeacher: { select: { teacherName: true } },
          observationEvaluation: {
            select: { slotId: true },
          },
        },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    prisma.npsSurveyAssignment
      .findMany({
        where: {
          teacherId: teacher.id,
          academicYearId,
          period: { status: { in: ["PUBLISHED", "CLOSED"] } },
        },
        include: {
          period: true,
        },
      })
      .catch(() => []),
    prisma.npsSurveyResponse
      .findMany({
        where: {
          teacherId: teacher.id,
          academicYearId,
          period: { status: { in: ["PUBLISHED", "CLOSED"] } },
        },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    homeroomClasses.length > 0
      ? prisma.summaryByClass
          .findMany({
            where: {
              classId: { in: homeroomClasses.map((c) => c.id) },
              surveyPeriod: { academicYearId },
            },
            include: {
              surveyPeriod: { select: { id: true, name: true } },
              class: { select: { className: true } },
            },
          })
          .catch(() => [])
      : Promise.resolve([]),
    prisma.teacherRecognition
      .findMany({
        where: { teacherId: teacher.id, academicYearId },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    prisma.teacherBadge
      .findMany({
        where: { teacherId: teacher.id },
        orderBy: { unlockedAt: "desc" },
      })
      .catch(() => []),
    prisma.achievement
      .findMany({
        where: {
          academicYearId,
          OR: [{ teacherId: teacher.id }, { teacherName: { contains: teacher.teacherName } }],
        },
        include: {
          exam: { select: { name: true } },
          students: {
            include: { student: { select: { studentName: true, studentCode: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(
        `SELECT * FROM "teacher_portfolio_summaries" WHERE teacherId = ? AND academicYearId = ? AND semester = ? LIMIT 1`,
        teacher.id,
        academicYearId,
        semester
      )
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(
        `SELECT avatarUrl FROM "slc_community_profiles" WHERE userId = ? LIMIT 1`,
        teacher.userId
      )
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(
        `SELECT * FROM "teacher_portfolio_profiles" WHERE teacherId = ? LIMIT 1`,
        teacher.id
      )
      .catch(() => []),
  ])

  const avatarUrl = avatarRows?.[0]?.avatarUrl ? String(avatarRows[0].avatarUrl) : null
  const bioRow = bioRows?.[0] || null

  // -------------------------------------------------------------------------
  // SECTION 1: PROFILE & ASSIGNMENTS
  // -------------------------------------------------------------------------
  const seniority = computeSeniorityAsOf(teacher.joinDate, teacher.joinYear, selectedYear.endDate)
  const positions = parsePositions(teacher.position, teacher.positions)
  const isTTCM =
    positions.some((p) => /tổ trưởng|tổ phó|ttcm|tpcm/i.test(p)) ||
    departments.some((d) => /tổ trưởng|tổ phó|ttcm|tpcm/i.test(d.position))

  const rolesInPeriod: string[] = []
  if (isTTCM) rolesInPeriod.push("TTCM/TPCM")
  if (homeroomClasses.length > 0) rolesInPeriod.push("GVCN")
  if (teachingAssignments.length > 0) rolesInPeriod.push("GVBM")
  if (rolesInPeriod.length === 0) rolesInPeriod.push(teacher.position || "GV")

  const levelSet = new Set<string>()
  homeroomClasses.forEach((c) => {
    if (c.level) levelSet.add(c.level)
  })
  teachingAssignments.forEach((ta) => {
    if (ta.class?.level) levelSet.add(ta.class.level)
  })

  // Weekly periods map by (classId, subjectId, semester)
  const weeklyMap = new Map<string, number>()
  let totalWeeklyPeriods = 0
  for (const s of timetableSlots) {
    const wt = String(s.weekType || "ALL").toUpperCase()
    const w = wt === "ODD" || wt === "EVEN" ? 0.5 : 1
    totalWeeklyPeriods += w
    const key = `${s.classId}:${s.subjectId || ""}:${s.semester}`
    weeklyMap.set(key, (weeklyMap.get(key) || 0) + w)
  }

  const historyNote =
    "SSM hiện lưu thông tin tổ chuyên môn và cơ sở ở trạng thái hiện hành; chưa có bảng nhật ký lịch sử chuyển tổ/cơ sở theo ngày hiệu lực."
  dataLimitations.push(historyNote)

  const homeroomRows = homeroomClasses.map((cls) => {
    const ids = (cls.homeroomTeacherId || "").split(",").map((s) => s.trim())
    const isPrimaryHr = ids[0] === teacher.id
    return {
      id: cls.id,
      academicYearName: selectedYear.name,
      semesterLabel: semester === "ALL" ? "Cả năm" : semester,
      campusCode: cls.campus?.campusCode || "",
      campusName: cls.campus?.campusName || "",
      classId: cls.id,
      className: cls.className,
      grade: cls.grade || "",
      level: cls.level || "",
      roleLabel: isPrimaryHr ? "GVCN chính" : "Đồng GVCN / Phụ trách",
      effectiveFrom: formatDateVi(selectedYear.startDate),
      effectiveTo: formatDateVi(selectedYear.endDate),
      sourceRoute: `/admin/classes/${cls.id}`,
    }
  })

  const subjectTeachingRows = teachingAssignments.map((ta) => {
    const key = `${ta.classId}:${ta.subjectId}:${ta.semester}`
    const wk = weeklyMap.has(key) ? Number((weeklyMap.get(key) || 0).toFixed(1)) : null
    return {
      id: ta.id,
      academicYearName: selectedYear.name,
      semester: ta.semester,
      semesterLabel: ta.semester === 1 ? "Học kỳ I" : "Học kỳ II",
      campusCode: ta.class?.campus?.campusCode || "",
      campusName: ta.class?.campus?.campusName || "",
      subjectId: ta.subjectId,
      subjectName: ta.subject?.subjectName || "",
      programLabel: ta.class?.educationSystem || "Phổ thông",
      grade: ta.class?.grade || "",
      classId: ta.classId,
      className: ta.class?.className || "",
      roleLabel: "GVBM chính",
      weeklyPeriods: wk,
      actualMonthlyPeriods: null,
      periodSourceLabel: wk !== null ? "Thời khóa biểu ban hành" : "Chưa xếp TKB",
      effectiveFrom: formatDateVi(selectedYear.startDate),
      effectiveTo: formatDateVi(selectedYear.endDate),
      sourceRoute: `/admin/teaching-assignments`,
    }
  })

  // -------------------------------------------------------------------------
  // SECTION 2: TASKS (WorkTask + workhub_task_meta)
  // -------------------------------------------------------------------------
  const dueSoonHours = Number(reminderRows?.[0]?.dueSoonHours) || 48
  const taskMetaMap = new Map<string, any>()
  for (const m of workhubMetaRows || []) {
    if (m?.taskId) taskMetaMap.set(String(m.taskId), m)
  }

  // Also include tasks where teacher.userId is in workhub_task_meta.collaboratorIdsJson
  const existingTaskIds = new Set(workTasks.map((t) => t.id))
  const extraTaskIds: string[] = []
  for (const m of workhubMetaRows || []) {
    if (!m?.taskId || existingTaskIds.has(m.taskId)) continue
    const collabs = safeJsonParse<string[]>(m.collaboratorIdsJson, [])
    if (collabs.includes(teacher.userId)) extraTaskIds.push(m.taskId)
  }
  const extraWorkTasks =
    extraTaskIds.length > 0
      ? await prisma.workTask
          .findMany({
            where: {
              id: { in: extraTaskIds },
              OR: [
                { academicYearId },
                {
                  academicYearId: null,
                  endDate: { gte: selectedYear.startDate, lte: selectedYear.endDate },
                },
              ],
            },
            include: {
              assignedBy: { select: { fullName: true } },
              taskGroup: { select: { name: true } },
              attachments: { select: { id: true } },
            },
          })
          .catch(() => [])
      : []

  const allRawTasks: RawPortfolioTaskInput[] = [...workTasks, ...extraWorkTasks].map((wt) => {
    const meta = taskMetaMap.get(wt.id)
    const collabFromMeta = safeJsonParse<string[]>(meta?.collaboratorIdsJson, [])
    const collabFromCol = wt.collaborators
      ? wt.collaborators
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : []
    const evidenceLinks = safeJsonParse<any[]>(meta?.evidenceLinksJson, [])
    const isSelf = scope.userId === teacher.userId
    const isAssignerOrMgr = scope.userId === wt.assignedById || scope.canEditSummary

    return {
      id: wt.id,
      taskCode: meta?.taskCode || null,
      title: wt.title,
      category: wt.category,
      taskGroupName: wt.taskGroup?.name || null,
      assignedToUserId: wt.assignedToUserId,
      collaboratorIds: Array.from(new Set([...collabFromMeta, ...collabFromCol])),
      assignedByName: wt.assignedBy?.fullName || "Quản lý",
      startDate: wt.startDate,
      endDate: wt.endDate,
      progress: wt.progress,
      workStatus: meta?.workStatus || null,
      acceptanceStatus: wt.acceptanceStatus,
      progressPercent: meta?.progressPercent ?? null,
      resultSummary: meta?.resultSummary || wt.staffNote || null,
      evidenceCount: (wt.attachments?.length || 0) + evidenceLinks.length,
      updatedAt: wt.updatedAt,
      completedAt: wt.completedAt,
      acceptedAt: wt.acceptedAt,
      sourceRoute: scope.roleTier === "TEACHER_SELF" ? `/teacher/tasks` : `/admin/tasks?taskId=${wt.id}`,
      canOpen: true,
      canUpdate: isSelf || scope.roleTier === "SYSTEM_ADMIN",
      canApprove: isAssignerOrMgr && wt.assignedById === scope.userId,
    }
  })

  const taskSummary = computePortfolioTasksSummary({
    tasks: allRawTasks,
    teacherUserId: teacher.userId,
    dueSoonHours,
    now,
  })

  // -------------------------------------------------------------------------
  // SECTION 3: KPIs (WorkHub KPIs + Observation Academic Year Target)
  // -------------------------------------------------------------------------
  const kpiDefMap = new Map<string, any>()
  for (const d of workhubKpiDefs || []) {
    if (d?.id) kpiDefMap.set(String(d.id), d)
  }

  const kpiItems: PortfolioKpiItem[] = []
  for (const ev of workhubKpiEvals || []) {
    const def = kpiDefMap.get(String(ev.kpiId))
    const direction: PortfolioKpiItem["direction"] =
      def?.direction === "LOWER_IS_BETTER"
        ? "LOWER_IS_BETTER"
        : def?.direction === "WITHIN_RANGE"
          ? "WITHIN_RANGE"
          : "HIGHER_IS_BETTER"
    const dirLabel =
      direction === "LOWER_IS_BETTER"
        ? "Càng thấp càng tốt"
        : direction === "WITHIN_RANGE"
          ? "Trong khoảng chuẩn"
          : "Càng cao càng tốt"
    const isLocked = ev.status === "CONFIRMED" || ev.status === "LOCKED"
    const actualVal = ev.actualValue !== null && ev.actualValue !== undefined ? Number(ev.actualValue) : null
    const targetVal = def?.targetValue !== undefined && def?.targetValue !== null ? Number(def.targetValue) : null
    const unit = String(def?.unit || "%")

    const evaluated = evaluateKpiStatusByDirection({
      actualValue: actualVal,
      targetValue: targetVal,
      passThreshold: def?.passThreshold !== undefined ? Number(def.passThreshold) : null,
      warningThreshold: def?.warningThreshold !== undefined ? Number(def.warningThreshold) : null,
      direction,
      isLocked,
    })

    kpiItems.push({
      id: String(ev.id),
      kpiCode: String(def?.kpiCode || ev.kpiId),
      name: String(def?.name || "Chỉ tiêu KPI"),
      sourceType: "WORKHUB_KPI",
      unit,
      formulaDescription: String(def?.purpose || def?.formulaType || "Theo cấu hình WorkHub"),
      direction,
      directionLabel: dirLabel,
      weight: def?.weight !== null && def?.weight !== undefined ? Number(def.weight) : null,
      targetValue: targetVal,
      targetDisplay: targetVal !== null ? `${targetVal} ${unit}` : "Chưa giao",
      actualValue: actualVal,
      actualDisplay: actualVal !== null ? `${actualVal} ${unit}` : "Chưa có dữ liệu",
      numerator: ev.numeratorValue !== null && ev.numeratorValue !== undefined ? Number(ev.numeratorValue) : null,
      denominator: ev.denominatorValue !== null && ev.denominatorValue !== undefined ? Number(ev.denominatorValue) : null,
      evidenceNote: ev.manualEvidenceNote || null,
      periodKey: String(ev.periodKey || selectedYear.name),
      periodLabel: String(ev.periodLabel || selectedYear.name),
      deadline: def?.effectiveTo ? formatDateVi(def.effectiveTo) : null,
      evaluationStatus: evaluated.status,
      evaluationStatusLabel: evaluated.label,
      lockStatus: isLocked ? "LOCKED" : "PROVISIONAL",
      lockStatusLabel: isLocked ? "Đã chốt" : "Tạm tính",
      evaluatorName: ev.confirmedByName || def?.evaluatorNote || null,
      updatedAt: ev.updatedAt ? new Date(ev.updatedAt).toISOString() : null,
      sourceRoute: "/admin/workhub/kpis",
    })
  }

  // Also add structured Observation Target from TeacherAcademicYearTarget if configured
  const approvedTaughtCount = hostObsSlots.reduce((acc, s) => {
    const approved = (s.registrations || []).some((r) => r.isApproved)
    return acc + (approved ? (s.isDoublePeriod ? 2 : 1) : 0)
  }, 0)
  const approvedObservedCount = observerRegs.reduce((acc, r) => {
    return acc + (r.isApproved ? (r.slot?.isDoublePeriod ? 2 : 1) : 0)
  }, 0)

  if (obsTarget && obsTarget.requiredTaught > 0) {
    const st = evaluateKpiStatusByDirection({
      actualValue: approvedTaughtCount,
      targetValue: obsTarget.requiredTaught,
      direction: "HIGHER_IS_BETTER",
      isLocked: false,
    })
    kpiItems.push({
      id: `obs_taught_${obsTarget.id}`,
      kpiCode: "DG-DAY",
      name: "Định mức tiết dạy được dự giờ",
      sourceType: "OBSERVATION_TARGET",
      unit: `tiết/${obsTarget.taughtUnit || "năm"}`,
      formulaDescription: "Số tiết GV đứng lớp đã có phiếu dự giờ được duyệt",
      direction: "HIGHER_IS_BETTER",
      directionLabel: "Càng cao càng tốt",
      weight: null,
      targetValue: obsTarget.requiredTaught,
      targetDisplay: `${obsTarget.requiredTaught} tiết/${obsTarget.taughtUnit || "năm"}`,
      actualValue: approvedTaughtCount,
      actualDisplay: `${approvedTaughtCount} tiết`,
      numerator: approvedTaughtCount,
      denominator: obsTarget.requiredTaught,
      evidenceNote: obsTarget.observeeType || null,
      periodKey: selectedYear.name,
      periodLabel: selectedYear.name,
      deadline: formatDateVi(selectedYear.endDate),
      evaluationStatus: st.status,
      evaluationStatusLabel: st.label,
      lockStatus: "PROVISIONAL",
      lockStatusLabel: "Đang theo dõi",
      evaluatorName: "TTCM / BGH",
      updatedAt: obsTarget.confirmedAt ? obsTarget.confirmedAt.toISOString() : null,
      sourceRoute: "/admin/tong-hop-du-gio",
    })
  }

  if (obsTarget && obsTarget.requiredObserved > 0) {
    const st = evaluateKpiStatusByDirection({
      actualValue: approvedObservedCount,
      targetValue: obsTarget.requiredObserved,
      direction: "HIGHER_IS_BETTER",
      isLocked: false,
    })
    kpiItems.push({
      id: `obs_go_${obsTarget.id}`,
      kpiCode: "DG-DU",
      name: "Định mức tiết đi dự giờ đồng nghiệp",
      sourceType: "OBSERVATION_TARGET",
      unit: `tiết/${obsTarget.observedUnit || "tháng"}`,
      formulaDescription: "Số tiết GV đi dự giờ đồng nghiệp đã được duyệt",
      direction: "HIGHER_IS_BETTER",
      directionLabel: "Càng cao càng tốt",
      weight: null,
      targetValue: obsTarget.requiredObserved,
      targetDisplay: `${obsTarget.requiredObserved} tiết/${obsTarget.observedUnit || "tháng"}`,
      actualValue: approvedObservedCount,
      actualDisplay: `${approvedObservedCount} tiết`,
      numerator: approvedObservedCount,
      denominator: obsTarget.requiredObserved,
      evidenceNote: obsTarget.observerType || null,
      periodKey: selectedYear.name,
      periodLabel: selectedYear.name,
      deadline: formatDateVi(selectedYear.endDate),
      evaluationStatus: st.status,
      evaluationStatusLabel: st.label,
      lockStatus: "PROVISIONAL",
      lockStatusLabel: "Đang theo dõi",
      evaluatorName: "TTCM / BGH",
      updatedAt: obsTarget.confirmedAt ? obsTarget.confirmedAt.toISOString() : null,
      sourceRoute: "/admin/tong-hop-du-gio",
    })
  }

  const kpiSummary = summarizePortfolioKpis(kpiItems)
  const kpiSourceConnected = kpiItems.length > 0 || (workhubKpiDefs?.length || 0) > 0

  // -------------------------------------------------------------------------
  // SECTION 4: COMPETENCY, OBSERVATIONS (11 CRITERIA) & DEVELOPMENT PLANS
  // -------------------------------------------------------------------------
  const obsRecords: PortfolioObservationRecord[] = []
  const approvedScores: number[] = []

  for (const slot of hostObsSlots) {
    if (!slot.registrations || slot.registrations.length === 0) {
      obsRecords.push({
        slotId: slot.id,
        registrationId: null,
        evaluationId: null,
        role: "HOST",
        date: slot.date.toISOString(),
        dateVi: formatDateVi(slot.date),
        timeRange: `${slot.startTime}–${slot.endTime}`,
        isDoublePeriod: slot.isDoublePeriod,
        periodWeight: slot.isDoublePeriod ? 2 : 1,
        campusName: slot.campusName || teacher.campus?.campusName || "",
        className: slot.className || slot.grade || "",
        subjectName: slot.subjectName,
        topic: slot.topic,
        observerName: null,
        hostName: teacher.teacherName,
        status: slot.status,
        statusLabel: "Đã đăng ký tiết dạy",
        isApproved: false,
        criteriaScores: [],
        totalScore: null,
        overallRating: null,
        strengths: null,
        improvements: null,
        generalComment: null,
        followUpNote: null,
        sourceRoute: "/admin/du-gio",
      })
      continue
    }

    for (const reg of slot.registrations) {
      const ev = reg.evaluation
      const criteriaScores = ev
        ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((idx) => ({
            index: idx,
            score: (ev as any)[`score${idx}`] !== null && (ev as any)[`score${idx}`] !== undefined
              ? Number((ev as any)[`score${idx}`])
              : null,
          }))
        : []
      if (reg.isApproved && ev?.totalScore !== null && ev?.totalScore !== undefined) {
        approvedScores.push(Number(ev.totalScore))
      }

      obsRecords.push({
        slotId: slot.id,
        registrationId: reg.id,
        evaluationId: ev?.id || null,
        role: "HOST",
        date: slot.date.toISOString(),
        dateVi: formatDateVi(slot.date),
        timeRange: `${slot.startTime}–${slot.endTime}`,
        isDoublePeriod: slot.isDoublePeriod,
        periodWeight: slot.isDoublePeriod ? 2 : 1,
        campusName: slot.campusName || teacher.campus?.campusName || "",
        className: slot.className || slot.grade || "",
        subjectName: slot.subjectName,
        topic: slot.topic,
        observerName: reg.teacher?.teacherName || "Người dự giờ",
        hostName: teacher.teacherName,
        status: reg.isApproved ? "APPROVED" : ev ? "PENDING_APPROVAL" : "REGISTERED",
        statusLabel: reg.isApproved ? "Đã duyệt" : ev ? "Chờ duyệt phiếu" : "Chưa chấm phiếu",
        isApproved: reg.isApproved,
        criteriaScores,
        totalScore: ev?.totalScore ?? null,
        overallRating: ev?.overallRating || null,
        strengths: ev?.strengths || null,
        improvements: ev?.improvements || null,
        generalComment: ev?.generalComment || null,
        followUpNote: ev?.reEvaluationNote || ev?.teacherFeedback || null,
        sourceRoute: "/admin/tong-hop-du-gio",
      })
    }
  }

  const slotLookup = new Map(hostObsSlots.map((s) => [s.id, s]))
  const devPlanItems: PortfolioDevelopmentPlanItem[] = devPlans.map((dp) => {
    const linkedSlot = dp.observationSlotId ? slotLookup.get(dp.observationSlotId) : null
    const statusLabel =
      dp.status === "COMPLETED"
        ? "Hoàn thành"
        : dp.status === "IN_PROGRESS"
          ? "Đang thực hiện"
          : "Chưa bắt đầu"
    return {
      id: dp.id,
      improvementNeeds: dp.improvementNeeds,
      developmentActivity: dp.developmentActivity,
      activityType: dp.activityType || null,
      mentorName: dp.mentorTeacher?.teacherName || dp.mentorName || null,
      dueDate: dp.dueDate ? formatDateVi(dp.dueDate) : null,
      status: dp.status,
      statusLabel,
      applicationNotes: dp.applicationNotes || dp.postCoachingNotes || null,
      outcomeRating: dp.outcomeRating || null,
      nextSupportNeeds: dp.nextSupportNeeds || null,
      completedAt: dp.completedAt ? formatDateVi(dp.completedAt) : null,
      linkedObservationDate: linkedSlot ? formatDateVi(linkedSlot.date) : null,
      linkedObservationTopic: linkedSlot ? linkedSlot.topic : null,
    }
  })

  const obsAnalytics = computeObservationMonthlyAndGrowth({
    academicYearStart: selectedYear.startDate,
    academicYearEnd: selectedYear.endDate,
    hostRecords: obsRecords,
    observerRegs: observerRegs.map((r) => ({
      date: r.slot?.date || r.registeredAt,
      isDoublePeriod: Boolean(r.slot?.isDoublePeriod),
      isApproved: Boolean(r.isApproved),
      hasEvaluation: Boolean(r.evaluation),
    })),
    plannedTaught: obsTarget && obsTarget.requiredTaught > 0 ? obsTarget.requiredTaught : null,
    plannedTaughtUnit: obsTarget?.taughtUnit || null,
    plannedObserved: obsTarget && obsTarget.requiredObserved > 0 ? obsTarget.requiredObserved : null,
    plannedObservedUnit: obsTarget?.observedUnit || null,
    now,
  })

  const competency: PortfolioCompetencySection = {
    hasCompetencyRubric: false,
    competencyStatusMessage:
      "Chưa có đánh giá/khung đánh giá năng lực giáo viên theo vai trò trong SSM. Hồ sơ hiển thị minh chứng thực tế từ các phiếu dự giờ đã duyệt và kế hoạch bồi dưỡng chuyên môn.",
    competencyLevels: [],
    observations: {
      plannedTaught: obsTarget && obsTarget.requiredTaught > 0 ? obsTarget.requiredTaught : null,
      plannedTaughtUnit: obsTarget?.taughtUnit || null,
      plannedObserved: obsTarget && obsTarget.requiredObserved > 0 ? obsTarget.requiredObserved : null,
      plannedObservedUnit: obsTarget?.observedUnit || null,
      taughtTotalCount: hostObsSlots.reduce((acc, s) => acc + (s.isDoublePeriod ? 2 : 1), 0),
      taughtApprovedCount: approvedTaughtCount,
      observedTotalCount: observerRegs.reduce((acc, r) => acc + (r.slot?.isDoublePeriod ? 2 : 1), 0),
      observedApprovedCount: approvedObservedCount,
      monthsPassedTaught: obsAnalytics.monthsPassedTaught,
      monthsPassedObserved: obsAnalytics.monthsPassedObserved,
      elapsedMonthsCount: obsAnalytics.elapsedMonthsCount,
      latestDateVi: obsRecords[0]?.dateVi || null,
      averageApprovedScore:
        approvedScores.length > 0
          ? Number((approvedScores.reduce((a, b) => a + b, 0) / approvedScores.length).toFixed(2))
          : null,
      growthDeltaScore: obsAnalytics.growthDeltaScore,
      excellentCount: obsAnalytics.excellentCount,
      goodCount: obsAnalytics.goodCount,
      monthlyStats: obsAnalytics.monthlyStats,
      growthSeries: obsAnalytics.growthSeries,
      criteriaProfile: obsAnalytics.criteriaProfile,
      records: obsRecords,
    },
    developmentPlans: devPlanItems,
  }

  // -------------------------------------------------------------------------
  // SECTION 5: TEACHING QUALITY & STUDENT PROGRESS (Reusing department-quality)
  // -------------------------------------------------------------------------
  const assignedClassIds = Array.from(new Set(teachingAssignments.map((ta) => ta.classId)))
  const assignedSubjectIds = Array.from(new Set(teachingAssignments.map((ta) => ta.subjectId)))

  const [studentsInClasses, gradeEntries] =
    assignedClassIds.length > 0 && assignedSubjectIds.length > 0
      ? await Promise.all([
          prisma.student
            .findMany({
              where: { academicYearId, classId: { in: assignedClassIds }, status: "ACTIVE" },
              select: { id: true, studentCode: true, studentName: true, classId: true },
            })
            .catch(() => []),
          prisma.subjectGradeEntry
            .findMany({
              where: {
                academicYearId,
                classId: { in: assignedClassIds },
                subjectId: { in: assignedSubjectIds },
              },
              select: {
                id: true,
                studentId: true,
                subjectId: true,
                classId: true,
                academicYearId: true,
                evaluationPeriod: true,
                configType: true,
                sourceType: true,
                teacherId: true,
                componentScores: true,
                compositeScore: true,
                ratingValue: true,
                remark: true,
                updatedAt: true,
              },
            })
            .catch(() => []),
        ])
      : [[], []]

  // Determine available periods with data
  const periodCounts = new Map<string, number>()
  for (const ge of gradeEntries) {
    const p = String(ge.evaluationPeriod || "").toUpperCase().trim()
    periodCounts.set(p, (periodCounts.get(p) || 0) + 1)
  }

  const availablePeriods = QUALITY_PERIOD_OPTIONS.map((opt) => ({
    code: opt.code,
    label: opt.label,
    hasData: (periodCounts.get(opt.code) || 0) > 0,
  }))

  const defaultPeriod =
    (params.qualityPeriod && QUALITY_PERIOD_OPTIONS.some((o) => o.code === params.qualityPeriod)
      ? params.qualityPeriod
      : null) ||
    (semester === "HK1"
      ? periodCounts.get("CK1")
        ? "CK1"
        : "GK1"
      : semester === "HK2"
        ? periodCounts.get("CK2")
          ? "CK2"
          : "GK2"
        : [...QUALITY_PERIOD_OPTIONS].reverse().find((o) => (periodCounts.get(o.code) || 0) > 0)?.code || "GK1")

  // Group entries by (studentId, subjectId)
  const entriesByStudentSubject = new Map<string, RawGradeEntryCandidate[]>()
  for (const ge of gradeEntries) {
    const key = `${ge.studentId}:${ge.subjectId}`
    const arr = entriesByStudentSubject.get(key) || []
    arr.push(ge)
    entriesByStudentSubject.set(key, arr)
  }

  const studentsByClass = new Map<string, typeof studentsInClasses>()
  for (const st of studentsInClasses) {
    const arr = studentsByClass.get(st.classId) || []
    arr.push(st)
    studentsByClass.set(st.classId, arr)
  }

  // Deduplicate class-subject pairs for this teacher
  const uniqueClassSubjects = deduplicateByKey(teachingAssignments, (ta) => `${ta.classId}:${ta.subjectId}`)
  const qualityRows: PortfolioQualityClassSubjectRow[] = []
  const allOverallPairedInputs: PairedScoreInput[] = []
  const distinctSubjectIds = new Set<string>()

  for (const ta of uniqueClassSubjects) {
    distinctSubjectIds.add(ta.subjectId)
    const clsStudents = studentsByClass.get(ta.classId) || []
    const gradeNumber = extractGradeNumber(ta.class?.grade || ta.class?.className || "")
    const pairInputs: PairedScoreInput[] = []

    for (const st of clsStudents) {
      const candidates = entriesByStudentSubject.get(`${st.id}:${ta.subjectId}`) || []
      const currentRes = resolveOfficialScoreFromEntries({
        entries: candidates,
        targetPeriod: defaultPeriod,
        gradeNumber,
      })
      const baselineRes = resolveOfficialScoreFromEntries({
        entries: candidates,
        targetPeriod: "KSDN",
        gradeNumber,
      })

      const rowInput: PairedScoreInput = {
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        className: ta.class?.className || "",
        subjectName: ta.subject?.subjectName || "",
        baselineScore: baselineRes.score,
        currentScore: currentRes.score,
      }
      pairInputs.push(rowInput)
      allOverallPairedInputs.push(rowInput)
    }

    const m = computeQualityProgressMetrics(pairInputs, 5.0)
    qualityRows.push({
      key: `${ta.classId}:${ta.subjectId}`,
      campusId: ta.class?.campusId || teacher.campusId,
      campusCode: ta.class?.campus?.campusCode || "",
      campusName: ta.class?.campus?.campusName || "",
      classId: ta.classId,
      className: ta.class?.className || "",
      grade: ta.class?.grade || "",
      level: ta.class?.level || "",
      subjectId: ta.subjectId,
      subjectName: ta.subject?.subjectName || "",
      evaluationType: ta.subject?.evaluationType || "SCORE",
      assignmentContext: `GVBM chính • HK${ta.semester}`,
      totalStudentsInScope: clsStudents.length,
      validResultCount: m.validResultCount,
      standardMetCount: m.standardMetCount,
      standardMetRate: m.standardMetRate,
      standardMetLabel: "Đạt ≥ 5,0",
      scoreDistribution: m.scoreDistribution,
      pairedCount: m.pairedCount,
      improvedCount: m.improvedCount,
      unchangedCount: m.unchangedCount,
      declinedCount: m.declinedCount,
      missingPairCount: m.missingPairCount,
      improvedRate: m.improvedRate,
      improvedDisplay: m.improvedDisplay,
      baselineStdDev: m.baselineStdDev,
      currentStdDev: m.currentStdDev,
      hasBaselineComparison: m.pairedCount > 0,
      students: scope.canViewStudentDetails ? m.students : [],
    })
  }

  // Deduplicate if single subject across multiple classes; keep HS-môn if multiple subjects
  const dedupedOverallInputs =
    distinctSubjectIds.size <= 1
      ? deduplicateByKey(allOverallPairedInputs, (r) => r.studentId)
      : deduplicateByKey(allOverallPairedInputs, (r) => `${r.studentId}:${r.subjectName}`)
  const overallQuality = computeQualityProgressMetrics(dedupedOverallInputs, 5.0)

  // -------------------------------------------------------------------------
  // SECTION 5B: GVCN ACADEMIC ADVISORY PROGRESS (Tỷ lệ HS tiến bộ sau cố vấn)
  // -------------------------------------------------------------------------
  const nonPreschoolHomerooms = homeroomClasses.filter((cls) => !isPreschoolAdvisoryClass(cls))
  const deployCfg =
    nonPreschoolHomerooms.length > 0
      ? await getAdvisoryDeploymentConfig(academicYearId).catch(() => null)
      : null
  const deployedGrades = deployCfg?.deployedGrades || []

  const advisoryClassIds = new Set<string>()
  let advisoryRawStudents: RawAdvisoryStudentInput[] = []

  if (nonPreschoolHomerooms.length > 0) {
    const candidateHrClassIds = nonPreschoolHomerooms.map((c) => c.id)
    const hrStudents = await prisma.student
      .findMany({
        where: {
          academicYearId,
          classId: { in: candidateHrClassIds },
          status: "ACTIVE",
        },
        select: { id: true, studentCode: true, studentName: true, classId: true },
        orderBy: { studentName: "asc" },
      })
      .catch(() => [])

    const hrStudentIds = hrStudents.map((s) => s.id)
    const hrPlaceholders = hrStudentIds.map(() => "?").join(",")

    const [
      advGoals,
      advGoalMetaRows,
      advTrackingLogs,
      advTermEvals,
      advConsultLogs,
      advStatuses,
    ] =
      hrStudentIds.length > 0
        ? await Promise.all([
            prisma.studentGoal
              .findMany({
                where: { studentId: { in: hrStudentIds }, academicYearId },
                select: { id: true, studentId: true, achievementLevel: true },
              })
              .catch(() => []),
            prisma
              .$queryRawUnsafe<Array<{ goalId?: string | null; studentId?: string | null; progressOutcome?: string | null }>>(
                `SELECT "goalId", "studentId", "progressOutcome" FROM "StudentGoalMeta" WHERE "studentId" IN (${hrPlaceholders})`,
                ...hrStudentIds
              )
              .catch(() => []),
            prisma.studentGoalTrackingLog
              .findMany({
                where: { studentId: { in: hrStudentIds }, academicYearId },
                select: { studentId: true, progressStatus: true },
              })
              .catch(() => []),
            prisma.studentTermEvaluation
              .findMany({
                where: { studentId: { in: hrStudentIds }, academicYearId },
                select: { studentId: true, term: true, goalCompletionLevel: true },
                orderBy: { updatedAt: "desc" },
              })
              .catch(() => []),
            prisma.academicConsultationLog
              .findMany({
                where: { studentId: { in: hrStudentIds }, academicYearId },
                select: {
                  studentId: true,
                  meetingDate: true,
                  notes: true,
                  content: true,
                  status: true,
                },
                orderBy: { meetingDate: "desc" },
              })
              .catch(() => []),
            prisma.studentAdvisoryStatus
              .findMany({
                where: { studentId: { in: hrStudentIds }, academicYearId },
                select: { studentId: true, statusColor: true },
              })
              .catch(() => []),
          ])
        : [[], [], [], [], [], []]

    const goalMetaByGoalId = new Map<string, string | null>()
    for (const m of advGoalMetaRows || []) {
      if (m?.goalId) goalMetaByGoalId.set(String(m.goalId), m.progressOutcome || null)
    }

    const goalsBySt = new Map<string, Array<{ achievementLevel?: string | null; progressOutcome?: string | null }>>()
    for (const g of advGoals) {
      const arr = goalsBySt.get(g.studentId) || []
      arr.push({
        achievementLevel: g.achievementLevel,
        progressOutcome: goalMetaByGoalId.get(g.id) || null,
      })
      goalsBySt.set(g.studentId, arr)
    }

    const trackingBySt = new Map<string, Array<{ progressStatus?: string | null }>>()
    for (const t of advTrackingLogs || []) {
      const arr = trackingBySt.get(t.studentId) || []
      arr.push({ progressStatus: t.progressStatus })
      trackingBySt.set(t.studentId, arr)
    }

    const evalsBySt = new Map<string, Array<{ term?: string | null; goalCompletionLevel?: number | null }>>()
    for (const ev of advTermEvals) {
      const arr = evalsBySt.get(ev.studentId) || []
      arr.push({ term: ev.term, goalCompletionLevel: ev.goalCompletionLevel })
      evalsBySt.set(ev.studentId, arr)
    }

    const consultsBySt = new Map<
      string,
      Array<{ meetingDate?: Date | string | null; notes?: string | null; content?: string | null; status?: string | null }>
    >()
    for (const c of advConsultLogs) {
      const arr = consultsBySt.get(c.studentId) || []
      arr.push({
        meetingDate: c.meetingDate,
        notes: c.notes,
        content: c.content,
        status: c.status,
      })
      consultsBySt.set(c.studentId, arr)
    }

    const statusBySt = new Map<string, string>()
    for (const s of advStatuses) {
      statusBySt.set(s.studentId, s.statusColor)
    }

    const classHasAdvisoryActivity = new Set<string>()
    for (const st of hrStudents) {
      if (
        (goalsBySt.get(st.id)?.length || 0) > 0 ||
        (consultsBySt.get(st.id)?.length || 0) > 0 ||
        (trackingBySt.get(st.id)?.length || 0) > 0 ||
        (evalsBySt.get(st.id)?.length || 0) > 0
      ) {
        classHasAdvisoryActivity.add(st.classId)
      }
    }

    for (const cls of nonPreschoolHomerooms) {
      const gradeTok = normalizeGradeToken(cls.grade, cls.className)
      const inDeployedScope =
        deployedGrades.length === 0 ||
        deployedGrades.includes(gradeTok) ||
        classHasAdvisoryActivity.has(cls.id)
      if (inDeployedScope) {
        advisoryClassIds.add(cls.id)
      }
    }

    advisoryRawStudents = hrStudents
      .filter((st) => advisoryClassIds.has(st.classId))
      .map((st) => ({
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        classId: st.classId,
        goals: goalsBySt.get(st.id) || [],
        trackingLogs: trackingBySt.get(st.id) || [],
        termEvaluations: evalsBySt.get(st.id) || [],
        consultationLogs: consultsBySt.get(st.id) || [],
        statusColor: statusBySt.get(st.id) || null,
      }))
  }

  // Enrich homeroomRows with isAdvisoryAssigned flag
  const enrichedHomeroomRows = homeroomRows.map((hr) => ({
    ...hr,
    isAdvisoryAssigned: advisoryClassIds.has(hr.classId),
  }))

  const advisoryClassesInput: RawAdvisoryClassInput[] = nonPreschoolHomerooms
    .filter((cls) => advisoryClassIds.has(cls.id))
    .map((cls) => ({
      classId: cls.id,
      className: cls.className,
      campusId: cls.campusId,
      campusCode: cls.campus?.campusCode || "",
      campusName: cls.campus?.campusName || "",
      grade: cls.grade || "",
      level: cls.level || "",
    }))

  const advisoryProgress = computeAdvisoryProgressSection({
    classes: advisoryClassesInput,
    students: advisoryRawStudents,
    deployedGrades,
    appliedTerm: semester === "ALL" ? "" : semester,
    appliedTermLabel:
      semester === "HK1" ? "Học kỳ I" : semester === "HK2" ? "Học kỳ II" : `Cả năm ${selectedYear.name}`,
    canViewStudentDetails: scope.canViewStudentDetails,
    sourceRoute:
      scope.actorTeacherId === teacher.id ? "/teacher/co-van-hoc-tap" : "/admin/co-van-hoc-tap",
  })

  // -------------------------------------------------------------------------
  // SECTION 6: NPS & HOMEROOM FEEDBACK
  // -------------------------------------------------------------------------
  const npsResponsesByAssignment = new Map<string, typeof npsResponses>()
  for (const r of npsResponses) {
    const arr = npsResponsesByAssignment.get(r.assignmentId) || []
    arr.push(r)
    npsResponsesByAssignment.set(r.assignmentId, arr)
  }

  // Lookup class & subject names for NPS assignments
  const npsClassIds = Array.from(new Set(npsAssignments.map((a) => a.classId).filter(Boolean)))
  const npsSubjectIds = Array.from(new Set(npsAssignments.map((a) => a.subjectId).filter(Boolean) as string[]))
  const [npsClasses, npsSubjects] = await Promise.all([
    npsClassIds.length > 0
      ? prisma.class.findMany({ where: { id: { in: npsClassIds } }, select: { id: true, className: true } })
      : Promise.resolve([]),
    npsSubjectIds.length > 0
      ? prisma.subject.findMany({ where: { id: { in: npsSubjectIds } }, select: { id: true, subjectName: true } })
      : Promise.resolve([]),
  ])
  const npsClassMap = new Map(npsClasses.map((c) => [c.id, c.className]))
  const npsSubjectMap = new Map(npsSubjects.map((s) => [s.id, s.subjectName]))

  const npsBatches: PortfolioNpsBatchItem[] = npsAssignments.map((asgn) => {
    const resps = npsResponsesByAssignment.get(asgn.id) || []
    const minSample = asgn.period?.minSampleSize || 5
    const eligible = asgn.isEligibleToPublish || resps.length >= minSample
    const metrics = computeNpsMetrics(resps.map((r) => r.npsScore))
    const criteriaAvg =
      resps.length > 0
        ? Number((resps.reduce((a, r) => a + r.criteriaAverage, 0) / resps.length).toFixed(2))
        : null

    const className = npsClassMap.get(asgn.classId) || null
    const subjectName = asgn.subjectId ? npsSubjectMap.get(asgn.subjectId) || null : null

    return {
      periodId: asgn.periodId,
      periodCode: asgn.period?.code || "",
      periodTitle: asgn.period?.title || "Đợt khảo sát NPS",
      semester: asgn.period?.semester || "ALL",
      roleType: asgn.roleType,
      scopeLabel: `${asgn.roleType}${className ? ` • ${className}` : ""}${subjectName ? ` • ${subjectName}` : ""}`,
      className,
      subjectName,
      responseCount: metrics.responseCount,
      minSampleSize: minSample,
      isEligibleToShowBreakdown: eligible,
      promoterCount: eligible ? metrics.promoterCount : 0,
      passiveCount: eligible ? metrics.passiveCount : 0,
      detractorCount: eligible ? metrics.detractorCount : 0,
      promoterRate: eligible ? metrics.promoterRate : null,
      passiveRate: eligible ? metrics.passiveRate : null,
      detractorRate: eligible ? metrics.detractorRate : null,
      npsScore: eligible ? metrics.npsScore : null,
      criteriaAverage: eligible ? criteriaAvg : null,
      comments:
        eligible && scope.canViewSurveyComments
          ? resps
              .filter((r) => r.comment && r.comment.trim())
              .map((r) => ({
                id: r.id,
                topic: r.feedbackTopic || null,
                comment: r.comment!.trim(),
                createdAt: r.createdAt.toISOString(),
              }))
          : [],
    }
  })

  const overallNpsMetrics = computeNpsMetrics(npsResponses.map((r) => r.npsScore))

  // -------------------------------------------------------------------------
  // SECTION 7: ACHIEVEMENTS (Unified confirmed achievements + Legacy awards)
  // -------------------------------------------------------------------------
  const unifiedConfirmedAchievements = await getConfirmedAchievementsForPortfolio(
    teacher.id,
    academicYearId
  ).catch(() => [])

  const linkedUnifiedSourceIds = new Set(
    unifiedConfirmedAchievements
      .filter((u) => u.groupType === "BOI_DUONG" && u.sourceStudentAchievementId)
      .map((u) => u.sourceStudentAchievementId as string)
  )

  const teacherAwards: PortfolioAchievementsSection["teacherAwards"] = [
    ...unifiedConfirmedAchievements
      .filter((u) => u.groupType !== "BOI_DUONG")
      .map((u) => ({
        id: u.id,
        groupType: u.groupType,
        groupLabel: u.groupLabel,
        achievementType: u.achievementType || null,
        title: u.title,
        issuingAuthority: u.recognizingUnit || null,
        awardScope: u.recognitionLevel || u.applicationScope || null,
        eventBatch: u.decisionNumber || null,
        recordedDate: u.recordedDate || null,
        resultSummary: u.resultSummary || u.workSummary || null,
        academicYearName: selectedYear.name,
        source: "RECOGNITION" as const,
      })),
    ...recognitions
      .filter((r) => r.groupType !== "STUDENT_COMPETITION")
      .map((r) => ({
        id: r.id,
        groupType: r.groupType,
        groupLabel: RECOGNITION_GROUP_LABELS[r.groupType] || r.groupType,
        title: r.title,
        issuingAuthority: r.issuingAuthority || null,
        awardScope: r.awardScope || null,
        eventBatch: r.eventBatch || null,
        recordedDate: r.recordedDate || null,
        resultSummary: r.resultSummary || null,
        academicYearName: selectedYear.name,
        source: "RECOGNITION" as const,
      })),
    ...teacherBadges.map((b) => ({
      id: b.id,
      groupType: "AI_TECH",
      groupLabel: "Huy hiệu AI & Đổi mới sáng tạo",
      title: b.badgeCode,
      issuingAuthority: "Hệ thống Sky-Line AI Growth",
      awardScope: "Hệ thống",
      eventBatch: b.badgeCode,
      recordedDate: formatDateVi(b.unlockedAt),
      resultSummary: null,
      academicYearName: selectedYear.name,
      source: "BADGE" as const,
    })),
  ]

  const studentCoachingAwards: PortfolioAchievementsSection["studentCoachingAwards"] = [
    ...unifiedConfirmedAchievements
      .filter((u) => u.groupType === "BOI_DUONG")
      .map((u) => ({
        id: u.id,
        dedupKey: `ACH_${u.sourceStudentAchievementId || u.id}`,
        studentOrTeam: u.studentOrTeam || "Học sinh bồi dưỡng",
        examName: u.examName || u.title,
        subjectOrField: u.primaryCompetencyName || null,
        awardLevelLabel: u.awardLabel || u.recognitionLevel || "Đạt giải",
        awardTypeLabel: u.coachingRoleLabel || "Phụ trách chính",
        recordedDate: u.recordedDate || null,
        teacherRole: u.coachingRoleLabel || "Phụ trách chính",
        source: "RECOGNITION" as const,
      })),
    ...examAchievements
      .filter((ach) => !linkedUnifiedSourceIds.has(ach.id))
      .map((ach) => ({
        id: ach.id,
        dedupKey: `ACH_${ach.id}`,
        studentOrTeam:
          ach.students && ach.students.length > 0
            ? ach.students.map((s) => s.student?.studentName).filter(Boolean).join(", ")
            : ach.type === "DONG_DOI"
              ? "Đội thi"
              : "Học sinh",
        examName: ach.exam?.name || ach.name,
        subjectOrField: null,
        awardLevelLabel: `${ACHIEVEMENT_LEVEL_LABELS[ach.level] || ach.level}`,
        awardTypeLabel: ach.type === "DONG_DOI" ? "Đồng đội" : "Cá nhân",
        recordedDate: formatDateVi(ach.createdAt),
        teacherRole: ach.teacherId === teacher.id ? "GV bồi dưỡng chính" : "GV phối hợp",
        source: "EXAM_ACHIEVEMENT" as const,
      })),
    ...recognitions
      .filter((r) => r.groupType === "STUDENT_COMPETITION")
      .map((r) => ({
        id: r.id,
        dedupKey: r.dedupKey || `REC_${r.id}`,
        studentOrTeam: r.participantCount ? `${r.participantCount} HS dự thi` : "Học sinh bồi dưỡng",
        examName: r.title,
        subjectOrField: r.eventBatch || null,
        awardLevelLabel: r.issuingAuthority || r.awardScope || "Ghi nhận",
        awardTypeLabel: r.resultSummary || "Thành tích HS",
        recordedDate: r.recordedDate || null,
        teacherRole: r.teacherRole || "GV bồi dưỡng chính",
        source: "RECOGNITION" as const,
      })),
  ]

  // -------------------------------------------------------------------------
  // SECTION 8: ANNUAL / SEMESTER SUMMARY (With Lock & Versioning)
  // -------------------------------------------------------------------------
  const rawSummary = summaryRows?.[0] || null
  let summaryVersions: PortfolioSummaryRecord["versions"] = []
  if (rawSummary?.id) {
    const vRows: any[] = await (prisma as any)
      .$queryRawUnsafe(
        `SELECT * FROM "teacher_portfolio_summary_versions" WHERE summaryId = ? ORDER BY versionNumber DESC`,
        rawSummary.id
      )
      .catch(() => [])
    summaryVersions = (vRows || []).map((v) => ({
      id: String(v.id),
      versionNumber: Number(v.versionNumber || 1),
      revisionReason: String(v.revisionReason || ""),
      strengths: String(v.strengths || ""),
      improvements: String(v.improvements || ""),
      nextGoals: String(v.nextGoals || ""),
      createdByName: String(v.createdByName || ""),
      createdAt: v.createdAt ? new Date(v.createdAt).toISOString() : "",
    }))
  }

  const summaryRecord: PortfolioSummaryRecord = rawSummary
    ? {
        id: String(rawSummary.id),
        teacherId: teacher.id,
        academicYearId,
        semester,
        status: rawSummary.status === "LOCKED" ? "LOCKED" : "DRAFT",
        versionNumber: Number(rawSummary.versionNumber || 1),
        strengths: scope.canViewManagementNotes || rawSummary.status === "LOCKED" ? String(rawSummary.strengths || "") : "",
        improvements:
          scope.canViewManagementNotes || rawSummary.status === "LOCKED" ? String(rawSummary.improvements || "") : "",
        nextGoals: scope.canViewManagementNotes || rawSummary.status === "LOCKED" ? String(rawSummary.nextGoals || "") : "",
        updatedByName: rawSummary.updatedByName ? String(rawSummary.updatedByName) : null,
        updatedAt: rawSummary.updatedAt ? new Date(rawSummary.updatedAt).toISOString() : null,
        lockedByName: rawSummary.lockedByName ? String(rawSummary.lockedByName) : null,
        lockedAt: rawSummary.lockedAt ? new Date(rawSummary.lockedAt).toISOString() : null,
        lockedSnapshot: safeJsonParse<Record<string, unknown> | null>(rawSummary.lockedSnapshotJson, null),
        versions: scope.canViewManagementNotes ? summaryVersions : [],
      }
    : {
        id: null,
        teacherId: teacher.id,
        academicYearId,
        semester,
        status: "DRAFT",
        versionNumber: 1,
        strengths: "",
        improvements: "",
        nextGoals: "",
        updatedByName: null,
        updatedAt: null,
        lockedByName: null,
        lockedAt: null,
        lockedSnapshot: null,
        versions: [],
      }

  return {
    academicYear: {
      id: selectedYear.id,
      name: selectedYear.name,
      status: selectedYear.status,
      startDate: selectedYear.startDate.toISOString(),
      endDate: selectedYear.endDate.toISOString(),
    },
    availableYears: academicYears.map((y) => ({ id: y.id, name: y.name, status: y.status })),
    semester,
    profile: {
      teacherId: teacher.id,
      userId: teacher.userId,
      teacherCode: teacher.teacherCode,
      teacherName: teacher.teacherName,
      initials: getTeacherInitials(teacher.teacherName),
      avatarUrl,
      dateOfBirth: teacher.dateOfBirth ? teacher.dateOfBirth.toISOString().slice(0, 10) : null,
      headline: bioRow?.headline ? String(bioRow.headline) : "",
      bio: bioRow?.bio ? String(bioRow.bio) : "",
      qualification: bioRow?.qualification ? String(bioRow.qualification) : "",
      specialization: bioRow?.specialization ? String(bioRow.specialization) : "",
      certificates: bioRow?.certificates ? String(bioRow.certificates) : "",
      teachingPhilosophy: bioRow?.teachingPhilosophy ? String(bioRow.teachingPhilosophy) : "",
      email: teacher.email || teacher.user?.email || null,
      phone: scope.canViewManagementNotes || scope.actorTeacherId === teacher.id ? teacher.phone || null : null,
      status: teacher.status,
      position: teacher.position,
      positions,
      mainSubjectName: teacher.mainSubjectRel?.subjectName || null,
      campusId: teacher.campusId,
      campusCode: teacher.campus?.campusCode || "",
      campusName: teacher.campus?.campusName || "Chưa gán cơ sở",
      primaryDepartmentId: primaryDept?.id || null,
      primaryDepartmentName: primaryDept?.name || "Chưa gán tổ CM",
      departments: departments.map(({ id, code, name, position, isPrimary }) => ({
        id,
        code,
        name,
        position,
        isPrimary,
      })),
      divisions: (teacher.divisionAssignments || []).map((dv) => ({
        divisionCode: dv.divisionCode,
        roleInDivision: dv.roleInDivision,
      })),
      levels: Array.from(levelSet),
      joinDate: teacher.joinDate ? formatDateVi(teacher.joinDate) : null,
      joinYear: teacher.joinYear || null,
      seniorityLabel: seniority.label,
      rolesInPeriod,
      historyNote,
    },
    assignments: {
      homeroom: enrichedHomeroomRows,
      subjectTeaching: subjectTeachingRows,
      totalWeeklyPeriods: timetableSlots.length > 0 ? Number(totalWeeklyPeriods.toFixed(1)) : null,
      historyStatusNote:
        "Phân công GVCN/GVBM đọc theo dữ liệu năm học và học kỳ được chọn; lịch sử điều chỉnh giữa kỳ hiển thị khi có bản ghi nguồn.",
    },
    tasks: {
      sourceConnected: true,
      dueSoonHours,
      appliedPeriodLabel: `${selectedYear.name}${semester === "ALL" ? " (Cả năm)" : ` (${semester})`}`,
      ...taskSummary,
    },
    kpis: {
      sourceConnected: kpiSourceConnected,
      sourceStatusMessage: kpiSourceConnected
        ? null
        : "Chưa có bộ chỉ tiêu KPI cá nhân được giao cho giáo viên trong năm học này.",
      periodLabel: `${selectedYear.name}${semester === "ALL" ? "" : ` • ${semester}`}`,
      ...kpiSummary,
      items: kpiItems,
    },
    competency,
    quality: {
      sourceConnected: true,
      selectedPeriod: defaultPeriod,
      selectedPeriodLabel: getEvaluationPeriodLabel(defaultPeriod),
      availablePeriods,
      unitLabel: distinctSubjectIds.size > 1 ? "HS–môn" : "HS",
      totalValidRecords: overallQuality.validResultCount,
      totalPaired: overallQuality.pairedCount,
      totalImproved: overallQuality.improvedCount,
      totalUnchanged: overallQuality.unchangedCount,
      totalDeclined: overallQuality.declinedCount,
      totalMissingPair: overallQuality.missingPairCount,
      overallImprovedRate: overallQuality.improvedRate,
      overallImprovedDisplay: overallQuality.improvedDisplay,
      overallBaselineStdDev: overallQuality.baselineStdDev,
      overallCurrentStdDev: overallQuality.currentStdDev,
      rows: qualityRows,
      canViewStudentDetails: scope.canViewStudentDetails,
      note:
        overallQuality.pairedCount === 0 && overallQuality.validResultCount > 0
          ? "Chưa có dữ liệu điểm KSĐN đối chiếu cùng học sinh; hệ thống vẫn hiển thị phổ điểm kỳ hiện tại."
          : null,
    },
    advisoryProgress,
    nps: {
      sourceConnected: true,
      overallNps: overallNpsMetrics.npsScore,
      overallResponses: overallNpsMetrics.responseCount,
      overallPromoters: overallNpsMetrics.promoterCount,
      overallPassives: overallNpsMetrics.passiveCount,
      overallDetractors: overallNpsMetrics.detractorCount,
      batches: npsBatches,
      homeroomSatisfaction: homeroomSummaries.map((s) => ({
        periodId: s.surveyPeriodId,
        periodName: s.surveyPeriod?.name || "Khảo sát PHHS",
        className: s.class?.className || "",
        surveyedStudents: s.surveyedStudents,
        totalStudents: s.totalStudents,
        completionRate: Number(s.completionRate.toFixed(1)),
        averageSatisfactionScore: s.averageSatisfactionScore ? Number(s.averageSatisfactionScore.toFixed(2)) : null,
        npsValue: s.npsValue !== null && s.npsValue !== undefined ? Math.round(s.npsValue) : null,
      })),
      canViewComments: scope.canViewSurveyComments,
      anonymityNote:
        "Các đợt khảo sát chưa đạt cỡ mẫu tối thiểu theo cấu hình ẩn danh sẽ chỉ hiện số phản hồi, không chia nhỏ kết quả.",
    },
    achievements: {
      teacherAwards,
      studentCoachingAwards,
    },
    summary: summaryRecord,
    permissions: {
      roleTier: scope.roleTier,
      roleDisplayLabel: scope.roleDisplayLabel,
      canViewStudentDetails: scope.canViewStudentDetails,
      canViewSurveyComments: scope.canViewSurveyComments,
      canViewManagementNotes: scope.canViewManagementNotes,
      canEditSummary: scope.canEditSummary,
      canLockSummary: scope.canLockSummary,
      canEditProfile:
        scope.actorTeacherId === teacher.id ||
        scope.roleTier === "SYSTEM_ADMIN" ||
        scope.roleTier === "BAN_DHCM_KTDBCL" ||
        scope.roleTier === "CAMPUS_MANAGER",
      canExportPdf: scope.canExportPdf,
    },
    dataLimitations,
    generatedAt: now.toISOString(),
  }
}

export async function saveOrLockTeacherSummary(params: {
  teacherId: string
  academicYearId: string
  semester: PortfolioSemesterFilter
  strengths: string
  improvements: string
  nextGoals: string
  action: "SAVE_DRAFT" | "LOCK" | "REVISE_LOCKED"
  revisionReason?: string
  scope: TeacherPortfolioAccessScope
}): Promise<PortfolioSummaryRecord> {
  const { teacherId, academicYearId, semester, strengths, improvements, nextGoals, action, revisionReason, scope } =
    params

  if (!scope.canEditSummary) {
    throw new PortfolioAccessError("Bạn không có quyền cập nhật nhận xét tổng kết giáo viên.", 403)
  }
  if ((action === "LOCK" || action === "REVISE_LOCKED") && !scope.canLockSummary) {
    throw new PortfolioAccessError("Bạn không có quyền chốt hoặc điều chỉnh bản tổng kết đã chốt.", 403)
  }

  await ensureTeacherPortfolioSchema()

  // Verify access to this teacher & capture live snapshot if locking
  const detail = await getTeacherPortfolioDetail({
    teacherId,
    academicYearId,
    semester,
    scope,
  })

  const nowIso = new Date().toISOString()
  const existingRows: any[] = await (prisma as any)
    .$queryRawUnsafe(
      `SELECT * FROM "teacher_portfolio_summaries" WHERE teacherId = ? AND academicYearId = ? AND semester = ? LIMIT 1`,
      teacherId,
      academicYearId,
      semester
    )
    .catch(() => [])
  const existing = existingRows?.[0] || null

  const snapshotObj = {
    capturedAt: nowIso,
    academicYearName: detail.academicYear.name,
    semester,
    tasksCompleted: detail.tasks.completedCount,
    tasksTotal: detail.tasks.totalValid,
    tasksOverdue: detail.tasks.overdueCount,
    kpisPassed: detail.kpis.passedCount,
    kpisEvaluated: detail.kpis.evaluatedCount,
    observationsApproved: detail.competency.observations.taughtApprovedCount,
    qualityImprovedDisplay: detail.quality.overallImprovedDisplay,
    advisoryProgressAssigned: detail.advisoryProgress.isAssigned,
    advisoryProgressAfterConsultation: detail.advisoryProgress.progressDisplayAfterConsultation,
    overallNps: detail.nps.overallNps,
    overallNpsResponses: detail.nps.overallResponses,
  }

  const pAny = prisma as any

  if (!existing) {
    const newId = `tps_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const isLocking = action === "LOCK"
    await pAny.$executeRawUnsafe(
      `INSERT INTO "teacher_portfolio_summaries" (
        id, teacherId, academicYearId, semester, status, versionNumber,
        strengths, improvements, nextGoals, lockedSnapshotJson,
        lockedByUserId, lockedByName, lockedAt, updatedByUserId, updatedByName, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId,
      teacherId,
      academicYearId,
      semester,
      isLocking ? "LOCKED" : "DRAFT",
      strengths,
      improvements,
      nextGoals,
      isLocking ? JSON.stringify(snapshotObj) : null,
      isLocking ? scope.userId : null,
      isLocking ? scope.userName || scope.userEmail : null,
      isLocking ? nowIso : null,
      scope.userId,
      scope.userName || scope.userEmail,
      nowIso,
      nowIso
    )
  } else {
    const wasLocked = existing.status === "LOCKED"
    if (wasLocked && action !== "REVISE_LOCKED") {
      throw new PortfolioAccessError(
        "Bản tổng kết đã chốt. Vui lòng chọn chức năng 'Điều chỉnh có ghi nhận phiên bản' kèm lý do.",
        409
      )
    }

    let nextVersion = Number(existing.versionNumber || 1)
    if (wasLocked && action === "REVISE_LOCKED") {
      const reason = String(revisionReason || "").trim()
      if (!reason) {
        throw new PortfolioAccessError("Vui lòng nhập lý do điều chỉnh bản tổng kết đã chốt.", 400)
      }
      const verId = `tpsv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      await pAny.$executeRawUnsafe(
        `INSERT INTO "teacher_portfolio_summary_versions" (
          id, summaryId, versionNumber, revisionReason, strengths, improvements, nextGoals,
          snapshotJson, createdByUserId, createdByName, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        verId,
        existing.id,
        nextVersion,
        reason,
        String(existing.strengths || ""),
        String(existing.improvements || ""),
        String(existing.nextGoals || ""),
        existing.lockedSnapshotJson || null,
        scope.userId,
        scope.userName || scope.userEmail,
        nowIso
      )
      nextVersion += 1
    }

    const willBeLocked = action === "LOCK" || action === "REVISE_LOCKED"
    await pAny.$executeRawUnsafe(
      `UPDATE "teacher_portfolio_summaries"
       SET status = ?, versionNumber = ?, strengths = ?, improvements = ?, nextGoals = ?,
           lockedSnapshotJson = ?, lockedByUserId = ?, lockedByName = ?, lockedAt = ?,
           updatedByUserId = ?, updatedByName = ?, updatedAt = ?
       WHERE id = ?`,
      willBeLocked ? "LOCKED" : "DRAFT",
      nextVersion,
      strengths,
      improvements,
      nextGoals,
      willBeLocked ? JSON.stringify(snapshotObj) : existing.lockedSnapshotJson,
      willBeLocked ? scope.userId : existing.lockedByUserId,
      willBeLocked ? scope.userName || scope.userEmail : existing.lockedByName,
      willBeLocked ? nowIso : existing.lockedAt,
      scope.userId,
      scope.userName || scope.userEmail,
      nowIso,
      existing.id
    )
  }

  const updatedDetail = await getTeacherPortfolioDetail({
    teacherId,
    academicYearId,
    semester,
    scope,
  })
  return updatedDetail.summary
}
