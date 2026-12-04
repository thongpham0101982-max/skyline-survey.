import { prisma } from "@/lib/db"
import { hasModulePermission } from "@/lib/permissions"
import type {
  AchievementRoleTier,
  TeacherAchievementAccessScope,
  TeacherAchievementStatus,
} from "./types"

const SYSTEM_ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "ADMINISTRATOR"])
const EXEC_QA_ROLES = new Set([
  "KT_DBCL",
  "KTDBCL",
  "KHAO_THI",
  "DBCL",
  "ĐBCL",
  "BAN_DHCM",
  "TB_DHCM",
  "QLCM",
  "DIRECTOR",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
])
const CAMPUS_MANAGER_ROLES = new Set([
  "GDCS",
  "GĐCS",
  "GD_CS",
  "GĐ_CS",
  "GIAM_DOC_CO_SO",
  "BGH",
  "BGH_CS",
  "BGH_MN",
  "BGH MN",
  "BGH_MAM_NON",
  "BAN_GIAM_HIEU",
  "TRUONG_KHOI",
])
const DEPT_HEAD_ROLES = new Set([
  "TTCM",
  "TPCM",
  "TO_TRUONG",
  "TO_PHO",
  "NHOM_TRUONG",
  "NHOM_TRUONG_CM",
  "TBP",
  "TRUONG_BO_PHAN",
])

function isDeptHeadPosition(position?: string | null): boolean {
  const lower = String(position || "").toLowerCase().trim()
  const upper = lower.toUpperCase()
  return (
    DEPT_HEAD_ROLES.has(upper) ||
    lower.includes("tổ trưởng") ||
    lower.includes("tổ phó") ||
    lower.includes("ttcm") ||
    lower.includes("tpcm") ||
    lower.includes("nhóm trưởng")
  )
}

