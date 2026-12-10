// @ts-nocheck
import { prisma } from "@/lib/db"
import { APP_CATEGORIES, ALL_APP_MODULES, WORKHUB_MODULE_CODES } from "@/config/modules"
import { isKtdbclRoleCode } from "@/lib/qa-workspace/weeklyReportSchema"
import {
  isKtdbclEntranceRole,
  isGdcsOrBghEntranceRole,
  isGiaoVuEntranceRole,
  isTuVanEntranceRole,
} from "@/lib/entrance-progress/constants"

/**
 * Normalizes role code variations (e.g. "BGH MN", "BGH_MN", "bgh mn", "ns", "NS")
 */
export function getRoleVariants(roleCode: string): string[] {
  const norm = (roleCode || "").trim()
  if (!norm) return []
  return Array.from(new Set([
    norm,
    norm.toUpperCase(),
    norm.toLowerCase(),
    norm.replace(/\s+/g, "_"),
    norm.replace(/_/g, " "),
    norm.toUpperCase().replace(/\s+/g, "_"),
    norm.toUpperCase().replace(/_/g, " ")
  ]))
}

/**
 * Retrieves all permission records for a given role code
 */
export async function getRolePermissions(roleCode: string): Promise<any[]> {
  const upper = (roleCode || "").toUpperCase().trim()
  if (upper === "ADMIN" || upper === "SUPER_ADMIN" || upper === "SUPERADMIN") {
    return ALL_APP_MODULES.map((m: any) => ({
      roleCode,
      module: m.code,
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true
    }))
  }

  const variants = getRoleVariants(roleCode)
  const pAny = prisma as any
  if (!pAny || !pAny.permission) return []

  try {
    const raw = await pAny.permission.findMany({
      where: { roleCode: { in: variants } }
    })
    const perms = [...raw]
    const duGioPerm = perms.find((p: any) => p.module === "DU_GIO_K12")
    if (duGioPerm && !perms.some((p: any) => p.module === "TEACHING_PLAN")) {
      perms.push({ ...duGioPerm, module: "TEACHING_PLAN" })
    }
    const manageClassesPerm = perms.find((p: any) => p.module === "MANAGE_CLASSES" || p.module === "STUDENT_TRANSFERS")
    if (manageClassesPerm && !perms.some((p: any) => p.module === "STUDENT_NAME_REQUESTS")) {
      perms.push({ ...manageClassesPerm, module: "STUDENT_NAME_REQUESTS" })
    }
    const studentInfoPerm = perms.find((p: any) => p.module === "STUDENT_INFO")
    if (studentInfoPerm && !perms.some((p: any) => p.module === "KET_QUA_KHAO_SAT")) {
      perms.push({ ...studentInfoPerm, module: "KET_QUA_KHAO_SAT" })
    }
    const timetablePerm = perms.find((p: any) => p.module === "TIMETABLE")
    if (timetablePerm) {
      const timetableSubCodes = [
        "TIMETABLE_OVERVIEW",
        "TIMETABLE_CONFIG",
        "TIMETABLE_QUOTA",
        "TIMETABLE_SCHEDULE",
        "TIMETABLE_LOOKUP",
        "TIMETABLE_ADJUST",
        "TIMETABLE_PUBLISH",
      ]
      for (const sc of timetableSubCodes) {
        if (!perms.some((p: any) => p.module === sc)) {
          perms.push({ ...timetablePerm, module: sc })
        }
      }
    }
    const dgnlPerm = perms.find((p: any) => p.module === "QL_DGNL" || p.module === "COMPETENCY_ASSESSMENT")
    if (dgnlPerm) {
      const dgnlSubCodes = [
        "COMPETENCY_IMPORT",
        "COMPETENCY_SUBJECTS",
        "COMPETENCY_ALIASES",
        "COMPETENCY_HISTORY",
        "QL_DGNL",
      ]
      for (const sc of dgnlSubCodes) {
        if (!perms.some((p: any) => p.module === sc)) {
          perms.push({ ...dgnlPerm, module: sc })
        }
      }
    }
    const thkqPerm = perms.find(
      (p: any) =>
        p.module === "KTDBCL_PHAN_TICH_THKQ" ||
        p.module === "KTDBCL_GRADE_REMARKS" ||
        p.module === "KTDBCL_THONG_KE_BAO_CAO" ||
        p.module === "KTDBCL_GIAM_SAT_TIEN_DO" ||
        p.module === "KTDBCL_THKQ_GIAM_SAT_NHAP"
    )
    if (thkqPerm) {
      const thkqSubCodes = [
        "KTDBCL_PHAN_TICH_THKQ",
        "KTDBCL_THKQ_KT_DINH_KY",
        "KTDBCL_THKQ_CHAT_LUONG_GV",
        "KTDBCL_THKQ_DIEM_TB",
        "KTDBCL_THKQ_KHOANG_DIEM",
        "KTDBCL_THKQ_GIAM_SAT_NHAP",
        "KTDBCL_THKQ_TONG_HOP_HE_THONG",
        "KTDBCL_GIAM_SAT_TIEN_DO",
        "KTDBCL_GSTD_HS_THIEU_DIEM",
        "KTDBCL_GSTD_TINH_HINH_NHAP",
        "KTDBCL_THONG_KE_BAO_CAO",
        "KTDBCL_TK_DUYET_MO_SO",
        "KTDBCL_TK_PHAN_HOI",
      ]
      for (const sc of thkqSubCodes) {
        if (!perms.some((p: any) => p.module === sc)) {
          perms.push({ ...thkqPerm, module: sc })
        }
      }
    }
    return perms
  } catch (err) {
    console.error("Error fetching permissions for role:", roleCode, err)
    return []
  }
}

