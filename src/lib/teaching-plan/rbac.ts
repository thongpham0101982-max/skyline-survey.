import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { hasModulePermission } from "@/lib/permissions"
import { getAdminSession, type AdminSession } from "@/lib/session"

export class TeachingPlanAccessError extends Error {
  public readonly status: number
  public readonly code:
    | "UNAUTHENTICATED"
    | "FORBIDDEN"
    | "SCOPE_VIOLATION"
    | "CONFLICT"
    | "NOT_FOUND"
    | "VALIDATION_ERROR"

  constructor(
    message: string,
    code:
      | "UNAUTHENTICATED"
      | "FORBIDDEN"
      | "SCOPE_VIOLATION"
      | "CONFLICT"
      | "NOT_FOUND"
      | "VALIDATION_ERROR" = "FORBIDDEN",
    status?: number
  ) {
    super(message)
    this.name = "TeachingPlanAccessError"
    this.code = code
    this.status =
      status ??
      (code === "UNAUTHENTICATED"
        ? 401
        : code === "NOT_FOUND"
        ? 404
        : code === "CONFLICT"
        ? 409
        : code === "VALIDATION_ERROR"
        ? 400
        : 403)
  }
}

export interface TeachingPlanAuthContext {
  userId: string
  actorName: string
  role: string
  teacherId: string | null
  teacherCampusId: string | null
  allowedCampusIds: string[]
  isFullAccess: boolean
  canManage: boolean
  canApprove: boolean
  isTeacherOnly: boolean
  adminSession: AdminSession
}

const SYSTEM_ROLES = new Set([
  "ADMIN",
  "ADMINISTRATOR",
  "SUPER_ADMIN",
  "SUPERADMIN",
  "BAN_DHCM",
  "TB_DHCM",
  "TRUONG_BAN_DHCM",
  "PHO_BAN_DHCM",
  "DHCM",
])

const APPROVER_ROLES = new Set([
  ...SYSTEM_ROLES,
  "BGH",
  "BGH_MN",
  "GDCS",
  "GĐCS",
  "PGDCS",
  "QLCM",
  "QUAN_LY_CM",
  "TBP",
  "TTCM",
  "TO_TRUONG",
])

const EDITOR_ROLES = new Set([
  ...APPROVER_ROLES,
  "TPCM",
  "TO_PHO",
  "GV_PHU_TRACH_MON",
])

function isApproverPosition(pos?: string | null): boolean {
  const p = (pos || "").toLowerCase().trim()
  if (!p) return false
  return (
    p.includes("trưởng ban") ||
    p.includes("phó ban") ||
    p.includes("ban đhcm") ||
    p.includes("ban giám hiệu") ||
    p.includes("giám đốc cơ sở") ||
    p.includes("phó giám đốc") ||
    p.includes("tổ trưởng") ||
    p.includes("trưởng bộ phận") ||
    p.includes("quản lý cm") ||
    p.includes("ttcm")
  )
}

function isEditorPosition(pos?: string | null): boolean {
  if (isApproverPosition(pos)) return true
  const p = (pos || "").toLowerCase().trim()
  if (!p) return false
  return p.includes("tổ phó") || p.includes("phó bộ phận") || p.includes("tpcm")
}

export async function getTeachingPlanAuthContext(): Promise<TeachingPlanAuthContext> {
  const [rawAuth, adminSession] = await Promise.all([auth(), getAdminSession()])
  const userId = adminSession.userId || (rawAuth?.user as any)?.id || ""
  const role = (adminSession.role || (rawAuth?.user as any)?.role || "").trim()

  if (!userId || !role) {
    throw new TeachingPlanAccessError(
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      "UNAUTHENTICATED",
      401
    )
  }

  const upperRole = role.toUpperCase().replace(/\s+/g, "_")
  const teacher = await prisma.teacher
    .findUnique({
      where: { userId },
      select: {
        id: true,
        teacherName: true,
        position: true,
        campusId: true,
        departmentAssignments: { select: { position: true } },
      },
    })
    .catch(() => null)

  const positions = [
    teacher?.position || "",
    ...(teacher?.departmentAssignments || []).map((d) => d.position || ""),
  ]

  const [permCreate, permUpdate, permDelete] = await Promise.all([
    hasModulePermission(role, ["TEACHING_PLAN"], "canCreate").catch(() => false),
    hasModulePermission(role, ["TEACHING_PLAN"], "canUpdate").catch(() => false),
    hasModulePermission(role, ["TEACHING_PLAN"], "canDelete").catch(() => false),
  ])

  const isFullAccess =
    adminSession.isFullAccess ||
    adminSession.isSuperAdmin ||
    adminSession.isHeadOfAcademic ||
    SYSTEM_ROLES.has(upperRole)

  const canApprove =
    isFullAccess ||
    APPROVER_ROLES.has(upperRole) ||
    positions.some((p) => isApproverPosition(p)) ||
    Boolean(permDelete)

  const canManage =
    canApprove ||
    EDITOR_ROLES.has(upperRole) ||
    positions.some((p) => isEditorPosition(p)) ||
    Boolean(permCreate || permUpdate)

  const allowedCampusSet = new Set<string>(adminSession.allowedCampusIds || [])
  if (teacher?.campusId) allowedCampusSet.add(teacher.campusId)

  const actorName =
    teacher?.teacherName ||
    (rawAuth?.user as any)?.name ||
    (rawAuth?.user as any)?.email ||
    userId

  return {
    userId,
    actorName: String(actorName),
    role,
    teacherId: teacher?.id || null,
    teacherCampusId: teacher?.campusId || null,
    allowedCampusIds: Array.from(allowedCampusSet),
    isFullAccess,
    canManage,
    canApprove,
    isTeacherOnly: !canManage,
    adminSession,
  }
}

