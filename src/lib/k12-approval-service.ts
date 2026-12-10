import crypto from "crypto";
import { prisma } from "@/lib/db";
import { sendEmail, SKYLINE_LOGO_URL } from "@/lib/mail";
import {
  formatPreschoolApprovalTimestamp,
  generatePreschoolApprovalToken,
  resolvePublicEmailBaseUrl,
} from "@/lib/preschool-approval-service";
import { buildEntranceLetterDownloadUrl } from "@/lib/entrance-letter-download";

const SECRET =
  process.env.AUTH_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  "skyline-k12-approval-secret-key-2026";

export type K12QuickApproveAction =
  | "DAT"
  | "DAT_CAM_KET"
  | "HOC_THU"
  | "KHONG_DAT"
  | "KHONG_DAT_KTL";

/**
 * Generate secure HMAC token for 1-click K-12 email approval
 */
export function generateK12ApprovalToken(
  studentId: string,
  action: string,
  email: string = "gdcs@skylineschool.edu.vn"
): string {
  const normalizedEmail = (email || "gdcs@skylineschool.edu.vn").trim().toLowerCase();
  return crypto
    .createHmac("sha256", SECRET)
    .update(`k12:${studentId}:${action}:${normalizedEmail}`)
    .digest("hex");
}

/**
 * Verify HMAC token for K-12 email approval
 */
export function verifyK12ApprovalToken(
  studentId: string,
  action: string,
  email: string,
  token: string
): boolean {
  if (!token || !studentId || !action) return false;
  const expectedToken = generateK12ApprovalToken(studentId, action, email);
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expectedToken));
  } catch {
    return false;
  }
}

/**
 * Generate secure HMAC token for 1-click Batch approval via email
 */
export function generateBatchApprovalToken(
  periodId: string,
  batchId: string,
  isPreschool: boolean,
  email: string = "gdcs@skylineschool.edu.vn"
): string {
  const normalizedEmail = (email || "gdcs@skylineschool.edu.vn").trim().toLowerCase();
  return crypto
    .createHmac("sha256", SECRET)
    .update(`batch:${isPreschool ? "mn" : "k12"}:${periodId}:${batchId}:${normalizedEmail}`)
    .digest("hex");
}

export function verifyBatchApprovalToken(
  periodId: string,
  batchId: string,
  isPreschool: boolean,
  email: string,
  token: string
): boolean {
  if (!token || !periodId) return false;
  const expectedToken = generateBatchApprovalToken(periodId, batchId, isPreschool, email);
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expectedToken));
  } catch {
    return false;
  }
}

/**
 * Build 1-click approval URLs for a student row in email (supports both K-12 and Preschool)
 */