/**
 * Returns all module codes that this role is allowed to read.
 * Automatically marks parent module code as readable if any of its submodules are readable.
 */
export async function getRoleReadableModules(roleCode: string): Promise<string[]> {
  const upper = (roleCode || "").toUpperCase().trim()
  if (upper === "ADMIN" || upper === "SUPER_ADMIN" || upper === "SUPERADMIN") {
    return ALL_APP_MODULES.map((m: any) => m.code)
  }

  const permissions = await getRolePermissions(roleCode)
  const readableModules = new Set<string>(
    permissions.filter((p: any) => p.canRead).map((p: any) => p.module)
  )

  const isPreschoolBgh = [
    "BGH_MN",
    "BGH MN",
    "BGH_MAM_NON",
    "BGH MẦM NON",
    "BGH MÂM NON",
  ].some((r) => upper === r || upper.includes(r))

  // Chuẩn hóa phân quyền danh mục Khảo sát đầu vào theo mô hình 2 lớp (Phạm vi bậc học + 6 chức năng)
  if (isKtdbclEntranceRole(upper)) {
    ;[
      "KSDV_SCOPE",
      "KSDV_SCOPE_K12",
      "KSDV_SCOPE_MAM_NON",
      "DIEU_HANH_KHAO_SAT",
      "STUDENT_INFO",
      "PHAN_CONG_KHAO_SAT",
      "XET_DUYET_KET_QUA",
      "INPUT_ASSESSMENT_REPORTS",
      "CAU_HINH_KHAO_SAT",
      "ADMIN_STUDENT_PROFILES",
    ].forEach((m) => readableModules.add(m))
  } else if (isGiaoVuEntranceRole(upper)) {
    ;[
      "KSDV_SCOPE",
      "KSDV_SCOPE_K12",
      "KSDV_SCOPE_MAM_NON",
      "DIEU_HANH_KHAO_SAT",
      "STUDENT_INFO",
      "PHAN_CONG_KHAO_SAT",
      "XET_DUYET_KET_QUA",
      "INPUT_ASSESSMENT_REPORTS",
    ].forEach((m) => readableModules.add(m))
  } else if (isTuVanEntranceRole(upper)) {
    ;[
      "KSDV_SCOPE",
      "KSDV_SCOPE_K12",
      "KSDV_SCOPE_MAM_NON",
      "DIEU_HANH_KHAO_SAT",
      "STUDENT_INFO",
      "XET_DUYET_KET_QUA",
      "INPUT_ASSESSMENT_REPORTS",
    ].forEach((m) => readableModules.add(m))
  } else if (isGdcsOrBghEntranceRole(upper)) {
    if (isPreschoolBgh) {
      ;[
        "KSDV_SCOPE",
        "KSDV_SCOPE_MAM_NON",
        "DIEU_HANH_KHAO_SAT",
        "STUDENT_INFO",
        "PHAN_CONG_KHAO_SAT",
        "XET_DUYET_KET_QUA",
        "INPUT_ASSESSMENT_REPORTS",
      ].forEach((m) => readableModules.add(m))
    } else {
      ;[
        "KSDV_SCOPE",
        "KSDV_SCOPE_K12",
        "KSDV_SCOPE_MAM_NON",
        "DIEU_HANH_KHAO_SAT",
        "STUDENT_INFO",
        "PHAN_CONG_KHAO_SAT",
        "XET_DUYET_KET_QUA",
        "INPUT_ASSESSMENT_REPORTS",
      ].forEach((m) => readableModules.add(m))
    }
  }

  // Tương thích ngược từ các mã phân quyền KSĐV cũ trong DB sang mô hình 2 lớp mới
  if (
    readableModules.has("STUDENT_INFO_K12") ||
    readableModules.has("PHAN_CONG_K12") ||
    readableModules.has("PHAN_CONG_CHUYEN_HE") ||
    readableModules.has("INPUT_ASSESSMENTS_REPORTS") ||
    readableModules.has("INPUT_ASSESSMENTS") ||
    readableModules.has("CAU_HINH_FILE_DIEM_KSDV")
  ) {
    readableModules.add("KSDV_SCOPE")
    readableModules.add("KSDV_SCOPE_K12")
  }
  if (
    readableModules.has("STUDENT_INFO_MAM_NON") ||
    readableModules.has("PHAN_CONG_MAM_NON") ||
    readableModules.has("XET_DUYET_MAM_NON") ||
    readableModules.has("PRESCHOOL_INPUT_ASSESSMENTS")
  ) {
    readableModules.add("KSDV_SCOPE")
    readableModules.add("KSDV_SCOPE_MAM_NON")
  }
  if (readableModules.has("STUDENT_INFO_K12") || readableModules.has("STUDENT_INFO_MAM_NON")) {
    readableModules.add("STUDENT_INFO")
  }
  if (
    readableModules.has("PHAN_CONG_K12") ||
    readableModules.has("PHAN_CONG_MAM_NON") ||
    readableModules.has("PHAN_CONG_CHUYEN_HE")
  ) {
    readableModules.add("PHAN_CONG_KHAO_SAT")
  }
  if (
    readableModules.has("INPUT_ASSESSMENTS_REPORTS") ||
    readableModules.has("XET_DUYET_MAM_NON") ||
    readableModules.has("KET_QUA_KHAO_SAT")
  ) {
    readableModules.add("XET_DUYET_KET_QUA")
  }
  if (
    readableModules.has("CAU_HINH_KHAO_SAT_CHUNG") ||
    readableModules.has("CAU_HINH_FILE_DIEM_KSDV")
  ) {
    readableModules.add("CAU_HINH_KHAO_SAT")
  }

  if (
    readableModules.has("STUDENT_INFO") ||
    readableModules.has("CAU_HINH_KHAO_SAT") ||
    readableModules.has("PHAN_CONG_KHAO_SAT") ||
    readableModules.has("XET_DUYET_KET_QUA") ||
    readableModules.has("INPUT_ASSESSMENTS")
  ) {
    readableModules.add("DIEU_HANH_KHAO_SAT")
  }

  if (
    readableModules.has("MANAGE_CLASSES") ||
    readableModules.has("STUDENT_TRANSFERS") ||
    isGiaoVuEntranceRole(upper) ||
    isGdcsOrBghEntranceRole(upper) ||
    isKtdbclEntranceRole(upper)
  ) {
    readableModules.add("STUDENT_NAME_REQUESTS")
  }

  // Cho phép Ban KT&ĐBCL, Quản lý Cơ sở, BGH, Giáo vụ và Giáo viên truy cập chức năng In bảng tên Họp PHHS
  if (
    isKtdbclEntranceRole(upper) ||
    isGdcsOrBghEntranceRole(upper) ||
    isGiaoVuEntranceRole(upper) ||
    ["TEACHER", "GV", "GIAO_VIEN"].some((r) => upper === r || upper.includes(r))
  ) {
    readableModules.add("NAMEPLATES_PHHS")
  }

  if (isKtdbclEntranceRole(upper) || isGdcsOrBghEntranceRole(upper)) {
    readableModules.add("KTDBCL_HOP_PHU_HUYNH")
    readableModules.add("KTDBCL_HPH_OVERVIEW")
    readableModules.add("KTDBCL_HPH_MEETINGS")
    readableModules.add("KTDBCL_HPH_FEEDBACK")
    readableModules.add("KTDBCL_HPH_MINUTES")
    readableModules.add("KPI_PHAM_CHAT_TU_HAO")
    readableModules.add("DEPARTMENT_TEACHER_QUALITY")
    readableModules.add("BELOW_STANDARD_PROGRESS_KPI")
    readableModules.add("STUDENT_REWARDS")
    readableModules.add("STUDENT_HONORS")
  }

  // Cho phép Giáo vụ cơ sở và các tài khoản có quyền QL Thành tích / Khen thưởng truy cập phân hệ Khen thưởng & Vinh danh
  if (
    isGiaoVuEntranceRole(upper) ||
    readableModules.has("KTDBCL_EXAMS") ||
    readableModules.has("STUDENT_REWARDS") ||
    readableModules.has("STUDENT_HONORS")
  ) {
    readableModules.add("STUDENT_REWARDS")
    readableModules.add("STUDENT_HONORS")
  }

  // Cho phép Ban KT&ĐBCL, ĐHCM, GĐCS, TTCM/TPCM/TBP và Giáo viên truy cập Chất lượng tổ bộ môn phụ trách
  // và Thống kê HS dưới chuẩn & Tiến bộ
  // (phạm vi dữ liệu chi tiết được kiểm soát chặt chẽ tại máy chủ theo vai trò và phân công)
  if (
    isKtdbclEntranceRole(upper) ||
    isGdcsOrBghEntranceRole(upper) ||
    isGiaoVuEntranceRole(upper) ||
    readableModules.has("KTDBCL_PHAN_TICH_THKQ") ||
    readableModules.has("CAMPUS_QUALITY_GOVERNANCE") ||
    [
      "TB_DHCM",
      "BAN_DHCM",
      "DHCM",
      "TTCM",
      "TPCM",
      "TO_TRUONG",
      "TBP",
      "TEACHER",
      "GV",
      "GIAO_VIEN",
      "GVCN",
      "GVBM",
      "GVNN",
    ].some((r) => upper === r || upper.includes(r))
  ) {
    readableModules.add("DEPARTMENT_TEACHER_QUALITY")
    readableModules.add("BELOW_STANDARD_PROGRESS_KPI")
  }

  // Cả WorkHub • Quản lý công việc & KPI (WORKHUB_*) và Báo cáo Tuần (WEEKLY_REPORTS)
  // CHỈ dành riêng cho các tài khoản thuộc nhóm quyền Ban KT&ĐBCL, tuyệt đối không xuất hiện trên tài khoản khác.
  const isStrictKtdbclRole = isKtdbclRoleCode(upper)
  for (const existingMod of Array.from(readableModules)) {
    if (existingMod.startsWith("WORKHUB_")) {
      readableModules.delete(existingMod)
    }
  }
  if (isStrictKtdbclRole) {
    WORKHUB_MODULE_CODES.forEach((code) => readableModules.add(code))
    readableModules.add("WEEKLY_REPORTS")
  } else {
    readableModules.delete("WEEKLY_REPORTS")
  }

  // Automatically grant parent module if any submodule is readable
  APP_CATEGORIES.forEach((cat: any) => {
    cat.modules.forEach((m: any) => {
      if (m.subModules && m.subModules.length > 0) {
        const hasReadableSub = m.subModules.some((sub: any) => readableModules.has(sub.code))
        if (hasReadableSub) {
          readableModules.add(m.code)
        }
      }
    })
  })

  return Array.from(readableModules)
}

