import { prisma } from "@/lib/db";
import { getRolePermissions } from "@/lib/permissions";
import {
  ENTRANCE_OPERATIONS_ROLES,
  getResolvedAuthContext,
  type ResolvedAuthContext,
} from "@/lib/security-guard";
import { getCampusGiaovuEmail, normalizeCampusCode } from "@/lib/orientation/service";

export interface SimpleCampusInfo {
  id: string;
  campusCode: string;
  campusName: string;
}

export interface AssignmentSenderContext {
  auth: ResolvedAuthContext;
  userId: string;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  position?: string;
  positions?: string;
  role: string;
  roles?: string[];
  departmentCode?: string;
  departmentName?: string;
  isSystemWide: boolean;
  allowedCampuses: SimpleCampusInfo[];
  allowedCampusIds: string[];
  primaryCampus: SimpleCampusInfo | null;
}

export interface AssignmentEmailBranding {
  campusCode: string;
  campusName: string;
  cleanCampusLabel: string;
  senderUnitLabel: string;
  isTeamLead: boolean;
  subjectPrefix: string;
  announcerPhrase: string;
  fromDisplayName: string;
  footerDeptLabel: string;
  replyTo: string;
  giaovuCcEmail: string;
}

export const SYSTEM_WIDE_ENTRANCE_ROLES = new Set([
  "ADMIN",
  "SUPER_ADMIN",
  "SUPERADMIN",
  "KT_DBCL",
  "KTDBCL",
  "KHAO_THI",
  "ĐBCL",
  "DBCL",
  "BAN_DHCM",
  "TB_DHCM",
  "BGH",
  "BAN_GIAM_HIEU",
]);

export const K12_ASSIGNMENT_PERMISSION_MODULES = [
  "PHAN_CONG_K12",
  "PHAN_CONG_KHAO_SAT",
  "INPUT_ASSESSMENTS_ASSIGNMENTS",
  "INPUT_ASSESSMENTS",
];

export const PRESCHOOL_ASSIGNMENT_PERMISSION_MODULES = [
  "PCKS_MAM_NON",
  "PHAN_CONG_MAM_NON",
  "PHAN_CONG_KHAO_SAT",
  "PRESCHOOL_INPUT_ASSESSMENTS",
];

/**
 * Resolves the logged-in user/teacher, verifies they have permission for entrance assignment operations,
 * and loads their campus assignments (Teacher.campus, UserCampusAssignment, managedCampuses).
 */
