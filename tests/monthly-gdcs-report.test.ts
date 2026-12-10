import { describe, it, expect, vi } from "vitest";
import * as XLSX from "xlsx";

vi.mock("@/lib/db", () => ({
  prisma: {},
}));

vi.mock("@/lib/mail", () => ({
  sendEmail: vi.fn(),
  formatVietnamEmailDateTime: () => "08:30 · 03/12/2026",
  SKYLINE_LOGO_URL: "https://ssm.skylineschool.edu.vn/logo.png",
}));

import {
  aggregateMonthlyReport,
  buildMonthlyGdcsEmailHtml,
  classifyEnrollment,
  classifySurveyOutcome,
  extractCampusCode,
  generateMonthlyGdcsExcelBuffer,
  getPreviousMonthYear,
  resolveEducationLevel,
  resolveMonthYearKey,
  type MonthlyGdcsReportPayload,
  type MonthlyReportStudentRow,
} from "@/lib/services/monthly-gdcs-report";

describe("Monthly GDCS Admission Report — Pure Business Logic", () => {
  it("extractCampusCode recognizes all 5 Sky-Line campuses", () => {
    expect(extractCampusCode("CS1 - Sky-Line Riverside")).toBe("CS1");
    expect(extractCampusCode("Sky-Line Central")).toBe("CS2");
    expect(extractCampusCode("Cơ sở 3 Global")).toBe("CS3");
    expect(extractCampusCode("Hill")).toBe("CS4");
    expect(extractCampusCode("CS5 Beach")).toBe("CS5");
    expect(extractCampusCode("")).toBe("");
  });

  it("resolveEducationLevel maps Preschool and K-12 grades accurately", () => {
    expect(resolveEducationLevel("PRESCHOOL", "Lá")).toBe("MN");
    expect(resolveEducationLevel("K12", "Khối 1")).toBe("TH");
    expect(resolveEducationLevel("K12", "Khối 5")).toBe("TH");
    expect(resolveEducationLevel("K12", "Khối 6")).toBe("THCS");
    expect(resolveEducationLevel("K12", "Lớp 9")).toBe("THCS");
    expect(resolveEducationLevel("K12", "Khối 10")).toBe("THPT");
    expect(resolveEducationLevel("K12", "12")).toBe("THPT");
  });

  it("resolveMonthYearKey prioritizes batch dates then createdAt and handles previous month", () => {
    expect(resolveMonthYearKey("2026-12-15T00:00:00Z", "2026-11-28T00:00:00Z", "2026-11-01T00:00:00Z")).toBe(
      "12/2026"
    );
    expect(resolveMonthYearKey(null, "2026-09-05T00:00:00Z", "2026-08-01T00:00:00Z")).toBe("09/2026");
    expect(resolveMonthYearKey(null, null, "2026-01-10T00:00:00Z")).toBe("01/2026");
    expect(getPreviousMonthYear("01/2026")).toBe("12/2025");
    expect(getPreviousMonthYear("12/2026")).toBe("11/2026");
  });

  it("classifySurveyOutcome classifies K-12 and Preschool outcomes properly", () => {
    expect(classifySurveyOutcome({ source: "K12", admissionResult: "Đạt" }).category).toBe("PASSED");
    expect(classifySurveyOutcome({ source: "K12", admissionResult: "Đạt cam kết" })).toMatchObject({
      category: "PASSED",
      detailLabel: "Đạt cam kết",
      isCommittedOrProbation: true,
    });
    expect(classifySurveyOutcome({ source: "K12", admissionResult: "Không đạt - Kiểm tra lại" })).toMatchObject({
      category: "FAILED",
      detailLabel: "Chưa đạt (KTL)",
    });
    expect(classifySurveyOutcome({ source: "K12", isAbsent: true }).category).toBe("ABSENT");
    expect(classifySurveyOutcome({ source: "K12", admissionResult: "" }).category).toBe("PENDING");

    expect(
      classifySurveyOutcome({ source: "PRESCHOOL", finalApprovedOutcome: "DAT", admissionResult: "Miễn học thử" })
        .category
    ).toBe("PASSED");
    expect(classifySurveyOutcome({ source: "PRESCHOOL", finalApprovedOutcome: "CHUA_DAT" }).category).toBe("FAILED");
  });

  it("classifyEnrollment enforces completed/class rule and treats PENDING without class as not enrolled", () => {
    expect(
      classifyEnrollment({ enrollmentStatus: "COMPLETED", enrollmentClassName: "2/1" })
    ).toMatchObject({ isEnrolled: true, statusCode: "ENROLLED", className: "2/1" });

    // Fallback class from Student table counts as enrolled
    expect(
      classifyEnrollment({ enrollmentStatus: null, fallbackClassName: "6/2" })
    ).toMatchObject({ isEnrolled: true, statusCode: "ENROLLED", className: "6/2" });

    // PENDING without class counts as NOT enrolled (Đạt chưa nhập học) with sub-label
    expect(
      classifyEnrollment({ enrollmentStatus: "PENDING", enrollmentClassId: null })
    ).toMatchObject({ isEnrolled: false, statusCode: "PENDING", statusLabel: "Đang làm thủ tục", className: "—" });

    expect(classifyEnrollment({})).toMatchObject({
      isEnrolled: false,
      statusCode: "NOT_ENROLLED",
      className: "—",
    });
  });

  it("aggregateMonthlyReport computes exact KPIs, breakdowns, Excel workbook, and Email HTML", () => {
    const sampleRows: MonthlyReportStudentRow[] = [
      {
        id: "1",
        source: "K12",
        studentCode: "HS001",
        fullName: "Nguyễn Minh An",
        dateOfBirth: "10/05/2018",
        gender: "Nam",
        campusCode: "CS1",
        campusLabel: "CS1 · Sky-Line Riverside",
        levelCode: "TH",
        levelLabel: "Tiểu học",
        grade: "Khối 2",
        surveySystem: "HNS",
        monthKey: "12/2026",
        periodName: "KSL 2026-2027",
        batchName: "Đợt 12/2026",
        outcomeCategory: "PASSED",
        outcomeDetail: "Đạt chuẩn",
        rawAdmissionResult: "Đạt",
        isEnrolled: true,
        enrollmentStatusCode: "ENROLLED",
        enrollmentStatusLabel: "Đã nhập học",
        enrollmentClassName: "2/1",
        enrollmentDate: null,
      },
      {
        id: "2",
        source: "K12",
        studentCode: "HS002",
        fullName: "Trần Gia Hân",
        dateOfBirth: "12/08/2014",
        gender: "Nữ",
        campusCode: "CS1",
        campusLabel: "CS1 · Sky-Line Riverside",
        levelCode: "THCS",
        levelLabel: "THCS",
        grade: "Khối 6",
        surveySystem: "Hệ I",
        monthKey: "12/2026",
        periodName: "KSL 2026-2027",
        batchName: "Đợt 12/2026",
        outcomeCategory: "PASSED",
        outcomeDetail: "Đạt cam kết",
        rawAdmissionResult: "Đạt cam kết",
        isEnrolled: false,
        enrollmentStatusCode: "PENDING",
        enrollmentStatusLabel: "Đang làm thủ tục",
        enrollmentClassName: "—",
        enrollmentDate: null,
      },
      {
        id: "3",
        source: "PRESCHOOL",
        studentCode: "MN003",
        fullName: "Lê Bảo Ngọc",
        dateOfBirth: "01/03/2022",
        gender: "Nữ",
        campusCode: "CS2",
        campusLabel: "CS2 · Sky-Line Central",
        levelCode: "MN",
        levelLabel: "Mầm non",
        grade: "Mầm",
        surveySystem: "HNS",
        monthKey: "12/2026",
        periodName: "MN 2026-2027",
        batchName: "Đợt 12/2026",
        outcomeCategory: "FAILED",
        outcomeDetail: "Chưa đạt",
        rawAdmissionResult: "Không đạt",
        isEnrolled: false,
        enrollmentStatusCode: "NOT_ENROLLED",
        enrollmentStatusLabel: "Chưa nhập học",
        enrollmentClassName: "—",
        enrollmentDate: null,
      },
      {
        id: "4",
        source: "K12",
        studentCode: "HS004",
        fullName: "Phạm Đức Anh",
        dateOfBirth: "22/09/2011",
        gender: "Nam",
        campusCode: "CS4",
        campusLabel: "CS4 · Sky-Line Hill",
        levelCode: "THPT",
        levelLabel: "THPT",
        grade: "Khối 10",
        surveySystem: "Hệ S",
        monthKey: "12/2026",
        periodName: "KSL 2026-2027",
        batchName: "Đợt 12/2026",
        outcomeCategory: "PENDING",
        outcomeDetail: "Chờ duyệt",
        rawAdmissionResult: "",
        isEnrolled: false,
        enrollmentStatusCode: "NOT_ENROLLED",
        enrollmentStatusLabel: "Chưa nhập học",
        enrollmentClassName: "—",
        enrollmentDate: null,
      },
    ];

    const agg = aggregateMonthlyReport(sampleRows);
    expect(agg.summary).toMatchObject({
      total: 4,
      evaluated: 3,
      passed: 2,
      passedStandard: 1,
      passedCommitted: 1,
      failed: 1,
      pending: 1,
      absent: 0,
      passedEnrolled: 1,
      passedNotEnrolled: 1,
      passedPendingEnrollment: 1,
      passRate: 66.7,
      enrollmentRate: 50,
    });

    const cs1 = agg.byCampus.find((c) => c.key === "CS1");
    expect(cs1).toMatchObject({ total: 2, passed: 2, passedEnrolled: 1, passedNotEnrolled: 1 });

    const payload: MonthlyGdcsReportPayload = {
      month: "12/2026",
      academicYearId: "ay-2026",
      academicYearName: "2026-2027",
      campusFilter: "ALL",
      levelFilter: "ALL",
      systemFilter: "ALL",
      availableMonths: ["12/2026"],
      availableSystems: ["HNS", "Hệ I", "Hệ S"],
      rows: sampleRows,
      generatedAt: "2026-12-03T01:30:00.000Z",
      ...agg,
    };

    // Verify Excel workbook generation
    const xlsxBuf = generateMonthlyGdcsExcelBuffer(payload);
    expect(Buffer.isBuffer(xlsxBuf)).toBe(true);
    const wb = XLSX.read(xlsxBuf, { type: "buffer" });
    expect(wb.SheetNames).toContain("Tong_hop_12_2026");
    expect(wb.SheetNames).toContain("Chi_tiet_Hoc_sinh");
    const detailSheet = XLSX.utils.sheet_to_json(wb.Sheets["Chi_tiet_Hoc_sinh"]);
    expect(detailSheet.length).toBe(4);

    // Verify Email HTML generation
    const html = buildMonthlyGdcsEmailHtml(payload, {
      recipientTitle: "Giám đốc Ban KT&ĐBCL",
      campusScopeLabel: "Toàn hệ thống Sky-Line (CS1 – CS5)",
      portalUrl: "https://ssm.skylineschool.edu.vn/admin/input-assessments/reports?tab=monthly_gdcs",
      includeCampusTable: true,
    });
    expect(html).toContain("Báo cáo Tháng 12/2026");
    expect(html).toContain("Đạt đã nhập học");
    expect(html).toContain("Đạt chưa nhập học");
    expect(html).toContain("Nguyễn Minh An");
    expect(html).toContain("2/1");
  });
});
