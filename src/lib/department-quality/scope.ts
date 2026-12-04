import { prisma } from "@/lib/db"
import { resolveThkqAccessScope } from "@/lib/ktdbcl/thkqPermissions"
import { hasModulePermission } from "@/lib/permissions"
import type {
  DepartmentQualityAccessScope,
  DepartmentQualityFilterInput,
} from "./types"

const EMAIL_SENDER_ROLES = [
  "ADMIN",
  "ADMINISTRATOR",
  "SUPER_ADMIN",
  "SUPERADMIN",
  "KT_DBCL",
  "KTDBCL",
  "ĐBCL",
  "DBCL",
  "KHAO_THI",
]

export async function resolveDepartmentQualityScope(
  userId?: string | null,
  roleCode?: string | null,
  academicYearId?: string | null,
  userMeta?: { email?: string | null; name?: string | null }
): Promise<DepartmentQualityAccessScope> {
  const uid = String(userId || "").trim()
  const upperRole = String(roleCode || "").toUpperCase().trim()

  if (!uid && !upperRole) {
    return {
      userId: "",
      userEmail: "",
      userName: "",
      roleCode: "",
      roleTier: "UNAUTHORIZED",
      roleDisplayLabel: "Chưa đăng nhập",
      canViewReport: false,
      canViewDepartmentSummary: false,
      canDrilldownAllTeachers: false,
      canSendEmail: false,
      isDepartmentRestricted: true,
      allowedDepartmentIds: [],
      isCampusRestricted: true,
      allowedCampusIds: [],
      isSubjectRestricted: true,
      allowedSubjectIds: [],
      isClassRestricted: true,
      allowedClassIds: [],
      teacherId: null,
    }
  }

  const [baseScope, canWriteModule, teacher] = await Promise.all([
    resolveThkqAccessScope(uid, upperRole, academicYearId),
    hasModulePermission(upperRole, "DEPARTMENT_TEACHER_QUALITY", "canCreate").catch(() => false),
    uid
      ? prisma.teacher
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
          .catch(() => null)
      : Promise.resolve(null),
  ])

  const isEmailSenderRole =
    EMAIL_SENDER_ROLES.some((r) => upperRole === r || upperRole.includes("KT_DBCL") || upperRole.includes("KTDBCL")) ||
    canWriteModule

  // Determine department restrictions
  const assignedDeptIds = new Set<string>()
  if (teacher?.departmentId) assignedDeptIds.add(teacher.departmentId)
  ;(teacher?.departmentAssignments || []).forEach((da) => {
    if (da.departmentId) assignedDeptIds.add(da.departmentId)
  })

  // For TTCM: if they have explicit TTCM/TPCM department assignments, restrict to those managed departments
  const ttcmDeptIds = (teacher?.departmentAssignments || [])
    .filter((da) => ["TTCM", "TPCM", "TO_TRUONG", "TBP"].includes(String(da.position || "").toUpperCase()))
    .map((da) => da.departmentId)
    .filter(Boolean)

  const allowedDepartmentIds =
    baseScope.roleTier === "DEPARTMENT_HEAD" && ttcmDeptIds.length > 0
      ? Array.from(new Set(ttcmDeptIds))
      : Array.from(assignedDeptIds)

  const isDepartmentRestricted =
    (baseScope.roleTier === "DEPARTMENT_HEAD" || baseScope.roleTier === "TEACHER_SCOPED") &&
    allowedDepartmentIds.length > 0

  // For TTCM: if TTCM has campus assignments or a single campus and is not system-wide, check if they manage cross-campus
  // Note: At Sky-Line, TTCM of a subject department (e.g. Tổ Toán) typically oversees the department across campuses unless UserCampusAssignment restricts them.
  const isCampusRestricted = baseScope.isCampusRestricted

  const canViewReport = baseScope.canViewReport
  const canViewDepartmentSummary = canViewReport
  const canDrilldownAllTeachers =
    baseScope.roleTier === "SYSTEM_QA_EXEC" ||
    baseScope.roleTier === "CAMPUS_MANAGER" ||
    baseScope.roleTier === "DEPARTMENT_HEAD"

  return {
    userId: uid,
    userEmail: userMeta?.email || "",
    userName: userMeta?.name || "",
    roleCode: upperRole,
    roleTier: baseScope.roleTier,
    roleDisplayLabel: baseScope.roleDisplayLabel,
    canViewReport,
    canViewDepartmentSummary,
    canDrilldownAllTeachers,
    canSendEmail: isEmailSenderRole,
    isDepartmentRestricted,
    allowedDepartmentIds,
    isCampusRestricted,
    allowedCampusIds: baseScope.allowedCampusIds,
    isSubjectRestricted: baseScope.isSubjectRestricted,
    allowedSubjectIds: baseScope.allowedSubjectIds,
    isClassRestricted: baseScope.isClassRestricted,
    allowedClassIds: baseScope.allowedClassIds,
    teacherId: teacher?.id || null,
  }
}

/**
 * Validates requested query filters against the user's server-side access scope.
 * Returns `{ forbidden: true, reason }` whenever an out-of-scope department, campus, subject, teacher, or class is explicitly requested.
 */
export function assertDepartmentQualityScopeAccess(
  filters: DepartmentQualityFilterInput,
  scope: DepartmentQualityAccessScope
): { forbidden: boolean; reason?: string } {
  if (!scope.canViewReport || scope.roleTier === "UNAUTHORIZED") {
    return {
      forbidden: true,
      reason: "Tài khoản của bạn không có quyền truy cập báo cáo Chất lượng tổ bộ môn phụ trách.",
    }
  }

  if (
    scope.isDepartmentRestricted &&
    filters.departmentId &&
    filters.departmentId !== "ALL" &&
    !scope.allowedDepartmentIds.includes(filters.departmentId)
  ) {
    return {
      forbidden: true,
      reason: "Tổ chuyên môn được yêu cầu nằm ngoài phạm vi phân công của tài khoản.",
    }
  }

  if (
    scope.isCampusRestricted &&
    filters.campusId &&
    filters.campusId !== "ALL" &&
    !scope.allowedCampusIds.includes(filters.campusId)
  ) {
    return {
      forbidden: true,
      reason: "Cơ sở được yêu cầu nằm ngoài phạm vi phân quyền của tài khoản.",
    }
  }

  if (
    scope.isSubjectRestricted &&
    filters.subjectId &&
    filters.subjectId !== "ALL" &&
    scope.allowedSubjectIds.length > 0 &&
    !scope.allowedSubjectIds.includes(filters.subjectId)
  ) {
    return {
      forbidden: true,
      reason: "Môn học được yêu cầu nằm ngoài phạm vi phân công của tài khoản.",
    }
  }

  if (
    scope.roleTier === "TEACHER_SCOPED" &&
    !scope.canDrilldownAllTeachers &&
    filters.teacherId &&
    filters.teacherId !== "ALL" &&
    scope.teacherId &&
    filters.teacherId !== scope.teacherId
  ) {
    return {
      forbidden: true,
      reason: "Giáo viên chỉ được xem chi tiết lớp–môn do mình phụ trách và số liệu tổng hợp Toàn tổ.",
    }
  }

  if (
    scope.isClassRestricted &&
    filters.classId &&
    filters.classId !== "ALL" &&
    scope.allowedClassIds.length > 0 &&
    !scope.allowedClassIds.includes(filters.classId)
  ) {
    return {
      forbidden: true,
      reason: "Lớp học được yêu cầu nằm ngoài phạm vi giảng dạy của tài khoản.",
    }
  }

  return { forbidden: false }
}
