import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import {
  isK12PassAdmissionResult,
  renderK12BatchGdcsResultNotificationEmailHtml,
  renderK12GdcsResultNotificationEmailHtml,
} from "@/lib/k12-approval-service";
import { verifyEntranceLetterDownloadToken } from "@/lib/entrance-letter-download";
import { formatEmailSubject } from "@/lib/mail";

describe("K-12 (Phổ thông) GĐCS approval result notification emails", () => {
  const sampleStudent = {
    id: "stu-k12-009",
    fullName: "Nguyễn Minh Khang",
    studentCode: "HS2026009",
    grade: "6",
    surveyFormType: "Hệ S",
    admissionCampus: "CS1",
  };

  it("classifies K-12 pass vs fail admission results accurately", () => {
    expect(isK12PassAdmissionResult("Đạt")).toBe(true);
    expect(isK12PassAdmissionResult("Đạt chuẩn")).toBe(true);
    expect(isK12PassAdmissionResult("Đạt cam kết")).toBe(true);
    expect(isK12PassAdmissionResult("Học thử")).toBe(true);
    expect(isK12PassAdmissionResult("Không đạt")).toBe(false);
    expect(isK12PassAdmissionResult("Không đạt - Kiểm tra lại")).toBe(false);
    expect(isK12PassAdmissionResult("Chờ duyệt")).toBe(false);
  });

  it("renders direct 1-click Thư chúc mừng PDF link for Đạt K-12 student without Bản cam kết", () => {
    const { subject, html } = renderK12GdcsResultNotificationEmailHtml({
      student: sampleStudent,
      admissionResult: "Đạt",
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-10T01:30:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    expect(formatEmailSubject(subject)).toBe(
      "[Sky-line SMS - Phổ thông] Kết quả phê duyệt GĐCS (Đạt chuẩn) — HS Nguyễn Minh Khang (HS2026009)"
    );
    expect(html).toContain("Tải Thư chúc mừng (PDF A4)");
    expect(html).not.toContain("Tải Bản cam kết học tập");
    expect(html).toContain("/api/public/entrance-letter-download?studentId=stu-k12-009");
    expect(html).toContain("level=high");

    const tokenMatch = html.match(/docType=thu_chuc_mung&amp;level=high&amp;token=([a-f0-9]{32})/);
    expect(tokenMatch?.[1]).toBeTruthy();
    expect(
      verifyEntranceLetterDownloadToken("stu-k12-009", "thu_chuc_mung", "high", tokenMatch![1])
    ).toBe(true);
  });

  it("renders BOTH Thư chúc mừng and Bản cam kết PDF links for Đạt cam kết K-12 student", () => {
    const { html } = renderK12GdcsResultNotificationEmailHtml({
      student: sampleStudent,
      admissionResult: "Đạt cam kết",
      committedSubjects: ["Toán", "Tiếng Anh"],
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-10T01:30:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://0.0.0.0:3000",
    });

    expect(html).not.toContain("0.0.0.0");
    expect(html).toContain("Toán, Tiếng Anh");
    expect(html).toContain("Tải Thư chúc mừng (PDF A4)");
    expect(html).toContain("Tải Bản cam kết học tập (PDF A4)");

    const congratsToken = html.match(/docType=thu_chuc_mung&amp;level=high&amp;token=([a-f0-9]{32})/)?.[1];
    const commitToken = html.match(/docType=cam_ket_hoc_tap&amp;level=high&amp;token=([a-f0-9]{32})/)?.[1];
    expect(verifyEntranceLetterDownloadToken("stu-k12-009", "thu_chuc_mung", "high", congratsToken || "")).toBe(true);
    expect(verifyEntranceLetterDownloadToken("stu-k12-009", "cam_ket_hoc_tap", "high", commitToken || "")).toBe(true);
  });

  it("omits Thư chúc mừng & Bản cam kết links when K-12 student is Không đạt", () => {
    const { html } = renderK12GdcsResultNotificationEmailHtml({
      student: sampleStudent,
      admissionResult: "Không đạt",
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-10T01:30:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    expect(html).not.toContain("/api/public/entrance-letter-download");
    expect(html).not.toContain("Tải Thư chúc mừng");
    expect(html).not.toContain("Tải Bản cam kết");
  });

  it("renders per-student direct Thư chúc mừng download links in K-12 batch approval email", () => {
    const { subject, html } = renderK12BatchGdcsResultNotificationEmailHtml({
      students: [
        sampleStudent,
        {
          id: "stu-k12-010",
          fullName: "Lê Thảo Nguyên",
          studentCode: "HS2026010",
          grade: "10",
          surveyFormType: "Hệ I",
          admissionCampus: "CS1",
        },
      ],
      approverName: "Trần Thế Long",
      approvedAt: "2026-12-10T01:30:00.000Z",
      campusStr: "CS1",
      baseUrl: "https://ssm.skylineschool.edu.vn",
    });

    expect(subject).toContain("2 HS Đạt chuẩn");
    expect(html).toContain("studentId=stu-k12-009");
    expect(html).toContain("studentId=stu-k12-010");
    expect(html).toContain("Nguyễn Minh Khang");
    expect(html).toContain("Lê Thảo Nguyên");
  });
});