export function buildStudentQuickApproveUrls(params: {
  studentId: string;
  isPreschool?: boolean;
  baseUrl: string;
  recipientEmail?: string;
  periodId?: string | null;
  batchId?: string | null;
}) {
  const {
    studentId,
    isPreschool = false,
    baseUrl,
    recipientEmail = "gdcs@skylineschool.edu.vn",
    periodId = "",
    batchId = ""
  } = params;

  const cleanBase = (baseUrl || "https://ssm.skylineschool.edu.vn").replace(/\/$/, "");
  const normEmail = (recipientEmail || "gdcs@skylineschool.edu.vn").trim().toLowerCase();

  if (isPreschool) {
    const tokenMienHt = generatePreschoolApprovalToken(studentId, "APPROVE_MIEN_HT", normEmail);
    const tokenHocThu = generatePreschoolApprovalToken(studentId, "APPROVE_HOC_THU", normEmail);
    const tokenKhongDat = generatePreschoolApprovalToken(studentId, "KHONG_DAT", normEmail);

    const approveDatUrl = `${cleanBase}/api/admin/quick-approve/preschool?studentId=${encodeURIComponent(studentId)}&action=APPROVE_MIEN_HT&email=${encodeURIComponent(normEmail)}&token=${tokenMienHt}`;
    const approveCamKetOrHocThuUrl = `${cleanBase}/api/admin/quick-approve/preschool?studentId=${encodeURIComponent(studentId)}&action=APPROVE_HOC_THU&email=${encodeURIComponent(normEmail)}&token=${tokenHocThu}`;
    const approveKhongDatUrl = `${cleanBase}/api/admin/quick-approve/preschool?studentId=${encodeURIComponent(studentId)}&action=KHONG_DAT&email=${encodeURIComponent(normEmail)}&token=${tokenKhongDat}`;
    const portalUrl = `${cleanBase}/admin/xet-duyet-ket-qua?tab=mam-non${periodId ? `&periodId=${encodeURIComponent(periodId)}` : ""}${batchId ? `&batchId=${encodeURIComponent(batchId)}` : ""}&studentId=${encodeURIComponent(studentId)}&autoOpen=true`;

    return {
      approveDatUrl,
      approveCamKetOrHocThuUrl,
      approveKhongDatUrl,
      portalUrl,
      primaryLabel: "✓ Duyệt Đạt",
      secondaryLabel: "✦ Học thử",
      rejectLabel: "✕ Không đạt"
    };
  }

  const tokenDat = generateK12ApprovalToken(studentId, "DAT", normEmail);
  const tokenCamKet = generateK12ApprovalToken(studentId, "DAT_CAM_KET", normEmail);
  const tokenKhongDat = generateK12ApprovalToken(studentId, "KHONG_DAT", normEmail);
  const tokenViewPvdh = generateK12ApprovalToken(studentId, "VIEW_PVDH", normEmail);

  const approveDatUrl = `${cleanBase}/api/admin/quick-approve/k12?studentId=${encodeURIComponent(studentId)}&action=DAT&email=${encodeURIComponent(normEmail)}&token=${tokenDat}`;
  const approveCamKetOrHocThuUrl = `${cleanBase}/api/admin/quick-approve/k12?studentId=${encodeURIComponent(studentId)}&action=DAT_CAM_KET&email=${encodeURIComponent(normEmail)}&token=${tokenCamKet}`;
  const approveKhongDatUrl = `${cleanBase}/api/admin/quick-approve/k12?studentId=${encodeURIComponent(studentId)}&action=KHONG_DAT&email=${encodeURIComponent(normEmail)}&token=${tokenKhongDat}`;
  const viewPvdhUrl = `${cleanBase}/api/admin/quick-approve/pvdh?studentId=${encodeURIComponent(studentId)}&email=${encodeURIComponent(normEmail)}&token=${tokenViewPvdh}`;
  const portalUrl = `${cleanBase}/admin/xet-duyet-ket-qua?tab=k12${periodId ? `&periodId=${encodeURIComponent(periodId)}` : ""}${batchId ? `&batchId=${encodeURIComponent(batchId)}` : ""}&studentId=${encodeURIComponent(studentId)}`;

  return {
    approveDatUrl,
    approveCamKetOrHocThuUrl,
    approveKhongDatUrl,
    viewPvdhUrl,
    portalUrl,
    primaryLabel: "✓ Duyệt Đạt",
    secondaryLabel: "⚠ Cam kết",
    rejectLabel: "✕ Không đạt"
  };
}