export async function resolveTeacherAchievementScope(
  userId?: string | null,
  roleCode?: string | null,
  userMeta?: { email?: string | null; name?: string | null }
): Promise<TeacherAchievementAccessScope> {
  const uid = String(userId || "").trim()
  const upperRole = String(roleCode || "").toUpperCase().trim()

  if (!uid) {
    return {
      userId: "",
      userName: "",
      userEmail: "",
      roleCode: "",
      roleTier: "UNAUTHORIZED",
      roleDisplayLabel: "Chưa đăng nhập",
      actorTeacherId: null,
      actorTeacherCode: null,
      canRead: false,
      canCreate: false,
      canEditOwnDraft: false,
      canReviewDepartment: false,
      canConfirm: false,
      canReturnToDraft: false,
      canImportExcel: false,
      canExportExcel: false,
      isCampusRestricted: true,
      allowedCampusIds: [],
      isDepartmentRestricted: true,
      allowedDepartmentIds: [],
    }
  }

  const [
    actorTeacher,
    campusAssignments,
    managedCampuses,
    canReadPerm,
    canUpdatePerm,
    canCreatePerm,
  ] = await Promise.all([
    prisma.teacher
      .findFirst({
        where: { userId: uid },
        select: {
          id: true,
          teacherCode: true,
          campusId: true,
          departmentId: true,
          position: true,
          positions: true,
          departmentAssignments: {
            select: { departmentId: true, position: true },
          },
          divisionAssignments: {
            select: { divisionCode: true, roleInDivision: true },
          },
        },
      })
      .catch(() => null),
    prisma.userCampusAssignment
      .findMany({
        where: { userId: uid },
        select: { campusId: true },
      })
      .catch(() => []),
    prisma.campus
      .findMany({
        where: { managerId: uid },
        select: { id: true },
      })
      .catch(() => []),
    hasModulePermission(roleCode || "", "TEACHER_ACHIEVEMENTS", "canRead").catch(() => false),
    hasModulePermission(roleCode || "", "TEACHER_ACHIEVEMENTS", "canUpdate").catch(() => false),
    hasModulePermission(roleCode || "", "TEACHER_ACHIEVEMENTS", "canCreate").catch(() => false),
  ])

  const campusIdSet = new Set<string>()
  for (const ca of campusAssignments || []) {
    if (ca.campusId) campusIdSet.add(ca.campusId)
  }
  for (const mc of managedCampuses || []) {
    if (mc.id) campusIdSet.add(mc.id)
  }
  if (actorTeacher?.campusId) {
    campusIdSet.add(actorTeacher.campusId)
  }

  const deptIdSet = new Set<string>()
  if (actorTeacher?.departmentId && isDeptHeadPosition(actorTeacher.position)) {
    deptIdSet.add(actorTeacher.departmentId)
  }
  for (const da of actorTeacher?.departmentAssignments || []) {
    if (da.departmentId && isDeptHeadPosition(da.position)) {
      deptIdSet.add(da.departmentId)
    }
  }
  // If TBP (division head), include all departments in their divisions
  if (actorTeacher?.divisionAssignments && actorTeacher.divisionAssignments.length > 0) {
    const divCodes = actorTeacher.divisionAssignments.map((d) => d.divisionCode).filter(Boolean)
    if (divCodes.length > 0) {
      const divDepts = await prisma.department
        .findMany({
          where: { divisionCode: { in: divCodes } },
          select: { id: true },
        })
        .catch(() => [])
      for (const dd of divDepts) deptIdSet.add(dd.id)
    }
  }

  let parsedPositions: string[] = []
  if (actorTeacher?.positions) {
    try {
      const p = JSON.parse(actorTeacher.positions)
      if (Array.isArray(p)) parsedPositions = p.map((x) => String(x || "").toUpperCase().trim())
    } catch {
      // ignore invalid json
    }
  }
  const hasHeadAcademicPosition = parsedPositions.some((p) =>
    ["TB_DHCM", "TRUONG_BAN_DHCM", "BAN_DHCM", "QLCM"].includes(p)
  )
  const hasGdcsPosition = parsedPositions.some((p) => ["GDCS", "GĐCS", "GIAM_DOC_CO_SO"].includes(p))

  let roleTier: AchievementRoleTier = "UNAUTHORIZED"
  let roleDisplayLabel = "Không có quyền"

  if (SYSTEM_ADMIN_ROLES.has(upperRole) || EXEC_QA_ROLES.has(upperRole) || hasHeadAcademicPosition) {
    roleTier = "SYSTEM_QA_EXEC"
    roleDisplayLabel = SYSTEM_ADMIN_ROLES.has(upperRole)
      ? "Quản trị hệ thống"
      : "Ban KT&ĐBCL / Ban ĐHCM"
  } else if (
    CAMPUS_MANAGER_ROLES.has(upperRole) ||
    hasGdcsPosition ||
    (managedCampuses && managedCampuses.length > 0)
  ) {
    roleTier = "CAMPUS_MANAGER"
    roleDisplayLabel = "Giám đốc Cơ sở / BGH"
  } else if (
    DEPT_HEAD_ROLES.has(upperRole) ||
    deptIdSet.size > 0 ||
    isDeptHeadPosition(actorTeacher?.position)
  ) {
    roleTier = "DEPARTMENT_HEAD"
    roleDisplayLabel = "Tổ trưởng / Tổ phó chuyên môn"
    if (deptIdSet.size === 0 && actorTeacher?.departmentId) {
      deptIdSet.add(actorTeacher.departmentId)
    }
  } else if (actorTeacher?.id) {
    roleTier = "TEACHER"
    roleDisplayLabel = "Giáo viên"
  } else if (canReadPerm || canCreatePerm || canUpdatePerm) {
    roleTier = campusIdSet.size > 0 ? "CAMPUS_MANAGER" : "SYSTEM_QA_EXEC"
    roleDisplayLabel = campusIdSet.size > 0 ? "Quản lý Cơ sở" : "Quản lý chuyên môn"
  }

  const isSystem = roleTier === "SYSTEM_QA_EXEC"
  const isCampus = roleTier === "CAMPUS_MANAGER"
  const isDept = roleTier === "DEPARTMENT_HEAD"
  const isTeacher = roleTier === "TEACHER"

  return {
    userId: uid,
    userName: userMeta?.name || userMeta?.email || "Người dùng",
    userEmail: userMeta?.email || "",
    roleCode: upperRole,
    roleTier,
    roleDisplayLabel,
    actorTeacherId: actorTeacher?.id || null,
    actorTeacherCode: actorTeacher?.teacherCode || null,
    canRead: roleTier !== "UNAUTHORIZED",
    canCreate: isSystem || isCampus || isDept || isTeacher,
    canEditOwnDraft: isSystem || isCampus || isDept || isTeacher,
    canReviewDepartment: isSystem || isCampus || isDept,
    canConfirm: isSystem || isCampus,
    canReturnToDraft: isSystem || isCampus || isDept,
    canImportExcel: isSystem || isCampus || isDept || isTeacher,
    canExportExcel: roleTier !== "UNAUTHORIZED",
    isCampusRestricted: isCampus || isTeacher,
    allowedCampusIds: Array.from(campusIdSet),
    isDepartmentRestricted: isDept,
    allowedDepartmentIds: Array.from(deptIdSet),
  }
}

