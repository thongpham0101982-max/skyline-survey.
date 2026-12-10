import crypto from "crypto";
import { prisma } from "@/lib/db";
import { sendEmail, SKYLINE_LOGO_URL } from "@/lib/mail";
import { isPreschoolPhysicalCriterion } from "@/lib/preschool-workflow";
import { getSurveyFormAgeGroup } from "@/lib/preschool";
import { buildEntranceLetterDownloadUrl } from "@/lib/entrance-letter-download";

const SECRET = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "skyline-preschool-approval-secret-key-2026";

/**
 * Generate secure HMAC token for 1-click email approval
 */
export function generatePreschoolApprovalToken(studentId: string, action: string, email: string): string {
  const normalizedEmail = (email || "").trim().toLowerCase();
  return crypto
    .createHmac("sha256", SECRET)
    .update(`${studentId}:${action}:${normalizedEmail}`)
    .digest("hex");
}

/**
 * Verify HMAC token
 */
export function verifyPreschoolApprovalToken(studentId: string, action: string, email: string, token: string): boolean {
  if (!token || !studentId || !action) return false;
  const expectedToken = generatePreschoolApprovalToken(studentId, action, email);
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expectedToken));
  } catch {
    return false;
  }
}

/**
 * Fetch and summarize developmental assessment scores for a preschool student
 */
export async function getPreschoolDevelopmentSummary(studentId: string) {
  try {
    const scores = await (prisma as any).preschoolDevScore.findMany({
      where: { studentId },
      include: {
        criteria: {
          include: { area: true }
        }
      }
    });

    const areasMap = new Map<string, {
      code: string;
      name: string;
      total: number;
      passed: number;
      notPassed: number;
      criteriaList: Array<{ name: string; result: string }>;
    }>();

    let totalCriteria = 0;
    let totalPassed = 0;

    for (const s of scores) {
      if (isPreschoolPhysicalCriterion(s.criteria)) continue;
      const area = s.criteria?.area;
      const areaCode = area?.code || "KHAC";
      const areaName = area?.name || "Lĩnh vực khác";

      if (!areasMap.has(areaCode)) {
        areasMap.set(areaCode, {
          code: areaCode,
          name: areaName,
          total: 0,
          passed: 0,
          notPassed: 0,
          criteriaList: []
        });
      }

      const areaStat = areasMap.get(areaCode)!;
      areaStat.total += 1;
      totalCriteria += 1;

      const isDat = s.result === "DAT" || s.result === "Đạt";
      if (isDat) {
        areaStat.passed += 1;
        totalPassed += 1;
      } else {
        areaStat.notPassed += 1;
      }

      areaStat.criteriaList.push({
        name: s.criteria?.name || "Tiêu chí",
        result: isDat ? "Đạt" : "Chưa thể hiện"
      });
    }

    const areas = Array.from(areasMap.values()).map(a => ({
      ...a,
      percentage: a.total > 0 ? Math.round((a.passed / a.total) * 100) : 0
    }));

    const overallPercentage = totalCriteria > 0 ? Math.round((totalPassed / totalCriteria) * 100) : 0;

    return {
      totalCriteria,
      totalPassed,
      overallPercentage,
      areas
    };
  } catch (err) {
    console.error("[getPreschoolDevelopmentSummary Error]:", err);
    return {
      totalCriteria: 0,
      totalPassed: 0,
      overallPercentage: 0,
      areas: []
    };
  }
}

/**
 * Standard Sky-Line Executive Email Generator for Preschool Approval
 * Fully Outlook-bulletproof, responsive, brand compliant.
 */