export function assertCanManagePlan(
  ctx: TeachingPlanAuthContext,
  scopeType: "SYSTEM" | "CAMPUS",
  campusId?: string | null
) {
  if (!ctx.canManage) {
    throw new TeachingPlanAccessError(
      "Bạn không có quyền lập hoặc chỉnh sửa Kế hoạch dạy học.",
      "FORBIDDEN",
      403
    )
  }

  if (scopeType === "SYSTEM") {
    // System-wide plans require system access or approver/TCM lead role
    if (!ctx.isFullAccess && !ctx.canApprove) {
      throw new TeachingPlanAccessError(
        "Chỉ Ban ĐHCM / Quản trị hoặc Tổ trưởng chuyên môn được phân quyền mới được chỉnh sửa kế hoạch phạm vi toàn hệ thống.",
        "SCOPE_VIOLATION",
        403
      )
    }
    return
  }

  if (scopeType === "CAMPUS") {
    if (!campusId) {
      throw new TeachingPlanAccessError(
        "Kế hoạch phạm vi cơ sở bắt buộc phải chọn cơ sở áp dụng.",
        "VALIDATION_ERROR",
        400
      )
    }
    if (!ctx.isFullAccess && !ctx.allowedCampusIds.includes(campusId)) {
      throw new TeachingPlanAccessError(
        "Bạn không có quyền thao tác Kế hoạch dạy học thuộc cơ sở ngoài phạm vi phụ trách.",
        "SCOPE_VIOLATION",
        403
      )
    }
  }
}

export function assertCanApprovePlan(
  ctx: TeachingPlanAuthContext,
  scopeType: "SYSTEM" | "CAMPUS",
  campusId?: string | null
) {
  if (!ctx.canApprove) {
    throw new TeachingPlanAccessError(
      "Bạn không có quyền duyệt hoặc công bố Kế hoạch dạy học.",
      "FORBIDDEN",
      403
    )
  }
  if (
    scopeType === "CAMPUS" &&
    campusId &&
    !ctx.isFullAccess &&
    !ctx.allowedCampusIds.includes(campusId)
  ) {
    throw new TeachingPlanAccessError(
      "Bạn không có quyền duyệt kế hoạch thuộc cơ sở ngoài phạm vi phụ trách.",
      "SCOPE_VIOLATION",
      403
    )
  }
}

/**
 * Enforces that a teacher can only link periods to classes & subjects they are actually assigned to
 * (unless the actor is an authorized manager/approver within the class's campus scope).
 */