function escapeK12EmailHtml(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveK12CampusCode(rawCampus?: string | null): string {
  const cUp = String(rawCampus || "").toUpperCase();
  if (cUp.includes("CS1") || cUp.includes("RIVERSIDE")) return "CS1";
  if (cUp.includes("CS2") || cUp.includes("CENTRAL")) return "CS2";
  if (cUp.includes("CS3") || cUp.includes("GLOBAL") || cUp.includes("INTERNATIONAL")) return "CS3";
  if (cUp.includes("CS4") || cUp.includes("HILL")) return "CS4";
  if (cUp.includes("CS5") || cUp.includes("BEACH")) return "CS5";
  return "";
}

function resolveK12EmailLogoUrl(baseUrl?: string): string {
  const safeBase = resolvePublicEmailBaseUrl(baseUrl);
  return safeBase ? `${safeBase}/logo.png` : SKYLINE_LOGO_URL;
}

export function isK12PassAdmissionResult(admissionResult?: string | null): boolean {
  const lower = String(admissionResult || "").trim().toLowerCase();
  if (!lower || lower.includes("không đạt") || lower.includes("chưa đạt") || lower.includes("chờ")) {
    return false;
  }
  return (
    lower.includes("đạt") ||
    lower.includes("học thử") ||
    lower.includes("miễn")
  );
}

/**
 * Lấy danh sách email nhận thông báo kết quả phê duyệt GĐCS Phổ thông (K-12):
 * Tư vấn tuyển sinh cơ sở và Giáo vụ cơ sở.
 */
export async function resolveK12StakeholderRecipients(student: any): Promise<{
  campusStr: string;
  campusCode: string;
  recipients: Array<{ fullName: string; email: string; role: string }>;
}> {
  const campusStr = String(
    student?.admissionCampus || student?.registeredCampus || student?.batch?.name || ""
  ).trim();
  const campusCode = resolveK12CampusCode(campusStr);

  const recMap = new Map<string, { fullName: string; email: string; role: string }>();
  const addEmails = (raw?: string | null, roleLabel = "Cán bộ cơ sở") => {
    if (!raw) return;
    for (const part of String(raw).split(/[,;\n]+/)) {
      const e = part.trim().toLowerCase();
      if (e.includes("@") && e !== "admin@skyline.edu" && !recMap.has(e)) {
        recMap.set(e, { fullName: e.split("@")[0], email: e, role: roleLabel });
      }
    }
  };

  // 1. Đọc cấu hình routing EMAIL_ROUTING_V1
  try {
    const configs = await (prisma as any).assessmentConfig.findMany({
      where: {
        categoryType: "APPROVAL_EMAIL_CONFIG",
        code: { in: ["EMAIL_ROUTING_V1", "K12_APPROVAL_ROUTING_V1"] },
      },
    });
    for (const cfg of configs || []) {
      try {
        const parsed = JSON.parse(cfg.name || cfg.content || "{}");
        const routing = parsed?.routing || parsed?.campusRouting || parsed;
        if (campusCode && routing?.[campusCode]) {
          const r = routing[campusCode];
          addEmails(r.tuvanEmails || r.tuyensinhEmails || r.tuvan, `Tư vấn tuyển sinh ${campusCode}`);
          addEmails(r.giaovuEmails || r.giaovu, `Giáo vụ cơ sở ${campusCode}`);
        }
      } catch {}
    }
  } catch {}

  // 2. Tra cứu user phân quyền theo cơ sở (Tư vấn, Giáo vụ)
  try {
    if (campusCode) {
      const campusObj = await (prisma as any).campus.findFirst({
        where: { campusCode },
        select: { id: true },
      });
      if (campusObj?.id) {
        const assignments = await (prisma as any).campusUserAssignment.findMany({
          where: { campusId: campusObj.id },
          include: { user: { select: { email: true, fullName: true, role: true, isActive: true } } },
        });
        for (const a of assignments || []) {
          const u = a?.user;
          if (!u || u.isActive === false) continue;
          const roleUp = String(u.role || "").toUpperCase();
          const isTuVan = ["TU_VAN", "TU_VAN_CS", "TVCS", "TU_VAN_TS", "TU_VAN_TUYEN_SINH"].includes(roleUp);
          const isGiaoVu = ["GIAO_VU", "GIAO_VU_CS", "GVCS", "GIAOVU"].includes(roleUp);
          if (!isTuVan && !isGiaoVu) continue;
          const e = String(u.email || "").trim().toLowerCase();
          if (e.includes("@") && e !== "admin@skyline.edu" && !recMap.has(e)) {
            recMap.set(e, {
              fullName: u.fullName || e.split("@")[0],
              email: e,
              role: isTuVan ? `Tư vấn tuyển sinh ${campusCode}` : `Giáo vụ cơ sở ${campusCode}`,
            });
          }
        }
      }
    }
  } catch {}

  // 3. Fallback chuẩn theo cơ sở
  const DEFAULT_TUVAN_BY_CAMPUS: Record<string, string> = {
    CS1: "thuongttn@skylineschool.edu.vn",
    CS2: "hoaipt@skylineschool.edu.vn, dinhnth@skylineschool.edu.vn, doanhtt@skylineschool.edu.vn, huyennt@skylineschool.edu.vn",
    CS3: "thungatt@skylineschool.edu.vn, hapvy@skylineschool.edu.vn",
    CS4: "senttt@skylineschool.edu.vn, anhntm@skylineschool.edu.vn",
    CS5: "linhnmh@skylineschool.edu.vn, quyenttx@skylineschool.edu.vn",
  };
  const DEFAULT_GIAOVU_BY_CAMPUS: Record<string, string> = {
    CS1: "phuongvt@skylineschool.edu.vn, thuda@skylineschool.edu.vn",
    CS2: "thuda@skylineschool.edu.vn, dunglp@skylineschool.edu.vn",
    CS3: "thuda@skylineschool.edu.vn",
    CS4: "bichtramtt@skylineschool.edu.vn",
    CS5: "dunglp@skylineschool.edu.vn",
  };
  const hasTuVanAlready = Array.from(recMap.values()).some((r) => r.role.toLowerCase().includes("tư vấn"));
  if (!hasTuVanAlready && campusCode && DEFAULT_TUVAN_BY_CAMPUS[campusCode]) {
    addEmails(DEFAULT_TUVAN_BY_CAMPUS[campusCode], `Tư vấn tuyển sinh ${campusCode}`);
  }
  const hasGiaoVuAlready = Array.from(recMap.values()).some((r) => r.role.toLowerCase().includes("giáo vụ"));
  if (!hasGiaoVuAlready && campusCode && DEFAULT_GIAOVU_BY_CAMPUS[campusCode]) {
    addEmails(DEFAULT_GIAOVU_BY_CAMPUS[campusCode], `Giáo vụ cơ sở ${campusCode}`);
  }

  return { campusStr, campusCode, recipients: Array.from(recMap.values()) };
}

/**
 * Render HTML email thông báo kết quả phê duyệt GĐCS Phổ thông (K-12) cho 1 học sinh,
 * kèm nút bấm tải trực tiếp Thư chúc mừng & Bản cam kết (PDF A4, không cần đăng nhập).
 */
export function renderK12GdcsResultNotificationEmailHtml(params: {
  student: any;
  admissionResult: string;
  committedSubjects?: string[];
  approverName: string;
  approvedAt?: string | Date | null;
  comment?: string | null;
  campusStr?: string;
  campusCode?: string;
  baseUrl?: string;
}): { subject: string; html: string } {
  const {
    student,
    admissionResult,
    committedSubjects = [],
    approverName,
    approvedAt,
    comment,
    campusStr = String(student?.admissionCampus || student?.registeredCampus || "").trim(),
    campusCode = "",
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const isPass = isK12PassAdmissionResult(admissionResult);
  const isCommitted =
    isPass &&
    (String(admissionResult || "").toLowerCase().includes("cam kết") ||
      committedSubjects.length > 0);

  const badgeBg = !isPass ? "#FFF1F2" : isCommitted ? "#FFFBEB" : "#ECFDF5";
  const badgeColor = !isPass ? "#E11D48" : isCommitted ? "#D97706" : "#059669";
  const badgeBorder = !isPass ? "#FECDD3" : isCommitted ? "#FDE68A" : "#A7F3D0";
  const calloutBg = !isPass ? "#FFF1F2" : isCommitted ? "#FFFBEB" : "#F0FDFA";
  const calloutBorder = !isPass ? "#E11D48" : isCommitted ? "#D97706" : "#059669";
  const calloutColor = !isPass ? "#881337" : "#0F172A";

  const campusDisplay = campusStr || campusCode || "Sky-Line";
  const gradeLabel = student?.grade
    ? String(student.grade).toLowerCase().startsWith("khối")
      ? String(student.grade)
      : `Khối ${student.grade}`
    : "Phổ thông";
  const gradeAndCampus = [
    gradeLabel,
    student?.surveyFormType || student?.surveySystem || null,
    campusDisplay,
  ]
    .filter(Boolean)
    .join(" · ");
  const approvedAtDisplay = formatPreschoolApprovalTimestamp(approvedAt ?? new Date());
  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const logoUrl = resolveK12EmailLogoUrl(safeBaseUrl);
  const safeStudentName = escapeK12EmailHtml(student?.fullName || "Học sinh");
  const safeStudentCode = escapeK12EmailHtml(student?.studentCode || "");
  const displayResultLabel = admissionResult === "Đạt" ? "Đạt chuẩn" : admissionResult;
  const safeAdmissionResult = escapeK12EmailHtml(displayResultLabel);
  const safeApproverName = escapeK12EmailHtml(approverName || "Giám đốc Điều hành Cơ sở");
  const safeComment = escapeK12EmailHtml(comment);
  const safeCampusDisplay = escapeK12EmailHtml(campusDisplay);
  const safeGradeAndCampus = escapeK12EmailHtml(gradeAndCampus);
  const safeCommittedSubjects = committedSubjects.map((s) => escapeK12EmailHtml(s)).join(", ");

  const studentKeyForDownload = String(student?.id || student?.studentCode || "").trim();
  const congratsDownloadUrl =
    isPass && studentKeyForDownload
      ? buildEntranceLetterDownloadUrl({
          originUrl: safeBaseUrl,
          studentId: studentKeyForDownload,
          docType: "thu_chuc_mung",
          level: "high",
        })
      : "";
  const commitmentDownloadUrl =
    isCommitted && studentKeyForDownload
      ? buildEntranceLetterDownloadUrl({
          originUrl: safeBaseUrl,
          studentId: studentKeyForDownload,
          docType: "cam_ket_hoc_tap",
          level: "high",
        })
      : "";

  const subject = `[Sky-line SMS - Phổ thông] Kết quả phê duyệt GĐCS (${displayResultLabel}) — HS ${student?.fullName || "Học sinh"} (${student?.studentCode || ""})`;
  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeK12EmailHtml(subject)}</title>
  <style>
    .tabular-nums { font-variant-numeric: tabular-nums; }
    @media only screen and (max-width: 600px) {
      .outer-wrap { padding: 12px 6px !important; }
      .header-pad { padding: 20px 18px !important; }
      .body-pad { padding: 18px 18px !important; }
      .footer-pad { padding: 18px 16px !important; }
    }
  </style>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, h1, p, a, div, span { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#0F172A;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#FFFFFF;opacity:0;">
    GĐCS đã phê duyệt kết quả Khảo sát Phổ thông (${safeAdmissionResult}) cho HS ${safeStudentName} (${safeStudentCode}) lúc ${approvedAtDisplay}.
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1F5F9" class="outer-wrap" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:640px;width:100%;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:16px;overflow:hidden;box-shadow:0 8px 28px rgba(0,59,58,0.08);">
          <!-- BRAND HEADER -->
          <tr>
            <td bgcolor="#003B3A" class="header-pad" style="background-color:#003B3A;padding:24px 28px;color:#FFFFFF;border-bottom:4px solid #00A19A;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-bottom:10px;">
                <tr>
                  <td bgcolor="#064E3B" style="background-color:#064E3B;border:1px solid #00A19A;border-radius:20px;padding:4px 12px;font-size:11px;font-weight:700;color:#5EEAD4;">
                    <img src="${logoUrl}" alt="Sky-Line" height="16" style="height:16px;width:auto;vertical-align:middle;margin-right:6px;display:inline-block;border:0;" /><span style="vertical-align:middle;">Hệ thống Giáo dục Sky-Line &bull; Khảo sát Phổ thông</span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:0;font-size:20px;font-weight:800;color:#FFFFFF;line-height:1.35;">
                GĐCS đã phê duyệt kết quả Khảo sát đầu vào
              </h1>
              <div style="margin-top:6px;font-size:12.5px;color:#CCFBF1;font-weight:500;">
                Cơ sở: <strong style="color:#FFFFFF;">${safeCampusDisplay}</strong> &bull; Thông báo kết quả phê duyệt Phổ thông (K-12)
              </div>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td class="body-pad" style="padding:24px 28px;font-size:13.5px;line-height:1.65;color:#1E293B;">
              <p style="margin:0 0 10px 0;">
                Kính gửi Bộ phận <strong>Giáo vụ cơ sở</strong> và <strong>Tư vấn tuyển sinh ${safeCampusDisplay}</strong>,
              </p>
              <p style="margin:0 0 18px 0;color:#334155;">
                Giám đốc Điều hành Cơ sở đã hoàn tất phê duyệt kết quả khảo sát đầu vào cho học sinh dưới đây:
              </p>

              <!-- ACADEMIC LEDGER TABLE -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="tabular-nums" style="border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;border-collapse:separate;margin-bottom:18px;font-size:13px;">
                <tr bgcolor="#003B3A" style="background-color:#003B3A;">
                  <td style="padding:10px 14px;font-size:11.5px;font-weight:600;color:#FFFFFF;border-bottom:2px solid #00A19A;">
                    Thông tin hồ sơ &amp; kết quả xét duyệt
                  </td>
                  <td align="right" style="padding:10px 14px;font-size:11.5px;font-weight:600;color:#5EEAD4;border-bottom:2px solid #00A19A;white-space:nowrap;">
                    Mã HS: ${safeStudentCode}
                  </td>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color:#F8FAFC;">
                  <td style="padding:10px 14px;color:#64748B;width:36%;font-weight:500;">Học sinh</td>
                  <td style="padding:10px 14px;font-weight:700;color:#003B3A;">${safeStudentName} (${safeStudentCode})</td>
                </tr>
                <tr bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Khối / Hệ / Cơ sở</td>
                  <td style="padding:10px 14px;color:#0F172A;border-top:1px solid #E2E8F0;">${safeGradeAndCampus}</td>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color:#F8FAFC;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Kết quả GĐCS duyệt</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;">
                    <span style="display:inline-block;padding:3px 12px;border-radius:999px;font-size:12.5px;font-weight:700;background-color:${badgeBg};color:${badgeColor};border:1px solid ${badgeBorder};">
                      ${safeAdmissionResult}
                    </span>
                  </td>
                </tr>
                ${
                  safeCommittedSubjects
                    ? `<tr bgcolor="#FFFBEB" style="background-color:#FFFBEB;">
                  <td style="padding:10px 14px;color:#B45309;border-top:1px solid #FDE68A;font-weight:600;">Môn cam kết</td>
                  <td style="padding:10px 14px;border-top:1px solid #FDE68A;font-weight:700;color:#92400E;">${safeCommittedSubjects}</td>
                </tr>`
                    : ""
                }
                <tr bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Người phê duyệt</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;font-weight:600;color:#0F172A;">${safeApproverName}</td>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color:#F8FAFC;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Thời gian xét duyệt</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;font-weight:600;color:#003B3A;">${approvedAtDisplay}</td>
                </tr>
                ${
                  safeComment
                    ? `<tr bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;vertical-align:top;">Ý kiến GĐCS</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;color:#334155;font-style:italic;">&ldquo;${safeComment}&rdquo;</td>
                </tr>`
                    : ""
                }
              </table>

              <!-- NEXT STEP CALLOUT -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${calloutBg};border-left:4px solid ${calloutBorder};border-top:1px solid #E2E8F0;border-right:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;border-radius:0 10px 10px 0;margin-bottom:22px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.6;color:${calloutColor};">
                    ${
                      isPass
                        ? isCommitted
                          ? `Bộ phận <strong>Giáo vụ / Tư vấn</strong> vui lòng bấm nút bên dưới để tải trực tiếp <strong>Thư chúc mừng</strong> và <strong>Bản cam kết học tập</strong> (PDF khổ A4, không cần đăng nhập) cho học sinh <strong>${safeStudentName}</strong> và trả kết quả chính thức cho Quý Phụ huynh.`
                          : `Bộ phận <strong>Giáo vụ / Tư vấn</strong> vui lòng bấm nút bên dưới để tải trực tiếp <strong>Thư chúc mừng</strong> (PDF khổ A4, không cần đăng nhập) cho học sinh <strong>${safeStudentName}</strong> và trả kết quả chính thức cho Quý Phụ huynh.`
                        : "Bộ phận <strong>Tư vấn / Giáo vụ</strong> vui lòng phối hợp trao đổi với Quý Phụ huynh và trả thông báo kết quả khảo sát theo đúng quy trình."
                    }
                  </td>
                </tr>
              </table>

              <!-- CTA BUTTONS -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;">
                ${
                  congratsDownloadUrl
                    ? `<tr>
                  <td align="center" style="padding-bottom:10px;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                      <tr>
                        <td align="center" bgcolor="#00736E" style="background-color:#00736E;border-radius:10px;">
                          <a href="${escapeK12EmailHtml(congratsDownloadUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:13.5px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            &#8595; Tải Thư chúc mừng (PDF A4)
                          </a>
                        </td>
                      </tr>
                    </table>
                    ${
                      commitmentDownloadUrl
                        ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin-top:8px;">
                      <tr>
                        <td align="center" bgcolor="#FFFBEB" style="background-color:#FFFBEB;border:1px solid #F59E0B;border-radius:10px;">
                          <a href="${escapeK12EmailHtml(commitmentDownloadUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 22px;font-size:13px;font-weight:700;color:#B45309;text-decoration:none;border-radius:10px;">
                            &#8595; Tải Bản cam kết học tập (PDF A4)
                          </a>
                        </td>
                      </tr>
                    </table>`
                        : ""
                    }
                    <div style="margin-top:6px;font-size:11px;color:#64748B;">
                      Bấm để tải trực tiếp văn bản của HS <strong>${safeStudentName}</strong> (${safeStudentCode}) — không cần đăng nhập SSM.
                    </div>
                  </td>
                </tr>`
                    : ""
                }
                <tr>
                  <td align="center">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                      <tr>
                        <td align="center" bgcolor="#003B3A" style="background-color:#003B3A;border-radius:10px;">
                          <a href="${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=k12" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 24px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            Mở bảng Xét duyệt Phổ thông trên SSM &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- OFFICIAL SKY-LINE BRAND FOOTER -->
          <tr>
            <td bgcolor="#003B3A" class="footer-pad" style="background-color:#003B3A;border-top:3px solid #00A19A;padding:20px 24px;text-align:center;font-size:11px;color:#CCFBF1;line-height:1.6;">
              <div style="font-weight:800;color:#FFFFFF;font-size:12px;letter-spacing:0.4px;text-transform:uppercase;">
                HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
              </div>
              <div style="color:#99F6E4;font-weight:700;font-size:11px;margin-top:3px;">
                Ban KT&amp;ĐBCL
              </div>
              <div style="margin-top:8px;color:#E2E8F0;font-size:11px;">
                Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color:#5EEAD4;text-decoration:none;font-weight:700;">ktdbcl@skylineschool.edu.vn</a> &bull; Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color:#5EEAD4;text-decoration:none;font-weight:700;">skylineschool.edu.vn</a>
              </div>
              <div style="margin-top:8px;font-size:10px;color:#94A3B8;line-height:1.5;">
                Email được gửi tự động từ Hệ thống Quản lý Khảo sát Tuyển sinh Sky-Line (SSM).<br/>
                Vui lòng không trả lời trực tiếp email này. &copy; ${new Date().getFullYear()} Sky-Line Education System.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
  return { subject, html };
}

/**
 * Tự động gửi email thông báo kết quả phê duyệt GĐCS Phổ thông (K-12) đến Tư vấn & Giáo vụ cơ sở.
 */
export async function notifyK12GdcsResultToStakeholders(params: {
  student: any;
  admissionResult: string;
  committedSubjects?: string[];
  approverName: string;
  approvedAt?: string | Date | null;
  comment?: string | null;
  baseUrl?: string;
}): Promise<{ emailsSent: number; recipients: string[] }> {
  const {
    student,
    admissionResult,
    committedSubjects = [],
    approverName,
    approvedAt,
    comment,
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const { campusStr, campusCode, recipients } = await resolveK12StakeholderRecipients(student);
  const list = recipients.map((r) => r.email);
  if (list.length === 0) return { emailsSent: 0, recipients: [] };

  const { subject, html } = renderK12GdcsResultNotificationEmailHtml({
    student,
    admissionResult,
    committedSubjects,
    approverName,
    approvedAt: approvedAt ?? new Date(),
    comment,
    campusStr,
    campusCode,
    baseUrl,
  });

  let sent = 0;
  for (const to of list) {
    try {
      await sendEmail({ to, subject, html, replyTo: "ktdbcl@skylineschool.edu.vn" });
      sent++;
    } catch {}
  }
  return { emailsSent: sent, recipients: list };
}

/**
 * Render HTML email thông báo phê duyệt toàn đợt Phổ thông (K-12) kèm nút tải Thư chúc mừng trực tiếp cho từng học sinh.
 */
export function renderK12BatchGdcsResultNotificationEmailHtml(params: {
  students: any[];
  approverName: string;
  approvedAt?: string | Date | null;
  campusStr?: string;
  baseUrl?: string;
}): { subject: string; html: string } {
  const {
    students,
    approverName,
    approvedAt,
    campusStr = "",
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const logoUrl = resolveK12EmailLogoUrl(safeBaseUrl);
  const approvedAtDisplay = formatPreschoolApprovalTimestamp(approvedAt ?? new Date());
  const campusDisplay = campusStr || "Sky-Line";
  const safeCampusDisplay = escapeK12EmailHtml(campusDisplay);
  const safeApproverName = escapeK12EmailHtml(approverName || "Giám đốc Điều hành Cơ sở");

  const rowsHtml = students
    .map((s, idx) => {
      const sid = String(s?.id || s?.studentCode || "").trim();
      const congratsUrl = sid
        ? buildEntranceLetterDownloadUrl({
            originUrl: safeBaseUrl,
            studentId: sid,
            docType: "thu_chuc_mung",
            level: "high",
          })
        : "";
      const gradeText = s?.grade
        ? String(s.grade).toLowerCase().startsWith("khối")
          ? String(s.grade)
          : `Khối ${s.grade}`
        : "—";
      const sysText = s?.surveyFormType || s?.surveySystem || "—";
      return `
        <tr bgcolor="${idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC"}" style="background-color:${idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC"};">
          <td style="padding:10px 10px;border-top:1px solid #E2E8F0;font-weight:700;color:#003B3A;">
            ${escapeK12EmailHtml(s?.fullName || "Học sinh")}<br/>
            <span style="font-size:11px;font-weight:600;color:#64748B;">${escapeK12EmailHtml(s?.studentCode || "—")}</span>
          </td>
          <td style="padding:10px 8px;border-top:1px solid #E2E8F0;text-align:center;color:#0F172A;white-space:nowrap;">
            ${escapeK12EmailHtml(gradeText)} &bull; ${escapeK12EmailHtml(sysText)}
          </td>
          <td style="padding:10px 8px;border-top:1px solid #E2E8F0;text-align:center;">
            <span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background-color:#ECFDF5;color:#059669;border:1px solid #A7F3D0;">
              Đạt chuẩn
            </span>
          </td>
          <td style="padding:10px 10px;border-top:1px solid #E2E8F0;text-align:center;white-space:nowrap;">
            ${
              congratsUrl
                ? `<a href="${escapeK12EmailHtml(congratsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 12px;border-radius:7px;font-size:11.5px;font-weight:700;color:#FFFFFF;background-color:#00736E;text-decoration:none;">&#8595; Thư chúc mừng</a>`
                : "—"
            }
          </td>
        </tr>
      `;
    })
    .join("");

  const subject = `[Sky-line SMS - Phổ thông] Kết quả phê duyệt GĐCS (${students.length} HS Đạt chuẩn) — ${campusDisplay}`;
  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeK12EmailHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1F5F9" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="660" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width:660px;width:100%;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:16px;overflow:hidden;">
          <tr>
            <td bgcolor="#003B3A" style="background-color:#003B3A;padding:22px 26px;color:#FFFFFF;border-bottom:4px solid #00A19A;">
              <div style="font-size:11px;font-weight:700;color:#5EEAD4;margin-bottom:8px;">
                <img src="${logoUrl}" alt="Sky-Line" height="16" style="height:16px;width:auto;vertical-align:middle;margin-right:6px;display:inline-block;border:0;" />Hệ thống Giáo dục Sky-Line &bull; Khảo sát Phổ thông
              </div>
              <h1 style="margin:0;font-size:19px;font-weight:800;color:#FFFFFF;">GĐCS đã phê duyệt Đạt chuẩn (${students.length} học sinh)</h1>
              <div style="margin-top:6px;font-size:12px;color:#CCFBF1;">Cơ sở: <strong style="color:#FFFFFF;">${safeCampusDisplay}</strong> &bull; Người duyệt: ${safeApproverName} &bull; ${approvedAtDisplay}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 24px;font-size:13px;line-height:1.6;color:#1E293B;">
              <p style="margin:0 0 14px 0;">Bộ phận <strong>Giáo vụ / Tư vấn</strong> bấm trực tiếp nút <strong>&#8595; Thư chúc mừng</strong> ở từng dòng học sinh để tải ngay file PDF khổ A4 (không cần đăng nhập SSM):</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;border-collapse:separate;font-size:12.5px;margin-bottom:18px;">
                <tr bgcolor="#003B3A" style="background-color:#003B3A;">
                  <th style="padding:10px;text-align:left;font-size:11px;font-weight:600;color:#FFFFFF;">Học sinh</th>
                  <th style="padding:10px 8px;text-align:center;font-size:11px;font-weight:600;color:#CCFBF1;">Khối · Hệ</th>
                  <th style="padding:10px 8px;text-align:center;font-size:11px;font-weight:600;color:#5EEAD4;">Kết quả duyệt</th>
                  <th style="padding:10px;text-align:center;font-size:11px;font-weight:600;color:#FFFFFF;">Thư chúc mừng</th>
                </tr>
                ${rowsHtml}
              </table>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;">
                <tr>
                  <td align="center" bgcolor="#003B3A" style="background-color:#003B3A;border-radius:10px;">
                    <a href="${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=k12" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                      Mở bảng Xét duyệt Phổ thông trên SSM &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#003B3A" style="background-color:#003B3A;border-top:3px solid #00A19A;padding:18px 22px;text-align:center;font-size:11px;color:#CCFBF1;">
              <div style="font-weight:800;color:#FFFFFF;font-size:12px;">HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)</div>
              <div style="color:#99F6E4;font-weight:700;margin-top:2px;">Ban KT&amp;ĐBCL</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
  return { subject, html };
}

export async function notifyK12BatchGdcsResultToStakeholders(params: {
  students: any[];
  approverName: string;
  approvedAt?: string | Date | null;
  baseUrl?: string;
}): Promise<{ emailsSent: number; recipients: string[] }> {
  const { students, approverName, approvedAt, baseUrl = "https://ssm.skylineschool.edu.vn" } = params;
  if (!Array.isArray(students) || students.length === 0) return { emailsSent: 0, recipients: [] };

  // Gom nhóm theo cơ sở để gửi đúng bộ phận Giáo vụ / Tư vấn từng cơ sở
  const byCampus = new Map<string, any[]>();
  for (const st of students) {
    const cCode = resolveK12CampusCode(st?.admissionCampus || st?.registeredCampus || st?.batch?.name) || "DEFAULT";
    const list = byCampus.get(cCode) || [];
    list.push(st);
    byCampus.set(cCode, list);
  }

  let totalSent = 0;
  const allRecipients = new Set<string>();
  for (const [, group] of byCampus.entries()) {
    const { campusStr, campusCode, recipients } = await resolveK12StakeholderRecipients(group[0]);
    const list = recipients.map((r) => r.email);
    if (list.length === 0) continue;

    const { subject, html } =
      group.length === 1
        ? renderK12GdcsResultNotificationEmailHtml({
            student: group[0],
            admissionResult: group[0]?.admissionResult || "Đạt",
            approverName,
            approvedAt: approvedAt ?? new Date(),
            campusStr,
            campusCode,
            baseUrl,
          })
        : renderK12BatchGdcsResultNotificationEmailHtml({
            students: group,
            approverName,
            approvedAt: approvedAt ?? new Date(),
            campusStr: campusStr || campusCode || "Sky-Line",
            baseUrl,
          });

    for (const to of list) {
      allRecipients.add(to);
      try {
        await sendEmail({ to, subject, html, replyTo: "ktdbcl@skylineschool.edu.vn" });
        totalSent++;
      } catch {}
    }
  }

  return { emailsSent: totalSent, recipients: Array.from(allRecipients) };
}
