import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const { mockAuth, mockPrisma } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    student: { findFirst: vi.fn(), findMany: vi.fn() },
    user: { findFirst: vi.fn() },
    studentPhoto: { findUnique: vi.fn() },
    userCampusAssignment: { findMany: vi.fn() },
    academicYear: { findMany: vi.fn(), findFirst: vi.fn() },
    campus: { findMany: vi.fn() },
    assessmentConfig: { findFirst: vi.fn() },
    $queryRawUnsafe: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/services/monthly-gdcs-report", () => ({
  CAMPUS_CODES: ["CS1", "CS2", "CS3", "CS4", "CS5"],
  CAMPUS_FULL_NAMES: { CS1: "CS1", CS2: "CS2", CS3: "CS3", CS4: "CS4", CS5: "CS5" },
  extractCampusCode: (v: string | null | undefined) => (v && ["CS1", "CS2", "CS3", "CS4", "CS5"].includes(v.toUpperCase()) ? v.toUpperCase() : null),
  buildMonthlyGdcsReport: vi.fn().mockResolvedValue({
    month: "12/2026",
    summary: { total: 0, passed: 0, failed: 0, passedEnrolled: 0, passedNotEnrolled: 0 },
  }),
  generateMonthlyGdcsExcelBuffer: vi.fn().mockReturnValue(Buffer.from("xlsx")),
  getMonthlyGdcsEmailRouting: vi.fn().mockResolvedValue({ campuses: {}, ktdbclEmails: [] }),
  getMonthlyGdcsScheduleConfig: vi.fn().mockResolvedValue({ enabled: false }),
  getMonthlyGdcsSendHistory: vi.fn().mockResolvedValue([]),
  saveMonthlyGdcsScheduleConfig: vi.fn().mockResolvedValue({ enabled: true }),
  dispatchMonthlyGdcsReports: vi.fn().mockResolvedValue({ sentCount: 0, skippedCount: 0, failedCount: 0 }),
  buildMonthlyGdcsEmailHtml: vi.fn().mockReturnValue("<p>ok</p>"),
  getPreviousMonthYear: vi.fn().mockReturnValue("11/2026"),
}));

import { GET as studentPortalInfoGet } from "@/app/api/hocsinh/portal/student-info/route";
import {
  GET as monthlyGdcsGet,
  POST as monthlyGdcsPost,
} from "@/app/api/admin/input-assessments/monthly-gdcs-report/route";
import { GET as monthlyGdcsExportGet } from "@/app/api/admin/input-assessments/monthly-gdcs-report/export/route";
import { GET as cronGdcsGet } from "@/app/api/cron/send-monthly-gdcs-report/route";
import { GET as cronTtcmGet } from "@/app/api/cron/send-monthly-ttcm-report/route";
import { GET as cronWeeklyGet } from "@/app/api/cron/ktdbcl-weekly-report/route";
import { GET as cronObsGet } from "@/app/api/cron/remind-observation-slots/route";
import { GET as cronWorkhubGet } from "@/app/api/cron/workhub-reminders/route";
import { POST as psychReferralPost } from "@/app/api/admin/orientation/psychology-referral/route";
import { POST as ktdbclUploadPost } from "@/app/api/ktdbcl/connect/upload/route";
import { POST as transcriptUploadPost } from "@/app/api/student-transcripts/upload/route";
import { GET as studentProfilesGet } from "@/app/api/admin/student-profiles/route";
import { POST as hocsinhLoginPost } from "@/app/api/hocsinh/login/route";
import { signStudentToken, verifyStudentToken } from "@/lib/student-session";