export async function assertCanLinkClassSubject(params: {
  ctx: TeachingPlanAuthContext
  classId: string
  subjectId: string
  academicYearId: string
  campusId?: string | null
}) {
  const { ctx, classId, subjectId, academicYearId, campusId } = params

  if (ctx.isFullAccess) return

  if (ctx.canManage) {
    if (campusId && !ctx.allowedCampusIds.includes(campusId)) {
      throw new TeachingPlanAccessError(
        "Lớp học thuộc cơ sở ngoài phạm vi quản lý của bạn.",
        "SCOPE_VIOLATION",
        403
      )
    }
    return
  }

  if (!ctx.teacherId) {
    throw new TeachingPlanAccessError(
      "Không tìm thấy hồ sơ giáo viên để xác thực phân công giảng dạy.",
      "FORBIDDEN",
      403
    )
  }

  // Check TeachingAssignment, TimetableSlot, or homeroomTeacher
  const [assignment, timetableSlot, homeroomClass] = await Promise.all([
    prisma.teachingAssignment.findFirst({
      where: {
        teacherId: ctx.teacherId,
        classId,
        subjectId,
        academicYearId,
      },
      select: { id: true },
    }),
    prisma.timetableSlot.findFirst({
      where: {
        classId,
        subjectId,
        status: "ACTIVE",
        OR: [
          { teacherId: ctx.teacherId },
          { coTeacherId: ctx.teacherId },
          { altTeacherId: ctx.teacherId },
        ],
      },
      select: { id: true },
    }),
    prisma.class.findFirst({
      where: {
        id: classId,
        homeroomTeacherId: ctx.teacherId,
        academicYearId,
      },
      select: { id: true, level: true },
    }),
  ])

  const isPrimaryHomeroom =
    Boolean(homeroomClass) &&
    (homeroomClass?.level || "").toLowerCase().includes("tiểu học")

  if (!assignment && !timetableSlot && !isPrimaryHomeroom) {
    throw new TeachingPlanAccessError(
      "Bạn không được phân công giảng dạy lớp và môn học này nên không thể gắn tiết kế hoạch dạy học.",
      "FORBIDDEN",
      403
    )
  }
}

function normalizeScopeLevel(level?: string | null): string {
  const raw = (level || "").trim()
  const norm = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase()
  if (norm.includes("tieu hoc") || norm === "primary" || norm === "tieu_hoc") return "Tiểu học"
  if (norm.includes("thcs") || norm === "middle") return "THCS"
  if (norm.includes("thpt") || norm === "high") return "THPT"
  if (norm.includes("mam non") || norm === "preschool" || norm === "mam_non") return "Mầm non"
  return raw
}

function normalizeScopeGrade(grade?: string | null): string {
  return (grade || "")
    .trim()
    .replace(/^khối\s*/i, "")
    .replace(/^k\s*/i, "")
    .trim()
}

export interface TeacherAssignedPlanScope {
  hasAnyAssignment: boolean
  levels: Set<string>
  gradesByLevel: Map<string, Set<string>>
  subjectIdsByGrade: Map<string, Set<string>>
  subjectCodesByGrade: Map<string, Set<string>>
  /** Exact pairs: `${subjectId}::${grade}` */
  subjectGradePairs: Set<string>
  /** Exact pairs: `${subjectCodeUpper}::${grade}` */
  subjectCodeGradePairs: Set<string>
  /** Grades where teacher is homeroom of Tiểu học or Mầm non (sees all subjects of that grade) */
  homeroomGeneralGrades: Set<string>
}

/**
 * Resolves the exact (level, grade, subject) combinations assigned to a teacher
 * from TeachingAssignment, active TimetableSlot, SpecialTeachingAssignment, and Primary/Preschool homeroom classes.
 */