export async function resolveAssignmentSenderContext(
  permissionModules: string[]
): Promise<AssignmentSenderContext | null> {
  const authCtx = await getResolvedAuthContext();
  if (!authCtx || authCtx.isParent) return null;

  const isSystemWide =
    SYSTEM_WIDE_ENTRANCE_ROLES.has(authCtx.role) ||
    authCtx.roles.some((r) => SYSTEM_WIDE_ENTRANCE_ROLES.has(r));

  let hasPermission =
    isSystemWide ||
    ENTRANCE_OPERATIONS_ROLES.has(authCtx.role) ||
    authCtx.roles.some((r) => ENTRANCE_OPERATIONS_ROLES.has(r));

  if (!hasPermission && authCtx.role) {
    try {
      const perms = await getRolePermissions(authCtx.role);
      hasPermission = perms.some(
        (p: any) =>
          permissionModules.includes(p.module) &&
          Boolean(p.canUpdate || p.canCreate)
      );
    } catch {
      hasPermission = false;
    }
  }

  if (!hasPermission) return null;

  const dbUser = await (prisma as any).user
    .findUnique({
      where: { id: authCtx.userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        teacher: {
          select: {
            id: true,
            teacherName: true,
            email: true,
            phone: true,
            position: true,
            positions: true,
            campusId: true,
            campus: {
              select: { id: true, campusCode: true, campusName: true },
            },
            departmentRel: {
              select: { code: true, name: true },
            },
          },
        },
        campusAssignments: {
          select: {
            campus: {
              select: { id: true, campusCode: true, campusName: true },
            },
          },
        },
        managedCampuses: {
          select: { id: true, campusCode: true, campusName: true },
        },
      },
    })
    .catch(() => null);

  const campusMap = new Map<string, SimpleCampusInfo>();
  const addCampus = (c?: any) => {
    if (!c?.id) return;
    if (!campusMap.has(c.id)) {
      campusMap.set(c.id, {
        id: String(c.id),
        campusCode: String(c.campusCode || "").trim(),
        campusName: String(c.campusName || "").trim(),
      });
    }
  };

  // Prioritize the logged-in Teacher's campus first, then managedCampuses, then UserCampusAssignments
  const teacherCampus = dbUser?.teacher?.campus || null;
  if (teacherCampus) addCampus(teacherCampus);
  for (const mc of dbUser?.managedCampuses || []) addCampus(mc);
  for (const ca of dbUser?.campusAssignments || []) addCampus(ca?.campus);

  // Also resolve any session.user.campusIds if not already loaded
  const sessionCampusIds: string[] = Array.isArray(authCtx.user?.campusIds)
    ? authCtx.user.campusIds
    : [];
  const missingIds = sessionCampusIds.filter((id) => id && !campusMap.has(id));
  if (missingIds.length > 0) {
    const extraCampuses = await (prisma as any).campus
      .findMany({
        where: { id: { in: missingIds } },
        select: { id: true, campusCode: true, campusName: true },
      })
      .catch(() => []);
    for (const c of extraCampuses) addCampus(c);
  }

  const allowedCampuses = Array.from(campusMap.values());
  const primaryCampus =
    (teacherCampus?.id ? campusMap.get(teacherCampus.id) : null) ||
    allowedCampuses[0] ||
    null;

  const senderName = String(
    dbUser?.teacher?.teacherName ||
      dbUser?.fullName ||
      authCtx.user?.name ||
      "Giáo vụ cơ sở"
  ).trim();

  const rawEmail = String(
    dbUser?.teacher?.email || dbUser?.email || authCtx.userEmail || ""
  ).trim();
  const senderEmail = rawEmail.includes("@") ? rawEmail : "";

  return {
    auth: authCtx,
    userId: authCtx.userId,
    senderName,
    senderEmail,
    senderPhone: String(dbUser?.teacher?.phone || "").trim(),
    position: String(dbUser?.teacher?.position || "").trim(),
    positions: String(dbUser?.teacher?.positions || "").trim(),
    role: authCtx.role,
    roles: authCtx.roles,
    departmentCode: String(dbUser?.teacher?.departmentRel?.code || "").trim(),
    departmentName: String(dbUser?.teacher?.departmentRel?.name || "").trim(),
    isSystemWide,
    allowedCampuses,
    allowedCampusIds: allowedCampuses.map((c) => c.id),
    primaryCampus,
  };
}

function matchesCampus(
  campus: SimpleCampusInfo,
  batch?: { campusId?: string | null; name?: string | null; campus?: SimpleCampusInfo | null } | null,
  periodName?: string | null
): boolean {
  if (!batch) return true;
  if (batch.campusId && batch.campusId === campus.id) return true;
  if (batch.campus?.id && batch.campus.id === campus.id) return true;

  const hint = `${batch.name || ""} ${periodName || ""}`.trim();
  if (!hint) return false;
  const upperHint = hint.toUpperCase();
  if (campus.campusCode && upperHint.includes(campus.campusCode.toUpperCase())) return true;
  if (campus.campusName && upperHint.includes(campus.campusName.toUpperCase())) return true;

  // Match standardized CS1..CS5 code if both sides resolve explicitly
  const hasExplicitCampusToken =
    /\bCS[1-5]\b|CƠ SỞ\s*[1-5]|RIVERSIDE|CENTRAL|INTERNATIONAL|GLOBAL|BEACH|HILL|HỘI AN|HOI AN/i.test(
      hint
    );
  if (hasExplicitCampusToken) {
    const campusStd = normalizeCampusCode(`${campus.campusCode} ${campus.campusName}`);
    const hintStd = normalizeCampusCode(hint);
    return campusStd === hintStd;
  }

  return false;
}

