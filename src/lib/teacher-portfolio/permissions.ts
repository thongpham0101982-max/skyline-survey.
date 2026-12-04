import { prisma } from "@/lib/db"
import { hasModulePermission } from "@/lib/permissions"
import type { PortfolioRoleTier, TeacherPortfolioAccessScope } from "./types"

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

export async function resolveTeacherPortfolioScope(
  userId?: string | null,
  roleCode?: string | null,
  userMeta?: { email?: string | null; name?: string | null }
): Promise<TeacherPortfolioAccessScope> {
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
      canViewList: false,
      canViewOwnProfile: false,
      canViewStudentDetails: false,
      canViewSurveyComments: false,
      canViewManagementNotes: false,
      canEditSummary: false,
      canLockSummary: false,
      canExportPdf: false,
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
    canReadPortfolio,
    canUpdatePortfolio,
    canReadSurveyResults,
    canReadStudentDetails,
  ] = await Promise.all([
    prisma.teacher
      .findFirst({
        where: { userId: uid },
        select: {
          id: true,
          campusId: true,
          departmentId: true,
          position: true,
          departmentAssignments: {
            select: { departmentId: true, position: true },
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
    hasModulePermission(upperRole, ["TEACHER_PORTFOLIO", "TEACHERS", "TEACHER_QUALITY_GOVERNANCE"], "canRead").catch(
      () => false
    ),
    hasModulePermission(upperRole, ["TEACHER_PORTFOLIO", "TEACHER_QUALITY_GOVERNANCE"], "canUpdate").catch(() => false),
    hasModulePermission(upperRole, ["SURVEY_RESULTS", "NPS_ANALYSIS", "KTDBCL_CLPH_NPS"], "canRead").catch(() => false),
    hasModulePermission(
      upperRole,
      ["KTDBCL_PHAN_TICH_THKQ", "KTDBCL_GRADE_REMARKS", "DEPARTMENT_TEACHER_QUALITY"],
      "canRead"
    ).catch(() => false),
  ])

  const explicitCampusIds = Array.from(
    new Set([
      ...campusAssignments.map((c) => c.campusId).filter(Boolean),
      ...managedCampuses.map((c) => c.id).filter(Boolean),
    ])
  )

  const managedDeptIds = Array.from(
    new Set(
      (actorTeacher?.departmentAssignments || [])
        .filter((da) => isDeptHeadPosition(da.position))
        .map((da) => da.departmentId)
        .filter(Boolean)
    )
  )
  if (managedDeptIds.length === 0 && actorTeacher?.departmentId && (DEPT_HEAD_ROLES.has(upperRole) || isDeptHeadPosition(actorTeacher.position))) {
    managedDeptIds.push(actorTeacher.departmentId)
  }

  let roleTier: PortfolioRoleTier = "UNAUTHORIZED"
  let roleDisplayLabel = "Không có quyền"

  if (SYSTEM_ADMIN_ROLES.has(upperRole)) {
    roleTier = "SYSTEM_ADMIN"
    roleDisplayLabel = "Quản trị hệ thống"
  } else if (EXEC_QA_ROLES.has(upperRole)) {
    roleTier = "BAN_DHCM_KTDBCL"
    roleDisplayLabel = upperRole.includes("KT") || upperRole.includes("DBCL") || upperRole.includes("KHAO_THI")
      ? "Ban KT&ĐBCL"
      : "Ban Điều hành Chuyên môn"
  } else if (CAMPUS_MANAGER_ROLES.has(upperRole) || managedCampuses.length > 0) {
    roleTier = "CAMPUS_MANAGER"
    roleDisplayLabel = "GĐCS / Ban Giám hiệu"
  } else if (DEPT_HEAD_ROLES.has(upperRole) || managedDeptIds.length > 0) {
    roleTier = "DEPARTMENT_HEAD"
    roleDisplayLabel = "Tổ trưởng / Tổ phó Chuyên môn"
  } else if (actorTeacher) {
    roleTier = "TEACHER_SELF"
    roleDisplayLabel = "Giáo viên"
  } else if (canReadPortfolio) {
    roleTier = explicitCampusIds.length > 0 ? "CAMPUS_MANAGER" : "BAN_DHCM_KTDBCL"
    roleDisplayLabel = roleCode || "Cán bộ quản lý"
  }

  const isSystemWide = roleTier === "SYSTEM_ADMIN" || (roleTier === "BAN_DHCM_KTDBCL" && explicitCampusIds.length === 0)

  const allowedCampusIds = isSystemWide
    ? []
    : roleTier === "CAMPUS_MANAGER"
      ? explicitCampusIds.length > 0
        ? explicitCampusIds
        : actorTeacher?.campusId
          ? [actorTeacher.campusId]
          : []
      : roleTier === "BAN_DHCM_KTDBCL"
        ? explicitCampusIds
        : roleTier === "DEPARTMENT_HEAD"
          ? explicitCampusIds // Empty means TTCM oversees their department across campuses unless restricted
          : actorTeacher?.campusId
            ? [actorTeacher.campusId]
            : []

  const isCampusRestricted = !isSystemWide && allowedCampusIds.length > 0
  const isDepartmentRestricted = roleTier === "DEPARTMENT_HEAD"
  const allowedDepartmentIds = isDepartmentRestricted ? managedDeptIds : []

  const isManager =
    roleTier === "SYSTEM_ADMIN" ||
    roleTier === "BAN_DHCM_KTDBCL" ||
    roleTier === "CAMPUS_MANAGER" ||
    roleTier === "DEPARTMENT_HEAD"

  return {
    userId: uid,
    userName: userMeta?.name || "",
    userEmail: userMeta?.email || "",
    roleCode: upperRole,
    roleTier,
    roleDisplayLabel,
    actorTeacherId: actorTeacher?.id || null,
    canViewList: isManager,
    canViewOwnProfile: Boolean(actorTeacher) || isManager,
    canViewStudentDetails: isManager || Boolean(actorTeacher) || canReadStudentDetails,
    canViewSurveyComments:
      roleTier === "SYSTEM_ADMIN" ||
      roleTier === "BAN_DHCM_KTDBCL" ||
      roleTier === "CAMPUS_MANAGER" ||
      canReadSurveyResults,
    canViewManagementNotes: isManager,
    canEditSummary:
      roleTier === "SYSTEM_ADMIN" ||
      roleTier === "BAN_DHCM_KTDBCL" ||
      roleTier === "CAMPUS_MANAGER" ||
      roleTier === "DEPARTMENT_HEAD" ||
      canUpdatePortfolio,
    canLockSummary:
      roleTier === "SYSTEM_ADMIN" ||
      roleTier === "BAN_DHCM_KTDBCL" ||
      roleTier === "CAMPUS_MANAGER" ||
      roleTier === "DEPARTMENT_HEAD",
    canExportPdf: isManager || Boolean(actorTeacher),
    canExportExcel: isManager,
    isCampusRestricted,
    allowedCampusIds,
    isDepartmentRestricted,
    allowedDepartmentIds,
  }
}

export interface TargetTeacherOrgContext {
  teacherId: string
  campusIds: string[]
  departmentIds: string[]
}

/**
 * Checks whether the actor has server-side permission to view a specific teacher's portfolio.
 */
export function canAccessTeacherPortfolio(
  scope: TeacherPortfolioAccessScope,
  target: TargetTeacherOrgContext
): { allowed: boolean; reason?: string } {
  if (scope.roleTier === "UNAUTHORIZED") {
    return { allowed: false, reason: "Vui lòng đăng nhập để truy cập Hồ sơ giáo viên." }
  }

  // Own profile is always accessible to the teacher
  if (scope.actorTeacherId && scope.actorTeacherId === target.teacherId) {
    return { allowed: true }
  }

  if (scope.roleTier === "TEACHER_SELF") {
    return {
      allowed: false,
      reason: "Giáo viên chỉ được xem Hồ sơ năng lực của chính mình.",
    }
  }

  if (scope.roleTier === "SYSTEM_ADMIN") {
    return { allowed: true }
  }

  if (scope.isCampusRestricted && scope.allowedCampusIds.length > 0) {
    const campusMatch = target.campusIds.some((cid) => scope.allowedCampusIds.includes(cid))
    if (!campusMatch) {
      return {
        allowed: false,
        reason: "Hồ sơ giáo viên này thuộc cơ sở ngoài phạm vi phân quyền của tài khoản.",
      }
    }
  }

  if (scope.isDepartmentRestricted) {
    if (scope.allowedDepartmentIds.length === 0) {
      return {
        allowed: false,
        reason: "Tài khoản TTCM chưa được gán tổ chuyên môn quản lý.",
      }
    }
    const deptMatch = target.departmentIds.some((did) => scope.allowedDepartmentIds.includes(did))
    if (!deptMatch) {
      return {
        allowed: false,
        reason: "Hồ sơ giáo viên này thuộc tổ chuyên môn ngoài phạm vi quản lý của bạn.",
      }
    }
  }

  return { allowed: true }
}