export async function getTeacherAssignedPlanScope(
  teacherId: string | null,
  academicYearId?: string | null
): Promise<TeacherAssignedPlanScope> {
  const levels = new Set<string>()
  const gradesByLevel = new Map<string, Set<string>>()
  const subjectIdsByGrade = new Map<string, Set<string>>()
  const subjectCodesByGrade = new Map<string, Set<string>>()
  const subjectGradePairs = new Set<string>()
  const subjectCodeGradePairs = new Set<string>()
  const homeroomGeneralGrades = new Set<string>()

  const addScope = (
    rawLevel?: string | null,
    rawGrade?: string | null,
    subjectId?: string | null,
    subjectCode?: string | null
  ) => {
    const lvl = normalizeScopeLevel(rawLevel)
    const grd = normalizeScopeGrade(rawGrade)
    if (lvl) levels.add(lvl)
    if (lvl && grd) {
      if (!gradesByLevel.has(lvl)) gradesByLevel.set(lvl, new Set())
      gradesByLevel.get(lvl)!.add(grd)
    }
    if (grd && subjectId) {
      subjectGradePairs.add(`${subjectId}::${grd}`)
      if (!subjectIdsByGrade.has(grd)) subjectIdsByGrade.set(grd, new Set())
      subjectIdsByGrade.get(grd)!.add(subjectId)
    }
    if (grd && subjectCode) {
      const codeUpper = subjectCode.trim().toUpperCase()
      if (codeUpper) {
        subjectCodeGradePairs.add(`${codeUpper}::${grd}`)
        if (!subjectCodesByGrade.has(grd)) subjectCodesByGrade.set(grd, new Set())
        subjectCodesByGrade.get(grd)!.add(codeUpper)
      }
    }
  }

  if (!teacherId) {
    return {
      hasAnyAssignment: false,
      levels,
      gradesByLevel,
      subjectIdsByGrade,
      subjectCodesByGrade,
      subjectGradePairs,
      subjectCodeGradePairs,
      homeroomGeneralGrades,
    }
  }

  const [teachingAssignments, timetableSlots, specialAssignments, homeroomClasses] = await Promise.all([
    prisma.teachingAssignment
      .findMany({
        where: {
          teacherId,
          ...(academicYearId ? { academicYearId } : {}),
        },
        select: {
          subjectId: true,
          subject: { select: { subjectCode: true } },
          class: { select: { level: true, grade: true } },
        },
      })
      .catch(() => []),
    prisma.timetableSlot
      .findMany({
        where: {
          status: "ACTIVE",
          ...(academicYearId ? { academicYearId } : {}),
          OR: [
            { teacherId },
            { coTeacherId: teacherId },
            { altTeacherId: teacherId },
          ],
        },
        select: {
          subjectId: true,
          subject: { select: { subjectCode: true } },
          class: { select: { level: true, grade: true } },
        },
      })
      .catch(() => []),
    ((prisma as any).specialTeachingAssignment
      ?.findMany({
        where: {
          teacherId,
          status: "ACTIVE",
          ...(academicYearId ? { academicYearId } : {}),
        },
        select: {
          subjectId: true,
          grade: true,
          subject: { select: { code: true } },
          class: { select: { level: true, grade: true } },
        },
      })
      .catch(() => []) || Promise.resolve([])),
    prisma.class
      .findMany({
        where: {
          ...(academicYearId ? { academicYearId } : {}),
          OR: [
            { homeroomTeacherId: teacherId },
            { homeroomTeacherId: { contains: teacherId } },
          ],
        },
        select: { level: true, grade: true },
      })
      .catch(() => []),
  ])

  for (const a of teachingAssignments as any[]) {
    addScope(a.class?.level, a.class?.grade, a.subjectId, a.subject?.subjectCode)
  }
  for (const ts of timetableSlots as any[]) {
    addScope(ts.class?.level, ts.class?.grade, ts.subjectId, ts.subject?.subjectCode)
  }
  for (const sa of specialAssignments as any[]) {
    const grd = sa.class?.grade || sa.grade
    const lvl = sa.class?.level || (Number(normalizeScopeGrade(grd)) <= 5 ? "Tiểu học" : Number(normalizeScopeGrade(grd)) <= 9 ? "THCS" : "THPT")
    addScope(lvl, grd, sa.subjectId, sa.subject?.code)
  }
  for (const hc of homeroomClasses as any[]) {
    const lvl = normalizeScopeLevel(hc.level)
    const grd = normalizeScopeGrade(hc.grade)
    if (lvl === "Tiểu học" || lvl === "Mầm non") {
      if (lvl) levels.add(lvl)
      if (lvl && grd) {
        if (!gradesByLevel.has(lvl)) gradesByLevel.set(lvl, new Set())
        gradesByLevel.get(lvl)!.add(grd)
        homeroomGeneralGrades.add(grd)
      }
    }
  }

  const hasAnyAssignment =
    subjectGradePairs.size > 0 ||
    subjectCodeGradePairs.size > 0 ||
    homeroomGeneralGrades.size > 0

  return {
    hasAnyAssignment,
    levels,
    gradesByLevel,
    subjectIdsByGrade,
    subjectCodesByGrade,
    subjectGradePairs,
    subjectCodeGradePairs,
    homeroomGeneralGrades,
  }
}

export function matchesTeacherPlanScope(
  plan: { level?: string | null; grade?: string | null; subjectId?: string | null; subjectCode?: string | null },
  scope: TeacherAssignedPlanScope
): boolean {
  const grd = normalizeScopeGrade(plan.grade)
  if (!grd) return false

  if (scope.homeroomGeneralGrades.has(grd)) {
    const lvl = normalizeScopeLevel(plan.level)
    if (!lvl || scope.levels.has(lvl)) return true
  }

  if (plan.subjectId && scope.subjectGradePairs.has(`${plan.subjectId}::${grd}`)) {
    return true
  }

  const codeUpper = (plan.subjectCode || "").trim().toUpperCase()
  if (codeUpper && scope.subjectCodeGradePairs.has(`${codeUpper}::${grd}`)) {
    return true
  }

  return false
}