/**
 * Checks whether the logged-in user is authorized to send emails for a given batch.
 * System-wide roles can send for any batch; campus-scoped accounts can only send for batches in their campus(es).
 */
export function isBatchAllowedForSender(
  sender: AssignmentSenderContext,
  batch?: { campusId?: string | null; name?: string | null; campus?: SimpleCampusInfo | null } | null,
  periodName?: string | null
): boolean {
  if (sender.isSystemWide) return true;
  if (sender.allowedCampuses.length === 0) return true;
  if (!batch) return true;

  // If batch has an explicit campusId, require exact match with allowedCampuses
  if (batch.campusId) {
    return sender.allowedCampusIds.includes(batch.campusId);
  }

  return sender.allowedCampuses.some((c) => matchesCampus(c, batch, periodName));
}

function stripLeadingCampusWord(label: string): string {
  return label.replace(/^cơ\s*sở\s*/i, "").trim();
}

const KNOWN_PRESCHOOL_TEAM_LEAD_EMAILS = new Set([
  "yenlth@skylineschool.edu.vn",
  "yendhb@skylineschool.edu.vn",
  "thanhmaitt@skylineschool.edu.vn",
  "quyenlth@skylineschool.edu.vn",
  "chault@skylineschool.edu.vn",
  "monghatn@skylineschool.edu.vn",
  "ngocltb@skylineschool.edu.vn",
]);

function detectIsTeamLead(
  sender: Partial<
    Pick<
      AssignmentSenderContext,
      "role" | "roles" | "departmentCode" | "departmentName" | "position" | "positions" | "senderEmail"
    >
  >
): boolean {
  const roleList = [
    String(sender.role || "").toUpperCase().trim(),
    ...(Array.isArray(sender.roles)
      ? sender.roles.map((r) => String(r || "").toUpperCase().trim())
      : []),
  ].filter(Boolean);
  const roleSet = new Set(roleList);
  const posCombined = `${sender.position || ""} ${sender.positions || ""}`.toLowerCase();
  const emailLow = String(sender.senderEmail || "").trim().toLowerCase();

  return (
    roleSet.has("NHOM_TRUONG") ||
    roleSet.has("NHOM_TRUONG_MN") ||
    roleSet.has("NHOM_TRUONG_CM") ||
    roleSet.has("BGH_MN") ||
    roleSet.has("BGH MN") ||
    roleSet.has("BGH_MAM_NON") ||
    posCombined.includes("nhóm trưởng") ||
    posCombined.includes("nhom truong") ||
    KNOWN_PRESCHOOL_TEAM_LEAD_EMAILS.has(emailLow)
  );
}