/**
 * Determines the first permitted route (landing page) for a given role.
 * Scans APP_CATEGORIES in order to locate the first module or submodule with canRead permission.
 */
export async function getDefaultRouteForRole(roleCode: string): Promise<string | null> {
  const upper = (roleCode || "").toUpperCase().trim()
  if (upper === "ADMIN" || upper === "SUPER_ADMIN" || upper === "SUPERADMIN") {
    return "/admin"
  }
  if (["TEACHER", "GV_MN", "GVNN", "GV", "GIAO_VIEN"].includes(upper)) {
    return "/teacher"
  }

  const readable = await getRoleReadableModules(roleCode)
  if (!readable || readable.length === 0) {
    return null
  }

  // Scan through categories in order
  for (const cat of APP_CATEGORIES) {
    for (const m of cat.modules) {
      if (m.hiddenInSidebar) continue
      if (m.requiresAdmin && upper !== "ADMIN" && upper !== "SUPER_ADMIN") continue

      if (m.subModules && m.subModules.length > 0) {
        for (const sm of m.subModules) {
          if (readable.includes(sm.code)) {
            return sm.href || m.href
          }
        }
      }

      if (readable.includes(m.code)) {
        return m.href
      }
    }
  }

  return null
}

/**
 * Checks if a role has the specified permission for one or more modules.
 */
