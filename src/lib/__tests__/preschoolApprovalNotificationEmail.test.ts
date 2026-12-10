import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import {
  formatPreschoolApprovalTimestamp,
  renderPreschoolBghReviewNotificationEmailHtml,
  renderPreschoolGdcsResultNotificationEmailHtml,
  resolvePublicEmailBaseUrl,
} from "@/lib/preschool-approval-service";
import { verifyEntranceLetterDownloadToken } from "@/lib/entrance-letter-download";
import { formatEmailSubject } from "@/lib/mail";

describe("Preschool approval result notification emails (Academic Ledger standard)", () => {
  const sampleStudent = {
    id: "stu-mn-132",
    fullName: "Trần Phương Diệu",
    studentCode: "MN132",
    grade: "18 đến 24 tháng",
    surveySystem: "Hệ S",
    admissionCampus: "CS1",
  };

  it("formats approval timestamp in Asia/Ho_Chi_Minh as HH:mm · dd/MM/yyyy", () => {
    // 2026-12-03T02:16:00.000Z === 09:16 03/12/2026 UTC+7
    expect(formatPreschoolApprovalTimestamp("2026-12-03T02:16:00.000Z")).toBe("09:16 · 03/12/2026");
  });

  it("renders GĐCS B10 result email with standard Sky-Line layout, no double prefix, and Thời gian xét duyệt", () => {
    const { subject, html } = renderPreschoolGdcsResultNotificationEmailHtml({
      student: sampleStudent,
      outcome: "DAT",
      admissionResult: "Đạt - Miễn Học Thử",
      approverName: "Trần Thế Long (longtt@skylineschool.edu.vn)",
      approvedAt: "2026-12-03T02:16:00.000Z",
      campusStr: "CS1",
      campusCode: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    // No duplicate [Sky-line SMS] prefix after formatEmailSubject
    expect(formatEmailSubject(subject)).toBe(
      "[Sky-line SMS - Mầm non] Kết quả phê duyệt GĐCS (Đạt - Miễn Học Thử) — Bé Trần Phương Diệu (MN132)"
    );

    // Brand header with logo & footer
    expect(html).toContain("https://ssm.skylineschool.edu.vn/logo.png");
    expect(html).toContain("Thông tin hồ sơ &amp; kết quả xét duyệt");
    expect(html).toContain("HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)");
    expect(html).toContain("ktdbcl@skylineschool.edu.vn");

    // Required new field: Thời gian xét duyệt
    expect(html).toContain("Thời gian xét duyệt");
    expect(html).toContain("09:16 · 03/12/2026");
    expect(html).toContain("Trần Phương Diệu (MN132)");
    expect(html).toContain("Đạt - Miễn Học Thử");
    expect(html).toContain("BM.KTĐBCL.17");

    // Direct 1-click PDF download button for Thư chúc mừng per student (no login required)
    expect(html).toContain("Tải Thư chúc mừng (BM.KTĐBCL.17 — PDF A4)");
    expect(html).toContain("/api/public/entrance-letter-download?studentId=stu-mn-132");
    const tokenMatch = html.match(/token=([a-f0-9]{32})/);
    expect(tokenMatch?.[1]).toBeTruthy();
    expect(
      verifyEntranceLetterDownloadToken("stu-mn-132", "thu_chuc_mung", "preschool", tokenMatch![1])
    ).toBe(true);
  });

  it("does NOT render Thư chúc mừng direct download link when outcome is CHUA_DAT", () => {
    const { html } = renderPreschoolGdcsResultNotificationEmailHtml({
      student: sampleStudent,
      outcome: "CHUA_DAT",
      admissionResult: "Chưa đạt",
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-03T02:16:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    expect(html).toContain("BM.KTĐBCL.04");
    expect(html).not.toContain("/api/public/entrance-letter-download");
    expect(html).not.toContain("Tải Thư chúc mừng");
  });

  it("renders BGH/NT MN B6/B9A review email with standard Sky-Line layout and Thời gian xét duyệt", () => {
    const { subject, html } = renderPreschoolBghReviewNotificationEmailHtml({
      student: sampleStudent,
      decision: "DE_XUAT_DAT",
      approverName: "Đặng Hoàng Bảo Yến",
      approvedAt: "2026-12-03T02:16:00.000Z",
      comment: "Trẻ hòa nhập tốt, đề xuất Đạt.",
      campusStr: "CS1",
      campusCode: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    expect(formatEmailSubject(subject)).toContain("[Sky-line SMS - Mầm non]");
    expect(formatEmailSubject(subject)).not.toContain("[Sky-line SMS] [Sky-Line");
    expect(html).toContain("https://ssm.skylineschool.edu.vn/logo.png");
    expect(html).toContain("Thời gian xét duyệt");
    expect(html).toContain("09:16 · 03/12/2026");
    expect(html).toContain("HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)");
  });

  it("never outputs 0.0.0.0 or localhost links in emails when req.nextUrl.origin is internal", () => {
    expect(resolvePublicEmailBaseUrl("https://0.0.0.0:3000")).toBe("https://ssm.skylineschool.edu.vn");
    expect(resolvePublicEmailBaseUrl("http://localhost:3000")).toBe("https://ssm.skylineschool.edu.vn");
    expect(resolvePublicEmailBaseUrl("https://ssm.skylineschool.edu.vn/")).toBe("https://ssm.skylineschool.edu.vn");

    const { html } = renderPreschoolGdcsResultNotificationEmailHtml({
      student: sampleStudent,
      outcome: "DAT",
      admissionResult: "Đạt - Miễn Học Thử",
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-03T02:16:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://0.0.0.0:3000",
    });

    expect(html).not.toContain("0.0.0.0");
    expect(html).toContain("https://ssm.skylineschool.edu.vn/admin/xet-duyet-ket-qua?tab=preschool");
    expect(html).toContain("https://ssm.skylineschool.edu.vn/logo.png");
  });
});