export function canAccessTargetRecord(
  scope: TeacherAchievementAccessScope,
  target: {
    teacherId: string
    campusId?: string | null
    departmentId?: string | null
  }
): boolean {
  if (!scope.canRead) return false
  if (scope.roleTier === "SYSTEM_QA_EXEC") return true
  if (scope.actorTeacherId && target.teacherId === scope.actorTeacherId) return true

  if (scope.roleTier === "CAMPUS_MANAGER") {
    if (!target.campusId) return false
    return scope.allowedCampusIds.includes(target.campusId)
  }

  if (scope.roleTier === "DEPARTMENT_HEAD") {
    if (!target.departmentId) return false
    return scope.allowedDepartmentIds.includes(target.departmentId)
  }

  return false
}

export function computeRecordActionPermissions(
  scope: TeacherAchievementAccessScope,
  record: {
    teacherId: string
    campusId?: string | null
    departmentId?: string | null
    status: TeacherAchievementStatus
  }
): {
  canEdit: boolean
  canDelete: boolean
  canSubmit: boolean
  canConfirm: boolean
  canReturn: boolean
} {
  const inScope = canAccessTargetRecord(scope, record)
  if (!inScope) {
    return { canEdit: false, canDelete: false, canSubmit: false, canConfirm: false, canReturn: false }
  }

  const isOwn = Boolean(scope.actorTeacherId && record.teacherId === scope.actorTeacherId)
  const isDraft = record.status === "DRAFT"
  const isPending = record.status === "PENDING"
  const isConfirmed = record.status === "CONFIRMED"

  if (scope.roleTier === "SYSTEM_QA_EXEC") {
    return {
      canEdit: !isConfirmed,
      canDelete: isDraft,
      canSubmit: isDraft,
      canConfirm: isPending || isDraft,
      canReturn: isPending || isConfirmed,
    }
  }

  if (scope.roleTier === "CAMPUS_MANAGER") {
    return {
      canEdit: !isConfirmed,
      canDelete: isDraft,
      canSubmit: isDraft,
      canConfirm: isPending,
      canReturn: isPending || isConfirmed,
    }
  }

  if (scope.roleTier === "DEPARTMENT_HEAD") {
    return {
      canEdit: isDraft || isPending,
      canDelete: isDraft && isOwn,
      canSubmit: isDraft,
      canConfirm: false,
      canReturn: isPending,
    }
  }

  // TEACHER
  return {
    canEdit: isOwn && isDraft,
    canDelete: isOwn && isDraft,
    canSubmit: isOwn && isDraft,
    canConfirm: false,
    canReturn: false,
  }
}