function resolveSenderUnitLabel(
  sender: Pick<
    AssignmentSenderContext,
    "role" | "roles" | "departmentCode" | "departmentName" | "isSystemWide"
  > &
    Partial<Pick<AssignmentSenderContext, "position" | "positions" | "senderEmail">>,
  cleanCampusLabel: string
): string {
  const defaultGiaovu = cleanCampusLabel
    ? `Giáo vụ cơ sở ${cleanCampusLabel}`
    : "Giáo vụ cơ sở";

  const roleList = [
    String(sender.role || "").toUpperCase().trim(),
    ...(Array.isArray(sender.roles)
      ? sender.roles.map((r) => String(r || "").toUpperCase().trim())
      : []),
  ].filter(Boolean);
  const roleSet = new Set(roleList);

  const deptCode = String(sender.departmentCode || "").toUpperCase().trim();
  const deptName = String(sender.departmentName || "").trim();
  const deptNameLower = deptName.toLowerCase();

  // 1. Ban KT&ĐBCL / Nhóm Khảo thí
  if (
    roleSet.has("KT_DBCL") ||
    roleSet.has("KTDBCL") ||
    roleSet.has("KHAO_THI") ||
    roleSet.has("ĐBCL") ||
    roleSet.has("DBCL") ||
    /kt\s*&?\s*đbcl|khảo thí|đảm bảo chất lượng|đbcl|dbcl/i.test(deptNameLower) ||
    /KTDBCL|KT_DBCL|KHAO_THI|DBCL/i.test(deptCode)
  ) {
    return "Ban KT&ĐBCL";
  }

  // 2. Nhóm trưởng cơ sở / Nhóm trưởng chuyên môn / BGH Mầm non
  if (detectIsTeamLead(sender)) {
    const isPreschoolLead =
      roleSet.has("BGH_MN") ||
      roleSet.has("BGH MN") ||
      roleSet.has("NHOM_TRUONG_MN") ||
      roleSet.has("BGH_MAM_NON") ||
      KNOWN_PRESCHOOL_TEAM_LEAD_EMAILS.has(String(sender.senderEmail || "").trim().toLowerCase());
    if (isPreschoolLead) {
      return cleanCampusLabel ? `Nhóm trưởng cơ sở ${cleanCampusLabel}` : "Nhóm trưởng cơ sở";
    }
    if (deptName) {
      return cleanCampusLabel ? `Nhóm trưởng ${deptName} (${cleanCampusLabel})` : `Nhóm trưởng ${deptName}`;
    }
    return cleanCampusLabel ? `Nhóm trưởng cơ sở ${cleanCampusLabel}` : "Nhóm trưởng cơ sở";
  }

  // 3. Giáo vụ cơ sở
  if (
    roleSet.has("GIAO_VU") ||
    roleSet.has("GIAO_VU_CS") ||
    roleSet.has("GVU") ||
    roleSet.has("GVCS") ||
    deptNameLower.includes("giáo vụ") ||
    deptCode.includes("GVU") ||
    deptCode.includes("GIAOVU")
  ) {
    return defaultGiaovu;
  }

  // 4. Ban Điều hành Chuyên môn
  if (
    roleSet.has("BAN_DHCM") ||
    roleSet.has("TB_DHCM") ||
    deptNameLower.includes("điều hành chuyên môn") ||
    deptNameLower.includes("đhcm")
  ) {
    return "Ban Điều hành Chuyên môn";
  }

  // 5. Giám đốc Cơ sở
  if (
    roleSet.has("GDCS") ||
    roleSet.has("GĐCS") ||
    roleSet.has("GD_CS") ||
    roleSet.has("GĐ_CS") ||
    deptNameLower.includes("giám đốc cơ sở") ||
    deptNameLower === "gđcs"
  ) {
    return cleanCampusLabel ? `Giám đốc cơ sở ${cleanCampusLabel}` : "Giám đốc cơ sở";
  }

  // 6. Ban Giám hiệu
  if (roleSet.has("BGH") || roleSet.has("BAN_GIAM_HIEU") || roleSet.has("BGH_CS")) {
    return cleanCampusLabel ? `Ban Giám hiệu ${cleanCampusLabel}` : "Ban Giám hiệu";
  }

  // 7. Quản trị hệ thống (ADMIN / SUPER_ADMIN): ưu tiên phòng ban thực tế hoặc Ban KT&ĐBCL thay vì gắn nhầm Giáo vụ cơ sở
  if (roleSet.has("ADMIN") || roleSet.has("SUPER_ADMIN") || roleSet.has("SUPERADMIN")) {
    return deptName || "Ban KT&ĐBCL";
  }

  // 8. Phòng ban/Tổ chuyên môn thực tế nếu có
  if (deptName) {
    return deptName;
  }

  return defaultGiaovu;
}

