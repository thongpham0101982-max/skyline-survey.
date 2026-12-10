import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    preschoolInputAssessmentStudent: {
      findUnique: vi.fn(),
    },
    preschoolDevScore: {
      findMany: vi.fn(),
    },
    preschoolDevCriteria: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/mail", () => ({
  sendEmail: vi.fn(),
  SKYLINE_LOGO_URL: "https://ssm.skylineschool.edu.vn/logo.png",
}));

import { prisma } from "@/lib/db";
import {
  checkPreschoolDevFormCompleteness,
  renderPreschoolFormSupplementEmailHtml,
} from "../preschool-approval-service";

describe("Preschool Form Completeness & Supplement Request", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks approval when 0/20 developmental criteria are scored (excludes physical height/weight)", async () => {
    (prisma as any).preschoolInputAssessmentStudent.findUnique.mockResolvedValue({
      id: "st-1",
      grade: "3 đến 4 tuổi",
      fullName: "Võ Trọng Nhân",
    });
    (prisma as any).preschoolDevScore.findMany.mockResolvedValue([]);
    (prisma as any).preschoolDevCriteria.findMany.mockResolvedValue([
      { id: "c-h", code: "TC_01", name: "Chiều cao", area: { code: "THE_CHAT", name: "Thể chất" } },
      { id: "c-w", code: "TC_02", name: "Cân nặng", area: { code: "THE_CHAT", name: "Thể chất" } },
      { id: "c-1", code: "NN_01", name: "Phát âm rõ tiếng", area: { code: "NGON_NGU", name: "Ngôn ngữ" } },
      { id: "c-2", code: "NN_02", name: "Nói được câu đơn", area: { code: "NGON_NGU", name: "Ngôn ngữ" } },
    ]);

    const res = await checkPreschoolDevFormCompleteness("st-1");
    expect(res.ready).toBe(false);
    expect(res.totalRequired).toBe(2);
    expect(res.scoredCount).toBe(0);
    expect(res.missingCount).toBe(2);
    expect(res.reason).toContain("0/2");
  });

  it("passes completeness when all non-physical developmental criteria are scored", async () => {
    (prisma as any).preschoolInputAssessmentStudent.findUnique.mockResolvedValue({
      id: "st-1",
      grade: "3 đến 4 tuổi",
      fullName: "Võ Trọng Nhân",
    });
    (prisma as any).preschoolDevScore.findMany.mockResolvedValue([
      { criteriaId: "c-1", result: "DAT", criteria: { ageGroup: "3 đến 4 tuổi", area: { code: "NGON_NGU" } } },
    ]);
    (prisma as any).preschoolDevCriteria.findMany.mockResolvedValue([
      { id: "c-h", code: "TC_01", name: "Chiều cao", area: { code: "THE_CHAT", name: "Thể chất" } },
      { id: "c-1", code: "NN_01", name: "Phát âm rõ tiếng", area: { code: "NGON_NGU", name: "Ngôn ngữ" } },
      { id: "c-2", code: "NN_02", name: "Nói được câu đơn", area: { code: "NGON_NGU", name: "Ngôn ngữ" } },
    ]);

    const res = await checkPreschoolDevFormCompleteness("st-1", [{ criteriaId: "c-2", result: "DAT" }]);
    expect(res.ready).toBe(true);
    expect(res.totalRequired).toBe(2);
    expect(res.scoredCount).toBe(2);
    expect(res.missingCount).toBe(0);
    expect(res.reason).toBeNull();
  });

  it("renders supplement request email with missing items and teacher portal CTA", () => {
    const { subject, html } = renderPreschoolFormSupplementEmailHtml({
      student: {
        id: "st-1",
        fullName: "Võ Trọng Nhân",
        studentCode: "MN213",
        grade: "3 đến 4 tuổi",
        admissionCampus: "CS4",
      },
      requesterName: "Cao Thanh Trung",
      requesterRole: "GĐCS4",
      missingItems: ["Chưa chấm tiêu chí phát triển nào (0/20 tiêu chí B5/B4B)"],
      note: "Đề nghị bổ sung trong hôm nay",
      scoredCount: 0,
      totalRequired: 20,
      resetBghApplied: true,
    });

    expect(subject).toContain("Yêu cầu bổ sung phiếu đánh giá Mầm non trước khi duyệt");
    expect(subject).toContain("Võ Trọng Nhân");
    expect(html).toContain("0/20 tiêu chí");
    expect(html).toContain("Đề nghị bổ sung trong hôm nay");
    expect(html).toContain("/teacher/input-assessments");
    expect(html).toContain("Chờ bổ sung phiếu");
  });
});
