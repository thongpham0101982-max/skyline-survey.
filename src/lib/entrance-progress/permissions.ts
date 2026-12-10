import {
  isSuperAdminRole,
  isKtdbclEntranceRole,
  isGdcsOrBghEntranceRole,
  isGiaoVuEntranceRole,
  isTuVanEntranceRole,
} from "./constants"

export type EntranceLevel = "k12" | "preschool"

export interface EntrancePermissionSummary {
  canAccessK12: boolean
  canAccessPreschool: boolean
  canList: boolean
  canOperate: boolean
  canAssign: boolean
  canApprove: boolean
  canViewApproval: boolean
  canReport: boolean
  canConfig: boolean
  isReadOnlyApproval: boolean
  defaultLevel: EntranceLevel | null
}

const PRESCHOOL_ONLY_ROLES = [
  "BGH_MN",
  "BGH MN",
  "BGH_MAM_NON",
  "BGH MẦM NON",
  "BGH MÂM NON",
  "GV_MN",
  "MN",
  "MAM_NON",
]

export function isPreschoolOnlyRole(role?: string | null): boolean {
  const upper = String(role || "").toUpperCase().trim()
  if (!upper) return false
  return PRESCHOOL_ONLY_ROLES.some((r) => upper === r || upper.includes(r))
}

const LEGACY_K12_CODES = [
  "KSDV_SCOPE_K12",
  "STUDENT_INFO_K12",
  "PHAN_CONG_K12",
  "PHAN_CONG_CHUYEN_HE",
  "INPUT_ASSESSMENTS_REPORTS",
  "INPUT_ASSESSMENTS",
  "CAU_HINH_FILE_DIEM_KSDV",
]

const LEGACY_PRESCHOOL_CODES = [
  "KSDV_SCOPE_MAM_NON",
  "STUDENT_INFO_MAM_NON",
  "PHAN_CONG_MAM_NON",
  "XET_DUYET_MAM_NON",
  "PRESCHOOL_INPUT_ASSESSMENTS",
]

/**
 * Single Source of Truth for Entrance Assessment (KSĐV) permissions.
 * Backward-compatible with both legacy granular DB module codes and the new 2-layer model
 * (Scope: KSDV_SCOPE_K12 / KSDV_SCOPE_MAM_NON + 6 Function Modules).
 */