describe("SSM Security & RBAC Audit Regression Suite (P0/P1 Fixes)", () => {
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.assessmentConfig.findFirst.mockResolvedValue({ name: "true" });
  });

  afterEach(() => {
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;
  });

  it("P0-01: Student Portal Info rejects mismatched dateOfBirth (prevents unauthenticated PII enumeration)", async () => {
    mockPrisma.student.findMany.mockResolvedValue([
      {
        id: "stu-1",
        studentCode: "SKL2026001",
        studentName: "Nguyễn Văn A",
        dateOfBirth: new Date("2012-05-15T00:00:00Z"),
        class: { className: "8A1" },
        campus: { campusName: "CS1" },
      },
    ]);

    const req = new Request(
      "http://localhost:3000/api/hocsinh/portal/student-info?studentCode=SKL2026001&dateOfBirth=2000-01-01"
    );

    const res = await studentPortalInfoGet(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Ngày sinh không chính xác");
  });

  it("P0-02: Monthly GDCS Report & Export reject PARENT/TEACHER and fail-closed for unassigned GDCS", async () => {
    // PARENT denied on GET, POST, Export
    mockAuth.mockResolvedValue({ user: { id: "u-parent", role: "PARENT" } });
    const getRes = await monthlyGdcsGet(new Request("http://localhost/api/admin/input-assessments/monthly-gdcs-report"));
    expect(getRes.status).toBe(403);

    const postRes = await monthlyGdcsPost(
      new Request("http://localhost/api/admin/input-assessments/monthly-gdcs-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_schedule", enabled: true }),
      })
    );
    expect(postRes.status).toBe(403);

    const expRes = await monthlyGdcsExportGet(
      new Request("http://localhost/api/admin/input-assessments/monthly-gdcs-report/export?campus=ALL")
    );
    expect(expRes.status).toBe(403);

    // GDCS with 0 campus assignments fails closed (403)
    mockAuth.mockResolvedValue({ user: { id: "u-gdcs-empty", role: "GDCS" } });
    mockPrisma.userCampusAssignment.findMany.mockResolvedValue([]);
    const gdcsEmptyRes = await monthlyGdcsGet(
      new Request("http://localhost/api/admin/input-assessments/monthly-gdcs-report")
    );
    expect(gdcsEmptyRes.status).toBe(403);

    // GDCS with CS1 cannot modify schedule (403)
    mockAuth.mockResolvedValue({ user: { id: "u-gdcs-cs1", role: "GDCS" } });
    mockPrisma.userCampusAssignment.findMany.mockResolvedValue([
      { campus: { campusCode: "CS1", campusName: "CS1" } },
    ]);
    const gdcsSaveRes = await monthlyGdcsPost(
      new Request("http://localhost/api/admin/input-assessments/monthly-gdcs-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_schedule", enabled: true }),
      })
    );
    expect(gdcsSaveRes.status).toBe(403);
  });

  it("P0-03: All 5 Cron routes fail-closed (401) when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;

    const req = new Request("http://localhost/api/cron/test?force=true");
    const responses = await Promise.all([
      cronGdcsGet(req),
      cronTtcmGet(req),
      cronWeeklyGet(req),
      cronObsGet(req),
      cronWorkhubGet(req),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it("P0-04: Psychology Referral POST rejects PARENT with 403", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u-parent", role: "PARENT" } });
    const req = new Request("http://localhost/api/admin/orientation/psychology-referral", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "assignPsychTeacher", studentId: "stu-1", teacherId: "gv-1" }),
    });
    const res = await psychReferralPost(req);
    expect(res.status).toBe(403);
  });

  it("P0-05: Upload endpoints reject PARENT (403) and reject HTML/SVG XSS payloads (400)", async () => {
    // PARENT blocked
    mockAuth.mockResolvedValue({ user: { id: "u-parent", role: "PARENT" } });
    const fdParent = new FormData();
    fdParent.append("file", new File(["hello"], "test.pdf", { type: "application/pdf" }));
    const resParent1 = await ktdbclUploadPost(
      new Request("http://localhost/api/ktdbcl/connect/upload", { method: "POST", body: fdParent })
    );
    expect(resParent1.status).toBe(403);

    const fdParent2 = new FormData();
    fdParent2.append("file", new File(["hello"], "test.pdf", { type: "application/pdf" }));
    const resParent2 = await transcriptUploadPost(
      new NextRequest("http://localhost/api/student-transcripts/upload", { method: "POST", body: fdParent2 })
    );
    expect(resParent2.status).toBe(403);

    // Staff uploading .html / .svg blocked with 400
    mockAuth.mockResolvedValue({ user: { id: "u-staff", role: "ADMIN" } });
    const fdHtml = new FormData();
    fdHtml.append("file", new File(["<script>alert(1)</script>"], "evil.html", { type: "text/html" }));
    const resHtml = await ktdbclUploadPost(
      new Request("http://localhost/api/ktdbcl/connect/upload", { method: "POST", body: fdHtml })
    );
    expect(resHtml.status).toBe(400);

    const fdSvg = new FormData();
    fdSvg.append("file", new File(["<svg onload=alert(1)/>"], "evil.svg", { type: "image/svg+xml" }));
    const resSvg = await transcriptUploadPost(
      new NextRequest("http://localhost/api/student-transcripts/upload", { method: "POST", body: fdSvg })
    );
    expect(resSvg.status).toBe(400);
  });

  it("P1-02: Admin Student Profiles enforces campus scope for GDCS", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u-gdcs", role: "GDCS" } });
    mockPrisma.userCampusAssignment.findMany.mockResolvedValue([{ campusId: "campus-cs1" }]);

    const req = new NextRequest(
      "http://localhost/api/admin/student-profiles?campusId=campus-cs2"
    );
    const res = await studentProfilesGet(req);
    expect(res.status).toBe(403);
  });

  it("P1-07: Student session token verification uses constant-time HMAC and rejects tampering", () => {
    const token = signStudentToken({
      studentId: "stu-1",
      studentCode: "SKL001",
      studentName: "Test",
      classId: "cls-1",
      className: "1A",
      campusId: "cp-1",
      campusName: "CS1",
      academicYearId: "ay-1",
      exp: Date.now() + 60_000,
    });
    expect(verifyStudentToken(token)?.studentId).toBe("stu-1");
    expect(verifyStudentToken(token.slice(0, -2) + "XX")).toBeNull();
    expect(verifyStudentToken("invalid")).toBeNull();
  });

  it("SEC-06: Student login rejects empty password and universal backdoors (123456, skyline@123, studentCode)", async () => {
    mockPrisma.student.findFirst.mockResolvedValue({
      id: "stu-1",
      studentCode: "SKL2026001",
      studentName: "Nguyễn Văn A",
      classId: "cls-1",
      campusId: "cp-1",
      academicYearId: "ay-1",
      status: "ACTIVE",
      dateOfBirth: new Date("2012-05-15T00:00:00Z"),
      class: { className: "8A1", grade: "8" },
      campus: { campusName: "CS1" },
    });
    mockPrisma.user.findFirst.mockResolvedValue(null);

    // Empty password rejected (400)
    const emptyRes = await hocsinhLoginPost(
      new NextRequest("http://localhost/api/hocsinh/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body: JSON.stringify({ studentCode: "SKL2026001", password: "" }),
      })
    );
    expect(emptyRes.status).toBe(400);

    // Universal backdoors rejected (401)
    for (const badPwd of ["123456", "skyline@123", "SKL2026001"]) {
      const res = await hocsinhLoginPost(
        new NextRequest("http://localhost/api/hocsinh/login", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
          body: JSON.stringify({ studentCode: "SKL2026001", password: badPwd }),
        })
      );
      expect(res.status).toBe(401);
    }

    // Valid personal DOB (DDMMYYYY) succeeds when no custom User passwordHash exists, and does not leak raw token in JSON
    const okRes = await hocsinhLoginPost(
      new NextRequest("http://localhost/api/hocsinh/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.3" },
        body: JSON.stringify({ studentCode: "SKL2026001", password: "15052012" }),
      })
    );
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.ok).toBe(true);
    expect(body.token).toBeUndefined();
  });
});
