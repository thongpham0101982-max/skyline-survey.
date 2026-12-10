import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getRolePermissions } from "@/lib/permissions"
import {
  isAdminRole,
  isKtdbclRole,
  isParentRole,
  isStudentRole,
  normalizeRoleCodeAscii,
} from "@/lib/rbac-utils"

export interface RewardAccessContext {
  userId: string
  userEmail: string
  userName: string
  role: string
  isAdmin: boolean
  isKtdbcl: boolean
  /** Admin & KT&ĐBCL can access all campuses + system-wide reward batches */
  canAccessSystemScope: boolean
  canReadRewards: boolean
  canManageRewards: boolean
  canReadHonors: boolean
  canExportHonors: boolean
  /** Empty array when canAccessSystemScope === true (means unrestricted); otherwise explicit campus IDs */
  allowedCampusIds: string[]
}

const CAMPUS_REWARD_MANAGER_ROLES = new Set([
  "GDCS",
  "GD_CS",
  "BGH",
  "BGH_CS",
  "BGH_PT",
  "BGH_MN",
  "BGH_MAM_NON",
  "GIAO_VU",
  "GIAO_VU_CS",
  "GVU",
  "TB_DHCM",
  "BAN_DHCM",
  "TRUONG_BAN",
])

export async function resolveUserAssignedCampusIds(userId: string): Promise<string[]> {
  if (!userId) return []
  const ids = new Set<string>()

  try {
    const [assignments, managedCampuses, teacher] = await Promise.all([
      prisma.userCampusAssignment
        .findMany({ where: { userId }, select: { campusId: true } })
        .catch(() => []),
      prisma.campus
        .findMany({ where: { managerId: userId }, select: { id: true } })
        .catch(() => []),
      prisma.teacher
        .findUnique({ where: { userId }, select: { campusId: true } })
        .catch(() => null),
    ])

    for (const row of assignments || []) {
      if (row?.campusId) ids.add(row.campusId)
    }
    for (const c of managedCampuses || []) {
      if (c?.id) ids.add(c.id)
    }
    if (teacher?.campusId) {
      ids.add(teacher.campusId)
    }
  } catch {
    // Fallback empty
  }

  return Array.from(ids)
}

export async function resolveRewardAccessContext(): Promise<RewardAccessContext | null> {
  const session = await auth()
  const user = session?.user as Record<string, unknown> | undefined
  const userId = String(user?.id || "").trim()
  if (!user || !userId) return null

  const role = String(user.role || "").trim()
  if (isParentRole(role) || isStudentRole(role)) return null

  const userEmail = String(user.email || user.name || "UNKNOWN")
  const userName = String(user.name || user.fullName || userEmail)
  const admin = isAdminRole(role)
  const ktdbcl = isKtdbclRole(role)
  const asciiRole = normalizeRoleCodeAscii(role)
  const isCampusLeadOrAcademic = CAMPUS_REWARD_MANAGER_ROLES.has(asciiRole)

  let perms: Array<{
    module?: string
    canRead?: boolean
    canCreate?: boolean
    canUpdate?: boolean
    canDelete?: boolean
  }> = []

  if (!admin) {
    perms = (await getRolePermissions(role).catch(() => [])) || []
  }

  const hasPerm = (modules: string[], flag: "canRead" | "canCreate" | "canUpdate") =>
    perms.some((p) => p?.module && modules.includes(p.module) && Boolean(p[flag]))

  const canReadRewards =
    admin ||
    ktdbcl ||
    isCampusLeadOrAcademic ||
    hasPerm(["STUDENT_REWARDS", "KTDBCL_EXAMS"], "canRead")

  const canManageRewards =
    admin ||
    ktdbcl ||
    isCampusLeadOrAcademic ||
    hasPerm(["STUDENT_REWARDS"], "canCreate") ||
    hasPerm(["STUDENT_REWARDS"], "canUpdate")

  const canReadHonors =
    admin ||
    ktdbcl ||
    isCampusLeadOrAcademic ||
    canReadRewards ||
    hasPerm(["STUDENT_HONORS", "STUDENT_REWARDS", "KTDBCL_EXAMS"], "canRead")

  const canExportHonors = canReadHonors

  const canAccessSystemScope = admin || ktdbcl

  let allowedCampusIds: string[] = []
  if (!canAccessSystemScope) {
    // Authoritative DB check so campus revocations take effect immediately rather than lingering in JWT
    const dbCampuses = await resolveUserAssignedCampusIds(userId)
    allowedCampusIds = Array.from(new Set(dbCampuses.filter(Boolean)))
  }

  return {
    userId,
    userEmail,
    userName,
    role,
    isAdmin: admin,
    isKtdbcl: ktdbcl,
    canAccessSystemScope,
    canReadRewards,
    canManageRewards,
    canReadHonors,
    canExportHonors,
    allowedCampusIds,
  }
}

export interface BatchScopeDescriptor {
  scopeType: string
  campusId: string | null
}

/**
 * Checks whether the current user is allowed to view/preview/export a specific reward batch.
 */
export function canAccessRewardBatch(
  ctx: RewardAccessContext,
  batch: BatchScopeDescriptor
): boolean {
  if (!ctx.canReadHonors && !ctx.canReadRewards) return false
  if (ctx.canAccessSystemScope) return true

  // Non-system roles cannot access system-wide batches unless explicitly granted system scope
  if (batch.scopeType === "SYSTEM" || !batch.campusId) {
    return false
  }

  return ctx.allowedCampusIds.includes(batch.campusId)
}

/**
 * Checks whether the current user is allowed to create/edit/lock/unlock a specific reward batch.
 */
export function canManageRewardBatch(
  ctx: RewardAccessContext,
  batch: BatchScopeDescriptor
): boolean {
  if (!ctx.canManageRewards) return false
  return canAccessRewardBatch(ctx, batch)
}