/**
 * Builds the standardized SSM email subject prefix, announcer phrase, sender name, and reply-to
 * tied to the logged-in Teacher/User's campus and actual department/role.
 */
export function resolveEmailCampusBranding(
  sender: Pick<
    AssignmentSenderContext,
    "primaryCampus" | "allowedCampuses" | "senderEmail" | "isSystemWide"
  > &
    Partial<
      Pick<
        AssignmentSenderContext,
        "role" | "roles" | "departmentCode" | "departmentName" | "position" | "positions"
      >
    >,
  batch?: { campusId?: string | null; name?: string | null; campus?: SimpleCampusInfo | null } | null,
  periodName?: string | null
): AssignmentEmailBranding {
  let chosenCampus: SimpleCampusInfo | null = null;

  // 1. If the logged-in user has multiple allowed campuses and the batch matches one of them, use that campus
  if (sender.allowedCampuses.length > 1 && batch) {
    chosenCampus =
      sender.allowedCampuses.find((c) => matchesCampus(c, batch, periodName)) || null;
  }

  // 2. Otherwise prioritize the logged-in Teacher/User's primary campus
  if (!chosenCampus && sender.primaryCampus) {
    chosenCampus = sender.primaryCampus;
  }

  // 3. Fallback for system-wide accounts without a personal campus: use the batch's campus
  if (!chosenCampus && batch?.campus?.id) {
    chosenCampus = batch.campus;
  }

  const fallbackHint = `${batch?.name || ""} ${periodName || ""}`.trim();
  const hasHintCampus =
    Boolean(fallbackHint) &&
    /\bCS[1-5]\b|CƠ SỞ\s*[1-5]|RIVERSIDE|CENTRAL|INTERNATIONAL|GLOBAL|BEACH|HILL|HỘI AN|HOI AN/i.test(
      fallbackHint
    );

  const campusCode = chosenCampus?.campusCode
    ? chosenCampus.campusCode
    : hasHintCampus
      ? normalizeCampusCode(fallbackHint)
      : "";

  const campusName = chosenCampus?.campusName
    ? chosenCampus.campusName
    : campusCode;

  const rawLabel = campusName || campusCode;
  const cleanCampusLabel = rawLabel ? stripLeadingCampusWord(rawLabel) : "";

  const isTeamLead = detectIsTeamLead(sender);
  const senderUnitLabel = resolveSenderUnitLabel(
    {
      role: sender.role || "",
      roles: sender.roles,
      departmentCode: sender.departmentCode,
      departmentName: sender.departmentName,
      position: sender.position,
      positions: sender.positions,
      senderEmail: sender.senderEmail,
      isSystemWide: sender.isSystemWide,
    },
    cleanCampusLabel
  );

  const subjectPrefix = cleanCampusLabel ? `[SSM - ${cleanCampusLabel}]` : "[SSM]";
  const announcerPhrase = `${senderUnitLabel} trân trọng thông báo`;
  const fromDisplayName = `SSM - ${senderUnitLabel}`;
  const footerDeptLabel = `${senderUnitLabel.toUpperCase()} • HỆ THỐNG SSM SKY-LINE`;

  const giaovuCcEmail = getCampusGiaovuEmail(
    `${campusCode} ${campusName} ${fallbackHint}`.trim()
  );

  const replyTo =
    sender.senderEmail && sender.senderEmail.includes("@")
      ? sender.senderEmail
      : giaovuCcEmail || "ktdbcl@skylineschool.edu.vn";

  return {
    campusCode,
    campusName,
    cleanCampusLabel,
    senderUnitLabel,
    isTeamLead,
    subjectPrefix,
    announcerPhrase,
    fromDisplayName,
    footerDeptLabel,
    replyTo,
    giaovuCcEmail,
  };
}
