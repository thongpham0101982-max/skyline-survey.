import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    student: { findMany: vi.fn() },
    user: { findFirst: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/academicYear", () => ({
  getDefaultAcademicYear: vi.fn().mockResolvedValue({ id: "ay-2026" }),
}));
vi.mock("@/lib/student-session", () => ({
  signStudentToken: vi.fn().mockReturnValue("mock-token"),
}));
vi.mock("@/lib/security-guard", () => ({
  checkRateLimit: vi.fn().mockReturnValue({ allowed: true }),
  getClientIpFromRequest: vi.fn().mockReturnValue("127.0.0.1"),
}));

import { POST } from "@/app/api/hocsinh/login/route";
import {
  buildStudentCodeCandidates,
  selectBestStudentRecord,
  matchesDateOfBirthPassword,
} from "@/lib/student-login-helpers";

function makeReq(body: Record<string, unknown>) {
  return new Request("http://localhost/api/hocsinh/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as any;
}

describe("Student login helpers", () => {
  it("pads missing leading zero for 8-9 digit numeric student codes", () => {
    const cands = buildStudentCodeCandidates("601012440");
    expect(cands).toContain("601012440");
    expect(cands).toContain("0601012440");
  });

  it("prioritizes ACTIVE record in default academic year over old TRANSFERRED_OUT record", () => {
    const best = selectBestStudentRecord(
      [
        { id: "old", status: "TRANSFERRED_OUT", academicYearId: "ay-2025", academicYear: { startDate: "2025-09-01", status: "ARCHIVED" } },
        { id: "new", status: "ACTIVE", academicYearId: "ay-2026", academicYear: { startDate: "2026-09-01", status: "ACTIVE" } },
      ],
      "ay-2026"
    );
    expect(best?.id).toBe("new");
  });

  it("matches dateOfBirth in VN timezone without off-by-one bug", () => {
    // 2015-05-10 00:00:00+07:00 stored as 2015-05-09T17:00:00.000Z
    expect(matchesDateOfBirthPassword("10052015", "2015-05-09T17:00:00.000Z")).toBe(true);
    expect(matchesDateOfBirthPassword("10/05/2015", "2015-05-09T17:00:00.000Z")).toBe(true);
    expect(matchesDateOfBirthPassword("01012000", "2015-05-09T17:00:00.000Z")).toBe(false);
  });
});

describe("POST /api/hocsinh/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows login with studentCode as default password when no custom User password exists", async () => {
    mockPrisma.student.findMany.mockResolvedValue([
      {
        id: "st-1",
        studentCode: "0601012440",
        vnEduCode: null,
        studentName: "Lê Văn Anh Khoa",
        classId: "cls-1",
        campusId: "cp-1",
        academicYearId: "ay-2026",
        status: "ACTIVE",
        dateOfBirth: new Date("2015-05-10T00:00:00.000Z"),
        academicYear: { id: "ay-2026", startDate: new Date("2026-09-01"), status: "ACTIVE" },
        class: { className: "5.1_CS1", grade: "5" },
        campus: { campusName: "CS1" },
      },
    ]);
    mockPrisma.user.findFirst.mockResolvedValue(null);

    const res = await POST(makeReq({ studentCode: "601012440", password: "0601012440" }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.student.studentCode).toBe("0601012440");
  });

  it("enforces custom User passwordHash when student has changed password", async () => {
    const hash = await bcrypt.hash("MySecret@2026", 4);
    mockPrisma.student.findMany.mockResolvedValue([
      {
        id: "st-1",
        studentCode: "0601012440",
        vnEduCode: null,
        studentName: "Lê Văn Anh Khoa",
        classId: "cls-1",
        campusId: "cp-1",
        academicYearId: "ay-2026",
        status: "ACTIVE",
        dateOfBirth: new Date("2015-05-10T00:00:00.000Z"),
        academicYear: { id: "ay-2026", startDate: new Date("2026-09-01"), status: "ACTIVE" },
        class: { className: "5.1_CS1", grade: "5" },
        campus: { campusName: "CS1" },
      },
    ]);
    mockPrisma.user.findFirst.mockResolvedValue({
      id: "u-1",
      email: "0601012440",
      status: "ACTIVE",
      passwordHash: hash,
    });

    const failRes = await POST(makeReq({ studentCode: "0601012440", password: "0601012440" }));
    expect(failRes.status).toBe(401);

    const okRes = await POST(makeReq({ studentCode: "0601012440", password: "MySecret@2026" }));
    expect(okRes.status).toBe(200);
  });
});
