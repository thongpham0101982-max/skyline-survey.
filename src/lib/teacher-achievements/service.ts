import crypto from "crypto"
import { prisma } from "@/lib/db"
import { ensureTeacherAchievementSchema } from "./schemaEnsure"
import {
  canAccessTargetRecord,
  computeRecordActionPermissions,
} from "./permissions"
import {
  DEFAULT_TEACHER_COMPETENCIES,
  GROUP_META,
  STATUS_META,
  getAchievementTypeLabel,
  getCoachingRoleLabel,
  type CoachingRole,
  type CompetencyCatalogItem,
  type StudentAchievementSourceOption,
  type TeacherAchievementAccessScope,
  type TeacherAchievementCoCoachItem,
  type TeacherAchievementGroup,
  type TeacherAchievementHistoryItem,
  type TeacherAchievementItem,
  type TeacherAchievementKpiSummary,
  type TeacherAchievementStatus,
  type TeacherAssignmentCandidate,
} from "./types"
import {
  buildBusinessDedupKey,
  formatIsoDateVi,
  generateRecordCode,
  normalizeCleanText,
  normalizeViSearch,
  parseAchievementDate,
} from "./utils"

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

const ACHIEVEMENT_CATEGORY_LABELS: Record<string, string> = {
  GIAI_THUONG: "Giải thưởng",
  HUY_CHUONG: "Huy chương",
  CHUNG_NHAN: "Chứng nhận",
  KHAC: "Khác",
}