export function resolveEntrancePermissions(
  role?: string | null,
  rolePermissions: Array<{
    module: string
    canRead?: boolean
    canCreate?: boolean
    canUpdate?: boolean
    canDelete?: boolean
  }> = []
): EntrancePermissionSummary {
  const upper = String(role || "").toUpperCase().trim()
  const isAdmin = isSuperAdminRole(upper) || isKtdbclEntranceRole(upper)
  const isPreschoolBgh = isPreschoolOnlyRole(upper)
  const isGdcs = isGdcsOrBghEntranceRole(upper) && !isPreschoolBgh
  const isGiaoVu = isGiaoVuEntranceRole(upper)
  const isTuVan = isTuVanEntranceRole(upper)

  if (isAdmin) {
    return {
      canAccessK12: true,
      canAccessPreschool: true,
      canList: true,
      canOperate: true,
      canAssign: true,
      canApprove: true,
      canViewApproval: true,
      canReport: true,
      canConfig: true,
      isReadOnlyApproval: false,
      defaultLevel: "k12",
    }
  }

  const readable = new Set(
    (rolePermissions || []).filter((p) => p?.canRead).map((p) => p.module)
  )
  const writable = new Set(
    (rolePermissions || [])
      .filter((p) => p?.canCreate || p?.canUpdate || p?.canDelete)
      .map((p) => p.module)
  )

  const hasExplicitScope =
    readable.has("KSDV_SCOPE_K12") || readable.has("KSDV_SCOPE_MAM_NON")
  const hasLegacyK12 = LEGACY_K12_CODES.some((c) => readable.has(c))
  const hasLegacyPreschool = LEGACY_PRESCHOOL_CODES.some((c) => readable.has(c))

  let canAccessK12 = false
  let canAccessPreschool = false

  if (hasExplicitScope) {
    canAccessK12 = readable.has("KSDV_SCOPE_K12")
    canAccessPreschool = readable.has("KSDV_SCOPE_MAM_NON")
  } else if (hasLegacyK12 || hasLegacyPreschool) {
    canAccessK12 = hasLegacyK12
    canAccessPreschool = hasLegacyPreschool
  } else if (isPreschoolBgh) {
    canAccessK12 = false
    canAccessPreschool = true
  } else if (isGdcs || isGiaoVu || isTuVan) {
    canAccessK12 = true
    canAccessPreschool = true
  } else {
    // Generic custom role with top-level KSĐV modules but no explicit scope -> allow both
    const hasAnyTopLevel = [
      "STUDENT_INFO",
      "DIEU_HANH_KHAO_SAT",
      "PHAN_CONG_KHAO_SAT",
      "KET_QUA_KHAO_SAT",
      "XET_DUYET_KET_QUA",
      "INPUT_ASSESSMENT_REPORTS",
      "CAU_HINH_KHAO_SAT",
    ].some((c) => readable.has(c))
    canAccessK12 = hasAnyTopLevel
    canAccessPreschool = hasAnyTopLevel
  }

  const canList =
    readable.has("STUDENT_INFO") ||
    readable.has("STUDENT_INFO_K12") ||
    readable.has("STUDENT_INFO_MAM_NON") ||
    isGdcs ||
    isPreschoolBgh ||
    isGiaoVu ||
    isTuVan

  const canOperate =
    readable.has("DIEU_HANH_KHAO_SAT") ||
    canList ||
    readable.has("PHAN_CONG_KHAO_SAT") ||
    readable.has("XET_DUYET_KET_QUA")

  const canAssign =
    readable.has("PHAN_CONG_KHAO_SAT") ||
    readable.has("PHAN_CONG_K12") ||
    readable.has("PHAN_CONG_MAM_NON") ||
    readable.has("PHAN_CONG_CHUYEN_HE") ||
    isGdcs ||
    isPreschoolBgh ||
    isGiaoVu

  const canViewApproval =
    readable.has("XET_DUYET_KET_QUA") ||
    readable.has("INPUT_ASSESSMENTS_REPORTS") ||
    readable.has("XET_DUYET_MAM_NON") ||
    readable.has("KET_QUA_KHAO_SAT") ||
    isGdcs ||
    isPreschoolBgh ||
    isGiaoVu ||
    isTuVan

  const hasApprovalWrite =
    writable.has("XET_DUYET_KET_QUA") ||
    writable.has("INPUT_ASSESSMENTS_REPORTS") ||
    writable.has("XET_DUYET_MAM_NON") ||
    isGdcs ||
    isPreschoolBgh

  const isReadOnlyApproval = (isGiaoVu || isTuVan) && !isGdcs && !isPreschoolBgh
  const canApprove = canViewApproval && hasApprovalWrite && !isReadOnlyApproval

  const canReport =
    readable.has("INPUT_ASSESSMENT_REPORTS") ||
    isGdcs ||
    isPreschoolBgh ||
    isGiaoVu ||
    isTuVan

  const canConfig =
    readable.has("CAU_HINH_KHAO_SAT") ||
    readable.has("CAU_HINH_KHAO_SAT_CHUNG") ||
    readable.has("CAU_HINH_FILE_DIEM_KSDV") ||
    readable.has("INPUT_ASSESSMENTS") ||
    readable.has("PRESCHOOL_INPUT_ASSESSMENTS")

  const defaultLevel: EntranceLevel | null = canAccessK12
    ? "k12"
    : canAccessPreschool
      ? "preschool"
      : null

  return {
    canAccessK12,
    canAccessPreschool,
    canList,
    canOperate,
    canAssign,
    canApprove,
    canViewApproval,
    canReport,
    canConfig,
    isReadOnlyApproval,
    defaultLevel,
  }
}

export function resolveReadableEntranceSteps(
  role?: string | null,
  readableModules: string[] = []
): {
  list: boolean
  handover: boolean
  assign: boolean
  approval: boolean
  reports: boolean
  config: boolean
  canAccessK12: boolean
  canAccessPreschool: boolean
} {
  const perms = (readableModules || []).map((m) => ({ module: m, canRead: true }))
  const s = resolveEntrancePermissions(role, perms)
  return {
    list: s.canList,
    handover: s.canOperate,
    assign: s.canAssign,
    approval: s.canViewApproval,
    reports: s.canReport,
    config: s.canConfig,
    canAccessK12: s.canAccessK12,
    canAccessPreschool: s.canAccessPreschool,
  }
}