export function renderPreschoolApprovalEmailHtml(params: {
  student: any;
  campusName: string;
  recipientName: string;
  recipientEmail: string;
  isArchiveCopy?: boolean;
  targetRole?: "BGH_MN" | "GDCS";
  devSummary?: {
    totalCriteria: number;
    totalPassed: number;
    overallPercentage: number;
    areas: Array<{
      code: string;
      name: string;
      total: number;
      passed: number;
      percentage: number;
    }>;
  };
  baseUrl: string;
}): string {
  const {
    student,
    campusName,
    recipientName,
    recipientEmail,
    isArchiveCopy = false,
    targetRole = "GDCS",
    devSummary,
    baseUrl
  } = params;

  // Format Date of Birth & Age
  let dobStr = "—";
  let ageStr = "";
  if (student.dateOfBirth) {
    const dob = new Date(student.dateOfBirth);
    dobStr = dob.toLocaleDateString("vi-VN");
    const diffMonths = Math.max(0, Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 30.4375)));
    if (diffMonths < 36) {
      ageStr = ` (~${diffMonths} tháng tuổi)`;
    } else {
      const years = Math.floor(diffMonths / 12);
      const remMonths = diffMonths % 12;
      ageStr = ` (~${years} tuổi${remMonths > 0 ? ` ${remMonths} tháng` : ""})`;
    }
  }

  // Gender
  const genderStr = student.gender === "MALE" || student.gender === "Nam" ? "Nam" : (student.gender === "FEMALE" || student.gender === "Nữ" ? "Nữ" : "—");

  // Grade / Age Group
  const gradeStr = student.grade || "12 đến 18 tháng (Nhà trẻ)";

  // System
  const systemStr = student.surveyFormType === "MNS" ? "Mầm non Song ngữ (MNS)" : (student.surveyFormType || "Mầm non Chất lượng cao");

  // Teacher comment
  const teacherComment = student.devProfessionalComment?.trim() || "Chưa có ghi chú nhận xét từ giáo viên chuyên môn.";

  // BGH Approval Status
  const bghStatus = student.bghApprovalStatus || "CHUA_DUYET";
  let bghStatusText = "Chưa phê duyệt";
  let bghStatusBg = "#F1F5F9";
  let bghStatusColor = "#475569";
  if (bghStatus === "DE_XUAT_DAT" || bghStatus === "DAT_MIEN_HOC_THU" || bghStatus === "DAT") {
    bghStatusText = "ĐỀ XUẤT ĐẠT → TRÌNH B10";
    bghStatusBg = "#D1FAE5";
    bghStatusColor = "#065F46";
  } else if (bghStatus === "HEN_TRAI_NGHIEM" || bghStatus === "DAT_HOC_THU") {
    bghStatusText = "HẸN TRẢI NGHIỆM (B7B)";
    bghStatusBg = "#CCFBF1";
    bghStatusColor = "#005854";
  } else if (bghStatus === "DE_XUAT_CHUA_DAT" || bghStatus === "KHONG_DAT") {
    bghStatusText = "ĐỀ XUẤT CHƯA ĐẠT → B10";
    bghStatusBg = "#FEE2E2";
    bghStatusColor = "#991B1B";
  } else if (bghStatus === "Y_KIEN_KHAC") {
    bghStatusText = "Ý KIẾN KHÁC";
    bghStatusBg = "#FEF3C7";
    bghStatusColor = "#92400E";
  }

  const bghUser = student.bghApprovalUser || "Ban Giám Hiệu Mầm non";
  const bghDate = student.bghApprovalDate ? new Date(student.bghApprovalDate).toLocaleDateString("vi-VN") : new Date().toLocaleDateString("vi-VN");

  // Generate Direct Action Links (safe confirmation page, no GET side-effect)
  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const isBghMnEmail = targetRole === "BGH_MN";
  const tokenBghDat = generatePreschoolApprovalToken(student.id, "BGH_DE_XUAT_DAT", recipientEmail);
  const tokenBghChuaDat = generatePreschoolApprovalToken(student.id, "BGH_DE_XUAT_CHUA_DAT", recipientEmail);
  const tokenBghHenTn = generatePreschoolApprovalToken(student.id, "BGH_HEN_TRAI_NGHIEM", recipientEmail);
  const tokenGdcsDat = generatePreschoolApprovalToken(student.id, "APPROVE_MIEN_HT", recipientEmail);
  const tokenGdcsChuaDat = generatePreschoolApprovalToken(student.id, "KHONG_DAT", recipientEmail);

  const bghDatUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_DE_XUAT_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tokenBghDat}`;
  const bghChuaDatUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_DE_XUAT_CHUA_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tokenBghChuaDat}`;
  const bghHenTnUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_HEN_TRAI_NGHIEM&email=${encodeURIComponent(recipientEmail)}&token=${tokenBghHenTn}`;
  const gdcsDatUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=APPROVE_MIEN_HT&email=${encodeURIComponent(recipientEmail)}&token=${tokenGdcsDat}`;
  const gdcsChuaDatUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=KHONG_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tokenGdcsChuaDat}`;
  const portalUrl = `${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=preschool`;

  // Render Development Summary Table Rows
  let devTableHtml = "";
  if (devSummary && devSummary.areas.length > 0) {
    devTableHtml = devSummary.areas.map(a => {
      let icon = "🏃‍♂️";
      if (a.code === "NHAN_THUC") icon = "🧠";
      else if (a.code === "NGON_NGU") icon = "🗣️";
      else if (a.code === "TINH_CAM_XH_TM") icon = "🎨";

      const pctColor = a.percentage >= 70 ? "#059669" : (a.percentage >= 50 ? "#0284C7" : "#D97706");
      const pctBg = a.percentage >= 70 ? "#ECFDF5" : (a.percentage >= 50 ? "#F0F9FF" : "#FFFBEB");

      return `
        <tr style="border-bottom: 1px solid #E2E8F0;">
          <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #0F172A;">
            ${icon} ${a.name}
          </td>
          <td align="center" style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #334155; text-align: center;">
            ${a.passed}/${a.total}
          </td>
          <td align="center" style="padding: 10px 14px; text-align: center;">
            <span style="display: inline-block; padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 800; background-color: ${pctBg}; color: ${pctColor}; border: 1px solid ${pctColor}30;">
              ${a.percentage}%
            </span>
          </td>
        </tr>
      `;
    }).join("");
  } else {
    devTableHtml = `
      <tr>
        <td colspan="3" align="center" style="padding: 14px; font-size: 13px; color: #64748B; text-align: center;">
          Chưa có dữ liệu tiêu chí phát triển chi tiết.
        </td>
      </tr>
    `;
  }

  const archiveBadgeHtml = isArchiveCopy ? `
    <div style="display: inline-block; padding: 4px 12px; background-color: #FEF3C7; border: 1px solid #F59E0B; border-radius: 6px; color: #92400E; font-size: 11px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 10px;">
      📋 BẢN SAO LƯU TRỮ - BAN KHẢO THÍ & ĐBCL
    </div>
  ` : "";

  return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Yêu Cầu Phê Duyệt Khảo Sát Mầm Non - ${student.fullName}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1E293B;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #F1F5F9; padding: 25px 10px;">
    <tr>
      <td align="center">
        <!-- Main Email Container (640px) -->
        <table role="presentation" width="640" border="0" cellspacing="0" cellpadding="0" style="max-width: 640px; width: 100%; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #CBD5E1; border-collapse: separate;">
          
          <!-- Top Header Brand -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 28px 24px 24px 24px; text-align: center;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center">
                    <div style="display: inline-block; padding: 5px 16px; background-color: rgba(255,255,255,0.12); border-radius: 20px; color: #CCFBF1; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 10px;">
                      <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="16" style="height: 16px; width: auto; vertical-align: middle; margin-right: 6px; display: inline-block; border: 0;" /><span style="vertical-align: middle;">HỆ THỐNG GIÁO DỤC SKY-LINE</span>
                    </div>
                    ${archiveBadgeHtml}
                    <h1 style="margin: 0; color: #FFFFFF; font-size: 21px; font-weight: 800; letter-spacing: 0.3px; text-transform: uppercase; line-height: 1.35;">
                      YÊU CẦU PHÊ DUYỆT KHẢO SÁT ĐẦU VÀO
                    </h1>
                    <p style="margin: 6px 0 0 0; color: #99F6E4; font-size: 13px; font-weight: 600;">
                      Bậc Mầm non &bull; Cơ sở ${campusName}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Greeting & Executive Summary -->
          <tr>
            <td style="padding: 24px 28px 12px 28px;">
              <p style="margin: 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                Kính gửi ${recipientName ? `Thầy/Cô <strong>${recipientName}</strong>` : "Ban Giám Hiệu và Giám Đốc Cơ sở"},
              </p>
              <p style="margin: 8px 0 0 0; font-size: 14px; line-height: 1.6; color: #334155;">
                Học sinh <strong>${student.fullName}</strong> (Mã HS: <strong>${student.studentCode}</strong>) thuộc <strong>Cơ sở ${campusName}</strong> đã hoàn thành bài khảo sát năng lực đầu vào và có đầy đủ đánh giá từ giáo viên chuyên môn cùng ý kiến đề xuất của Ban Giám Hiệu.
              </p>
            </td>
          </tr>

          <!-- Student Profile Card -->
          <tr>
            <td style="padding: 6px 28px 18px 28px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; border-collapse: separate; overflow: hidden;">
                <tr bgcolor="#00A19A" style="background-color: #00A19A;">
                  <td colspan="4" style="padding: 8px 14px; font-size: 11px; font-weight: 800; color: #FFFFFF; text-transform: uppercase; letter-spacing: 0.5px;">
                    📌 THÔNG TIN HỌC SINH KHẢO SÁT
                  </td>
                </tr>
                <tr>
                  <td width="22%" style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">Họ và tên:</td>
                  <td width="28%" style="padding: 10px 14px; font-size: 14px; font-weight: 800; color: #003B3A; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">${student.fullName}</td>
                  <td width="22%" style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">Mã số HS:</td>
                  <td width="28%" style="padding: 10px 14px; font-size: 13px; font-weight: 800; color: #0284C7; border-bottom: 1px solid #F1F5F9;">${student.studentCode}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">Ngày sinh:</td>
                  <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #1E293B; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">${dobStr}<span style="color: #64748B; font-weight: 500;">${ageStr}</span></td>
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-bottom: 1px solid #F1F5F9; border-right: 1px solid #F1F5F9;">Giới tính:</td>
                  <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #1E293B; border-bottom: 1px solid #F1F5F9;">${genderStr}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-right: 1px solid #F1F5F9;">Độ tuổi / Hệ:</td>
                  <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #1E293B; border-right: 1px solid #F1F5F9;">${gradeStr} &bull; ${systemStr}</td>
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #64748B; border-right: 1px solid #F1F5F9;">Cơ sở tiếp nhận:</td>
                  <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #00A19A;">${campusName}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- B5 Area Table (for BGH_MN) OR B6/B9A Routing Summary Table (for GDCS) -->
          <tr>
            <td style="padding: 6px 28px 18px 28px;">
              ${
                isBghMnEmail
                  ? `
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #CBD5E1; border-radius: 12px; border-collapse: separate; overflow: hidden;">
                <tr bgcolor="#003B3A" style="background-color: #003B3A; color: #FFFFFF;">
                  <th align="left" style="padding: 10px 14px; font-size: 11px; font-weight: 700; width: 55%;">
                    Lĩnh vực phát triển mầm non
                  </th>
                  <th align="center" style="padding: 10px 14px; font-size: 11px; font-weight: 700; width: 22%; text-align: center;">
                    Tiêu chí Đạt
                  </th>
                  <th align="center" style="padding: 10px 14px; font-size: 11px; font-weight: 700; width: 23%; text-align: center;">
                    Tỷ lệ
                  </th>
                </tr>
                ${devTableHtml}
                ${devSummary && devSummary.totalCriteria > 0 ? `
                  <tr bgcolor="#F8FAFC" style="background-color: #F8FAFC; border-top: 2px solid #CBD5E1;">
                    <td style="padding: 10px 14px; font-size: 12px; font-weight: 800; color: #003B3A;">
                      Tổng hợp năng lực đầu vào (B5/B4B)
                    </td>
                    <td align="center" style="padding: 10px 14px; font-size: 14px; font-weight: 800; color: #059669; text-align: center;">
                      ${devSummary.totalPassed}/${devSummary.totalCriteria} tiêu chí
                    </td>
                    <td align="center" style="padding: 10px 14px; text-align: center;">
                      <span style="display: inline-block; padding: 4px 12px; border-radius: 8px; font-size: 13px; font-weight: 800; background-color: #D1FAE5; color: #065F46; border: 1px solid #059669;">
                        ${devSummary.overallPercentage}% Đạt
                      </span>
                    </td>
                  </tr>
                ` : ""}
              </table>
                  `
                  : (() => {
                      const hasTrialInfo = Boolean(
                        student.probationaryClass ||
                          student.probationaryTeacher ||
                          student.probationaryPeriod ||
                          student.probationaryResult ||
                          student.probationaryBghStatus ||
                          bghStatus === "HEN_TRAI_NGHIEM" ||
                          bghStatus === "DAT_HOC_THU"
                      );
                      const trialBadge = !hasTrialInfo
                        ? { text: "Không KS", bg: "#F1F5F9", color: "#475569" }
                        : student.probationaryBghStatus
                          ? { text: "✓ Hoàn thành", bg: "#D1FAE5", color: "#065F46" }
                          : { text: "● Đợi", bg: "#FEF3C7", color: "#92400E" };
                      const trialDetail = !hasTrialInfo
                        ? "Không phát sinh học trải nghiệm"
                        : [
                            student.probationaryResult
                              ? `GV ĐG: ${student.probationaryResult === "DAT" ? "Đạt" : "Chưa đạt"}`
                              : null,
                            student.probationaryBghStatus
                              ? `BGH duyệt: ${
                                  student.probationaryBghStatus === "DAT"
                                    ? "Đạt"
                                    : student.probationaryBghStatus === "KHONG_DAT"
                                      ? "Không đạt"
                                      : "Ý kiến khác"
                                }`
                              : "Chờ BGH MN duyệt",
                            student.probationaryClass ? `Lớp: ${student.probationaryClass}` : null,
                            student.probationaryTeacher ? `GV: ${student.probationaryTeacher}` : null,
                          ]
                            .filter(Boolean)
                            .join(" &bull; ");

                      const hasPsyInfo = Boolean(
                        Number(student.trialPsychologyScreening || 0) === 1 ||
                          student.trialPsychologistName ||
                          student.trialPsychologyStatus ||
                          student.trialPsychologyConclusion
                      );
                      const psyDone =
                        student.trialPsychologyStatus === "COMPLETED" ||
                        student.trialPsychologyStatus === "EVALUATED";
                      const psyBadge = !hasPsyInfo
                        ? { text: "Không KS", bg: "#F1F5F9", color: "#475569" }
                        : psyDone
                          ? { text: "✓ Hoàn thành", bg: "#D1FAE5", color: "#065F46" }
                          : { text: "● Đợi", bg: "#FEF3C7", color: "#92400E" };
                      const psyConclusionText =
                        student.trialPsychologyConclusion === "BINH_THUONG"
                          ? "Phát triển tâm lý bình thường"
                          : student.trialPsychologyConclusion === "CAN_THEO_DOI"
                            ? "Cần theo dõi thêm"
                            : student.trialPsychologyConclusion === "CAN_CAN_THIEP"
                              ? "Cần hỗ trợ / can thiệp chuyên sâu"
                              : psyDone
                                ? "Đã hoàn thành đánh giá"
                                : student.trialPsychologyStatus === "CONFIRMED"
                                  ? "GV Tâm lý đã xác nhận"
                                  : "Chờ GV Tâm lý đánh giá";
                      const psyDetail = !hasPsyInfo
                        ? "Không phát sinh khảo sát tâm lý"
                        : `${psyConclusionText}${student.trialPsychologistName ? ` &bull; GV phụ trách: <strong>${student.trialPsychologistName}</strong>` : ""}`;

                      const bghDone = Boolean(student.bghApprovalStatus);
                      const bghBadge = bghDone
                        ? { text: "✓ Hoàn thành", bg: "#D1FAE5", color: "#065F46" }
                        : { text: "● Đợi", bg: "#FEF3C7", color: "#92400E" };

                      return `
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #CBD5E1; border-radius: 12px; border-collapse: separate; overflow: hidden;">
                <tr bgcolor="#003B3A" style="background-color: #003B3A; color: #FFFFFF;">
                  <th colspan="3" align="left" style="padding: 10px 14px; font-size: 12px; font-weight: 700;">
                    Kết quả rà soát &amp; định tuyến B6 / B9A (NT Mầm non / BGH &bull; Học trải nghiệm &bull; Tâm lý)
                  </th>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color: #F8FAFC; border-bottom: 1px solid #E2E8F0;">
                  <th align="left" style="padding: 8px 14px; font-size: 11px; font-weight: 700; color: #475569; width: 28%;">Hạng mục</th>
                  <th align="center" style="padding: 8px 10px; font-size: 11px; font-weight: 700; color: #475569; width: 20%; text-align: center;">Trạng thái</th>
                  <th align="left" style="padding: 8px 14px; font-size: 11px; font-weight: 700; color: #475569; width: 52%;">Kết quả chi tiết</th>
                </tr>
                <tr style="border-bottom: 1px solid #E2E8F0;">
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #003B3A;">NT Mầm non / BGH</td>
                  <td align="center" style="padding: 10px 10px; text-align: center;">
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background-color: ${bghBadge.bg}; color: ${bghBadge.color};">
                      ${bghBadge.text}
                    </span>
                  </td>
                  <td style="padding: 10px 14px; font-size: 12px; color: #1E293B; line-height: 1.5;">
                    <strong style="color: ${bghStatusColor};">${bghStatusText}</strong>
                    ${bghDone ? `<div style="font-size: 11px; color: #64748B; margin-top: 2px;">Người rà soát: ${bghUser} &bull; ${bghDate}</div>` : ""}
                    ${student.bghApprovalComment ? `<div style="font-size: 11px; color: #334155; font-style: italic; margin-top: 2px;">&ldquo;${student.bghApprovalComment}&rdquo;</div>` : ""}
                  </td>
                </tr>
                <tr style="border-bottom: 1px solid #E2E8F0;">
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #003B3A;">B6 Học trải nghiệm</td>
                  <td align="center" style="padding: 10px 10px; text-align: center;">
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background-color: ${trialBadge.bg}; color: ${trialBadge.color};">
                      ${trialBadge.text}
                    </span>
                  </td>
                  <td style="padding: 10px 14px; font-size: 12px; color: #334155; line-height: 1.5;">
                    ${trialDetail}
                  </td>
                </tr>
                <tr style="border-bottom: 1px solid #E2E8F0;">
                  <td style="padding: 10px 14px; font-size: 12px; font-weight: 700; color: #003B3A;">B7 Khảo sát tâm lý</td>
                  <td align="center" style="padding: 10px 10px; text-align: center;">
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background-color: ${psyBadge.bg}; color: ${psyBadge.color};">
                      ${psyBadge.text}
                    </span>
                  </td>
                  <td style="padding: 10px 14px; font-size: 12px; color: #334155; line-height: 1.5;">
                    ${psyDetail}
                  </td>
                </tr>
                ${devSummary && devSummary.totalCriteria > 0 ? `
                <tr bgcolor="#F0FDFA" style="background-color: #F0FDFA;">
                  <td style="padding: 9px 14px; font-size: 12px; font-weight: 700; color: #003B3A;">B5/B4B Đánh giá đầu vào</td>
                  <td align="center" style="padding: 9px 10px; text-align: center;">
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background-color: #D1FAE5; color: #065F46;">
                      ${devSummary.overallPercentage}% Đạt
                    </span>
                  </td>
                  <td style="padding: 9px 14px; font-size: 12px; font-weight: 700; color: #059669;">
                    ${devSummary.totalPassed}/${devSummary.totalCriteria} tiêu chí Đạt
                  </td>
                </tr>
                ` : ""}
              </table>
                      `;
                    })()
              }
            </td>
          </tr>

          <!-- Teacher Evaluation Comment Quote -->
          <tr>
            <td style="padding: 4px 28px 16px 28px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #F0FDFA; border-left: 4px solid #00A19A; border-radius: 0 10px 10px 0; border-top: 1px solid #CCFBF1; border-right: 1px solid #CCFBF1; border-bottom: 1px solid #CCFBF1;">
                <tr>
                  <td style="padding: 14px 16px;">
                    <div style="font-size: 11px; font-weight: 800; color: #00A19A; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">
                      💬 NHẬN XÉT CỦA GIÁO VIÊN CHUYÊN MÔN
                    </div>
                    <div style="font-size: 13px; color: #0F172A; line-height: 1.6; font-style: italic; font-weight: 500;">
                      &ldquo;${teacherComment}&rdquo;
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- BGH Recommendation Status Box -->
          <tr>
            <td style="padding: 4px 28px 18px 28px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FFFBEB; border: 1px solid #FDE68A; border-radius: 12px; padding: 14px 18px;">
                <tr>
                  <td>
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td width="35%" style="font-size: 12px; font-weight: 700; color: #92400E; text-transform: uppercase;">
                          Đề xuất từ Ban Giám Hiệu:
                        </td>
                        <td style="font-size: 13px; font-weight: 800;">
                          <span style="display: inline-block; padding: 4px 12px; border-radius: 6px; background-color: ${bghStatusBg}; color: ${bghStatusColor}; border: 1px solid ${bghStatusColor}40;">
                            ${bghStatusText}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-top: 6px; font-size: 11px; font-weight: 600; color: #B45309;">
                          Cán bộ chuyên môn duyệt:
                        </td>
                        <td style="padding-top: 6px; font-size: 12px; font-weight: 600; color: #78350F;">
                          ${bghUser} &bull; Ngày duyệt: ${bghDate}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Important Alert Notice -->
          <tr>
            <td style="padding: 0 28px 20px 28px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #FEF2F2; border-left: 4px solid #EF4444; border-radius: 0 8px 8px 0; border-top: 1px solid #FEE2E2; border-right: 1px solid #FEE2E2; border-bottom: 1px solid #FEE2E2;">
                <tr>
                  <td style="padding: 12px 16px; font-size: 13px; color: #991B1B; line-height: 1.5; font-weight: 600;">
                    ${
                      isBghMnEmail
                        ? `⚠️ <strong>Kính đề xuất Nhóm trưởng / BGH Mầm non tiến hành rà soát &amp; định tuyến trực tuyến (Bước 1 — B6 / B9A)</strong> để chuyển trình Giám Đốc Cơ sở (B10) hoặc bố trí Hẹn trải nghiệm kết hợp quan sát tâm lý (B7B).`
                        : `⚠️ <strong>Kính đề xuất Giám Đốc Cơ sở tiến hành xem xét phê duyệt trực tuyến (Bước 2 — B10)</strong> để Bộ phận Tuyển sinh có thể kịp thời xuất báo cáo kết quả chính thức gửi Quý Phụ huynh.`
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- DIRECT ACTION BUTTONS (BULLETPROOF OUTLOOK & MOBILE COMPATIBLE) -->
          <tr>
            <td align="center" style="padding: 6px 28px 28px 28px; background-color: #F8FAFC; border-top: 1px solid #E2E8F0; text-align: center;">
              
              <div style="font-size: 12px; font-weight: 800; color: #003B3A; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 16px;">
                ${
                  isBghMnEmail
                    ? "⚡ THAO TÁC RÀ SOÁT &amp; ĐỊNH TUYẾN B6 / B9A — NT MẦM NON / BGH"
                    : "⚡ THAO TÁC PHÊ DUYỆT B10 TRỰC TIẾP DÀNH CHO GĐCS"
                }
              </div>

              ${
                isBghMnEmail
                  ? `
              <!-- BGH Button 1: Đề xuất Đạt -> B10 -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 10px auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#059669" style="background-color: #059669; border-radius: 10px;">
                    <a href="${bghDatUrl}" target="_blank" style="display: block; padding: 13px 24px; font-size: 14px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 10px;">
                      ✓ Đề xuất Đạt &rarr; B10
                    </a>
                  </td>
                </tr>
              </table>

              <!-- BGH Button 2: Đề xuất Chưa đạt -> B10 -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 10px auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#E11D48" style="background-color: #E11D48; border-radius: 10px;">
                    <a href="${bghChuaDatUrl}" target="_blank" style="display: block; padding: 13px 24px; font-size: 14px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 10px;">
                      ✕ Đề xuất Chưa đạt &rarr; B10
                    </a>
                  </td>
                </tr>
              </table>

              <!-- BGH Button 3: Hẹn trải nghiệm (B7B) -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 12px auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#008B85" style="background-color: #008B85; border-radius: 10px;">
                    <a href="${bghHenTnUrl}" target="_blank" style="display: block; padding: 13px 24px; font-size: 13px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 10px;">
                      📅 Hẹn trải nghiệm (B7B) — Chọn Khối, Lớp, GV &amp; lịch hẹn (&ge; 2 ngày làm việc)
                    </a>
                  </td>
                </tr>
              </table>
                  `
                  : `
              <!-- GDCS Button 1: Phê duyệt Đạt -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 10px auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#059669" style="background-color: #059669; border-radius: 10px;">
                    <a href="${gdcsDatUrl}" target="_blank" style="display: block; padding: 14px 24px; font-size: 14px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 10px;">
                      ✓ Phê duyệt Đạt (B10) &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- GDCS Button 2: Phê duyệt Chưa đạt -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 12px auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#E11D48" style="background-color: #E11D48; border-radius: 10px;">
                    <a href="${gdcsChuaDatUrl}" target="_blank" style="display: block; padding: 13px 24px; font-size: 14px; font-weight: 800; color: #FFFFFF; text-decoration: none; border-radius: 10px;">
                      ✕ Phê duyệt Chưa đạt (B10)
                    </a>
                  </td>
                </tr>
              </table>
                  `
              }

              <!-- Portal link -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto; width: 100%; max-width: 480px;">
                <tr>
                  <td align="center" bgcolor="#FFFFFF" style="background-color: #FFFFFF; border-radius: 10px; border: 2px solid #003B3A;">
                    <a href="${portalUrl}" target="_blank" style="display: block; padding: 11px 24px; font-size: 13px; font-weight: 700; color: #003B3A; text-decoration: none; border-radius: 10px; letter-spacing: 0.2px;">
                      🔍 Mở hồ sơ chi tiết trên SSM Portal &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 14px 0 0 0; font-size: 11px; color: #64748B;">
                * Thầy/Cô có thể bấm thao tác trực tiếp ngay trên email bằng các nút phía trên mà không cần đăng nhập lại.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
              <p style="margin: 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; font-weight: 600; color: #99F6E4;">
                Ban KT&amp;ĐBCL
              </p>
              <p style="margin: 8px 0 0 0; font-size: 11px; color: #94A3B8;">
                Email hỗ trợ: <a href="mailto:ktdbcl@skylineschool.edu.vn" style="color: #99F6E4; text-decoration: underline;">ktdbcl@skylineschool.edu.vn</a> &bull; Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #99F6E4; text-decoration: none;">skylineschool.edu.vn</a>
              </p>
              <p style="margin: 6px 0 0 0; font-size: 10px; color: #64748B;">
                Email được gửi tự động từ Hệ thống Khảo sát Tuyển sinh Sky-Line (SSM).
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

export interface PreschoolWorkflowQuickApprovePayload {
  v: 2;
  studentId?: string;
  studentIds?: string[];
  roundId?: string;
  step: "B6_B9A" | "B10" | "B10_BATCH";
  decision: "DAT" | "CHUA_DAT" | "DE_XUAT_DAT" | "DE_XUAT_CHUA_DAT" | "CAN_TAM_LY";
  approverEmail: string;
  approverName?: string;
  exp: number; // unix ms
}

/**
 * Tạo token ký HMAC-SHA256 có thời hạn (mặc định 7 ngày) cho phê duyệt 1 chạm qua Email (B6/B9A & B10).
 */
export function createWorkflowQuickApproveToken(
  payload: Omit<PreschoolWorkflowQuickApprovePayload, "v" | "exp">,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): string {
  const fullPayload: PreschoolWorkflowQuickApprovePayload = {
    ...payload,
    approverEmail: (payload.approverEmail || "").trim().toLowerCase(),
    v: 2,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Xác thực token phê duyệt 1 chạm qua Email (kiểm tra chữ ký HMAC + thời hạn).
 */
export function verifyWorkflowQuickApproveToken(
  token: string
): { valid: true; payload: PreschoolWorkflowQuickApprovePayload } | { valid: false; reason: string } {
  if (!token || !token.includes(".")) {
    return { valid: false, reason: "Token không hợp lệ." };
  }
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) {
    return { valid: false, reason: "Token bị thiếu thành phần." };
  }
  const expectedSig = crypto.createHmac("sha256", SECRET).update(encoded).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "Chữ ký xác thực không hợp lệ." };
    }
  } catch {
    return { valid: false, reason: "Lỗi kiểm tra chữ ký." };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as PreschoolWorkflowQuickApprovePayload;
    if (parsed.v !== 2 || !parsed.exp || Date.now() > parsed.exp) {
      return { valid: false, reason: "Liên kết phê duyệt đã hết hạn (quá 7 ngày). Vui lòng thao tác trực tiếp trên SSM." };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "Dữ liệu token bị lỗi." };
  }
}

/**
 * Tạo nội dung Email trình duyệt 1 chạm theo Quy trình Mầm non 2026 (B10 — GĐCS).
 */
export function generatePreschoolB10ApprovalEmailHtml(params: {
  student: {
    id: string;
    fullName: string;
    studentCode: string;
    grade?: string | null;
    surveySystem?: string | null;
    registeredCampus?: string | null;
    admissionCampus?: string | null;
    intakeMode?: string | null;
  };
  round: {
    id: string;
    roundNumber: number;
    roundType: string;
    formCode?: string | null;
    formVersion?: string | null;
    reviewDecision?: string | null;
    reviewComment?: string | null;
    reviewedByName?: string | null;
    generalComment?: string | null;
    experienceObservation?: string | null;
  };
  recipientEmail: string;
  recipientName: string;
  baseUrl: string;
}): string {
  const { student, round, recipientEmail, recipientName, baseUrl } = params;
  const tokenDat = createWorkflowQuickApproveToken({
    studentId: student.id,
    roundId: round.id,
    step: "B10",
    decision: "DAT",
    approverEmail: recipientEmail,
    approverName: recipientName,
  });
  const tokenChuaDat = createWorkflowQuickApproveToken({
    studentId: student.id,
    roundId: round.id,
    step: "B10",
    decision: "CHUA_DAT",
    approverEmail: recipientEmail,
    approverName: recipientName,
  });

  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const urlDat = `${safeBaseUrl}/api/admin/quick-approve/preschool?wt=${encodeURIComponent(tokenDat)}`;
  const urlChuaDat = `${safeBaseUrl}/api/admin/quick-approve/preschool?wt=${encodeURIComponent(tokenChuaDat)}`;
  const portalUrl = `${safeBaseUrl}/admin/khao-sat-mam-non?studentId=${encodeURIComponent(student.id)}`;

  const campusLabel = student.registeredCampus || student.admissionCampus || "Sky-Line";
  const reviewLabel =
    round.reviewDecision === "DE_XUAT_DAT"
      ? "Đề xuất Đạt"
      : round.reviewDecision === "DE_XUAT_CHUA_DAT"
        ? "Đề xuất Chưa đạt"
        : round.reviewDecision || "Chờ kết luận";

  return `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="background:#003B3A;padding:24px 28px;color:#FFFFFF;">
            <div style="font-size:12px;color:#5EEAD4;font-weight:600;margin-bottom:4px;">Hệ thống Giáo dục Sky-Line · Quy trình Khảo sát Mầm non 2026</div>
            <div style="font-size:20px;font-weight:700;">Trình phê duyệt kết quả khảo sát (Bước B10)</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 28px;">
            <p style="margin:0 0 14px 0;font-size:14px;">Kính gửi <strong>${recipientName}</strong>,</p>
            <p style="margin:0 0 18px 0;font-size:14px;color:#334155;line-height:1.6;">
              Hồ sơ khảo sát đầu vào Mầm non dưới đây đã hoàn tất rà soát chuyên môn và sẵn sàng trình Giám đốc Điều hành Cơ sở phê duyệt.
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;margin-bottom:20px;font-size:13px;">
              <tr style="background:#F8FAFC;"><td style="padding:10px 14px;color:#475569;width:38%;">Họ tên trẻ</td><td style="padding:10px 14px;font-weight:700;color:#0F172A;">${student.fullName} (${student.studentCode})</td></tr>
              <tr><td style="padding:10px 14px;color:#475569;border-top:1px solid #F1F5F9;">Cơ sở / Nhóm tuổi / Hệ</td><td style="padding:10px 14px;border-top:1px solid #F1F5F9;">${campusLabel} · ${student.grade || "Mầm non"} · ${student.surveySystem || "Hệ S"}</td></tr>
              <tr style="background:#F8FAFC;"><td style="padding:10px 14px;color:#475569;border-top:1px solid #F1F5F9;">Lần khảo sát / Biểu mẫu</td><td style="padding:10px 14px;border-top:1px solid #F1F5F9;">Lần ${round.roundNumber} (${round.roundType}) · ${round.formCode || "Chưa gắn mẫu"} (v${round.formVersion || "2026.1"})</td></tr>
              <tr><td style="padding:10px 14px;color:#475569;border-top:1px solid #F1F5F9;">Rà soát Nhóm trưởng MN</td><td style="padding:10px 14px;border-top:1px solid #F1F5F9;font-weight:700;color:#00736E;">${reviewLabel} ${round.reviewedByName ? `(${round.reviewedByName})` : ""}</td></tr>
              ${round.reviewComment ? `<tr style="background:#F8FAFC;"><td style="padding:10px 14px;color:#475569;border-top:1px solid #F1F5F9;">Ý kiến rà soát</td><td style="padding:10px 14px;border-top:1px solid #F1F5F9;">${round.reviewComment}</td></tr>` : ""}
              ${(round.generalComment || round.experienceObservation) ? `<tr><td style="padding:10px 14px;color:#475569;border-top:1px solid #F1F5F9;">Nhận xét GV / Quan sát</td><td style="padding:10px 14px;border-top:1px solid #F1F5F9;">${round.generalComment || round.experienceObservation}</td></tr>` : ""}
            </table>

            <div style="font-size:13px;font-weight:700;color:#003B3A;margin-bottom:12px;">Phê duyệt nhanh 1 chạm (tự động cập nhật trạng thái trên SSM):</div>
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
              <tr>
                <td width="50%" style="padding-right:6px;">
                  <a href="${urlDat}" style="display:block;text-align:center;background:#059669;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 16px;border-radius:10px;">
                    ✓ Phê duyệt Đạt
                  </a>
                </td>
                <td width="50%" style="padding-left:6px;">
                  <a href="${urlChuaDat}" style="display:block;text-align:center;background:#E11D48;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 16px;border-radius:10px;">
                    ✕ Phê duyệt Chưa đạt
                  </a>
                </td>
              </tr>
            </table>
            <div style="text-align:center;">
              <a href="${portalUrl}" style="display:inline-block;color:#00736E;font-size:13px;font-weight:600;text-decoration:underline;">
                Mở hồ sơ chi tiết trên SSM →
              </a>
            </div>
            <p style="margin:18px 0 0 0;font-size:11px;color:#64748B;line-height:1.5;">
              Liên kết phê duyệt có hiệu lực trong 7 ngày. Hệ thống tự động cập nhật tiến độ sang <strong>Đã duyệt</strong>, ghi nhật ký phê duyệt và thông báo cho bộ phận Giáo vụ / Tư vấn thực hiện bước tiếp theo.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
  `;
}

export interface PreschoolPsychologyConfirmPayload {
  v: 1;
  studentId: string;
  psychologistId?: string;
  psychologistName: string;
  psychologistEmail: string;
  exp: number;
}

/**
 * Tạo token ký HMAC-SHA256 (hiệu lực 14 ngày) để GV Tâm lý xác nhận tiếp nhận & gửi phản hồi sàng lọc tâm lý học trải nghiệm.
 */
export function createPreschoolPsychologyToken(
  payload: Omit<PreschoolPsychologyConfirmPayload, "v" | "exp">,
  ttlMs = 14 * 24 * 60 * 60 * 1000
): string {
  const fullPayload: PreschoolPsychologyConfirmPayload = {
    ...payload,
    psychologistEmail: (payload.psychologistEmail || "").trim().toLowerCase(),
    v: 1,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(`psy:${encoded}`).digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Xác thực token phản hồi xác nhận sàng lọc tâm lý từ Email.
 */
export function verifyPreschoolPsychologyToken(
  token: string
): { valid: true; payload: PreschoolPsychologyConfirmPayload } | { valid: false; reason: string } {
  if (!token || !token.includes(".")) {
    return { valid: false, reason: "Liên kết xác nhận không hợp lệ." };
  }
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) {
    return { valid: false, reason: "Liên kết xác nhận bị thiếu thành phần." };
  }
  const expectedSig = crypto.createHmac("sha256", SECRET).update(`psy:${encoded}`).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "Chữ ký xác thực không hợp lệ." };
    }
  } catch {
    return { valid: false, reason: "Lỗi kiểm tra chữ ký xác thực." };
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as PreschoolPsychologyConfirmPayload;
    if (parsed.v !== 1 || !parsed.exp || Date.now() > parsed.exp) {
      return {
        valid: false,
        reason: "Liên kết xác nhận đã hết hạn (quá 14 ngày). Vui lòng liên hệ Giáo vụ / BGH Mầm non để gửi lại.",
      };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "Dữ liệu liên kết xác nhận bị lỗi." };
  }
}

/**
 * Tạo nội dung Email mời GV Tâm lý đánh giá sàng lọc tâm lý & phản hồi xác nhận (giai đoạn Học trải nghiệm Mầm non).
 */
export async function resolvePsychologyDepartmentHeadRecipients(): Promise<{
  emails: string[]
  names: string[]
}> {
  try {
    const depts = await (prisma as any).department.findMany({
      where: {
        status: "ACTIVE",
        OR: [
          { code: { contains: "TL" } },
          { name: { contains: "Tâm lý" } },
          { name: { contains: "TLHN" } },
          { name: { contains: "Tham vấn" } },
        ],
      },
      include: {
        teachers: {
          where: { status: "ACTIVE" },
          select: {
            teacherName: true,
            email: true,
            position: true,
            positions: true,
            user: { select: { email: true, fullName: true } },
          },
        },
      },
    })

    const emailSet = new Set<string>()
    const nameSet = new Set<string>()

    for (const d of depts || []) {
      for (const t of d.teachers || []) {
        const pos = `${t.position || ""} ${t.positions || ""}`.toUpperCase()
        const isHead =
          pos.includes("TTCM") ||
          pos.includes("TỔ TRƯỞNG") ||
          pos.includes("TO TRUONG") ||
          pos.includes("TRƯỞNG TỔ") ||
          pos.includes("TRUONG TO") ||
          pos.includes("HEAD")
        if (!isHead) continue
        const mail =
          t.email && t.email.includes("@")
            ? t.email.trim().toLowerCase()
            : t.user?.email && t.user.email.includes("@")
              ? t.user.email.trim().toLowerCase()
              : ""
        if (mail) {
          emailSet.add(mail)
          nameSet.add(t.teacherName || t.user?.fullName || mail)
        }
      }
    }

    return { emails: Array.from(emailSet), names: Array.from(nameSet) }
  } catch (err) {
    console.error("resolvePsychologyDepartmentHeadRecipients error:", err)
    return { emails: [], names: [] }
  }
}

export function renderPreschoolPsychologyScreeningEmailHtml(params: {
  student: {
    id: string;
    fullName: string;
    studentCode: string;
    grade?: string | null;
    admissionCampus?: string | null;
    probationaryClass?: string | null;
    probationaryTeacher?: string | null;
    probationaryPeriod?: string | null;
  };
  psychologistId?: string;
  psychologistName: string;
  psychologistEmail: string;
  flaggedCriteriaNames?: string[];
  note?: string;
  assignedByName?: string;
  baseUrl: string;
}): string {
  const {
    student,
    psychologistId,
    psychologistName,
    psychologistEmail,
    flaggedCriteriaNames = [],
    note = "",
    assignedByName = "Ban Giám Hiệu Mầm non",
    baseUrl,
  } = params;

  const token = createPreschoolPsychologyToken({
    studentId: student.id,
    psychologistId,
    psychologistName,
    psychologistEmail,
  });

  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const confirmUrl = `${safeBaseUrl}/api/admin/quick-approve/preschool?pt=${encodeURIComponent(token)}`;
  const portalUrl = `${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=preschool`;

  const criteriaHtml =
    flaggedCriteriaNames.length > 0
      ? `<div style="margin:14px 0;padding:12px 14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;">
           <div style="font-size:12px;font-weight:700;color:#92400E;margin-bottom:6px;">Tiêu chí cần lưu ý sàng lọc tâm lý:</div>
           <ul style="margin:0;padding-left:18px;font-size:12.5px;color:#78350F;line-height:1.5;">
             ${flaggedCriteriaNames.map(c => `<li>${c}</li>`).join("")}
           </ul>
         </div>`
      : "";

  return `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="background:#003B3A;padding:22px 28px;color:#FFFFFF;border-bottom:4px solid #00A19A;">
            <div style="font-size:12px;color:#5EEAD4;font-weight:600;margin-bottom:4px;">Hệ thống Giáo dục Sky-Line · Khảo sát &amp; Học trải nghiệm Mầm non</div>
            <div style="font-size:19px;font-weight:700;">Yêu cầu Sàng lọc tâm lý &amp; Phản hồi xác nhận</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 28px;">
            <p style="margin:0 0 12px 0;font-size:14px;">Kính gửi Cô/Thầy <strong>${psychologistName}</strong>,</p>
            <p style="margin:0 0 16px 0;font-size:13.5px;color:#334155;line-height:1.6;">
              Trong quá trình phân công học trải nghiệm Mầm non, bộ phận chuyên môn (${assignedByName}) ghi nhận trẻ dưới đây cần được <strong>Sàng lọc tâm lý</strong> và phân công Cô/Thầy thực hiện đánh giá, đồng thời phản hồi xác nhận trên hệ thống SSM.
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;margin-bottom:16px;font-size:13px;">
              <tr style="background:#F8FAFC;"><td style="padding:9px 14px;color:#475569;width:38%;">Họ và tên trẻ</td><td style="padding:9px 14px;font-weight:700;color:#0F172A;">${student.fullName} (${student.studentCode})</td></tr>
              <tr><td style="padding:9px 14px;color:#475569;border-top:1px solid #F1F5F9;">Nhóm tuổi / Cơ sở</td><td style="padding:9px 14px;border-top:1px solid #F1F5F9;">${student.grade || "Mầm non"} · ${student.admissionCampus || "Sky-Line"}</td></tr>
              <tr style="background:#F8FAFC;"><td style="padding:9px 14px;color:#475569;border-top:1px solid #F1F5F9;">Lớp học trải nghiệm</td><td style="padding:9px 14px;border-top:1px solid #F1F5F9;font-weight:600;color:#003B3A;">${student.probationaryClass || "Đang sắp xếp"}</td></tr>
              <tr><td style="padding:9px 14px;color:#475569;border-top:1px solid #F1F5F9;">GV đánh giá học trải nghiệm</td><td style="padding:9px 14px;border-top:1px solid #F1F5F9;">${student.probationaryTeacher || "Chưa phân công"}</td></tr>
              ${student.probationaryPeriod ? `<tr style="background:#F8FAFC;"><td style="padding:9px 14px;color:#475569;border-top:1px solid #F1F5F9;">Thời gian học trải nghiệm</td><td style="padding:9px 14px;border-top:1px solid #F1F5F9;">${student.probationaryPeriod}</td></tr>` : ""}
              ${note ? `<tr><td style="padding:9px 14px;color:#475569;border-top:1px solid #F1F5F9;">Ghi chú chuyên môn</td><td style="padding:9px 14px;border-top:1px solid #F1F5F9;color:#334155;">${note}</td></tr>` : ""}
            </table>

            ${criteriaHtml}

            <div style="text-align:center;margin:20px 0 14px 0;">
              <a href="${confirmUrl}" style="display:inline-block;background:#003B3A;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:10px;">
                Xác nhận tiếp nhận &amp; Gửi phản hồi đánh giá tâm lý
              </a>
            </div>

            <div style="text-align:center;">
              <a href="${portalUrl}" style="display:inline-block;color:#00736E;font-size:12.5px;font-weight:600;text-decoration:underline;">
                Mở trang Xét duyệt kết quả Mầm non trên SSM →
              </a>
            </div>
            <p style="margin:18px 0 0 0;font-size:11px;color:#64748B;line-height:1.5;">
              Liên kết xác nhận có hiệu lực trong 14 ngày. Sau khi Cô/Thầy gửi phản hồi xác nhận, kết quả sẽ tự động đồng bộ trực tiếp vào phiếu Phân công học trải nghiệm &amp; Xét duyệt trên hệ thống SSM.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
  `;
}

/**
 * Render batch email for Preschool Approval by Batch:
 * - targetRole === "BGH_MN": lists all B5/B4B-completed students with per-student 1-tap B6/B9A links
 *   (Đề xuất Đạt → B10, Đề xuất Chưa đạt → B10, Hẹn trải nghiệm B7B)
 * - targetRole === "GDCS": lists all BGH-reviewed students with B6/B9A summary (NT MN/BGH · Trial · Psych)
 *   and per-student 1-tap B10 buttons (Phê duyệt Đạt / Chưa đạt)
 */
export function renderPreschoolBatchApprovalEmailHtml(params: {
  students: Array<{
    student: any;
    devSummary?: { totalCriteria: number; totalPassed: number; overallPercentage: number };
  }>;
  batchName: string;
  campusName: string;
  recipientName: string;
  recipientEmail: string;
  targetRole: "BGH_MN" | "GDCS";
  isArchiveCopy?: boolean;
  baseUrl: string;
}): string {
  const {
    students,
    batchName,
    campusName,
    recipientName,
    recipientEmail,
    targetRole,
    isArchiveCopy = false,
    baseUrl: rawBaseUrl,
  } = params;

  const baseUrl = resolvePublicEmailBaseUrl(rawBaseUrl);
  const isBghMn = targetRole === "BGH_MN";
  const portalUrl = `${baseUrl}/admin/xet-duyet-ket-qua?tab=preschool`;

  const rowsHtml = students
    .map(({ student, devSummary }, idx) => {
      const scoreText =
        devSummary && devSummary.totalCriteria > 0
          ? `${devSummary.totalPassed}/${devSummary.totalCriteria} Đạt (${devSummary.overallPercentage}%)`
          : "Đã đánh giá";

      if (isBghMn) {
        const tDat = generatePreschoolApprovalToken(student.id, "BGH_DE_XUAT_DAT", recipientEmail);
        const tChuaDat = generatePreschoolApprovalToken(student.id, "BGH_DE_XUAT_CHUA_DAT", recipientEmail);
        const tHenTn = generatePreschoolApprovalToken(student.id, "BGH_HEN_TRAI_NGHIEM", recipientEmail);
        const uDat = `${baseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_DE_XUAT_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tDat}`;
        const uChuaDat = `${baseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_DE_XUAT_CHUA_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tChuaDat}`;
        const uHenTn = `${baseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=BGH_HEN_TRAI_NGHIEM&email=${encodeURIComponent(recipientEmail)}&token=${tHenTn}`;

        return `
          <tr style="border-bottom: 1px solid #E2E8F0;">
            <td style="padding: 10px 10px; font-size: 12px; color: #64748B; text-align: center;">${idx + 1}</td>
            <td style="padding: 10px 10px; font-size: 12px;">
              <div style="font-weight: 700; color: #003B3A;">${student.fullName}</div>
              <div style="font-size: 11px; color: #64748B;">${student.studentCode} &bull; ${student.grade || "Mầm non"}</div>
            </td>
            <td style="padding: 10px 10px; font-size: 12px;">
              <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#ECFDF5;color:#065F46;font-weight:700;font-size:11px;">${scoreText}</span>
              ${student.devProfessionalComment ? `<div style="font-size:11px;color:#475569;margin-top:3px;font-style:italic;">&ldquo;${String(student.devProfessionalComment).slice(0, 90)}&rdquo;</div>` : ""}
            </td>
            <td style="padding: 10px 10px; font-size: 11px; white-space: nowrap;">
              <a href="${uDat}" target="_blank" style="display:inline-block;padding:5px 9px;margin:2px;border-radius:6px;background:#059669;color:#FFFFFF;font-weight:700;text-decoration:none;">✓ Đạt → B10</a>
              <a href="${uChuaDat}" target="_blank" style="display:inline-block;padding:5px 9px;margin:2px;border-radius:6px;background:#E11D48;color:#FFFFFF;font-weight:700;text-decoration:none;">✕ Chưa đạt</a>
              <a href="${uHenTn}" target="_blank" style="display:inline-block;padding:5px 9px;margin:2px;border-radius:6px;background:#008B85;color:#FFFFFF;font-weight:700;text-decoration:none;">📅 Hẹn TN (B7B)</a>
            </td>
          </tr>
        `;
      } else {
        const tDat = generatePreschoolApprovalToken(student.id, "APPROVE_MIEN_HT", recipientEmail);
        const tChuaDat = generatePreschoolApprovalToken(student.id, "KHONG_DAT", recipientEmail);
        const uDat = `${baseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=APPROVE_MIEN_HT&email=${encodeURIComponent(recipientEmail)}&token=${tDat}`;
        const uChuaDat = `${baseUrl}/api/admin/quick-approve/preschool?studentId=${student.id}&action=KHONG_DAT&email=${encodeURIComponent(recipientEmail)}&token=${tChuaDat}`;

        const bghRaw = String(student.bghApprovalStatus || "").toUpperCase();
        const bghText =
          bghRaw === "DE_XUAT_DAT" || bghRaw === "DAT" || bghRaw === "DAT_MIEN_HOC_THU"
            ? "Đề xuất Đạt"
            : bghRaw === "DE_XUAT_CHUA_DAT" || bghRaw === "KHONG_DAT"
              ? "Đề xuất Chưa đạt"
              : bghRaw === "HEN_TRAI_NGHIEM" || bghRaw === "DAT_HOC_THU"
                ? "Hẹn trải nghiệm"
                : "Chưa rà soát";
        const trialText = student.probationaryBghStatus
          ? `HTN: BGH duyệt ${student.probationaryBghStatus === "DAT" ? "Đạt" : "Không đạt"}`
          : "HTN: Không KS";
        const psyText =
          Number(student.trialPsychologyScreening || 0) === 1 || student.trialPsychologistName
            ? `Tâm lý: ${student.trialPsychologyConclusion || student.trialPsychologyStatus || "Đã đánh giá"}${student.trialPsychologistName ? ` (${student.trialPsychologistName})` : ""}`
            : "Tâm lý: Không KS";

        return `
          <tr style="border-bottom: 1px solid #E2E8F0;">
            <td style="padding: 10px 10px; font-size: 12px; color: #64748B; text-align: center;">${idx + 1}</td>
            <td style="padding: 10px 10px; font-size: 12px;">
              <div style="font-weight: 700; color: #003B3A;">${student.fullName}</div>
              <div style="font-size: 11px; color: #64748B;">${student.studentCode} &bull; ${student.grade || "Mầm non"}</div>
            </td>
            <td style="padding: 10px 10px; font-size: 11px; color: #334155; line-height: 1.5;">
              <div><strong>NT MN/BGH:</strong> ${bghText} (${scoreText})</div>
              <div>${trialText} &bull; ${psyText}</div>
            </td>
            <td style="padding: 10px 10px; font-size: 11px; white-space: nowrap;">
              <a href="${uDat}" target="_blank" style="display:inline-block;padding:6px 10px;margin:2px;border-radius:6px;background:#059669;color:#FFFFFF;font-weight:700;text-decoration:none;">✓ Duyệt Đạt (B10)</a>
              <a href="${uChuaDat}" target="_blank" style="display:inline-block;padding:6px 10px;margin:2px;border-radius:6px;background:#E11D48;color:#FFFFFF;font-weight:700;text-decoration:none;">✕ Chưa đạt</a>
            </td>
          </tr>
        `;
      }
    })
    .join("");

  return `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:20px 10px;">
    <tr><td align="center">
      <table role="presentation" width="700" cellpadding="0" cellspacing="0" style="max-width:700px;width:100%;background:#FFFFFF;border:1px solid #CBD5E1;border-radius:16px;overflow:hidden;">
        <tr>
          <td bgcolor="#003B3A" style="background:#003B3A;padding:22px 26px;color:#FFFFFF;border-bottom:4px solid #00A19A;">
            <div style="font-size:11px;color:#5EEAD4;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
              Hệ thống Giáo dục Sky-Line &bull; Khảo sát Mầm non ${campusName}
            </div>
            ${isArchiveCopy ? `<div style="display:inline-block;margin-top:6px;padding:3px 10px;border-radius:6px;background:#FEF3C7;color:#92400E;font-size:11px;font-weight:700;">Bản sao lưu trữ KT&amp;ĐBCL</div>` : ""}
            <h1 style="margin:6px 0 0 0;font-size:18px;font-weight:800;">
              ${
                isBghMn
                  ? `Yêu cầu NT Mầm non / BGH rà soát &amp; định tuyến theo đợt (${students.length} HS)`
                  : `Yêu cầu Giám đốc Cơ sở phê duyệt B10 theo đợt (${students.length} HS)`
              }
            </h1>
            <div style="margin-top:4px;font-size:12px;color:#CCFBF1;">Đợt khảo sát: <strong>${batchName}</strong></div>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 26px;">
            <p style="margin:0 0 10px 0;font-size:14px;">Kính gửi Thầy/Cô <strong>${recipientName}</strong>,</p>
            <p style="margin:0 0 16px 0;font-size:13px;color:#334155;line-height:1.6;">
              ${
                isBghMn
                  ? `Tất cả <strong>${students.length} học sinh</strong> trong đợt <strong>${batchName}</strong> đã hoàn thành đánh giá <strong>B5/B4B</strong>. Kính đề xuất Thầy/Cô thực hiện rà soát &amp; định tuyến (Bước 1 — B6/B9A) trực tiếp ngay trên bảng bên dưới:`
                  : `Tất cả <strong>${students.length} học sinh</strong> trong đợt <strong>${batchName}</strong> đã hoàn tất rà soát <strong>Bước 1 (NT Mầm non / BGH)</strong>. Kính đề xuất Giám đốc Cơ sở phê duyệt kết quả chính thức (Bước 2 — B10) trực tiếp ngay trên bảng bên dưới:`
              }
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #CBD5E1;border-radius:10px;overflow:hidden;border-collapse:collapse;">
              <tr bgcolor="#003B3A" style="background:#003B3A;color:#FFFFFF;font-size:11px;font-weight:700;">
                <th style="padding:9px 8px;width:32px;text-align:center;">#</th>
                <th style="padding:9px 10px;text-align:left;">Học sinh</th>
                <th style="padding:9px 10px;text-align:left;">${isBghMn ? "Kết quả B5/B4B" : "Kết quả rà soát B6/B9A"}</th>
                <th style="padding:9px 10px;text-align:left;color:#5EEAD4;">Thao tác trực tiếp</th>
              </tr>
              ${rowsHtml}
            </table>
            <div style="text-align:center;margin-top:18px;">
              <a href="${portalUrl}" target="_blank" style="display:inline-block;padding:10px 22px;border-radius:10px;border:2px solid #003B3A;color:#003B3A;font-size:13px;font-weight:700;text-decoration:none;">
                🔍 Mở bảng Xét duyệt Mầm non trên SSM Portal &rarr;
              </a>
            </div>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
  `;
}

/**
 * Lấy danh sách email Tư vấn tuyển sinh, Giáo vụ cơ sở, và BGH / Nhóm trưởng Mầm non cơ sở.
 */
export async function resolvePreschoolStakeholderRecipients(student: any): Promise<{
  campusStr: string;
  campusCode: string;
  recipients: Array<{ fullName: string; email: string; role: string; isArchiveCopy: boolean }>;
}> {
  const campusStr = String(student?.admissionCampus || student?.registeredCampus || "").trim();
  const cUp = campusStr.toUpperCase();
  const campusCode =
    cUp.includes("CS1") || cUp.includes("RIVERSIDE") ? "CS1"
    : cUp.includes("CS2") || cUp.includes("CENTRAL") ? "CS2"
    : cUp.includes("CS3") || cUp.includes("GLOBAL") ? "CS3"
    : cUp.includes("CS4") || cUp.includes("HILL") ? "CS4"
    : cUp.includes("CS5") || cUp.includes("BEACH") ? "CS5"
    : "";

  const recMap = new Map<string, { fullName: string; email: string; role: string; isArchiveCopy: boolean }>();
  const addEmails = (raw?: string | null, roleLabel = "Cán bộ cơ sở", isArchiveCopy = false) => {
    if (!raw) return;
    for (const part of String(raw).split(/[,;\n]+/)) {
      const e = part.trim().toLowerCase();
      if (e.includes("@") && e !== "admin@skyline.edu" && e !== "ktdbcl@skylineschool.edu.vn" && !recMap.has(e)) {
        recMap.set(e, {
          fullName: e.split("@")[0],
          email: e,
          role: roleLabel,
          isArchiveCopy,
        });
      }
    }
  };

  // 1. Load configured PRESCHOOL_APPROVAL_ROUTING_V1 & EMAIL_ROUTING_V1 (đồng bộ Phổ thông)
  try {
    const configs = await (prisma as any).assessmentConfig.findMany({
      where: {
        categoryType: "APPROVAL_EMAIL_CONFIG",
        code: { in: ["PRESCHOOL_APPROVAL_ROUTING_V1", "EMAIL_ROUTING_V1"] },
      },
    });
    for (const cfg of configs || []) {
      try {
        const parsed = JSON.parse(cfg.name || cfg.content || "{}");
        if (cfg.code === "PRESCHOOL_APPROVAL_ROUTING_V1" && campusCode) {
          const cObj = parsed?.campuses?.[campusCode];
          addEmails(cObj?.bghmn, `Nhóm trưởng chuyên môn / BGH MN ${campusCode}`);
          addEmails(cObj?.tuVan || cObj?.tuvan, `Tư vấn tuyển sinh ${campusCode}`);
          addEmails(cObj?.giaoVu || cObj?.giaovu, `Giáo vụ cơ sở ${campusCode}`);
        }
        if (cfg.code === "EMAIL_ROUTING_V1" && campusCode) {
          const cObj = parsed?.campuses?.[campusCode];
          addEmails(cObj?.tuvan || cObj?.tuVan, `Tư vấn tuyển sinh ${campusCode}`);
          addEmails(cObj?.giaovu || cObj?.giaoVu, `Giáo vụ cơ sở ${campusCode}`);
          addEmails(cObj?.bghmn, `Nhóm trưởng chuyên môn / BGH MN ${campusCode}`);
        }
      } catch {}
    }
  } catch {}

  // 2. Fallback DB users for that campus via UserCampusAssignment (TU_VAN, GIAO_VU, BGH_MN, NHOM_TRUONG_MN)
  try {
    const campusObj = campusCode
      ? await (prisma as any).campus.findFirst({ where: { OR: [{ campusCode }, { campusName: campusStr }] } })
      : null;
    if (campusObj) {
      addEmails(campusObj.admissionEmail, `Tư vấn tuyển sinh ${campusCode}`);
      const assignments = await (prisma as any).userCampusAssignment.findMany({
        where: { campusId: campusObj.id },
        include: { user: { select: { email: true, fullName: true, role: true, isActive: true } } },
      });
      for (const a of assignments || []) {
        const u = a?.user;
        if (!u || u.isActive === false) continue;
        const roleUp = String(u.role || "").toUpperCase();
        const isTuVan = ["TU_VAN", "TU_VAN_CS", "TVCS", "TU_VAN_TS", "TU_VAN_TUYEN_SINH"].includes(roleUp);
        const isGiaoVu = ["GIAO_VU", "GIAO_VU_CS", "GVCS", "GIAOVU"].includes(roleUp);
        const isNtcm = ["BGH_MN", "NHOM_TRUONG_MN", "NHOM_TRUONG_CM", "TTCM", "TO_TRUONG_CM", "BGH MN"].includes(roleUp);
        if (!isTuVan && !isGiaoVu && !isNtcm) continue;
        const e = String(u.email || "").trim().toLowerCase();
        if (e.includes("@") && e !== "admin@skyline.edu") {
          const existing = recMap.get(e);
          const roleLabel = isTuVan
            ? `Tư vấn tuyển sinh ${campusCode}`
            : isGiaoVu
              ? `Giáo vụ cơ sở ${campusCode}`
              : `Nhóm trưởng chuyên môn / BGH MN ${campusCode}`;
          recMap.set(e, {
            fullName: u.fullName || existing?.fullName || e.split("@")[0],
            email: e,
            role: existing?.role || roleLabel,
            isArchiveCopy: existing?.isArchiveCopy || false,
          });
        }
      }
    }
  } catch {}

  // 3. Default Tư vấn, Giáo vụ (đồng bộ Phổ thông) & BGH MN fallback by campus if not yet present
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
  const DEFAULT_BGH_MN: Record<string, string> = {
    CS1: "yenlth@skylineschool.edu.vn, yendhb@skylineschool.edu.vn",
    CS2: "yenlth@skylineschool.edu.vn, thanhmaitt@skylineschool.edu.vn",
    CS3: "yenlth@skylineschool.edu.vn, yendhb@skylineschool.edu.vn",
    CS4: "quyenlth@skylineschool.edu.vn, chault@skylineschool.edu.vn",
    CS5: "monghatn@skylineschool.edu.vn, ngocltb@skylineschool.edu.vn",
  };
  const hasTuVanAlready = Array.from(recMap.values()).some((r) => r.role.toLowerCase().includes("tư vấn"));
  if (!hasTuVanAlready && campusCode && DEFAULT_TUVAN_BY_CAMPUS[campusCode]) {
    addEmails(DEFAULT_TUVAN_BY_CAMPUS[campusCode], `Tư vấn tuyển sinh ${campusCode}`);
  }
  const hasGiaoVuAlready = Array.from(recMap.values()).some((r) => r.role.toLowerCase().includes("giáo vụ"));
  if (!hasGiaoVuAlready && campusCode && DEFAULT_GIAOVU_BY_CAMPUS[campusCode]) {
    addEmails(DEFAULT_GIAOVU_BY_CAMPUS[campusCode], `Giáo vụ cơ sở ${campusCode}`);
  }
  if (campusCode && DEFAULT_BGH_MN[campusCode]) {
    addEmails(DEFAULT_BGH_MN[campusCode], `Nhóm trưởng chuyên môn / BGH MN ${campusCode}`);
  }

  return { campusStr, campusCode, recipients: Array.from(recMap.values()) };
}

/**
 * Định dạng mốc thời gian xét duyệt theo giờ Việt Nam (Asia/Ho_Chi_Minh), dạng "HH:mm · dd/MM/yyyy".
 */
export function formatPreschoolApprovalTimestamp(input?: string | Date | null): string {
  const parsed = input ? new Date(input) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  try {
    const parts = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour12: false,
    }).formatToParts(safeDate);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    const hh = get("hour");
    const mm = get("minute");
    const dd = get("day");
    const mo = get("month");
    const yyyy = get("year");
    if (hh && mm && dd && mo && yyyy) {
      return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
    }
  } catch {
    // Fallback below
  }
  return safeDate.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

function escapeEmailHtml(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const DEFAULT_PUBLIC_SSM_URL = "https://ssm.skylineschool.edu.vn";

/**
 * Chuẩn hóa baseUrl công khai dùng trong link email (tránh tuyệt đối 0.0.0.0, 127.0.0.1, localhost khi chạy sau reverse proxy/Docker).
 */
export function resolvePublicEmailBaseUrl(candidate?: string | null): string {
  const isInternalHost = (urlStr: string): boolean => {
    try {
      const parsed = new URL(urlStr);
      const host = parsed.hostname.toLowerCase();
      return (
        host === "0.0.0.0" ||
        host === "localhost" ||
        host === "127.0.0.1" ||
        host === "::1" ||
        host === "[::1]" ||
        host === "[::]" ||
        host === "::"
      );
    } catch {
      return /(^|\/\/)(0\.0\.0\.0|localhost|127\.0\.0\.1|\[::1?\]|::1?)(:|\/|$)/i.test(urlStr);
    }
  };

  const candidates = [
    candidate,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXTAUTH_URL,
    DEFAULT_PUBLIC_SSM_URL,
  ];

  for (const raw of candidates) {
    const clean = String(raw || "").trim().replace(/\/+$/, "");
    if (!clean) continue;
    if (!/^https?:\/\//i.test(clean)) continue;
    if (isInternalHost(clean)) continue;
    return clean;
  }

  return DEFAULT_PUBLIC_SSM_URL;
}

/**
 * Resolve public baseUrl from an incoming NextRequest-like headers/origin without ever returning 0.0.0.0 or localhost.
 */
export function resolveRequestPublicBaseUrl(req?: {
  headers?: { get?: (name: string) => string | null };
  nextUrl?: { origin?: string };
}): string {
  const fwdHost = req?.headers?.get?.("x-forwarded-host")?.split(",")[0]?.trim() || "";
  const host = fwdHost || req?.headers?.get?.("host")?.split(",")[0]?.trim() || "";
  const fwdProto = req?.headers?.get?.("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  const fromHeaders = host ? `${fwdProto}://${host}` : "";
  return resolvePublicEmailBaseUrl(
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || fromHeaders || req?.nextUrl?.origin
  );
}

function resolveEmailLogoUrl(baseUrl?: string): string {
  const safeBase = resolvePublicEmailBaseUrl(baseUrl);
  return safeBase ? `${safeBase}/logo.png` : SKYLINE_LOGO_URL;
}

/**
 * Render HTML email thông báo kết quả phê duyệt GĐCS (B10) gửi Tư vấn, Giáo vụ, BGH / Nhóm trưởng cơ sở.
 * Tuân thủ chuẩn giao diện Sky-Line Academic Ledger & tương thích Outlook/Gmail.
 */
export function renderPreschoolGdcsResultNotificationEmailHtml(params: {
  student: any;
  outcome: "DAT" | "CHUA_DAT";
  admissionResult: string;
  approverName: string;
  approvedAt?: string | Date | null;
  comment?: string | null;
  campusStr?: string;
  campusCode?: string;
  baseUrl?: string;
}): { subject: string; html: string } {
  const {
    student,
    outcome,
    admissionResult,
    approverName,
    approvedAt,
    comment,
    campusStr = String(student?.admissionCampus || student?.registeredCampus || "").trim(),
    campusCode = "",
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;
  const isPass = outcome === "DAT";
  const badgeBg = isPass ? "#ECFDF5" : "#FFF1F2";
  const badgeColor = isPass ? "#059669" : "#E11D48";
  const badgeBorder = isPass ? "#A7F3D0" : "#FECDD3";
  const calloutBg = isPass ? "#F0FDFA" : "#FFF1F2";
  const calloutBorder = isPass ? "#059669" : "#E11D48";
  const calloutColor = isPass ? "#0F172A" : "#881337";
  const campusDisplay = campusStr || campusCode || "Sky-Line";
  const gradeAndCampus = [
    student?.grade || "Mầm non",
    student?.surveySystem || null,
    campusDisplay,
  ]
    .filter(Boolean)
    .join(" · ");
  const approvedAtDisplay = formatPreschoolApprovalTimestamp(
    approvedAt ?? student?.gdcsApprovalDate ?? new Date()
  );
  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const logoUrl = resolveEmailLogoUrl(safeBaseUrl);
  const safeStudentName = escapeEmailHtml(student?.fullName || "Học sinh");
  const safeStudentCode = escapeEmailHtml(student?.studentCode || "");
  const safeAdmissionResult = escapeEmailHtml(admissionResult);
  const safeApproverName = escapeEmailHtml(approverName || "Giám đốc Điều hành Cơ sở");
  const safeComment = escapeEmailHtml(comment);
  const safeCampusDisplay = escapeEmailHtml(campusDisplay);
  const safeGradeAndCampus = escapeEmailHtml(gradeAndCampus);
  const studentKeyForDownload = String(student?.id || student?.studentCode || "").trim();
  const congratsDownloadUrl =
    isPass && studentKeyForDownload
      ? buildEntranceLetterDownloadUrl({
          originUrl: safeBaseUrl,
          studentId: studentKeyForDownload,
          docType: "thu_chuc_mung",
          level: "preschool",
        })
      : "";

  const subject = `[Sky-line SMS - Mầm non] Kết quả phê duyệt GĐCS (${admissionResult}) — Bé ${student.fullName} (${student.studentCode})`;
  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeEmailHtml(subject)}</title>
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
    GĐCS đã phê duyệt kết quả Khảo sát Mầm non (${safeAdmissionResult}) cho bé ${safeStudentName} (${safeStudentCode}) lúc ${approvedAtDisplay}.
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
                    <img src="${logoUrl}" alt="Sky-Line" height="16" style="height:16px;width:auto;vertical-align:middle;margin-right:6px;display:inline-block;border:0;" /><span style="vertical-align:middle;">Hệ thống Giáo dục Sky-Line &bull; Khảo sát Mầm non</span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:0;font-size:20px;font-weight:800;color:#FFFFFF;line-height:1.35;">
                GĐCS đã phê duyệt kết quả Khảo sát Mầm non
              </h1>
              <div style="margin-top:6px;font-size:12.5px;color:#CCFBF1;font-weight:500;">
                Cơ sở: <strong style="color:#FFFFFF;">${safeCampusDisplay}</strong> &bull; Thông báo kết quả phê duyệt B10
              </div>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td class="body-pad" style="padding:24px 28px;font-size:13.5px;line-height:1.65;color:#1E293B;">
              <p style="margin:0 0 10px 0;">
                Kính gửi Bộ phận <strong>Giáo vụ cơ sở</strong>, <strong>Tư vấn tuyển sinh</strong> và <strong>Nhóm trưởng chuyên môn Mầm non ${safeCampusDisplay}</strong>,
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
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Nhóm tuổi / Cơ sở</td>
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
                        ? congratsDownloadUrl
                          ? `Bộ phận <strong>Giáo vụ / Tư vấn</strong> vui lòng bấm nút bên dưới để tải trực tiếp <strong>Thư chúc mừng (BM.KTĐBCL.17)</strong> dạng PDF khổ A4 cho bé <strong>${safeStudentName}</strong> (không cần đăng nhập) và trả kết quả chính thức cho Quý Phụ huynh.`
                          : "Bộ phận <strong>Giáo vụ / Tư vấn</strong> vui lòng tiến hành xuất <strong>Thư chúc mừng (BM.KTĐBCL.17)</strong> và trả kết quả chính thức cho Quý Phụ huynh."
                        : "Bộ phận <strong>Tư vấn / Giáo vụ</strong> vui lòng phối hợp trao đổi với Quý Phụ huynh và xuất <strong>Thư cảm ơn (BM.KTĐBCL.04)</strong> theo quy trình."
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
                          <a href="${escapeEmailHtml(congratsDownloadUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:13.5px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            &#8595; Tải Thư chúc mừng (BM.KTĐBCL.17 — PDF A4)
                          </a>
                        </td>
                      </tr>
                    </table>
                    <div style="margin-top:6px;font-size:11px;color:#64748B;">
                      Bấm để tải trực tiếp Thư chúc mừng của bé <strong>${safeStudentName}</strong> (${safeStudentCode}) — không cần đăng nhập SSM.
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
                          <a href="${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=preschool" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 24px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            Mở bảng Xét duyệt Mầm non trên SSM &rarr;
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
 * Tự động gửi email thông báo kết quả phê duyệt GĐCS (B10) đến:
 * Tư vấn tuyển sinh cơ sở, Giáo vụ cơ sở, và BGH / Nhóm trưởng Mầm non cơ sở.
 */
export async function notifyPreschoolGdcsResultToStakeholders(params: {
  student: any;
  outcome: "DAT" | "CHUA_DAT";
  admissionResult: string;
  approverName: string;
  approvedAt?: string | Date | null;
  comment?: string | null;
  baseUrl?: string;
}): Promise<{ emailsSent: number; recipients: string[] }> {
  const {
    student,
    outcome,
    admissionResult,
    approverName,
    approvedAt,
    comment,
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;
  const { campusStr, campusCode, recipients } = await resolvePreschoolStakeholderRecipients(student);
  const list = recipients.map((r) => r.email);
  if (list.length === 0) return { emailsSent: 0, recipients: [] };

  const { subject, html } = renderPreschoolGdcsResultNotificationEmailHtml({
    student,
    outcome,
    admissionResult,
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
 * Lấy danh sách email thông báo khi BGH / NT Mầm non xét duyệt (B6/B9A):
 * Chỉ gửi đến Bộ phận Khảo thí tổng hợp (KT&ĐBCL).
 */
export async function resolvePreschoolBghReviewRecipients(
  student: any,
  _approverEmail?: string | null
): Promise<{
  campusStr: string;
  campusCode: string;
  recipients: Array<{ fullName: string; email: string; role: string; isArchiveCopy: boolean }>;
}> {
  const campusStr = String(student?.admissionCampus || student?.registeredCampus || "").trim();
  const cUp = campusStr.toUpperCase();
  const campusCode =
    cUp.includes("CS1") || cUp.includes("RIVERSIDE") ? "CS1"
    : cUp.includes("CS2") || cUp.includes("CENTRAL") ? "CS2"
    : cUp.includes("CS3") || cUp.includes("GLOBAL") ? "CS3"
    : cUp.includes("CS4") || cUp.includes("HILL") ? "CS4"
    : cUp.includes("CS5") || cUp.includes("BEACH") ? "CS5"
    : "";

  const recMap = new Map<string, { fullName: string; email: string; role: string; isArchiveCopy: boolean }>();
  const addEmails = (raw?: string | null, roleLabel = "Khảo thí tổng hợp") => {
    if (!raw) return;
    for (const part of String(raw).split(/[,;\n]+/)) {
      const e = part.trim().toLowerCase();
      if (e.includes("@") && e !== "admin@skyline.edu" && e !== "ktdbcl@skylineschool.edu.vn" && !recMap.has(e)) {
        recMap.set(e, {
          fullName: e.split("@")[0],
          email: e,
          role: roleLabel,
          isArchiveCopy: false,
        });
      }
    }
  };

  // Chỉ lấy danh sách email Khảo thí tổng hợp từ cấu hình
  let foundKtdbcl = false;
  try {
    const configs = await (prisma as any).assessmentConfig.findMany({
      where: {
        categoryType: "APPROVAL_EMAIL_CONFIG",
        code: { in: ["PRESCHOOL_APPROVAL_ROUTING_V1", "EMAIL_ROUTING_V1"] },
      },
    });
    for (const cfg of configs || []) {
      try {
        const parsed = JSON.parse(cfg.name || cfg.content || "{}");
        if (parsed?.ktdbclEmails) {
          addEmails(parsed.ktdbclEmails, "Khảo thí tổng hợp");
          foundKtdbcl = true;
        }
      } catch {}
    }
  } catch {}

  if (!foundKtdbcl || recMap.size === 0) {
    addEmails("vypnk@skylineschool.edu.vn, nguyentt@skyline.edu.vn, thongpn@skylineschool.edu.vn", "Khảo thí tổng hợp");
  }

  return { campusStr, campusCode, recipients: Array.from(recMap.values()) };
}

/**
 * Render HTML email thông báo kết quả BGH / NT Mầm non xét duyệt (Bước 1 — B6/B9A).
 * Tuân thủ chuẩn giao diện Sky-Line Academic Ledger & tương thích Outlook/Gmail.
 */
export function renderPreschoolBghReviewNotificationEmailHtml(params: {
  student: any;
  decision: string;
  approverName: string;
  approvedAt?: string | Date | null;
  comment?: string | null;
  trialInfo?: {
    grade?: string | null;
    className?: string | null;
    teacherName?: string | null;
    period?: string | null;
  } | null;
  campusStr?: string;
  campusCode?: string;
  baseUrl?: string;
}): { subject: string; html: string } {
  const {
    student,
    decision,
    approverName,
    approvedAt,
    comment,
    trialInfo,
    campusStr = String(student?.admissionCampus || student?.registeredCampus || "").trim(),
    campusCode = "",
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const decisionMap: Record<
    string,
    { label: string; bg: string; color: string; border: string; accent: string; calloutBg: string; nextStep: string }
  > = {
    DE_XUAT_DAT: {
      label: "Đề xuất Đạt → Trình GĐCS (B10)",
      bg: "#ECFDF5",
      color: "#059669",
      border: "#A7F3D0",
      accent: "#059669",
      calloutBg: "#F0FDFA",
      nextStep: "Hồ sơ đã hoàn tất Bước 1 (NT Mầm non / BGH). Khảo thí tổng hợp & Giáo vụ vui lòng theo dõi để trình GĐCS phê duyệt B10.",
    },
    DE_XUAT_CHUA_DAT: {
      label: "Đề xuất Chưa đạt → Trình GĐCS (B10)",
      bg: "#FFF1F2",
      color: "#E11D48",
      border: "#FECDD3",
      accent: "#E11D48",
      calloutBg: "#FFF1F2",
      nextStep: "Hồ sơ đã hoàn tất Bước 1 với đề xuất Chưa đạt. Khảo thí tổng hợp & Tư vấn vui lòng phối hợp trình GĐCS phê duyệt B10.",
    },
    HEN_TRAI_NGHIEM_BO_SUNG: {
      label: "Hẹn Học trải nghiệm (B7B)",
      bg: "#F0FDFA",
      color: "#00736E",
      border: "#99F6E4",
      accent: "#008B85",
      calloutBg: "#F0FDFA",
      nextStep: "Bộ phận Tư vấn & Giáo vụ cơ sở vui lòng thông báo lịch Học trải nghiệm tới Quý Phụ huynh và phối hợp GV phụ trách theo dõi đánh giá.",
    },
    HEN_TRAI_NGHIEM: {
      label: "Hẹn Học trải nghiệm (B7B)",
      bg: "#F0FDFA",
      color: "#00736E",
      border: "#99F6E4",
      accent: "#008B85",
      calloutBg: "#F0FDFA",
      nextStep: "Bộ phận Tư vấn & Giáo vụ cơ sở vui lòng thông báo lịch Học trải nghiệm tới Quý Phụ huynh và phối hợp GV phụ trách theo dõi đánh giá.",
    },
    CAN_TAM_LY: {
      label: "Cần phỏng vấn tâm lý (B7A)",
      bg: "#FFFBEB",
      color: "#D97706",
      border: "#FDE68A",
      accent: "#D97706",
      calloutBg: "#FFFBEB",
      nextStep: "Bộ phận Tư vấn & Giáo vụ cơ sở vui lòng sắp xếp lịch phỏng vấn tâm lý (BM.KTĐBCL.09) với GV Tâm lý và thông báo Quý Phụ huynh.",
    },
  };

  const meta = decisionMap[decision] || {
    label: decision || "Đã xét duyệt B6/B9A",
    bg: "#F0FDFA",
    color: "#00736E",
    border: "#99F6E4",
    accent: "#00A19A",
    calloutBg: "#F0FDFA",
    nextStep: "Vui lòng kiểm tra chi tiết trên hệ thống SSM để thực hiện các bước tiếp theo.",
  };

  const campusDisplay = campusStr || campusCode || "Sky-Line";
  const gradeAndCampus = [
    student?.grade || "Mầm non",
    student?.surveySystem || null,
    campusDisplay,
  ]
    .filter(Boolean)
    .join(" · ");
  const approvedAtDisplay = formatPreschoolApprovalTimestamp(
    approvedAt ?? student?.bghApprovalDate ?? new Date()
  );
  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const logoUrl = resolveEmailLogoUrl(safeBaseUrl);
  const safeStudentName = escapeEmailHtml(student?.fullName || "Học sinh");
  const safeStudentCode = escapeEmailHtml(student?.studentCode || "");
  const safeApproverName = escapeEmailHtml(approverName || "BGH / Nhóm trưởng Mầm non");
  const safeComment = escapeEmailHtml(comment);
  const safeCampusDisplay = escapeEmailHtml(campusDisplay);
  const safeGradeAndCampus = escapeEmailHtml(gradeAndCampus);

  const subject = `[Sky-line SMS - Mầm non] Kết quả NT MN/BGH duyệt (${meta.label}) — Bé ${student.fullName} (${student.studentCode})`;
  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeEmailHtml(subject)}</title>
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
    BGH / Nhóm trưởng Mầm non đã xét duyệt (${escapeEmailHtml(meta.label)}) cho bé ${safeStudentName} (${safeStudentCode}) lúc ${approvedAtDisplay}.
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
                    <img src="${logoUrl}" alt="Sky-Line" height="16" style="height:16px;width:auto;vertical-align:middle;margin-right:6px;display:inline-block;border:0;" /><span style="vertical-align:middle;">Hệ thống Giáo dục Sky-Line &bull; Khảo sát Mầm non</span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:0;font-size:20px;font-weight:800;color:#FFFFFF;line-height:1.35;">
                BGH / Nhóm trưởng Mầm non đã xét duyệt
              </h1>
              <div style="margin-top:6px;font-size:12.5px;color:#CCFBF1;font-weight:500;">
                Cơ sở: <strong style="color:#FFFFFF;">${safeCampusDisplay}</strong> &bull; Thông báo kết quả rà soát B6/B9A
              </div>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td class="body-pad" style="padding:24px 28px;font-size:13.5px;line-height:1.65;color:#1E293B;">
              <p style="margin:0 0 10px 0;">
                Kính gửi Bộ phận <strong>Khảo thí tổng hợp (KT&amp;ĐBCL)</strong>,
              </p>
              <p style="margin:0 0 18px 0;color:#334155;">
                BGH / Nhóm trưởng Mầm non vừa hoàn tất rà soát &amp; định tuyến (Bước 1 — B6/B9A) cho hồ sơ khảo sát đầu vào sau:
              </p>

              <!-- ACADEMIC LEDGER TABLE -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="tabular-nums" style="border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;border-collapse:separate;margin-bottom:18px;font-size:13px;">
                <tr bgcolor="#003B3A" style="background-color:#003B3A;">
                  <td style="padding:10px 14px;font-size:11.5px;font-weight:600;color:#FFFFFF;border-bottom:2px solid #00A19A;">
                    Thông tin hồ sơ &amp; kết quả rà soát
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
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Nhóm tuổi / Cơ sở</td>
                  <td style="padding:10px 14px;color:#0F172A;border-top:1px solid #E2E8F0;">${safeGradeAndCampus}</td>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color:#F8FAFC;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Kết quả NT MN / BGH</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;">
                    <span style="display:inline-block;padding:3px 12px;border-radius:999px;font-size:12.5px;font-weight:700;background-color:${meta.bg};color:${meta.color};border:1px solid ${meta.border};">
                      ${escapeEmailHtml(meta.label)}
                    </span>
                  </td>
                </tr>
                <tr bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Người xét duyệt</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;font-weight:600;color:#0F172A;">${safeApproverName}</td>
                </tr>
                <tr bgcolor="#F8FAFC" style="background-color:#F8FAFC;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;">Thời gian xét duyệt</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;font-weight:600;color:#003B3A;">${approvedAtDisplay}</td>
                </tr>
                ${
                  trialInfo && (trialInfo.className || trialInfo.teacherName || trialInfo.period)
                    ? `<tr bgcolor="#F0FDFA" style="background-color:#F0FDFA;">
                  <td style="padding:10px 14px;color:#0F766E;border-top:1px solid #CCFBF1;font-weight:600;vertical-align:top;">Lịch Học trải nghiệm</td>
                  <td style="padding:10px 14px;border-top:1px solid #CCFBF1;color:#003B3A;">${escapeEmailHtml([trialInfo.grade, trialInfo.className].filter(Boolean).join(" · "))}${trialInfo.teacherName ? ` · GV: <strong>${escapeEmailHtml(trialInfo.teacherName)}</strong>` : ""}${trialInfo.period ? `<br/>Thời gian: <strong>${escapeEmailHtml(trialInfo.period)}</strong>` : ""}</td>
                </tr>`
                    : ""
                }
                ${
                  safeComment
                    ? `<tr bgcolor="#FFFFFF" style="background-color:#FFFFFF;">
                  <td style="padding:10px 14px;color:#64748B;border-top:1px solid #E2E8F0;font-weight:500;vertical-align:top;">Ý kiến BGH / NT MN</td>
                  <td style="padding:10px 14px;border-top:1px solid #E2E8F0;color:#334155;font-style:italic;">&ldquo;${safeComment}&rdquo;</td>
                </tr>`
                    : ""
                }
              </table>

              <!-- NEXT STEP CALLOUT -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${meta.calloutBg};border-left:4px solid ${meta.accent};border-top:1px solid #E2E8F0;border-right:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;border-radius:0 10px 10px 0;margin-bottom:22px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.6;color:#1E293B;">
                    ${meta.nextStep}
                  </td>
                </tr>
              </table>

              <!-- CTA BUTTON -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;">
                <tr>
                  <td align="center" bgcolor="#003B3A" style="background-color:#003B3A;border-radius:10px;">
                    <a href="${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=preschool" target="_blank" style="display:inline-block;padding:11px 24px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                      Mở bảng Xét duyệt Mầm non trên SSM &rarr;
                    </a>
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
 * Tự động gửi email thông báo kết quả BGH / NT Mầm non xét duyệt đến:
 * Tư vấn tuyển sinh, Giáo vụ cơ sở, Khảo thí tổng hợp, và Email của BGH duyệt.
 */
export async function notifyPreschoolBghReviewResultToStakeholders(params: {
  student: any;
  decision: string;
  approverName: string;
  approverEmail?: string | null;
  approvedAt?: string | Date | null;
  comment?: string | null;
  trialInfo?: {
    grade?: string | null;
    className?: string | null;
    teacherName?: string | null;
    period?: string | null;
  } | null;
  baseUrl?: string;
}): Promise<{ emailsSent: number; recipients: string[] }> {
  const {
    student,
    decision,
    approverName,
    approverEmail,
    approvedAt,
    comment,
    trialInfo,
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const { campusStr, campusCode, recipients } = await resolvePreschoolBghReviewRecipients(student, approverEmail);
  const list = recipients.map((r) => r.email);
  if (list.length === 0) return { emailsSent: 0, recipients: [] };

  const { subject, html } = renderPreschoolBghReviewNotificationEmailHtml({
    student,
    decision,
    approverName,
    approvedAt: approvedAt ?? new Date(),
    comment,
    trialInfo,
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
 * Kiểm tra mức độ hoàn thành tiêu chí phát triển (B5/B4B) của Phiếu đánh giá Mầm non trước khi Duyệt.
 * Không tính 2 chỉ số đo thể chất Y tế (Chiều cao / Cân nặng - B4A) vào bộ đếm tiêu chí phát triển.
 */
export async function checkPreschoolDevFormCompleteness(
  studentId: string,
  pendingScores: Array<{ criteriaId?: string; result?: string }> = []
): Promise<{
  ready: boolean;
  totalRequired: number;
  scoredCount: number;
  missingCount: number;
  ageGroup: string;
  reason: string | null;
}> {
  try {
    const student = await (prisma as any).preschoolInputAssessmentStudent.findUnique({
      where: { id: studentId },
      select: { id: true, grade: true, fullName: true },
    });
    if (!student) {
      return {
        ready: false,
        totalRequired: 0,
        scoredCount: 0,
        missingCount: 0,
        ageGroup: "",
        reason: "Không tìm thấy hồ sơ học sinh.",
      };
    }

    const existingScores = await (prisma as any).preschoolDevScore.findMany({
      where: { studentId },
      include: { criteria: { include: { area: true } } },
    });

    let ageGroup = "";
    for (const sc of existingScores) {
      if (sc?.criteria?.ageGroup) {
        ageGroup = sc.criteria.ageGroup;
        break;
      }
    }
    if (!ageGroup) {
      ageGroup = getSurveyFormAgeGroup(student.grade, new Date());
    }

    const activeCriteria = await (prisma as any).preschoolDevCriteria.findMany({
      where: {
        status: "ACTIVE",
        ageGroup,
        area: { type: "INPUT", status: "ACTIVE" },
      },
      include: { area: true },
    });

    const devCriteria = (activeCriteria || []).filter(
      (c: any) => !isPreschoolPhysicalCriterion(c)
    );
    const devCriteriaIdSet = new Set<string>(devCriteria.map((c: any) => c.id));

    const scoredIdSet = new Set<string>();
    for (const sc of existingScores) {
      if (sc?.criteriaId && sc?.result && devCriteriaIdSet.has(sc.criteriaId)) {
        scoredIdSet.add(sc.criteriaId);
      }
    }
    for (const ps of pendingScores || []) {
      if (ps?.criteriaId && ps?.result && devCriteriaIdSet.has(ps.criteriaId)) {
        scoredIdSet.add(ps.criteriaId);
      }
    }

    const totalRequired = devCriteria.length;
    const scoredCount = scoredIdSet.size;
    const missingCount = Math.max(0, totalRequired - scoredCount);
    const ready = totalRequired === 0 || scoredCount >= totalRequired;

    const reason = ready
      ? null
      : scoredCount === 0
        ? `Phiếu đánh giá phát triển chưa được chấm tiêu chí nào (0/${totalRequired} tiêu chí B5/B4B). Vui lòng yêu cầu bổ sung phiếu trước khi duyệt.`
        : `Phiếu đánh giá phát triển mới chấm ${scoredCount}/${totalRequired} tiêu chí (còn thiếu ${missingCount} tiêu chí B5/B4B). Vui lòng yêu cầu bổ sung phiếu trước khi duyệt.`;

    return {
      ready,
      totalRequired,
      scoredCount,
      missingCount,
      ageGroup,
      reason,
    };
  } catch (err) {
    console.error("[checkPreschoolDevFormCompleteness Error]:", err);
    return {
      ready: true,
      totalRequired: 0,
      scoredCount: 0,
      missingCount: 0,
      ageGroup: "",
      reason: null,
    };
  }
}

/**
 * Tạo nội dung Email Yêu cầu bổ sung phiếu đánh giá phát triển Mầm non trước khi Duyệt.
 */
export function renderPreschoolFormSupplementEmailHtml(params: {
  student: {
    id: string;
    fullName: string;
    studentCode?: string | null;
    grade?: string | null;
    admissionCampus?: string | null;
  };
  requesterName: string;
  requesterRole?: string | null;
  missingItems: string[];
  note?: string | null;
  scoredCount?: number;
  totalRequired?: number;
  resetBghApplied?: boolean;
  baseUrl?: string;
}): { subject: string; html: string } {
  const {
    student,
    requesterName,
    requesterRole,
    missingItems,
    note,
    scoredCount,
    totalRequired,
    resetBghApplied = false,
    baseUrl = "https://ssm.skylineschool.edu.vn",
  } = params;

  const safeBaseUrl = resolvePublicEmailBaseUrl(baseUrl);
  const teacherPortalUrl = `${safeBaseUrl}/teacher/input-assessments`;
  const adminPortalUrl = `${safeBaseUrl}/admin/xet-duyet-ket-qua?tab=preschool`;
  const esc = (v: string) =>
    String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const campusLabel = student.admissionCampus || "Hệ thống Giáo dục Sky-Line";
  const subject = `[Sky-Line SSM] Yêu cầu bổ sung phiếu đánh giá Mầm non trước khi duyệt — ${student.fullName}${student.studentCode ? ` (${student.studentCode})` : ""}`;

  const missingListHtml = (missingItems || [])
    .filter(Boolean)
    .map(
      (item) =>
        `<li style="margin: 0 0 6px 0; color: #92400E; font-size: 13px; line-height: 1.5;">${esc(item)}</li>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" border="0" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
          <tr>
            <td bgcolor="#003B3A" style="background-color:#003B3A;padding:22px 26px;border-bottom:4px solid #D97706;">
              <div style="font-size:11px;font-weight:700;color:#5EEAD4;letter-spacing:0.4px;text-transform:uppercase;">
                Hệ thống Giáo dục Sky-Line &bull; Khảo sát Mầm non
              </div>
              <h1 style="margin:6px 0 0 0;font-size:19px;font-weight:800;color:#FFFFFF;line-height:1.35;">
                Yêu cầu bổ sung phiếu đánh giá trước khi Duyệt
              </h1>
              <div style="margin-top:4px;font-size:12px;color:#CCFBF1;">
                Cơ sở ${esc(campusLabel)} &bull; Người yêu cầu: ${esc(requesterName)}${requesterRole ? ` (${esc(requesterRole)})` : ""}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px;">
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#1E293B;">
                Kính gửi Quý Thầy/Cô phụ trách khảo sát và Bộ phận Giáo vụ Cơ sở,
              </p>
              <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">
                Hồ sơ khảo sát đầu vào Mầm non của bé <strong>${esc(student.fullName)}</strong>${student.studentCode ? ` (Mã bé: <strong>${esc(student.studentCode)}</strong>)` : ""} hiện chưa hoàn thiện đầy đủ nội dung trên phiếu đánh giá để thực hiện xét duyệt. Kính đề nghị Thầy/Cô bổ sung hoàn thiện sớm nhất:
              </p>

              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:16px;">
                <tr>
                  <td style="padding:10px 14px;font-size:12px;color:#64748B;border-bottom:1px solid #E2E8F0;width:32%;">Họ và tên trẻ</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:700;color:#003B3A;border-bottom:1px solid #E2E8F0;">${esc(student.fullName)}${student.studentCode ? ` (${esc(student.studentCode)})` : ""}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;font-size:12px;color:#64748B;border-bottom:1px solid #E2E8F0;">Nhóm tuổi / Cơ sở</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#1E293B;border-bottom:1px solid #E2E8F0;">${esc(student.grade || "Mầm non")} &bull; ${esc(campusLabel)}</td>
                </tr>
                ${typeof totalRequired === "number" && totalRequired > 0 ? `
                <tr>
                  <td style="padding:10px 14px;font-size:12px;color:#64748B;">Tiến độ chấm tiêu chí</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:700;color:#D97706;">Đã chấm ${scoredCount ?? 0}/${totalRequired} tiêu chí phát triển (B5/B4B)</td>
                </tr>` : ""}
              </table>

              <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-left:4px solid #D97706;border-radius:10px;padding:14px 16px;margin-bottom:16px;">
                <div style="font-size:12px;font-weight:800;color:#92400E;margin-bottom:8px;">
                  Hạng mục cần bổ sung trước khi Duyệt:
                </div>
                <ul style="margin:0;padding-left:18px;">
                  ${missingListHtml || `<li style="color:#92400E;font-size:13px;">Hoàn thiện chấm tiêu chí và nhận xét trên phiếu đánh giá phát triển.</li>`}
                </ul>
                ${note ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #FDE68A;font-size:13px;color:#78350F;"><strong>Ghi chú cụ thể:</strong> ${esc(note)}</div>` : ""}
              </div>

              ${resetBghApplied ? `
              <div style="background-color:#F0FDFA;border:1px solid #99F6E4;border-radius:10px;padding:10px 14px;margin-bottom:16px;font-size:12.5px;color:#005854;">
                Trạng thái đề xuất trước đó đã được tạm hoàn trả về <strong>Chờ bổ sung phiếu</strong> để đảm bảo chỉ xét duyệt sau khi có đầy đủ dữ liệu phiếu đánh giá.
              </div>` : ""}

              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:18px auto 8px auto;">
                <tr>
                  <td align="center" bgcolor="#003B3A" style="background-color:#003B3A;border-radius:10px;">
                    <a href="${teacherPortalUrl}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                      Mở cổng Giáo viên để bổ sung phiếu &rarr;
                    </a>
                  </td>
                </tr>
              </table>
              <div style="text-align:center;margin-top:8px;">
                <a href="${adminPortalUrl}" target="_blank" style="font-size:12px;color:#00736E;text-decoration:underline;font-weight:600;">
                  Hoặc xem hồ sơ trên trang Xét duyệt Mầm non (SSM)
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td bgcolor="#003B3A" style="background-color:#003B3A;border-top:3px solid #00A19A;padding:16px 24px;text-align:center;font-size:11px;color:#CCFBF1;">
              <div style="font-weight:800;color:#FFFFFF;font-size:12px;">HỆ THỐNG GIÁO DỤC SKY-LINE &bull; BAN KT&amp;ĐBCL</div>
              <div style="margin-top:4px;color:#94A3B8;font-size:10px;">Email tự động từ Hệ thống Khảo sát Tuyển sinh Sky-Line (SSM).</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