export async function getCompetencyCatalog(): Promise<CompetencyCatalogItem[]> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  try {
    const rows: any[] = await pAny.$queryRawUnsafe(
      `SELECT "code", "name", "description", "sortOrder", "isActive" FROM "teacher_competency_catalog" WHERE "isActive" = 1 ORDER BY "sortOrder" ASC`
    )
    if (rows && rows.length > 0) {
      return rows.map((r) => ({
        code: String(r.code),
        name: String(r.name),
        description: String(r.description || ""),
        sortOrder: Number(r.sortOrder || 0),
        isActive: Boolean(r.isActive),
      }))
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_TEACHER_COMPETENCIES
}

/**
 * Resolves valid campus/department assignments for a teacher in a given academic year
 * (and optional recordedDate). When a teacher teaches across multiple campuses or
 * belongs to multiple departments, returns all candidates and flags requiresSelection=true.
 */
export async function resolveTeacherAssignmentsAtDate(
  teacherId: string,
  academicYearId: string,
  recordedDate?: string | null
): Promise<{
  teacher: {
    id: string
    teacherCode: string
    teacherName: string
    campusId: string
    departmentId: string | null
  } | null
  candidates: TeacherAssignmentCandidate[]
  requiresSelection: boolean
}> {
  const teacher = await prisma.teacher.findUnique({
    where: { id: teacherId },
    select: {
      id: true,
      teacherCode: true,
      teacherName: true,
      campusId: true,
      departmentId: true,
      campus: { select: { id: true, campusCode: true, campusName: true } },
      departmentRel: { select: { id: true, code: true, name: true } },
      departmentAssignments: {
        include: {
          department: { select: { id: true, code: true, name: true } },
        },
      },
    },
  })

  if (!teacher) {
    return { teacher: null, candidates: [], requiresSelection: false }
  }

  // Check TeachingAssignment & TeacherClassAssignment in the target academic year
  // to identify all campuses where the teacher actively teaches during that year.
  const [teachingAssignments, homeroomAssignments] = await Promise.all([
    prisma.teachingAssignment
      .findMany({
        where: {
          teacherId,
          academicYearId,
        },
        select: {
          class: {
            select: {
              campusId: true,
              campus: { select: { id: true, campusCode: true, campusName: true } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.teacherClassAssignment
      .findMany({
        where: {
          teacherId,
          class: { academicYearId },
        },
        select: {
          class: {
            select: {
              campusId: true,
              campus: { select: { id: true, campusCode: true, campusName: true } },
            },
          },
        },
      })
      .catch(() => []),
  ])

  const campusMap = new Map<string, { id: string; code: string; name: string; isPrimary: boolean }>()
  if (teacher.campus) {
    campusMap.set(teacher.campus.id, {
      id: teacher.campus.id,
      code: teacher.campus.campusCode,
      name: teacher.campus.campusName,
      isPrimary: true,
    })
  }
  for (const ta of teachingAssignments) {
    const c = ta.class?.campus
    if (c && !campusMap.has(c.id)) {
      campusMap.set(c.id, { id: c.id, code: c.campusCode, name: c.campusName, isPrimary: false })
    }
  }
  for (const ha of homeroomAssignments) {
    const c = ha.class?.campus
    if (c && !campusMap.has(c.id)) {
      campusMap.set(c.id, { id: c.id, code: c.campusCode, name: c.campusName, isPrimary: false })
    }
  }

  const deptList: Array<{ id: string | null; code: string | null; name: string | null; isPrimary: boolean }> = []
  const seenDeptIds = new Set<string>()
  if (teacher.departmentRel) {
    seenDeptIds.add(teacher.departmentRel.id)
    deptList.push({
      id: teacher.departmentRel.id,
      code: teacher.departmentRel.code,
      name: teacher.departmentRel.name,
      isPrimary: true,
    })
  }
  for (const da of teacher.departmentAssignments || []) {
    if (da.department && !seenDeptIds.has(da.department.id)) {
      seenDeptIds.add(da.department.id)
      deptList.push({
        id: da.department.id,
        code: da.department.code,
        name: da.department.name,
        isPrimary: da.isPrimary,
      })
    }
  }
  if (deptList.length === 0) {
    deptList.push({ id: null, code: null, name: null, isPrimary: true })
  }

  const candidates: TeacherAssignmentCandidate[] = []
  for (const c of campusMap.values()) {
    for (const d of deptList) {
      candidates.push({
        campusId: c.id,
        campusCode: c.code,
        campusName: c.name,
        departmentId: d.id,
        departmentCode: d.code,
        departmentName: d.name,
        label: d.name ? `${c.name} — ${d.name}` : c.name,
        isPrimary: c.isPrimary && d.isPrimary,
      })
    }
  }

  // Sort primary first
  candidates.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))

  return {
    teacher: {
      id: teacher.id,
      teacherCode: teacher.teacherCode,
      teacherName: teacher.teacherName,
      campusId: teacher.campusId,
      departmentId: teacher.departmentId,
    },
    candidates,
    requiresSelection: candidates.length > 1,
  }
}

export async function listStudentAchievementSources(
  scope: TeacherAchievementAccessScope,
  params: {
    academicYearId?: string
    search?: string
    limit?: number
  }
): Promise<StudentAchievementSourceOption[]> {
  if (!scope.canRead) return []
  await ensureTeacherAchievementSchema()

  const where: any = {}
  if (params.academicYearId && params.academicYearId !== "ALL") {
    where.academicYearId = params.academicYearId
  }

  // Scope restriction for campus manager / teacher
  if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
    where.OR = [
      { students: { some: { student: { campusId: { in: scope.allowedCampusIds } } } } },
      { teacher: { campusId: { in: scope.allowedCampusIds } } },
    ]
  } else if (scope.roleTier === "DEPARTMENT_HEAD" && scope.allowedDepartmentIds.length > 0) {
    where.OR = [
      { exam: { departmentId: { in: scope.allowedDepartmentIds } } },
      { teacher: { departmentId: { in: scope.allowedDepartmentIds } } },
      { teacherId: scope.actorTeacherId || "__none__" },
    ]
  }

  const achievements = await prisma.achievement.findMany({
    where,
    include: {
      academicYear: { select: { id: true, name: true } },
      exam: {
        select: {
          id: true,
          code: true,
          name: true,
          category: { select: { name: true } },
          round: { select: { name: true } },
        },
      },
      teacher: { select: { id: true, teacherCode: true, teacherName: true } },
      students: {
        include: {
          student: { select: { studentCode: true, studentName: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(params.limit || 200, 500),
  })

  // Count how many teacher_achievements already linked to each Achievement.id
  const pAny = prisma as any
  const achIds = achievements.map((a) => a.id)
  const linkedCountMap = new Map<string, number>()
  if (achIds.length > 0) {
    const placeholders = achIds.map(() => "?").join(",")
    const rows: any[] = await pAny
      .$queryRawUnsafe(
        `SELECT "sourceStudentAchievementId", COUNT(*) as cnt FROM "teacher_achievements" WHERE "groupType" = 'BOI_DUONG' AND "sourceStudentAchievementId" IN (${placeholders}) GROUP BY "sourceStudentAchievementId"`,
        ...achIds
      )
      .catch(() => [])
    for (const r of rows || []) {
      linkedCountMap.set(String(r.sourceStudentAchievementId), Number(r.cnt || 0))
    }
  }

  const normSearch = normalizeViSearch(params.search)
  const results: StudentAchievementSourceOption[] = []

  for (const a of achievements) {
    const studentNames = (a.students || [])
      .map((s) => s.student?.studentName)
      .filter(Boolean) as string[]
    const studentOrTeam =
      studentNames.length > 0
        ? studentNames.length <= 3
          ? studentNames.join(", ")
          : `${studentNames.slice(0, 2).join(", ")} (+${studentNames.length - 2} HS)`
        : a.type === "DONG_DOI"
          ? "Đội thi"
          : "Học sinh"

    const levelLabel = ACHIEVEMENT_LEVEL_LABELS[a.level] || a.level
    const catLabel = ACHIEVEMENT_CATEGORY_LABELS[a.category] || a.category
    const awardDisplayLabel = [levelLabel, a.name !== catLabel ? a.name : ""]
      .filter(Boolean)
      .join(" — ")

    const opt: StudentAchievementSourceOption = {
      id: a.id,
      academicYearId: a.academicYearId,
      academicYearName: a.academicYear?.name || "",
      examId: a.exam?.id || null,
      examCode: a.exam?.code || null,
      examName: a.exam?.name || a.name,
      examCategoryName: a.exam?.category?.name || null,
      examRoundName: a.exam?.round?.name || null,
      achievementName: a.name,
      type: a.type,
      category: a.category,
      level: a.level,
      awardDisplayLabel,
      studentOrTeam,
      studentCount: studentNames.length,
      primaryTeacherId: a.teacher?.id || null,
      primaryTeacherCode: a.teacher?.teacherCode || null,
      primaryTeacherName: a.teacher?.teacherName || a.teacherName || null,
      linkedCoachesCount: linkedCountMap.get(a.id) || 0,
      recordedDate: a.createdAt.toISOString().slice(0, 10),
    }

    if (normSearch) {
      const hay = normalizeViSearch(
        `${opt.id} ${opt.examCode || ""} ${opt.examName} ${opt.studentOrTeam} ${opt.awardDisplayLabel} ${opt.primaryTeacherName || ""}`
      )
      if (!hay.includes(normSearch)) continue
    }

    results.push(opt)
  }

  return results
}

function mapRawRowToItem(
  r: any,
  compMap: Map<string, string>,
  coCoachCountMap: Map<string, number>,
  scope: TeacherAchievementAccessScope
): TeacherAchievementItem {
  const groupType = String(r.groupType) as TeacherAchievementGroup
  const status = String(r.status || "DRAFT") as TeacherAchievementStatus
  const primaryCompetencyCode = r.primaryCompetencyCode ? String(r.primaryCompetencyCode) : null
  const coachingRole = r.coachingRole ? (String(r.coachingRole) as CoachingRole) : null
  const sourceId = r.sourceStudentAchievementId ? String(r.sourceStudentAchievementId) : null

  const perms = computeRecordActionPermissions(scope, {
    teacherId: String(r.teacherId),
    campusId: r.campusId ? String(r.campusId) : null,
    departmentId: r.departmentId ? String(r.departmentId) : null,
    status,
  })

  return {
    id: String(r.id),
    recordCode: String(r.recordCode),
    groupType,
    groupLabel: GROUP_META[groupType]?.label || groupType,
    teacherId: String(r.teacherId),
    teacherCode: String(r.teacherCodeSnapshot || ""),
    teacherName: String(r.teacherNameSnapshot || ""),
    academicYearId: String(r.academicYearId),
    academicYearName: String(r.academicYearNameSnapshot || ""),
    campusId: String(r.campusId || ""),
    campusCode: String(r.campusCodeSnapshot || ""),
    campusName: String(r.campusNameSnapshot || ""),
    departmentId: r.departmentId ? String(r.departmentId) : null,
    departmentCode: r.departmentCodeSnapshot ? String(r.departmentCodeSnapshot) : null,
    departmentName: r.departmentNameSnapshot ? String(r.departmentNameSnapshot) : null,
    assignmentSourceNote: r.assignmentSourceNote ? String(r.assignmentSourceNote) : null,
    achievementType: String(r.achievementType || ""),
    achievementTypeLabel: getAchievementTypeLabel(groupType, String(r.achievementType || "")),
    title: String(r.title || ""),
    recognitionLevel: r.recognitionLevel ? String(r.recognitionLevel) : null,
    organizingUnit: r.organizingUnit ? String(r.organizingUnit) : null,
    recognizingUnit: r.recognizingUnit ? String(r.recognizingUnit) : null,
    recordedDate: r.recordedDate ? String(r.recordedDate) : null,
    decisionNumber: r.decisionNumber ? String(r.decisionNumber) : null,
    applicationScope: r.applicationScope ? String(r.applicationScope) : null,
    workSummary: r.workSummary ? String(r.workSummary) : null,
    resultSummary: r.resultSummary ? String(r.resultSummary) : null,
    primaryCompetencyCode,
    primaryCompetencyName: primaryCompetencyCode ? compMap.get(primaryCompetencyCode) || primaryCompetencyCode : null,
    linkedCoachingAchievementId: r.linkedCoachingAchievementId ? String(r.linkedCoachingAchievementId) : null,
    evidenceUrl: r.evidenceUrl ? String(r.evidenceUrl) : null,
    evidenceFileName: r.evidenceFileName ? String(r.evidenceFileName) : null,
    sourceStudentAchievementId: sourceId,
    coachingRole,
    coachingRoleLabel: getCoachingRoleLabel(coachingRole),
    examName: r.examNameSnapshot ? String(r.examNameSnapshot) : null,
    examLevel: r.examLevelSnapshot ? String(r.examLevelSnapshot) : null,
    studentOrTeam: r.studentOrTeamSnapshot ? String(r.studentOrTeamSnapshot) : null,
    awardLabel: r.awardSnapshot ? String(r.awardSnapshot) : null,
    coCoachCount: sourceId ? coCoachCountMap.get(sourceId) || 1 : 1,
    status,
    statusLabel: STATUS_META[status]?.label || status,
    returnReason: r.returnReason ? String(r.returnReason) : null,
    importBatchId: r.importBatchId ? String(r.importBatchId) : null,
    submittedById: r.submittedById ? String(r.submittedById) : null,
    submittedByName: r.submittedByName ? String(r.submittedByName) : null,
    submittedAt: r.submittedAt ? String(r.submittedAt) : null,
    confirmedById: r.confirmedById ? String(r.confirmedById) : null,
    confirmedByName: r.confirmedByName ? String(r.confirmedByName) : null,
    confirmedAt: r.confirmedAt ? String(r.confirmedAt) : null,
    returnedById: r.returnedById ? String(r.returnedById) : null,
    returnedByName: r.returnedByName ? String(r.returnedByName) : null,
    returnedAt: r.returnedAt ? String(r.returnedAt) : null,
    createdById: r.createdById ? String(r.createdById) : null,
    createdByName: r.createdByName ? String(r.createdByName) : null,
    createdAt: String(r.createdAt || ""),
    updatedAt: String(r.updatedAt || ""),
    ...perms,
  }
}

export interface ListTeacherAchievementsQuery {
  academicYearId?: string
  campusId?: string
  departmentId?: string
  groupType?: string
  status?: string
  achievementType?: string
  recognitionLevel?: string
  recognizingUnit?: string
  primaryCompetencyCode?: string
  teacherId?: string
  importBatchId?: string
  search?: string
  sortBy?: "recordedDate" | "createdAt" | "teacherName" | "title" | "status"
  sortDir?: "asc" | "desc"
  page?: number
  pageSize?: number
}

/**
 * Automatically synchronizes confirmed Student Achievements (`prisma.achievement`)
 * that have an assigned coaching teacher (`teacherId != null`) into `teacher_achievements`
 * as `BOI_DUONG` records (CONFIRMED, PHU_TRACH_CHINH, NL_HO_TRO_HS).
 * Strictly idempotent via `businessDedupKey` + `INSERT OR IGNORE`.
 */
export async function syncAssignedStudentAchievements(
  academicYearId?: string
): Promise<number> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  if (typeof pAny.$queryRawUnsafe !== "function" || typeof pAny.$executeRawUnsafe !== "function") {
    return 0
  }

  const where: any = {
    teacherId: { not: null },
  }
  if (academicYearId && academicYearId !== "ALL") {
    where.academicYearId = academicYearId
  }

  const assigned = await prisma.achievement
    .findMany({
      where,
      include: {
        academicYear: { select: { id: true, name: true } },
        teacher: {
          select: {
            id: true,
            teacherCode: true,
            teacherName: true,
            campusId: true,
            departmentId: true,
            campus: { select: { id: true, campusCode: true, campusName: true } },
            departmentRel: { select: { id: true, code: true, name: true } },
          },
        },
        exam: {
          select: {
            id: true,
            name: true,
            category: { select: { name: true } },
            round: { select: { name: true } },
          },
        },
        students: {
          include: {
            student: { select: { studentName: true } },
          },
        },
      },
    })
    .catch(() => [])

  if (!assigned || assigned.length === 0) return 0

  const existingSql =
    academicYearId && academicYearId !== "ALL"
      ? `SELECT "businessDedupKey" FROM "teacher_achievements" WHERE "groupType" = 'BOI_DUONG' AND "academicYearId" = ?`
      : `SELECT "businessDedupKey" FROM "teacher_achievements" WHERE "groupType" = 'BOI_DUONG'`
  const existingRows: any[] = await pAny
    .$queryRawUnsafe(
      existingSql,
      ...(academicYearId && academicYearId !== "ALL" ? [academicYearId] : [])
    )
    .catch(() => [])
  const existingKeys = new Set((existingRows || []).map((r) => String(r.businessDedupKey)))

  let inserted = 0
  const nowIso = new Date().toISOString()

  for (const a of assigned) {
    if (!a.teacher || !a.academicYear) continue
    const dedupKey = buildBusinessDedupKey({
      groupType: "BOI_DUONG",
      teacherId: a.teacher.id,
      academicYearId: a.academicYearId,
      sourceStudentAchievementId: a.id,
    })
    if (existingKeys.has(dedupKey)) continue
    existingKeys.add(dedupKey)

    const examName = a.exam?.name || a.name
    const examLevel = a.exam?.round?.name || a.exam?.category?.name || "Kỳ thi học sinh"
    const sNames = (a.students || [])
      .map((s) => s.student?.studentName)
      .filter(Boolean) as string[]
    const studentOrTeam =
      sNames.length > 0
        ? sNames.join(", ")
        : a.type === "DONG_DOI"
          ? "Đội thi"
          : "Học sinh"
    const lvlLabel = ACHIEVEMENT_LEVEL_LABELS[a.level] || a.level
    const awardLabel = [lvlLabel, a.name && a.name !== lvlLabel ? a.name : ""]
      .filter(Boolean)
      .join(" — ")
    const title = `${examName} (${lvlLabel} — ${studentOrTeam})`
    const recognizingUnit = a.exam?.category?.name || "Kỳ thi & Thành tích học sinh SSM"
    const recordedDate = a.createdAt ? a.createdAt.toISOString().slice(0, 10) : nowIso.slice(0, 10)

    const id = `tach_${crypto.randomBytes(10).toString("hex")}`
    const recordCode = generateRecordCode()

    try {
      await pAny.$executeRawUnsafe(
        `INSERT OR IGNORE INTO "teacher_achievements" (
          "id", "recordCode", "groupType", "teacherId", "teacherCodeSnapshot", "teacherNameSnapshot",
          "academicYearId", "academicYearNameSnapshot", "campusId", "campusCodeSnapshot", "campusNameSnapshot",
          "departmentId", "departmentCodeSnapshot", "departmentNameSnapshot", "assignmentSourceNote",
          "achievementType", "title", "recognitionLevel", "organizingUnit", "recognizingUnit",
          "recordedDate", "decisionNumber", "applicationScope", "workSummary", "resultSummary",
          "primaryCompetencyCode", "linkedCoachingAchievementId", "evidenceUrl", "evidenceFileName",
          "sourceStudentAchievementId", "coachingRole", "examNameSnapshot", "examLevelSnapshot",
          "studentOrTeamSnapshot", "awardSnapshot", "businessDedupKey", "importBatchId",
          "status", "submittedById", "submittedByName", "submittedAt",
          "confirmedById", "confirmedByName", "confirmedAt",
          "createdById", "createdByName", "createdAt", "updatedById", "updatedByName", "updatedAt"
        ) VALUES (
          ?, ?, 'BOI_DUONG', ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, 'Tự động đồng bộ từ Cổng Thành tích học sinh',
          'BOI_DUONG_HS', ?, ?, NULL, ?,
          ?, NULL, NULL, ?, ?,
          'NL_HO_TRO_HS', NULL, NULL, NULL,
          ?, 'PHU_TRACH_CHINH', ?, ?,
          ?, ?, ?, NULL,
          'CONFIRMED', 'SYSTEM', 'Cổng Thành tích học sinh', ?,
          'SYSTEM', 'Cổng Thành tích học sinh', ?,
          'SYSTEM', 'Cổng Thành tích học sinh', ?, 'SYSTEM', 'Cổng Thành tích học sinh', ?
        )`,
        id,
        recordCode,
        a.teacher.id,
        a.teacher.teacherCode,
        a.teacher.teacherName,
        a.academicYear.id,
        a.academicYear.name,
        a.teacher.campus?.id || a.teacher.campusId,
        a.teacher.campus?.campusCode || "",
        a.teacher.campus?.campusName || "",
        a.teacher.departmentRel?.id || a.teacher.departmentId || null,
        a.teacher.departmentRel?.code || null,
        a.teacher.departmentRel?.name || null,
        title,
        examLevel,
        recognizingUnit,
        recordedDate,
        "Giáo viên bồi dưỡng học sinh đạt giải (tự động đồng bộ từ Cổng Kỳ thi & Thành tích học sinh).",
        `${awardLabel} — ${studentOrTeam} (${examName})`,
        a.id,
        examName,
        examLevel,
        studentOrTeam,
        awardLabel,
        dedupKey,
        nowIso,
        nowIso,
        nowIso,
        nowIso
      )

      await pAny.$executeRawUnsafe(
        `INSERT OR IGNORE INTO "teacher_achievement_history" (
          "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
        ) VALUES (?, ?, 'CONFIRMED', NULL, 'CONFIRMED', 'Tự động đồng bộ từ Cổng Kỳ thi & Thành tích học sinh', 'SYSTEM', 'Hệ thống SSM', 'Đồng bộ tự động', ?)`,
        `thist_${crypto.randomBytes(8).toString("hex")}`,
        id,
        nowIso
      )

      inserted++
    } catch (err) {
      console.warn("[syncAssignedStudentAchievements] skip row:", err)
    }
  }

  return inserted
}

export async function listTeacherAchievements(
  scope: TeacherAchievementAccessScope,
  query: ListTeacherAchievementsQuery
): Promise<{
  items: TeacherAchievementItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  kpis: TeacherAchievementKpiSummary
}> {
  await ensureTeacherAchievementSchema()
  await syncAssignedStudentAchievements(query.academicYearId).catch(() => 0)
  if (!scope.canRead) {
    return {
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      totalPages: 1,
      kpis: {
        soNganhConfirmedCount: 0,
        skyLineConfirmedCount: 0,
        boiDuongConfirmedUniqueResults: 0,
        boiDuongConfirmedTeachers: 0,
        boiDuongConfirmedParticipations: 0,
        pendingConfirmationCount: 0,
        totalFilteredRecords: 0,
      },
    }
  }

  const pAny = prisma as any
  const conditions: string[] = []
  const args: any[] = []

  // Server-side scope enforcement
  if (scope.roleTier === "TEACHER") {
    conditions.push(`"teacherId" = ?`)
    args.push(scope.actorTeacherId || "__NO_TEACHER__")
  } else if (scope.roleTier === "CAMPUS_MANAGER") {
    if (scope.allowedCampusIds.length > 0) {
      const ph = scope.allowedCampusIds.map(() => "?").join(",")
      if (scope.actorTeacherId) {
        conditions.push(`("campusId" IN (${ph}) OR "teacherId" = ?)`)
        args.push(...scope.allowedCampusIds, scope.actorTeacherId)
      } else {
        conditions.push(`"campusId" IN (${ph})`)
        args.push(...scope.allowedCampusIds)
      }
    } else if (scope.actorTeacherId) {
      conditions.push(`"teacherId" = ?`)
      args.push(scope.actorTeacherId)
    } else {
      conditions.push(`1 = 0`)
    }
  } else if (scope.roleTier === "DEPARTMENT_HEAD") {
    if (scope.allowedDepartmentIds.length > 0) {
      const ph = scope.allowedDepartmentIds.map(() => "?").join(",")
      if (scope.actorTeacherId) {
        conditions.push(`("departmentId" IN (${ph}) OR "teacherId" = ?)`)
        args.push(...scope.allowedDepartmentIds, scope.actorTeacherId)
      } else {
        conditions.push(`"departmentId" IN (${ph})`)
        args.push(...scope.allowedDepartmentIds)
      }
    } else if (scope.actorTeacherId) {
      conditions.push(`"teacherId" = ?`)
      args.push(scope.actorTeacherId)
    } else {
      conditions.push(`1 = 0`)
    }
  }

  // Base scope filters shared across KPI cards and table
  if (query.academicYearId && query.academicYearId !== "ALL") {
    conditions.push(`"academicYearId" = ?`)
    args.push(query.academicYearId)
  }
  if (query.campusId && query.campusId !== "ALL") {
    conditions.push(`"campusId" = ?`)
    args.push(query.campusId)
  }
  if (query.departmentId && query.departmentId !== "ALL") {
    conditions.push(`"departmentId" = ?`)
    args.push(query.departmentId)
  }
  if (query.teacherId && query.teacherId !== "ALL") {
    conditions.push(`"teacherId" = ?`)
    args.push(query.teacherId)
  }
  if (query.importBatchId && query.importBatchId !== "ALL") {
    conditions.push(`"importBatchId" = ?`)
    args.push(query.importBatchId)
  }
  if (query.achievementType && query.achievementType !== "ALL") {
    conditions.push(`"achievementType" = ?`)
    args.push(query.achievementType)
  }
  if (query.recognitionLevel && query.recognitionLevel !== "ALL") {
    conditions.push(`"recognitionLevel" = ?`)
    args.push(query.recognitionLevel)
  }
  if (query.primaryCompetencyCode && query.primaryCompetencyCode !== "ALL") {
    conditions.push(`"primaryCompetencyCode" = ?`)
    args.push(query.primaryCompetencyCode)
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""
  const rawRows: any[] = await pAny
    .$queryRawUnsafe(`SELECT * FROM "teacher_achievements" ${whereSql} ORDER BY "createdAt" DESC`, ...args)
    .catch(() => [])

  const competencies = await getCompetencyCatalog()
  const compMap = new Map(competencies.map((c) => [c.code, c.name]))

  // Accent-insensitive filtering for search and recognizingUnit
  const normSearch = normalizeViSearch(query.search)
  const normUnit = normalizeViSearch(query.recognizingUnit)

  const baseFiltered = rawRows.filter((r) => {
    if (normUnit) {
      const unitHay = normalizeViSearch(`${r.recognizingUnit || ""} ${r.organizingUnit || ""}`)
      if (!unitHay.includes(normUnit)) return false
    }
    if (normSearch) {
      const hay = normalizeViSearch(
        `${r.recordCode || ""} ${r.teacherCodeSnapshot || ""} ${r.teacherNameSnapshot || ""} ${r.title || ""} ${r.examNameSnapshot || ""} ${r.studentOrTeamSnapshot || ""} ${r.recognizingUnit || ""} ${r.decisionNumber || ""} ${r.campusNameSnapshot || ""} ${r.departmentNameSnapshot || ""}`
      )
      if (!hay.includes(normSearch)) return false
    }
    return true
  })

  // Compute co-coach counts per sourceStudentAchievementId across all rows in DB for accuracy
  const sourceIds = Array.from(
    new Set(baseFiltered.map((r) => r.sourceStudentAchievementId).filter(Boolean))
  ) as string[]
  const coCoachCountMap = new Map<string, number>()
  if (sourceIds.length > 0) {
    const ph = sourceIds.map(() => "?").join(",")
    const cntRows: any[] = await pAny
      .$queryRawUnsafe(
        `SELECT "sourceStudentAchievementId", COUNT(*) as cnt FROM "teacher_achievements" WHERE "groupType" = 'BOI_DUONG' AND "sourceStudentAchievementId" IN (${ph}) GROUP BY "sourceStudentAchievementId"`,
        ...sourceIds
      )
      .catch(() => [])
    for (const cr of cntRows || []) {
      coCoachCountMap.set(String(cr.sourceStudentAchievementId), Number(cr.cnt || 1))
    }
  }

  // Compute KPI summary on baseFiltered (same scope & base filters, fixed status per card!)
  let soNganhConfirmedCount = 0
  let skyLineConfirmedCount = 0
  const boiDuongResultSet = new Set<string>()
  const boiDuongTeacherSet = new Set<string>()
  let boiDuongConfirmedParticipations = 0
  let pendingConfirmationCount = 0

  for (const r of baseFiltered) {
    if (r.status === "PENDING") {
      pendingConfirmationCount++
    }
    if (r.status === "CONFIRMED") {
      if (r.groupType === "SO_NGANH") soNganhConfirmedCount++
      else if (r.groupType === "SKY_LINE") skyLineConfirmedCount++
      else if (r.groupType === "BOI_DUONG") {
        boiDuongConfirmedParticipations++
        boiDuongTeacherSet.add(String(r.teacherId))
        boiDuongResultSet.add(String(r.sourceStudentAchievementId || r.id))
      }
    }
  }

  // Apply tab (groupType) & status filters for the table list
  const tableFiltered = baseFiltered.filter((r) => {
    if (query.groupType && query.groupType !== "ALL" && r.groupType !== query.groupType) return false
    if (query.status && query.status !== "ALL" && r.status !== query.status) return false
    return true
  })

  // Sort
  const sortBy = query.sortBy || "recordedDate"
  const sortDir = query.sortDir === "asc" ? 1 : -1
  tableFiltered.sort((a, b) => {
    let va = ""
    let vb = ""
    if (sortBy === "teacherName") {
      va = normalizeViSearch(a.teacherNameSnapshot)
      vb = normalizeViSearch(b.teacherNameSnapshot)
    } else if (sortBy === "title") {
      va = normalizeViSearch(a.title)
      vb = normalizeViSearch(b.title)
    } else if (sortBy === "status") {
      va = String(a.status || "")
      vb = String(b.status || "")
    } else if (sortBy === "createdAt") {
      va = String(a.createdAt || "")
      vb = String(b.createdAt || "")
    } else {
      va = String(a.recordedDate || a.createdAt || "")
      vb = String(b.recordedDate || b.createdAt || "")
    }
    if (va < vb) return -1 * sortDir
    if (va > vb) return 1 * sortDir
    return 0
  })

  const page = Math.max(1, Number(query.page || 1))
  const pageSize = Math.min(200, Math.max(1, Number(query.pageSize || 20)))
  const total = tableFiltered.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = (page - 1) * pageSize
  const paged = tableFiltered.slice(start, start + pageSize)

  const items = paged.map((r) => mapRawRowToItem(r, compMap, coCoachCountMap, scope))

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    kpis: {
      soNganhConfirmedCount,
      skyLineConfirmedCount,
      boiDuongConfirmedUniqueResults: boiDuongResultSet.size,
      boiDuongConfirmedTeachers: boiDuongTeacherSet.size,
      boiDuongConfirmedParticipations,
      pendingConfirmationCount,
      totalFilteredRecords: total,
    },
  }
}

export async function getTeacherAchievementDetail(
  scope: TeacherAchievementAccessScope,
  id: string
): Promise<{ item: TeacherAchievementItem | null; forbidden?: boolean }> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  const rows: any[] = await pAny
    .$queryRawUnsafe(`SELECT * FROM "teacher_achievements" WHERE "id" = ? LIMIT 1`, id)
    .catch(() => [])
  const row = rows?.[0]
  if (!row) return { item: null }

  if (
    !canAccessTargetRecord(scope, {
      teacherId: String(row.teacherId),
      campusId: row.campusId ? String(row.campusId) : null,
      departmentId: row.departmentId ? String(row.departmentId) : null,
    })
  ) {
    return { item: null, forbidden: true }
  }

  const competencies = await getCompetencyCatalog()
  const compMap = new Map(competencies.map((c) => [c.code, c.name]))

  let coCoaches: TeacherAchievementCoCoachItem[] = []
  if (row.groupType === "BOI_DUONG" && row.sourceStudentAchievementId) {
    const siblings: any[] = await pAny
      .$queryRawUnsafe(
        `SELECT * FROM "teacher_achievements" WHERE "groupType" = 'BOI_DUONG' AND "sourceStudentAchievementId" = ? ORDER BY CASE WHEN "coachingRole" = 'PHU_TRACH_CHINH' THEN 0 ELSE 1 END, "teacherNameSnapshot" ASC`,
        row.sourceStudentAchievementId
      )
      .catch(() => [])
    coCoaches = siblings.map((s) => ({
      id: String(s.id),
      teacherId: String(s.teacherId),
      teacherCode: String(s.teacherCodeSnapshot || ""),
      teacherName: String(s.teacherNameSnapshot || ""),
      coachingRole: (s.coachingRole || "PHOI_HOP") as CoachingRole,
      coachingRoleLabel: getCoachingRoleLabel(s.coachingRole),
      primaryCompetencyCode: s.primaryCompetencyCode ? String(s.primaryCompetencyCode) : null,
      primaryCompetencyName: s.primaryCompetencyCode
        ? compMap.get(String(s.primaryCompetencyCode)) || String(s.primaryCompetencyCode)
        : null,
      workSummary: s.workSummary ? String(s.workSummary) : null,
      resultSummary: s.resultSummary ? String(s.resultSummary) : null,
      status: String(s.status || "DRAFT") as TeacherAchievementStatus,
    }))
  }

  const histRows: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT * FROM "teacher_achievement_history" WHERE "achievementId" = ? ORDER BY "createdAt" DESC`,
      id
    )
    .catch(() => [])

  const history: TeacherAchievementHistoryItem[] = histRows.map((h) => ({
    id: String(h.id),
    achievementId: String(h.achievementId),
    action: String(h.action),
    fromStatus: h.fromStatus ? String(h.fromStatus) : null,
    toStatus: h.toStatus ? String(h.toStatus) : null,
    reason: h.reason ? String(h.reason) : null,
    actorUserId: String(h.actorUserId),
    actorName: String(h.actorName),
    actorRole: h.actorRole ? String(h.actorRole) : null,
    createdAt: String(h.createdAt),
  }))

  const coCoachCountMap = new Map<string, number>()
  if (row.sourceStudentAchievementId) {
    coCoachCountMap.set(String(row.sourceStudentAchievementId), Math.max(1, coCoaches.length))
  }

  const item = mapRawRowToItem(row, compMap, coCoachCountMap, scope)
  item.coCoaches = coCoaches
  item.history = history
  return { item }
}

export interface CreateTeacherAchievementInput {
  groupType: TeacherAchievementGroup
  teacherId: string
  academicYearId: string
  campusId?: string | null
  departmentId?: string | null
  achievementType?: string
  title?: string
  recognitionLevel?: string | null
  organizingUnit?: string | null
  recognizingUnit?: string | null
  recordedDate?: string | null
  decisionNumber?: string | null
  applicationScope?: string | null
  workSummary?: string | null
  resultSummary?: string | null
  primaryCompetencyCode?: string | null
  linkedCoachingAchievementId?: string | null
  evidenceUrl?: string | null
  evidenceFileName?: string | null
  sourceStudentAchievementId?: string | null
  coachingRole?: CoachingRole | null
  submitImmediately?: boolean
  importBatchId?: string | null
}

export async function createTeacherAchievement(
  scope: TeacherAchievementAccessScope,
  input: CreateTeacherAchievementInput
): Promise<{ item?: TeacherAchievementItem; error?: string; statusCode?: number }> {
  await ensureTeacherAchievementSchema()
  if (!scope.canCreate) {
    return { error: "Bạn không có quyền tạo bản ghi thành tích.", statusCode: 403 }
  }

  const groupType = input.groupType
  if (!["SO_NGANH", "SKY_LINE", "BOI_DUONG"].includes(groupType)) {
    return { error: "Nhóm thành tích không hợp lệ.", statusCode: 400 }
  }

  const teacherId = normalizeCleanText(input.teacherId)
  const academicYearId = normalizeCleanText(input.academicYearId)
  if (!teacherId || !academicYearId) {
    return { error: "Vui lòng chọn giáo viên và năm học.", statusCode: 400 }
  }

  // Resolve academic year
  const ay = await prisma.academicYear.findUnique({
    where: { id: academicYearId },
    select: { id: true, name: true },
  })
  if (!ay) {
    return { error: "Năm học không tồn tại trong hệ thống.", statusCode: 400 }
  }

  // Parse recorded date
  const parsedDate = parseAchievementDate(input.recordedDate)
  if (parsedDate.error) {
    return { error: parsedDate.error, statusCode: 400 }
  }

  // Resolve teacher & assignments at recorded date
  const assignResult = await resolveTeacherAssignmentsAtDate(teacherId, academicYearId, parsedDate.iso)
  if (!assignResult.teacher) {
    return { error: "Giáo viên không tồn tại trong SSM.", statusCode: 400 }
  }

  let chosenCampusId = normalizeCleanText(input.campusId)
  let chosenDepartmentId = normalizeCleanText(input.departmentId) || null
  let assignmentSourceNote = "Phân công tại ngày ghi nhận"

  if (assignResult.candidates.length === 1) {
    const only = assignResult.candidates[0]
    chosenCampusId = chosenCampusId || only.campusId
    chosenDepartmentId = chosenDepartmentId || only.departmentId
  } else if (assignResult.candidates.length > 1) {
    if (!chosenCampusId) {
      return {
        error: "Giáo viên có nhiều phân công cơ sở/tổ phù hợp. Vui lòng chọn đúng cơ sở và tổ chuyên môn.",
        statusCode: 400,
      }
    }
    const match = assignResult.candidates.find(
      (c) => c.campusId === chosenCampusId && (!chosenDepartmentId || c.departmentId === chosenDepartmentId)
    )
    if (!match) {
      // Allow explicit campus/dept if valid in DB
      assignmentSourceNote = "Chọn thủ công phân công tại thời điểm ghi nhận"
    } else {
      chosenDepartmentId = match.departmentId
      assignmentSourceNote = "Chọn từ danh sách phân công phù hợp"
    }
  } else {
    chosenCampusId = chosenCampusId || assignResult.teacher.campusId
    chosenDepartmentId = chosenDepartmentId || assignResult.teacher.departmentId
  }

  // Check permission on target teacher/campus/dept
  if (
    !canAccessTargetRecord(scope, {
      teacherId,
      campusId: chosenCampusId,
      departmentId: chosenDepartmentId,
    })
  ) {
    return {
      error: "Bạn không có quyền ghi nhận thành tích cho giáo viên ngoài phạm vi được phân công.",
      statusCode: 403,
    }
  }

  const [campusObj, deptObj] = await Promise.all([
    prisma.campus.findUnique({
      where: { id: chosenCampusId },
      select: { id: true, campusCode: true, campusName: true },
    }),
    chosenDepartmentId
      ? prisma.department.findUnique({
          where: { id: chosenDepartmentId },
          select: { id: true, code: true, name: true },
        })
      : Promise.resolve(null),
  ])

  if (!campusObj) {
    return { error: "Cơ sở không tồn tại trong SSM.", statusCode: 400 }
  }

  // Validate competency if provided or submitting immediately
  const competencies = await getCompetencyCatalog()
  const compMap = new Map(competencies.map((c) => [c.code, c.name]))
  const primaryCompetencyCode = normalizeCleanText(input.primaryCompetencyCode) || null
  if (primaryCompetencyCode && !compMap.has(primaryCompetencyCode)) {
    return { error: `Mã năng lực "${primaryCompetencyCode}" không có trong danh mục SSM.`, statusCode: 400 }
  }
  if (input.submitImmediately && !primaryCompetencyCode) {
    return { error: "Vui lòng chọn Năng lực chính trước khi gửi xác nhận.", statusCode: 400 }
  }

  // Group-specific validation & auto-fill
  let achievementType = normalizeCleanText(input.achievementType)
  let title = normalizeCleanText(input.title)
  let recognitionLevel = normalizeCleanText(input.recognitionLevel) || null
  let organizingUnit = normalizeCleanText(input.organizingUnit) || null
  let recognizingUnit = normalizeCleanText(input.recognizingUnit) || null
  let recordedDate = parsedDate.iso
  let decisionNumber = normalizeCleanText(input.decisionNumber) || null
  let applicationScope = normalizeCleanText(input.applicationScope) || null
  let sourceStudentAchievementId: string | null = null
  let coachingRole: CoachingRole | null = null
  let examNameSnapshot: string | null = null
  let examLevelSnapshot: string | null = null
  let studentOrTeamSnapshot: string | null = null
  let awardSnapshot: string | null = null

  if (groupType === "SO_NGANH") {
    if (!achievementType) return { error: "Vui lòng chọn loại thành tích Sở, ngành.", statusCode: 400 }
    if (!title) return { error: "Vui lòng nhập tên thành tích.", statusCode: 400 }
    if (!recognitionLevel) return { error: "Vui lòng nhập/chọn cấp công nhận.", statusCode: 400 }
    if (!recognizingUnit) return { error: "Vui lòng nhập đơn vị công nhận.", statusCode: 400 }
    if (!recordedDate) return { error: "Vui lòng nhập ngày công nhận hợp lệ.", statusCode: 400 }
  } else if (groupType === "SKY_LINE") {
    if (!achievementType) return { error: "Vui lòng chọn loại thành tích hệ thống Sky-Line.", statusCode: 400 }
    if (!title) return { error: "Vui lòng nhập tên thành tích.", statusCode: 400 }
    if (!recognitionLevel) return { error: "Vui lòng chọn cấp ghi nhận.", statusCode: 400 }
    if (!recognizingUnit) return { error: "Vui lòng nhập đơn vị xác nhận.", statusCode: 400 }
    if (!recordedDate) return { error: "Vui lòng nhập ngày ghi nhận hợp lệ.", statusCode: 400 }
    if (!applicationScope) return { error: "Vui lòng chọn phạm vi áp dụng.", statusCode: 400 }
  } else if (groupType === "BOI_DUONG") {
    sourceStudentAchievementId = normalizeCleanText(input.sourceStudentAchievementId)
    if (!sourceStudentAchievementId) {
      return { error: "Vui lòng chọn mã kết quả kỳ thi từ phân hệ Kỳ thi & Thành tích học sinh.", statusCode: 400 }
    }
    const roleVal = normalizeCleanText(input.coachingRole)
    if (roleVal !== "PHU_TRACH_CHINH" && roleVal !== "PHOI_HOP") {
      return { error: "Vui lòng chọn vai trò bồi dưỡng (Phụ trách chính hoặc Phối hợp).", statusCode: 400 }
    }
    coachingRole = roleVal

    const srcAch = await prisma.achievement.findUnique({
      where: { id: sourceStudentAchievementId },
      include: {
        exam: {
          select: {
            name: true,
            category: { select: { name: true } },
            round: { select: { name: true } },
          },
        },
        students: {
          include: { student: { select: { studentName: true } } },
        },
      },
    })
    if (!srcAch) {
      return { error: "Không tìm thấy kết quả kỳ thi nguồn trong phân hệ Thành tích học sinh.", statusCode: 400 }
    }
    if (srcAch.academicYearId !== academicYearId) {
      return {
        error: "Năm học của bản ghi bồi dưỡng không khớp với năm học của kết quả kỳ thi nguồn.",
        statusCode: 400,
      }
    }

    achievementType = "BOI_DUONG_HS"
    examNameSnapshot = srcAch.exam?.name || srcAch.name
    examLevelSnapshot = srcAch.exam?.round?.name || srcAch.exam?.category?.name || "Kỳ thi học sinh"
    const sNames = (srcAch.students || []).map((s) => s.student?.studentName).filter(Boolean) as string[]
    studentOrTeamSnapshot =
      sNames.length > 0
        ? sNames.join(", ")
        : srcAch.type === "DONG_DOI"
          ? "Đội thi"
          : "Học sinh"
    const lvlLabel = ACHIEVEMENT_LEVEL_LABELS[srcAch.level] || srcAch.level
    awardSnapshot = [lvlLabel, srcAch.name].filter(Boolean).join(" — ")
    title = `${examNameSnapshot} (${lvlLabel} — ${studentOrTeamSnapshot})`
    recognitionLevel = examLevelSnapshot
    recognizingUnit = srcAch.exam?.category?.name || "Kỳ thi & Thành tích học sinh SSM"
    recordedDate = recordedDate || srcAch.createdAt.toISOString().slice(0, 10)
  }

  const workSummary = normalizeCleanText(input.workSummary) || null
  const resultSummary = normalizeCleanText(input.resultSummary) || null
  if (input.submitImmediately && !workSummary && !resultSummary) {
    return { error: "Vui lòng mô tả phần việc và kết quả để đối chiếu năng lực.", statusCode: 400 }
  }

  const businessDedupKey = buildBusinessDedupKey({
    groupType,
    teacherId,
    academicYearId,
    sourceStudentAchievementId,
    achievementType,
    title,
    recognizingUnit,
    recordedDate,
    decisionNumber,
  })

  const pAny = prisma as any
  const dupCheck: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT "id", "recordCode" FROM "teacher_achievements" WHERE "businessDedupKey" = ? LIMIT 1`,
      businessDedupKey
    )
    .catch(() => [])
  if (dupCheck && dupCheck.length > 0) {
    return {
      error:
        groupType === "BOI_DUONG"
          ? `Giáo viên này đã được liên kết với kết quả kỳ thi đã chọn (Mã bản ghi: ${dupCheck[0].recordCode}).`
          : `Bản ghi thành tích này đã tồn tại trong hệ thống (Mã bản ghi: ${dupCheck[0].recordCode}).`,
      statusCode: 409,
    }
  }

  const id = `tach_${crypto.randomBytes(10).toString("hex")}`
  const recordCode = generateRecordCode()
  const nowIso = new Date().toISOString()
  const initialStatus: TeacherAchievementStatus = input.submitImmediately ? "PENDING" : "DRAFT"

  await pAny.$executeRawUnsafe(
    `INSERT INTO "teacher_achievements" (
      "id", "recordCode", "groupType", "teacherId", "teacherCodeSnapshot", "teacherNameSnapshot",
      "academicYearId", "academicYearNameSnapshot", "campusId", "campusCodeSnapshot", "campusNameSnapshot",
      "departmentId", "departmentCodeSnapshot", "departmentNameSnapshot", "assignmentSourceNote",
      "achievementType", "title", "recognitionLevel", "organizingUnit", "recognizingUnit",
      "recordedDate", "decisionNumber", "applicationScope", "workSummary", "resultSummary",
      "primaryCompetencyCode", "linkedCoachingAchievementId", "evidenceUrl", "evidenceFileName",
      "sourceStudentAchievementId", "coachingRole", "examNameSnapshot", "examLevelSnapshot",
      "studentOrTeamSnapshot", "awardSnapshot", "businessDedupKey", "importBatchId",
      "status", "submittedById", "submittedByName", "submittedAt",
      "createdById", "createdByName", "createdAt", "updatedById", "updatedByName", "updatedAt"
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )`,
    id,
    recordCode,
    groupType,
    assignResult.teacher.id,
    assignResult.teacher.teacherCode,
    assignResult.teacher.teacherName,
    ay.id,
    ay.name,
    campusObj.id,
    campusObj.campusCode,
    campusObj.campusName,
    deptObj?.id || null,
    deptObj?.code || null,
    deptObj?.name || null,
    assignmentSourceNote,
    achievementType,
    title,
    recognitionLevel,
    organizingUnit,
    recognizingUnit,
    recordedDate,
    decisionNumber,
    applicationScope,
    workSummary,
    resultSummary,
    primaryCompetencyCode,
    normalizeCleanText(input.linkedCoachingAchievementId) || null,
    normalizeCleanText(input.evidenceUrl) || null,
    normalizeCleanText(input.evidenceFileName) || null,
    sourceStudentAchievementId,
    coachingRole,
    examNameSnapshot,
    examLevelSnapshot,
    studentOrTeamSnapshot,
    awardSnapshot,
    businessDedupKey,
    input.importBatchId || null,
    initialStatus,
    initialStatus === "PENDING" ? scope.userId : null,
    initialStatus === "PENDING" ? scope.userName : null,
    initialStatus === "PENDING" ? nowIso : null,
    scope.userId,
    scope.userName,
    nowIso,
    scope.userId,
    scope.userName,
    nowIso
  )

  const histId = `thist_${crypto.randomBytes(8).toString("hex")}`
  await pAny.$executeRawUnsafe(
    `INSERT INTO "teacher_achievement_history" (
      "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    histId,
    id,
    input.importBatchId ? "IMPORTED" : initialStatus === "PENDING" ? "SUBMITTED" : "CREATED",
    null,
    initialStatus,
    input.importBatchId ? `Nhập từ Excel (Lượt ${input.importBatchId})` : null,
    scope.userId,
    scope.userName,
    scope.roleDisplayLabel,
    nowIso
  )

  const detail = await getTeacherAchievementDetail(scope, id)
  return { item: detail.item || undefined }
}

export async function updateTeacherAchievement(
  scope: TeacherAchievementAccessScope,
  id: string,
  input: Partial<CreateTeacherAchievementInput>
): Promise<{ item?: TeacherAchievementItem; error?: string; statusCode?: number }> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  const rows: any[] = await pAny
    .$queryRawUnsafe(`SELECT * FROM "teacher_achievements" WHERE "id" = ? LIMIT 1`, id)
    .catch(() => [])
  const existing = rows?.[0]
  if (!existing) return { error: "Không tìm thấy bản ghi thành tích.", statusCode: 404 }

  const perms = computeRecordActionPermissions(scope, {
    teacherId: String(existing.teacherId),
    campusId: existing.campusId ? String(existing.campusId) : null,
    departmentId: existing.departmentId ? String(existing.departmentId) : null,
    status: String(existing.status) as TeacherAchievementStatus,
  })
  if (!perms.canEdit) {
    return { error: "Bạn không có quyền chỉnh sửa bản ghi ở trạng thái hiện tại.", statusCode: 403 }
  }

  const groupType = String(existing.groupType) as TeacherAchievementGroup
  const parsedDate =
    input.recordedDate !== undefined
      ? parseAchievementDate(input.recordedDate)
      : { iso: existing.recordedDate ? String(existing.recordedDate) : null }
  if (parsedDate.error) return { error: parsedDate.error, statusCode: 400 }

  const competencies = await getCompetencyCatalog()
  const compMap = new Map(competencies.map((c) => [c.code, c.name]))
  const primaryCompetencyCode =
    input.primaryCompetencyCode !== undefined
      ? normalizeCleanText(input.primaryCompetencyCode) || null
      : existing.primaryCompetencyCode
        ? String(existing.primaryCompetencyCode)
        : null

  if (primaryCompetencyCode && !compMap.has(primaryCompetencyCode)) {
    return { error: `Mã năng lực "${primaryCompetencyCode}" không hợp lệ.`, statusCode: 400 }
  }

  let campusId = String(existing.campusId)
  let campusCodeSnapshot = String(existing.campusCodeSnapshot)
  let campusNameSnapshot = String(existing.campusNameSnapshot)
  if (input.campusId && input.campusId !== existing.campusId) {
    const c = await prisma.campus.findUnique({
      where: { id: input.campusId },
      select: { id: true, campusCode: true, campusName: true },
    })
    if (!c) return { error: "Cơ sở không tồn tại.", statusCode: 400 }
    campusId = c.id
    campusCodeSnapshot = c.campusCode
    campusNameSnapshot = c.campusName
  }

  let departmentId = existing.departmentId ? String(existing.departmentId) : null
  let departmentCodeSnapshot = existing.departmentCodeSnapshot ? String(existing.departmentCodeSnapshot) : null
  let departmentNameSnapshot = existing.departmentNameSnapshot ? String(existing.departmentNameSnapshot) : null
  if (input.departmentId !== undefined && input.departmentId !== existing.departmentId) {
    if (!input.departmentId) {
      departmentId = null
      departmentCodeSnapshot = null
      departmentNameSnapshot = null
    } else {
      const d = await prisma.department.findUnique({
        where: { id: input.departmentId },
        select: { id: true, code: true, name: true },
      })
      if (!d) return { error: "Tổ chuyên môn không tồn tại.", statusCode: 400 }
      departmentId = d.id
      departmentCodeSnapshot = d.code
      departmentNameSnapshot = d.name
    }
  }

  const achievementType =
    input.achievementType !== undefined
      ? normalizeCleanText(input.achievementType)
      : String(existing.achievementType)
  const title =
    groupType === "BOI_DUONG"
      ? String(existing.title)
      : input.title !== undefined
        ? normalizeCleanText(input.title)
        : String(existing.title)
  const recognitionLevel =
    input.recognitionLevel !== undefined
      ? normalizeCleanText(input.recognitionLevel) || null
      : existing.recognitionLevel
  const organizingUnit =
    input.organizingUnit !== undefined
      ? normalizeCleanText(input.organizingUnit) || null
      : existing.organizingUnit
  const recognizingUnit =
    input.recognizingUnit !== undefined
      ? normalizeCleanText(input.recognizingUnit) || null
      : existing.recognizingUnit
  const decisionNumber =
    input.decisionNumber !== undefined
      ? normalizeCleanText(input.decisionNumber) || null
      : existing.decisionNumber
  const applicationScope =
    input.applicationScope !== undefined
      ? normalizeCleanText(input.applicationScope) || null
      : existing.applicationScope
  const workSummary =
    input.workSummary !== undefined
      ? normalizeCleanText(input.workSummary) || null
      : existing.workSummary
  const resultSummary =
    input.resultSummary !== undefined
      ? normalizeCleanText(input.resultSummary) || null
      : existing.resultSummary
  const coachingRole =
    groupType === "BOI_DUONG" && input.coachingRole
      ? input.coachingRole
      : existing.coachingRole
  const linkedCoachingAchievementId =
    input.linkedCoachingAchievementId !== undefined
      ? normalizeCleanText(input.linkedCoachingAchievementId) || null
      : existing.linkedCoachingAchievementId
  const evidenceUrl =
    input.evidenceUrl !== undefined
      ? normalizeCleanText(input.evidenceUrl) || null
      : existing.evidenceUrl
  const evidenceFileName =
    input.evidenceFileName !== undefined
      ? normalizeCleanText(input.evidenceFileName) || null
      : existing.evidenceFileName

  const newDedupKey = buildBusinessDedupKey({
    groupType,
    teacherId: String(existing.teacherId),
    academicYearId: String(existing.academicYearId),
    sourceStudentAchievementId: existing.sourceStudentAchievementId
      ? String(existing.sourceStudentAchievementId)
      : null,
    achievementType,
    title,
    recognizingUnit,
    recordedDate: parsedDate.iso,
    decisionNumber,
  })

  if (newDedupKey !== existing.businessDedupKey) {
    const conflict: any[] = await pAny
      .$queryRawUnsafe(
        `SELECT "id", "recordCode" FROM "teacher_achievements" WHERE "businessDedupKey" = ? AND "id" != ? LIMIT 1`,
        newDedupKey,
        id
      )
      .catch(() => [])
    if (conflict && conflict.length > 0) {
      return {
        error: `Nội dung sau chỉnh sửa bị trùng với bản ghi ${conflict[0].recordCode}.`,
        statusCode: 409,
      }
    }
  }

  const nowIso = new Date().toISOString()
  await pAny.$executeRawUnsafe(
    `UPDATE "teacher_achievements" SET
      "campusId" = ?, "campusCodeSnapshot" = ?, "campusNameSnapshot" = ?,
      "departmentId" = ?, "departmentCodeSnapshot" = ?, "departmentNameSnapshot" = ?,
      "achievementType" = ?, "title" = ?, "recognitionLevel" = ?, "organizingUnit" = ?, "recognizingUnit" = ?,
      "recordedDate" = ?, "decisionNumber" = ?, "applicationScope" = ?,
      "workSummary" = ?, "resultSummary" = ?, "primaryCompetencyCode" = ?,
      "linkedCoachingAchievementId" = ?, "evidenceUrl" = ?, "evidenceFileName" = ?,
      "coachingRole" = ?, "businessDedupKey" = ?,
      "updatedById" = ?, "updatedByName" = ?, "updatedAt" = ?
    WHERE "id" = ?`,
    campusId,
    campusCodeSnapshot,
    campusNameSnapshot,
    departmentId,
    departmentCodeSnapshot,
    departmentNameSnapshot,
    achievementType,
    title,
    recognitionLevel,
    organizingUnit,
    recognizingUnit,
    parsedDate.iso,
    decisionNumber,
    applicationScope,
    workSummary,
    resultSummary,
    primaryCompetencyCode,
    linkedCoachingAchievementId,
    evidenceUrl,
    evidenceFileName,
    coachingRole,
    newDedupKey,
    scope.userId,
    scope.userName,
    nowIso,
    id
  )

  const histId = `thist_${crypto.randomBytes(8).toString("hex")}`
  await pAny.$executeRawUnsafe(
    `INSERT INTO "teacher_achievement_history" (
      "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
    ) VALUES (?, ?, 'UPDATED', ?, ?, NULL, ?, ?, ?, ?)`,
    histId,
    id,
    existing.status,
    existing.status,
    scope.userId,
    scope.userName,
    scope.roleDisplayLabel,
    nowIso
  )

  const detail = await getTeacherAchievementDetail(scope, id)
  return { item: detail.item || undefined }
}

export async function transitionTeacherAchievementStatus(
  scope: TeacherAchievementAccessScope,
  id: string,
  action: "SUBMIT" | "CONFIRM" | "RETURN_TO_DRAFT",
  reason?: string | null
): Promise<{ item?: TeacherAchievementItem; error?: string; statusCode?: number }> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  const rows: any[] = await pAny
    .$queryRawUnsafe(`SELECT * FROM "teacher_achievements" WHERE "id" = ? LIMIT 1`, id)
    .catch(() => [])
  const existing = rows?.[0]
  if (!existing) return { error: "Không tìm thấy bản ghi thành tích.", statusCode: 404 }

  const currentStatus = String(existing.status) as TeacherAchievementStatus
  const perms = computeRecordActionPermissions(scope, {
    teacherId: String(existing.teacherId),
    campusId: existing.campusId ? String(existing.campusId) : null,
    departmentId: existing.departmentId ? String(existing.departmentId) : null,
    status: currentStatus,
  })

  const nowIso = new Date().toISOString()

  if (action === "SUBMIT") {
    if (!perms.canSubmit) {
      return { error: "Bạn không có quyền gửi xác nhận bản ghi này.", statusCode: 403 }
    }
    if (!existing.primaryCompetencyCode) {
      return {
        error: "Mỗi bản ghi phải có một Năng lực chính trước khi gửi xác nhận.",
        statusCode: 400,
      }
    }
    if (!existing.workSummary && !existing.resultSummary) {
      return {
        error: "Vui lòng bổ sung phần việc và kết quả để đối chiếu năng lực trước khi gửi xác nhận.",
        statusCode: 400,
      }
    }

    await pAny.$executeRawUnsafe(
      `UPDATE "teacher_achievements" SET
        "status" = 'PENDING', "returnReason" = NULL,
        "submittedById" = ?, "submittedByName" = ?, "submittedAt" = ?,
        "updatedById" = ?, "updatedByName" = ?, "updatedAt" = ?
      WHERE "id" = ?`,
      scope.userId,
      scope.userName,
      nowIso,
      scope.userId,
      scope.userName,
      nowIso,
      id
    )
    await pAny.$executeRawUnsafe(
      `INSERT INTO "teacher_achievement_history" (
        "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
      ) VALUES (?, ?, 'SUBMITTED', ?, 'PENDING', NULL, ?, ?, ?, ?)`,
      `thist_${crypto.randomBytes(8).toString("hex")}`,
      id,
      currentStatus,
      scope.userId,
      scope.userName,
      scope.roleDisplayLabel,
      nowIso
    )
  } else if (action === "CONFIRM") {
    if (!perms.canConfirm) {
      return { error: "Bạn không có quyền xác nhận bản ghi này.", statusCode: 403 }
    }
    if (!existing.primaryCompetencyCode) {
      return {
        error: "Bản ghi chưa có Năng lực chính, không thể xác nhận.",
        statusCode: 400,
      }
    }

    await pAny.$executeRawUnsafe(
      `UPDATE "teacher_achievements" SET
        "status" = 'CONFIRMED', "returnReason" = NULL,
        "confirmedById" = ?, "confirmedByName" = ?, "confirmedAt" = ?,
        "updatedById" = ?, "updatedByName" = ?, "updatedAt" = ?
      WHERE "id" = ?`,
      scope.userId,
      scope.userName,
      nowIso,
      scope.userId,
      scope.userName,
      nowIso,
      id
    )
    await pAny.$executeRawUnsafe(
      `INSERT INTO "teacher_achievement_history" (
        "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
      ) VALUES (?, ?, 'CONFIRMED', ?, 'CONFIRMED', ?, ?, ?, ?, ?)`,
      `thist_${crypto.randomBytes(8).toString("hex")}`,
      id,
      currentStatus,
      normalizeCleanText(reason) || null,
      scope.userId,
      scope.userName,
      scope.roleDisplayLabel,
      nowIso
    )
  } else if (action === "RETURN_TO_DRAFT") {
    if (!perms.canReturn) {
      return { error: "Bạn không có quyền trả về nháp bản ghi này.", statusCode: 403 }
    }
    const cleanReason = normalizeCleanText(reason)
    if (!cleanReason) {
      return { error: "Vui lòng nhập lý do trả về nháp.", statusCode: 400 }
    }

    await pAny.$executeRawUnsafe(
      `UPDATE "teacher_achievements" SET
        "status" = 'DRAFT', "returnReason" = ?,
        "returnedById" = ?, "returnedByName" = ?, "returnedAt" = ?,
        "updatedById" = ?, "updatedByName" = ?, "updatedAt" = ?
      WHERE "id" = ?`,
      cleanReason,
      scope.userId,
      scope.userName,
      nowIso,
      scope.userId,
      scope.userName,
      nowIso,
      id
    )
    await pAny.$executeRawUnsafe(
      `INSERT INTO "teacher_achievement_history" (
        "id", "achievementId", "action", "fromStatus", "toStatus", "reason", "actorUserId", "actorName", "actorRole", "createdAt"
      ) VALUES (?, ?, 'RETURNED_TO_DRAFT', ?, 'DRAFT', ?, ?, ?, ?, ?)`,
      `thist_${crypto.randomBytes(8).toString("hex")}`,
      id,
      currentStatus,
      cleanReason,
      scope.userId,
      scope.userName,
      scope.roleDisplayLabel,
      nowIso
    )
  } else {
    return { error: "Hành động chuyển trạng thái không hợp lệ.", statusCode: 400 }
  }

  const detail = await getTeacherAchievementDetail(scope, id)
  return { item: detail.item || undefined }
}

export async function deleteTeacherAchievement(
  scope: TeacherAchievementAccessScope,
  id: string
): Promise<{ success?: boolean; error?: string; statusCode?: number }> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  const rows: any[] = await pAny
    .$queryRawUnsafe(`SELECT * FROM "teacher_achievements" WHERE "id" = ? LIMIT 1`, id)
    .catch(() => [])
  const existing = rows?.[0]
  if (!existing) return { error: "Không tìm thấy bản ghi thành tích.", statusCode: 404 }

  const perms = computeRecordActionPermissions(scope, {
    teacherId: String(existing.teacherId),
    campusId: existing.campusId ? String(existing.campusId) : null,
    departmentId: existing.departmentId ? String(existing.departmentId) : null,
    status: String(existing.status) as TeacherAchievementStatus,
  })
  if (!perms.canDelete) {
    return { error: "Chỉ có thể xóa bản ghi ở trạng thái Nháp trong phạm vi quyền của bạn.", statusCode: 403 }
  }

  await pAny.$executeRawUnsafe(`DELETE FROM "teacher_achievements" WHERE "id" = ?`, id)
  return { success: true }
}

/**
 * Helper used by Teacher Portfolio detailService to read confirmed achievements
 * from the exact same data store.
 */
export async function getConfirmedAchievementsForPortfolio(
  teacherId: string,
  academicYearId: string
): Promise<TeacherAchievementItem[]> {
  await ensureTeacherAchievementSchema()
  await syncAssignedStudentAchievements(academicYearId).catch(() => 0)
  const pAny = prisma as any
  const rows: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT * FROM "teacher_achievements" WHERE "teacherId" = ? AND "academicYearId" = ? AND "status" = 'CONFIRMED' ORDER BY "recordedDate" DESC, "createdAt" DESC`,
      teacherId,
      academicYearId
    )
    .catch(() => [])

  if (!rows || rows.length === 0) return []
  const competencies = await getCompetencyCatalog()
  const compMap = new Map(competencies.map((c) => [c.code, c.name]))
  const emptyScope: TeacherAchievementAccessScope = {
    userId: "",
    userName: "",
    userEmail: "",
    roleCode: "",
    roleTier: "TEACHER",
    roleDisplayLabel: "Giáo viên",
    actorTeacherId: teacherId,
    actorTeacherCode: null,
    canRead: true,
    canCreate: false,
    canEditOwnDraft: false,
    canReviewDepartment: false,
    canConfirm: false,
    canReturnToDraft: false,
    canImportExcel: false,
    canExportExcel: false,
    isCampusRestricted: true,
    allowedCampusIds: [],
    isDepartmentRestricted: false,
    allowedDepartmentIds: [],
  }
  return rows.map((r) => mapRawRowToItem(r, compMap, new Map(), emptyScope))
}