export async function hasModulePermission(
  roleCode: string,
  modules: string | string[],
  action: "canRead" | "canCreate" | "canUpdate" | "canDelete" = "canRead"
): Promise<boolean> {
  const upper = (roleCode || "").toUpperCase().trim()
  if (upper === "ADMIN" || upper === "SUPER_ADMIN" || upper === "SUPERADMIN") {
    return true
  }

  const rawModuleList = Array.isArray(modules) ? modules : [modules]
  const expandedModules = new Set<string>(rawModuleList)
  for (const mod of rawModuleList) {
    if (mod.startsWith("TIMETABLE_")) {
      expandedModules.add("TIMETABLE")
    }
    if (mod.startsWith("COMPETENCY_") || mod === "QL_DGNL") {
      expandedModules.add("QL_DGNL")
      expandedModules.add("COMPETENCY_ASSESSMENT")
    }
  }
  const moduleList = Array.from(expandedModules)
  const variants = getRoleVariants(roleCode)
  const pAny = prisma as any

  if (!pAny || !pAny.permission) return false

  try {
    const count = await pAny.permission.count({
      where: {
        roleCode: { in: variants },
        module: { in: moduleList },
        [action]: true
      }
    })

    if (count > 0) return true

    // Check if checking for a submodule and parent has read permission, or vice versa
    const readable = await getRoleReadableModules(roleCode)
    if (action === "canRead") {
      return moduleList.some(mod => readable.includes(mod))
    }
    return false
  } catch (err) {
    console.error("Error checking module permission:", roleCode, modules, err)
    return false
  }
}
