import * as XLSX from "xlsx";
import { prisma } from "@/lib/db";
import { sendEmail, formatVietnamEmailDateTime, SKYLINE_LOGO_URL } from "@/lib/mail";

export type CampusCodeKey = "CS1" | "CS2" | "CS3" | "CS4" | "CS5";
export type EducationLevelCode = "MN" | "TH" | "THCS" | "THPT";
export type OutcomeCategory = "PASSED" | "FAILED" | "PENDING" | "ABSENT";
export type EnrollmentStatusCode = "ENROLLED" | "PENDING" | "NOT_ENROLLED";

export const CAMPUS_CODES: CampusCodeKey[] = ["CS1", "CS2", "CS3", "CS4", "CS5"];

export const CAMPUS_FULL_NAMES: Record<CampusCodeKey, string> = {
  CS1: "CS1 · Sky-Line Riverside",
  CS2: "CS2 · Sky-Line Central",
  CS3: "CS3 · Sky-Line Global",
  CS4: "CS4 · Sky-Line Hill",
  CS5: "CS5 · Sky-Line Beach",
};

export const EDUCATION_LEVEL_LABELS: Record<EducationLevelCode, string> = {
  MN: "Mầm non",
  TH: "Tiểu học",
  THCS: "THCS",
  THPT: "THPT",
};

export interface MonthlyReportStudentRow {
  id: string;
  source: "K12" | "PRESCHOOL";
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  campusCode: CampusCodeKey | "OTHER";
  campusLabel: string;
  levelCode: EducationLevelCode;
  levelLabel: string;
  grade: string;
  surveySystem: string;
  monthKey: string;
  periodName: string;
  batchName: string;
  outcomeCategory: OutcomeCategory;
  outcomeDetail: string;
  rawAdmissionResult: string;
  isEnrolled: boolean;
  enrollmentStatusCode: EnrollmentStatusCode;
  enrollmentStatusLabel: string;
  enrollmentClassName: string;
  enrollmentDate: string | null;
}

export interface MonthlyReportSummary {
  total: number;
  evaluated: number; // passed + failed
  passed: number;
  passedStandard: number;
  passedCommitted: number;
  failed: number;
  pending: number;
  absent: number;
  passedEnrolled: number;
  passedNotEnrolled: number;
  passedPendingEnrollment: number;
  passRate: number; // % trên evaluated (0-100, 1 decimal)
  enrollmentRate: number; // % passedEnrolled / passed (0-100, 1 decimal)
}

export interface BreakdownRow extends MonthlyReportSummary {
  key: string;
  label: string;
}

export interface MonthlyReportAggregation {
  summary: MonthlyReportSummary;
  byCampus: BreakdownRow[];
  byLevel: BreakdownRow[];
  bySystem: BreakdownRow[];
}

export interface MonthlyGdcsScheduleConfig {
  enabled: boolean;
  scheduleDay: "LAST_DAY" | "FIRST_DAY_NEXT_MONTH";
  includeCampusSupportCc: boolean;
  skipEmptyCampus: boolean;
  extraKtdbclEmails: string;
  lastSentMonth: string;
  lastSentAt: string;
  lastLog: string;
}

export interface MonthlyGdcsReportPayload extends MonthlyReportAggregation {
  month: string; // "MM/YYYY"
  academicYearId: string | null;
  academicYearName: string;
  campusFilter: string; // "ALL" | "CS1".."CS5"
  levelFilter: string; // "ALL" | "MN" | "TH" | "THCS" | "THPT"
  systemFilter: string; // "ALL" | system name
  availableMonths: string[];
  availableSystems: string[];
  rows: MonthlyReportStudentRow[];
  generatedAt: string;
}

// ============================================================================
// PURE HELPER FUNCTIONS (Unit-testable without DB)
// ============================================================================

export function normalizeEmailList(raw?: string | null): string[] {
  const set = new Set<string>();
  for (const part of String(raw || "").split(/[,;\n]/)) {
    const cleaned = part
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/@dkylineschool\.edu\.vn$/i, "@skylineschool.edu.vn")
      .toLowerCase();
    if (cleaned && cleaned.includes("@") && !cleaned.includes(" ") && cleaned !== "admin@skyline.edu") {
      set.add(cleaned);
    }
  }
  return Array.from(set);
}

export function extractCampusCode(raw?: string | null): CampusCodeKey | "" {
  const s = String(raw || "").toUpperCase().trim();
  if (!s) return "";
  if (s.includes("CS1") || s.includes("RIVERSIDE") || s.includes("CƠ SỞ 1") || s.includes("CO SO 1")) return "CS1";
  if (s.includes("CS2") || s.includes("CENTRAL") || s.includes("CƠ SỞ 2") || s.includes("CO SO 2")) return "CS2";
  if (s.includes("CS3") || s.includes("GLOBAL") || s.includes("INTERNATIONAL") || s.includes("CƠ SỞ 3") || s.includes("CO SO 3")) return "CS3";
  if (s.includes("CS4") || s.includes("HILL") || s.includes("CƠ SỞ 4") || s.includes("CO SO 4")) return "CS4";
  if (s.includes("CS5") || s.includes("BEACH") || s.includes("CƠ SỞ 5") || s.includes("CO SO 5")) return "CS5";
  return "";
}

export function resolveEducationLevel(
  source: "K12" | "PRESCHOOL",
  grade?: string | null
): EducationLevelCode {
  if (source === "PRESCHOOL") return "MN";
  const g = String(grade || "").trim().toLowerCase();
  if (!g) return "TH";
  if (
    g.includes("mầm") ||
    g.includes("mam") ||
    g.includes("nhà trẻ") ||
    g.includes("mẫu giáo") ||
    g.includes("chồi") ||
    g.includes("lá") ||
    g.includes("mầm") ||
    g.includes("pre") ||
    g.includes("mn")
  ) {
    return "MN";
  }
  const numMatch = g.match(/\d+/);
  if (numMatch) {
    const num = parseInt(numMatch[0], 10);
    if (num >= 1 && num <= 5) return "TH";
    if (num >= 6 && num <= 9) return "THCS";
    if (num >= 10 && num <= 12) return "THPT";
  }
  if (g.includes("thpt")) return "THPT";
  if (g.includes("thcs")) return "THCS";
  return "TH";
}

function toVietnamMonthYear(value?: Date | string | null): string {
  if (!value) return "";
  if (typeof value === "string") {
    const isoDate = value.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return `${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;
    }
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      month: "2-digit",
      year: "numeric",
    }).formatToParts(d);
    const mo = parts.find((p) => p.type === "month")?.value || "";
    const yr = parts.find((p) => p.type === "year")?.value || "";
    if (mo && yr) return `${mo}/${yr}`;
  } catch {}
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function resolveMonthYearKey(
  batchEndDate?: Date | string | null,
  batchStartDate?: Date | string | null,
  createdAt?: Date | string | null
): string {
  return (
    toVietnamMonthYear(batchEndDate) ||
    toVietnamMonthYear(batchStartDate) ||
    toVietnamMonthYear(createdAt) ||
    ""
  );
}

export function getCurrentVietnamMonthYear(now: Date = new Date()): string {
  return toVietnamMonthYear(now);
}

export function getPreviousMonthYear(monthYear: string): string {
  const m = /^(\d{2})\/(\d{4})$/.exec(String(monthYear || "").trim());
  if (!m) return monthYear;
  let month = parseInt(m[1], 10) - 1;
  let year = parseInt(m[2], 10);
  if (month <= 0) {
    month = 12;
    year -= 1;
  }
  return `${String(month).padStart(2, "0")}/${year}`;
}

export function classifySurveyOutcome(input: {
  source: "K12" | "PRESCHOOL";
  admissionResult?: string | null;
  finalApprovedOutcome?: string | null;
  devAssessmentResult?: string | null;
  probationaryResult?: string | null;
  isAbsent?: boolean | null;
}): {
  category: OutcomeCategory;
  detailLabel: string;
  isCommittedOrProbation: boolean;
} {
  if (input.isAbsent) {
    return { category: "ABSENT", detailLabel: "Vắng mặt", isCommittedOrProbation: false };
  }

  const rawRes = String(input.admissionResult || "").trim();
  const resLower = rawRes.toLowerCase();

  if (input.source === "PRESCHOOL") {
    const finalOut = String(input.finalApprovedOutcome || "").trim().toUpperCase();
    if (finalOut === "CHUA_DAT" || resLower.includes("không đạt") || resLower.includes("khong dat")) {
      return { category: "FAILED", detailLabel: "Chưa đạt", isCommittedOrProbation: false };
    }
    if (finalOut === "DAT") {
      if (resLower.includes("học thử") || resLower.includes("hoc thu")) {
        return { category: "PASSED", detailLabel: "Đạt (Học thử)", isCommittedOrProbation: true };
      }
      if (resLower.includes("cam kết") || resLower.includes("cam ket")) {
        return { category: "PASSED", detailLabel: "Đạt cam kết", isCommittedOrProbation: true };
      }
      return { category: "PASSED", detailLabel: "Đạt chuẩn", isCommittedOrProbation: false };
    }
    if (resLower.includes("miễn học thử") || resLower.includes("mien hoc thu")) {
      return { category: "PASSED", detailLabel: "Đạt (Miễn học thử)", isCommittedOrProbation: false };
    }
    if (resLower.includes("học thử") || resLower.includes("hoc thu")) {
      return { category: "PASSED", detailLabel: "Học thử", isCommittedOrProbation: true };
    }
    if (resLower.includes("cam kết") || resLower.includes("cam ket")) {
      return { category: "PASSED", detailLabel: "Đạt cam kết", isCommittedOrProbation: true };
    }
    if (resLower.includes("đạt") || resLower === "dat") {
      return { category: "PASSED", detailLabel: "Đạt chuẩn", isCommittedOrProbation: false };
    }
    return { category: "PENDING", detailLabel: "Chờ duyệt", isCommittedOrProbation: false };
  }

  // K-12
  if (!rawRes) {
    return { category: "PENDING", detailLabel: "Chờ duyệt", isCommittedOrProbation: false };
  }
  if (resLower.includes("không đạt") || resLower.includes("khong dat")) {
    const isRetest = resLower.includes("kiểm tra lại") || resLower.includes("ktl");
    return {
      category: "FAILED",
      detailLabel: isRetest ? "Chưa đạt (KTL)" : "Chưa đạt",
      isCommittedOrProbation: false,
    };
  }
  if (resLower.includes("cam kết") || resLower.includes("cam ket")) {
    return { category: "PASSED", detailLabel: "Đạt cam kết", isCommittedOrProbation: true };
  }
  if (resLower.includes("học thử") || resLower.includes("hoc thu")) {
    return { category: "PASSED", detailLabel: "Học thử", isCommittedOrProbation: true };
  }
  if (resLower.includes("đạt") || resLower === "dat") {
    return { category: "PASSED", detailLabel: "Đạt chuẩn", isCommittedOrProbation: false };
  }

  return { category: "PENDING", detailLabel: rawRes || "Chờ duyệt", isCommittedOrProbation: false };
}

export function classifyEnrollment(input: {
  enrollmentStatus?: string | null;
  enrollmentClassId?: string | null;
  enrollmentClassName?: string | null;
  fallbackClassName?: string | null;
}): {
  isEnrolled: boolean;
  statusCode: EnrollmentStatusCode;
  statusLabel: string;
  className: string;
} {
  const statusUpper = String(input.enrollmentStatus || "").trim().toUpperCase();
  const resolvedClass = String(input.enrollmentClassName || input.fallbackClassName || "").trim();

  const hasOfficialEnrollment =
    statusUpper === "COMPLETED" ||
    statusUpper === "ENROLLED" ||
    Boolean(input.enrollmentClassId) ||
    Boolean(resolvedClass);

  if (hasOfficialEnrollment) {
    return {
      isEnrolled: true,
      statusCode: "ENROLLED",
      statusLabel: "Đã nhập học",
      className: resolvedClass || "Đã xếp lớp",
    };
  }

  if (statusUpper === "PENDING") {
    return {
      isEnrolled: false,
      statusCode: "PENDING",
      statusLabel: "Đang làm thủ tục",
      className: "—",
    };
  }

  return {
    isEnrolled: false,
    statusCode: "NOT_ENROLLED",
    statusLabel: "Chưa nhập học",
    className: "—",
  };
}

function createEmptySummary(): MonthlyReportSummary {
  return {
    total: 0,
    evaluated: 0,
    passed: 0,
    passedStandard: 0,
    passedCommitted: 0,
    failed: 0,
    pending: 0,
    absent: 0,
    passedEnrolled: 0,
    passedNotEnrolled: 0,
    passedPendingEnrollment: 0,
    passRate: 0,
    enrollmentRate: 0,
  };
}

function finalizeSummary(s: MonthlyReportSummary): MonthlyReportSummary {
  s.evaluated = s.passed + s.failed;
  s.passRate = s.evaluated > 0 ? Math.round((s.passed / s.evaluated) * 1000) / 10 : 0;
  s.enrollmentRate = s.passed > 0 ? Math.round((s.passedEnrolled / s.passed) * 1000) / 10 : 0;
  return s;
}

function accumulateRow(target: MonthlyReportSummary, row: MonthlyReportStudentRow) {
  target.total += 1;
  if (row.outcomeCategory === "PASSED") {
    target.passed += 1;
    const isCommitted =
      row.outcomeDetail.toLowerCase().includes("cam kết") ||
      row.outcomeDetail.toLowerCase().includes("học thử");
    if (isCommitted) target.passedCommitted += 1;
    else target.passedStandard += 1;

    if (row.isEnrolled) {
      target.passedEnrolled += 1;
    } else {
      target.passedNotEnrolled += 1;
      if (row.enrollmentStatusCode === "PENDING") {
        target.passedPendingEnrollment += 1;
      }
    }
  } else if (row.outcomeCategory === "FAILED") {
    target.failed += 1;
  } else if (row.outcomeCategory === "ABSENT") {
    target.absent += 1;
  } else {
    target.pending += 1;
  }
}

export function aggregateMonthlyReport(rows: MonthlyReportStudentRow[]): MonthlyReportAggregation {
  const summary = createEmptySummary();

  const campusMap = new Map<string, BreakdownRow>();
  for (const cs of CAMPUS_CODES) {
    campusMap.set(cs, { key: cs, label: CAMPUS_FULL_NAMES[cs], ...createEmptySummary() });
  }

  const levelOrder: EducationLevelCode[] = ["MN", "TH", "THCS", "THPT"];
  const levelMap = new Map<string, BreakdownRow>();
  for (const lv of levelOrder) {
    levelMap.set(lv, { key: lv, label: EDUCATION_LEVEL_LABELS[lv], ...createEmptySummary() });
  }

  const systemMap = new Map<string, BreakdownRow>();

  for (const row of rows) {
    accumulateRow(summary, row);

    const csKey = row.campusCode || "OTHER";
    if (!campusMap.has(csKey)) {
      campusMap.set(csKey, { key: csKey, label: row.campusLabel || "Khác", ...createEmptySummary() });
    }
    accumulateRow(campusMap.get(csKey)!, row);

    const lvEntry = levelMap.get(row.levelCode);
    if (lvEntry) accumulateRow(lvEntry, row);

    const sysKey = row.surveySystem || "Chưa phân hệ";
    if (!systemMap.has(sysKey)) {
      systemMap.set(sysKey, { key: sysKey, label: sysKey, ...createEmptySummary() });
    }
    accumulateRow(systemMap.get(sysKey)!, row);
  }

  finalizeSummary(summary);
  const byCampus = Array.from(campusMap.values()).map((r) => ({ ...r, ...finalizeSummary(r) }));
  const byLevel = levelOrder.map((lv) => {
    const r = levelMap.get(lv)!;
    return { ...r, ...finalizeSummary(r) };
  });
  const bySystem = Array.from(systemMap.values())
    .map((r) => ({ ...r, ...finalizeSummary(r) }))
    .sort((a, b) => b.total - a.total);

  return { summary, byCampus, byLevel, bySystem };
}

// ============================================================================
// EXCEL EXPORT GENERATOR (.xlsx)
// ============================================================================

export function generateMonthlyGdcsExcelBuffer(report: MonthlyGdcsReportPayload): Buffer {
  const wb = XLSX.utils.book_new();
  const s = report.summary;

  // Sheet 1: Tổng hợp
  const summaryRows: any[][] = [
    [`BÁO CÁO THÁNG ${report.month} – KẾT QUẢ KHẢO SÁT ĐỊNH HƯỚNG ĐẦU VÀO`],
    [
      `Năm học: ${report.academicYearName || "Tất cả"}`,
      `Phạm vi cơ sở: ${report.campusFilter === "ALL" ? "Toàn hệ thống (CS1–CS5)" : report.campusFilter}`,
      `Ngày xuất: ${formatVietnamEmailDateTime(new Date(report.generatedAt))}`,
    ],
    [],
    ["I. THỐNG KÊ TỔNG QUAN"],
    ["Chỉ tiêu", "Số lượng", "Tỷ lệ (%)"],
    ["Tổng học sinh khảo sát", s.total, "100%"],
    ["Đạt (Đạt chuẩn + Cam kết / Học thử)", s.passed, `${s.passRate}%`],
    ["  - Trong đó: Đạt chuẩn", s.passedStandard, ""],
    ["  - Trong đó: Đạt cam kết / Học thử", s.passedCommitted, ""],
    ["Chưa đạt", s.failed, `${s.evaluated > 0 ? Math.round((s.failed / s.evaluated) * 1000) / 10 : 0}%`],
    ["Đạt đã nhập học", s.passedEnrolled, `${s.enrollmentRate}% (trên tổng Đạt)`],
    ["Đạt chưa nhập học", s.passedNotEnrolled, `${s.passed > 0 ? Math.round((s.passedNotEnrolled / s.passed) * 1000) / 10 : 0}% (trên tổng Đạt)`],
    ["Chờ duyệt kết quả", s.pending, ""],
    ["Vắng mặt", s.absent, ""],
    [],
    ["II. PHÂN RÃ THEO CƠ SỞ"],
    ["Cơ sở", "Tổng HS", "Đạt", "Chưa đạt", "Đạt đã nhập học", "Đạt chưa nhập học", "Chờ duyệt", "Tỷ lệ Đạt (%)", "Tỷ lệ Nhập học (%)"],
    ...report.byCampus
      .filter((c) => c.total > 0 || CAMPUS_CODES.includes(c.key as CampusCodeKey))
      .map((c) => [
        c.label,
        c.total,
        c.passed,
        c.failed,
        c.passedEnrolled,
        c.passedNotEnrolled,
        c.pending,
        `${c.passRate}%`,
        `${c.enrollmentRate}%`,
      ]),
    [],
    ["III. PHÂN RÃ THEO BẬC HỌC"],
    ["Bậc học", "Tổng HS", "Đạt", "Chưa đạt", "Đạt đã nhập học", "Đạt chưa nhập học", "Chờ duyệt", "Tỷ lệ Đạt (%)", "Tỷ lệ Nhập học (%)"],
    ...report.byLevel.map((lv) => [
      lv.label,
      lv.total,
      lv.passed,
      lv.failed,
      lv.passedEnrolled,
      lv.passedNotEnrolled,
      lv.pending,
      `${lv.passRate}%`,
      `${lv.enrollmentRate}%`,
    ]),
    [],
    ["IV. PHÂN RÃ THEO HỆ HỌC"],
    ["Hệ học", "Tổng HS", "Đạt", "Chưa đạt", "Đạt đã nhập học", "Đạt chưa nhập học", "Chờ duyệt", "Tỷ lệ Đạt (%)", "Tỷ lệ Nhập học (%)"],
    ...report.bySystem.map((sys) => [
      sys.label,
      sys.total,
      sys.passed,
      sys.failed,
      sys.passedEnrolled,
      sys.passedNotEnrolled,
      sys.pending,
      `${sys.passRate}%`,
      `${sys.enrollmentRate}%`,
    ]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [
    { wch: 36 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
  ];
  const monthSlug = report.month.replace("/", "_");
  XLSX.utils.book_append_sheet(wb, wsSummary, `Tong_hop_${monthSlug}`.slice(0, 31));

  // Sheet 2: Danh sách chi tiết học sinh
  const detailHeader = [
    "STT",
    "Mã HS",
    "Họ và tên học sinh",
    "Ngày sinh",
    "Cơ sở",
    "Bậc",
    "Khối",
    "Hệ học",
    "Kết quả khảo sát",
    "Nhập học",
    "Lớp",
    "Tháng",
    "Đợt khảo sát",
  ];
  const detailRows = report.rows.map((r, idx) => [
    idx + 1,
    r.studentCode,
    r.fullName,
    r.dateOfBirth || "",
    r.campusCode === "OTHER" ? r.campusLabel : r.campusCode,
    r.levelLabel,
    r.grade || "",
    r.surveySystem || "",
    r.outcomeDetail,
    r.enrollmentStatusLabel,
    r.enrollmentClassName || "—",
    r.monthKey,
    r.batchName || r.periodName || "",
  ]);

  const wsDetail = XLSX.utils.aoa_to_sheet([detailHeader, ...detailRows]);
  wsDetail["!cols"] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 26 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Chi_tiet_Hoc_sinh");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

// ============================================================================
// EMAIL HTML TEMPLATE (Sky-Line Academic Ledger)
// ============================================================================

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderOutcomeBadgeHtml(row: MonthlyReportStudentRow): string {
  if (row.outcomeCategory === "PASSED") {
    const isCommitted =
      row.outcomeDetail.toLowerCase().includes("cam kết") ||
      row.outcomeDetail.toLowerCase().includes("học thử");
    const bg = isCommitted ? "#FEF3C7" : "#D1FAE5";
    const color = isCommitted ? "#92400E" : "#065F46";
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${bg};color:${color};">${escapeHtml(row.outcomeDetail)}</span>`;
  }
  if (row.outcomeCategory === "FAILED") {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#FFE4E6;color:#9F1239;">${escapeHtml(row.outcomeDetail)}</span>`;
  }
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#F1F5F9;color:#475569;">${escapeHtml(row.outcomeDetail)}</span>`;
}

function renderEnrollmentBadgeHtml(row: MonthlyReportStudentRow): string {
  if (row.isEnrolled) {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#CCFBF1;color:#0F766E;">Đã nhập học</span>`;
  }
  if (row.enrollmentStatusCode === "PENDING") {
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#FEF3C7;color:#B45309;">Đang làm thủ tục</span>`;
  }
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#F8FAFC;color:#64748B;border:1px solid #E2E8F0;">Chưa nhập học</span>`;
}

export function buildMonthlyGdcsEmailHtml(
  report: MonthlyGdcsReportPayload,
  options: {
    recipientTitle: string;
    campusScopeLabel: string;
    notes?: string;
    portalUrl: string;
    includeCampusTable?: boolean;
  }
): string {
  const s = report.summary;
  const maxInlineRows = 60;
  const visibleRows = report.rows.slice(0, maxInlineRows);
  const hiddenCount = Math.max(0, report.rows.length - visibleRows.length);

  const campusTableHtml = options.includeCampusTable
    ? `
      <div style="margin-top:20px;">
        <div style="font-size:13px;font-weight:700;color:#003B3A;border-left:4px solid #003B3A;padding-left:10px;margin-bottom:10px;">
          Tổng hợp theo Cơ sở (CS1 – CS5)
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:12px;border:1px solid #E2E8F0;">
          <thead>
            <tr style="background:#003B3A;color:#FFFFFF;text-align:left;">
              <th style="padding:8px 10px;font-weight:600;">Cơ sở</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Tổng HS</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#5EEAD4;">Đạt</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Chưa đạt</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#5EEAD4;">Đạt đã NH</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Đạt chưa NH</th>
              <th style="padding:8px 8px;text-align:right;font-weight:600;color:#FFFFFF;">Tỷ lệ NH</th>
            </tr>
          </thead>
          <tbody>
            ${report.byCampus
              .filter((c) => c.total > 0 || CAMPUS_CODES.includes(c.key as CampusCodeKey))
              .map(
                (c) => `
              <tr style="border-top:1px solid #E2E8F0;">
                <td style="padding:7px 10px;font-weight:600;color:#0F172A;">${escapeHtml(c.label)}</td>
                <td style="padding:7px 8px;text-align:right;color:#334155;">${c.total}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:700;color:#059669;">${c.passed}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:600;color:#E11D48;">${c.failed}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:700;color:#008B85;">${c.passedEnrolled}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:700;color:#D97706;">${c.passedNotEnrolled}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:700;color:#003B3A;">${c.enrollmentRate}%</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`
    : "";

  const levelTableHtml = `
    <div style="margin-top:20px;">
      <div style="font-size:13px;font-weight:700;color:#003B3A;border-left:4px solid #003B3A;padding-left:10px;margin-bottom:10px;">
        Tổng hợp theo Bậc học
      </div>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:12px;border:1px solid #E2E8F0;">
        <thead>
          <tr style="background:#003B3A;color:#FFFFFF;text-align:left;">
            <th style="padding:8px 10px;font-weight:600;">Bậc học</th>
            <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Tổng HS</th>
            <th style="padding:8px 8px;text-align:right;font-weight:600;color:#5EEAD4;">Đạt</th>
            <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Chưa đạt</th>
            <th style="padding:8px 8px;text-align:right;font-weight:600;color:#5EEAD4;">Đạt đã NH</th>
            <th style="padding:8px 8px;text-align:right;font-weight:600;color:#CCFBF1;">Đạt chưa NH</th>
          </tr>
        </thead>
        <tbody>
          ${report.byLevel
            .map(
              (lv) => `
            <tr style="border-top:1px solid #E2E8F0;">
              <td style="padding:7px 10px;font-weight:600;color:#0F172A;">${escapeHtml(lv.label)}</td>
              <td style="padding:7px 8px;text-align:right;color:#334155;">${lv.total}</td>
              <td style="padding:7px 8px;text-align:right;font-weight:700;color:#059669;">${lv.passed}</td>
              <td style="padding:7px 8px;text-align:right;font-weight:600;color:#E11D48;">${lv.failed}</td>
              <td style="padding:7px 8px;text-align:right;font-weight:700;color:#008B85;">${lv.passedEnrolled}</td>
              <td style="padding:7px 8px;text-align:right;font-weight:700;color:#D97706;">${lv.passedNotEnrolled}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;

  const studentRowsHtml =
    visibleRows.length === 0
      ? `<tr><td colspan="7" style="padding:18px;text-align:center;color:#64748B;font-size:12px;">Không phát sinh hồ sơ khảo sát đầu vào trong tháng ${escapeHtml(report.month)}.</td></tr>`
      : visibleRows
          .map(
            (r, idx) => `
          <tr style="border-top:1px solid #E2E8F0;background:${idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC"};">
            <td style="padding:7px 8px;color:#64748B;text-align:center;">${idx + 1}</td>
            <td style="padding:7px 8px;">
              <div style="font-weight:700;color:#0F172A;">${escapeHtml(r.fullName)}</div>
              <div style="font-size:11px;color:#64748B;">${escapeHtml(r.studentCode)}${options.includeCampusTable ? ` · ${escapeHtml(r.campusCode)}` : ""}</div>
            </td>
            <td style="padding:7px 8px;color:#334155;">${escapeHtml(r.levelLabel)}${r.grade ? ` <span style="color:#64748B;">(${escapeHtml(r.grade)})</span>` : ""}</td>
            <td style="padding:7px 8px;color:#334155;">${escapeHtml(r.surveySystem || "—")}</td>
            <td style="padding:7px 8px;">${renderOutcomeBadgeHtml(r)}</td>
            <td style="padding:7px 8px;">${renderEnrollmentBadgeHtml(r)}</td>
            <td style="padding:7px 8px;font-weight:600;color:#003B3A;">${escapeHtml(r.enrollmentClassName || "—")}</td>
          </tr>`
          )
          .join("");

  return `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:780px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background:#003B3A;padding:22px 26px;color:#FFFFFF;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <div style="font-size:11px;color:#5EEAD4;font-weight:700;letter-spacing:0.4px;">HỆ THỐNG GIÁO DỤC SKY-LINE · BAN KHẢO THÍ & ĐBCL</div>
                    <div style="font-size:20px;font-weight:800;margin-top:4px;color:#FFFFFF;">
                      Báo cáo Tháng ${escapeHtml(report.month)} – Kết quả Khảo sát Đầu vào
                    </div>
                    <div style="font-size:12px;color:#CCFBF1;margin-top:4px;">
                      Phạm vi: <strong>${escapeHtml(options.campusScopeLabel)}</strong> · Năm học: <strong>${escapeHtml(report.academicYearName || "Hiện hành")}</strong>
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <img src="${SKYLINE_LOGO_URL}" alt="Sky-Line" height="38" style="display:block;max-height:38px;" />
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Greeting & Note -->
          <tr>
            <td style="padding:22px 26px 8px 26px;font-size:13px;line-height:1.6;color:#334155;">
              Kính gửi <strong>${escapeHtml(options.recipientTitle)}</strong>,<br/>
              Ban Khảo thí & Đảm bảo Chất lượng trân trọng gửi báo cáo tổng hợp định kỳ <strong>Tháng ${escapeHtml(report.month)}</strong> về kết quả khảo sát định hướng đầu vào và tình hình nhập học của học sinh.
              ${
                options.notes
                  ? `<div style="margin-top:10px;padding:10px 14px;background:#F0FDFA;border-left:4px solid #008B85;border-radius:6px;color:#134E4A;font-size:12px;">${escapeHtml(options.notes)}</div>`
                  : ""
              }
            </td>
          </tr>

          <!-- 4 KPI Cards -->
          <tr>
            <td style="padding:12px 26px;">
              <table width="100%" cellpadding="0" cellspacing="6" style="border-collapse:separate;">
                <tr>
                  <td width="25%" style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:12px;text-align:center;">
                    <div style="font-size:11px;font-weight:600;color:#065F46;">Đạt</div>
                    <div style="font-size:24px;font-weight:800;color:#059669;margin-top:2px;">${s.passed}</div>
                    <div style="font-size:11px;color:#047857;">${s.passRate}% (${s.passedStandard} chuẩn · ${s.passedCommitted} CK/HT)</div>
                  </td>
                  <td width="25%" style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:12px;padding:12px;text-align:center;">
                    <div style="font-size:11px;font-weight:600;color:#9F1239;">Chưa đạt</div>
                    <div style="font-size:24px;font-weight:800;color:#E11D48;margin-top:2px;">${s.failed}</div>
                    <div style="font-size:11px;color:#BE123C;">${s.evaluated > 0 ? Math.round((s.failed / s.evaluated) * 1000) / 10 : 0}% trên đã duyệt</div>
                  </td>
                  <td width="25%" style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:12px;padding:12px;text-align:center;">
                    <div style="font-size:11px;font-weight:600;color:#115E59;">Đạt đã nhập học</div>
                    <div style="font-size:24px;font-weight:800;color:#008B85;margin-top:2px;">${s.passedEnrolled}</div>
                    <div style="font-size:11px;color:#0F766E;">${s.enrollmentRate}% trên tổng Đạt</div>
                  </td>
                  <td width="25%" style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:12px;text-align:center;">
                    <div style="font-size:11px;font-weight:600;color:#92400E;">Đạt chưa nhập học</div>
                    <div style="font-size:24px;font-weight:800;color:#D97706;margin-top:2px;">${s.passedNotEnrolled}</div>
                    <div style="font-size:11px;color:#B45309;">${s.passed > 0 ? Math.round((s.passedNotEnrolled / s.passed) * 1000) / 10 : 0}% cần bám sát</div>
                  </td>
                </tr>
              </table>
              <div style="font-size:11px;color:#64748B;margin-top:6px;text-align:right;">
                Tổng hồ sơ khảo sát: <strong>${s.total}</strong> · Chờ duyệt: <strong>${s.pending}</strong> · Vắng mặt: <strong>${s.absent}</strong>
              </div>
            </td>
          </tr>

          <!-- Breakdown tables -->
          <tr>
            <td style="padding:0 26px 8px 26px;">
              ${campusTableHtml}
              ${levelTableHtml}
            </td>
          </tr>

          <!-- Student Detail Table -->
          <tr>
            <td style="padding:14px 26px 20px 26px;">
              <div style="font-size:13px;font-weight:700;color:#003B3A;border-left:4px solid #003B3A;padding-left:10px;margin-bottom:10px;">
                Danh sách chi tiết học sinh Tháng ${escapeHtml(report.month)} (${report.rows.length} hồ sơ)
              </div>
              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:12px;border:1px solid #E2E8F0;">
                <thead>
                  <tr style="background:#003B3A;color:#FFFFFF;text-align:left;">
                    <th style="padding:8px 6px;text-align:center;font-weight:600;">STT</th>
                    <th style="padding:8px 8px;font-weight:600;">Học sinh</th>
                    <th style="padding:8px 8px;font-weight:600;color:#CCFBF1;">Bậc</th>
                    <th style="padding:8px 8px;font-weight:600;color:#CCFBF1;">Hệ học</th>
                    <th style="padding:8px 8px;font-weight:600;color:#5EEAD4;">Kết quả khảo sát</th>
                    <th style="padding:8px 8px;font-weight:600;color:#5EEAD4;">Nhập học</th>
                    <th style="padding:8px 8px;font-weight:600;color:#FFFFFF;">Lớp</th>
                  </tr>
                </thead>
                <tbody>
                  ${studentRowsHtml}
                </tbody>
              </table>
              ${
                hiddenCount > 0
                  ? `<div style="margin-top:8px;font-size:11px;color:#64748B;">* Đang hiển thị ${visibleRows.length}/${report.rows.length} học sinh đầu tiên. Vui lòng xem đầy đủ trong file Excel đính kèm hoặc mở trực tiếp trên hệ thống SSM.</div>`
                  : ""
              }

              <div style="margin-top:20px;text-align:center;">
                <a href="${escapeHtml(options.portalUrl)}" style="display:inline-block;background:#003B3A;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:11px 22px;border-radius:10px;">
                  Mở báo cáo tương tác trên SSM →
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#F1F5F9;padding:14px 26px;font-size:11px;color:#64748B;text-align:center;border-top:1px solid #E2E8F0;">
              Email được gửi từ Hệ thống Quản lý Học sinh & Khảo thí Sky-Line (SSM) lúc ${formatVietnamEmailDateTime(new Date(report.generatedAt))}.<br/>
              File Excel chi tiết được đính kèm theo email này.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ============================================================================
// DATABASE & CONFIG ACCESSORS
// ============================================================================

const DEFAULT_GDCS_EMAILS: Record<CampusCodeKey, { gdcs: string; tuvan: string; giaovu: string }> = {
  CS1: {
    gdcs: "longtt@skylineschool.edu.vn",
    tuvan: "thuongttn@skylineschool.edu.vn",
    giaovu: "phuongvt@skylineschool.edu.vn, thuda@skylineschool.edu.vn",
  },
  CS2: {
    gdcs: "khanhpt@skylineschool.edu.vn",
    tuvan: "hoaipt@skylineschool.edu.vn, dinhnth@skylineschool.edu.vn, doanhtt@skylineschool.edu.vn, huyennt@skylineschool.edu.vn",
    giaovu: "thuda@skylineschool.edu.vn, dunglp@skylineschool.edu.vn",
  },
  CS3: {
    gdcs: "thanhtt@skylineschool.edu.vn",
    tuvan: "thungatt@skylineschool.edu.vn, hapvy@skylineschool.edu.vn",
    giaovu: "thuda@skylineschool.edu.vn",
  },
  CS4: {
    gdcs: "trungct@skylineschool.edu.vn",
    tuvan: "senttt@skylineschool.edu.vn, anhntm@skylineschool.edu.vn",
    giaovu: "bichtramtt@skylineschool.edu.vn",
  },
  CS5: {
    gdcs: "trungdq1@skylineschool.edu.vn",
    tuvan: "linhnmh@skylineschool.edu.vn, quyenttx@skylineschool.edu.vn",
    giaovu: "dunglp@skylineschool.edu.vn",
  },
};

const DEFAULT_KTDBCL_EMAILS = "thangdx@skylineschool.edu.vn";

export async function getMonthlyGdcsEmailRouting(): Promise<{
  campuses: Record<CampusCodeKey, { gdcs: string[]; supportCc: string[] }>;
  ktdbclEmails: string[];
}> {
  const routingRow = await prisma.assessmentConfig.findFirst({
    where: { categoryType: "APPROVAL_EMAIL_CONFIG", code: "EMAIL_ROUTING_V1" },
  });

  const scheduleCfg = await getMonthlyGdcsScheduleConfig();
  let parsed: any = null;
  if (routingRow?.name) {
    try {
      parsed = JSON.parse(routingRow.name);
    } catch {}
  }

  const campuses = {} as Record<CampusCodeKey, { gdcs: string[]; supportCc: string[] }>;
  for (const cs of CAMPUS_CODES) {
    const rawGdcs = parsed?.campuses?.[cs]?.gdcs || DEFAULT_GDCS_EMAILS[cs].gdcs;
    const rawTuvan = parsed?.campuses?.[cs]?.tuvan || DEFAULT_GDCS_EMAILS[cs].tuvan;
    const rawGiaovu = parsed?.campuses?.[cs]?.giaovu || DEFAULT_GDCS_EMAILS[cs].giaovu;

    const gdcs = normalizeEmailList(rawGdcs);
    const supportCc = normalizeEmailList(`${rawTuvan}, ${rawGiaovu}`);
    campuses[cs] = {
      gdcs: gdcs.length > 0 ? gdcs : normalizeEmailList(DEFAULT_GDCS_EMAILS[cs].gdcs),
      supportCc,
    };
  }

  const ktdbclSet = new Set<string>([
    ...normalizeEmailList(parsed?.ktdbclEmails || DEFAULT_KTDBCL_EMAILS),
    ...normalizeEmailList(scheduleCfg.extraKtdbclEmails),
  ]);
  if (ktdbclSet.size === 0) {
    for (const e of normalizeEmailList(DEFAULT_KTDBCL_EMAILS)) ktdbclSet.add(e);
  }

  return {
    campuses,
    ktdbclEmails: Array.from(ktdbclSet),
  };
}

const SCHEDULE_CODES = {
  ENABLED: "MONTHLY_GDCS_ADMISSION_REPORT_ENABLED",
  DAY: "MONTHLY_GDCS_ADMISSION_REPORT_DAY",
  INCLUDE_SUPPORT_CC: "MONTHLY_GDCS_ADMISSION_REPORT_INCLUDE_SUPPORT_CC",
  SKIP_EMPTY: "MONTHLY_GDCS_ADMISSION_REPORT_SKIP_EMPTY",
  EXTRA_KTDBCL: "MONTHLY_GDCS_ADMISSION_REPORT_EXTRA_KTDBCL",
  LAST_SENT_MONTH: "MONTHLY_GDCS_ADMISSION_REPORT_LAST_SENT_MONTH",
  LAST_SENT_AT: "MONTHLY_GDCS_ADMISSION_REPORT_LAST_SENT_AT",
  LAST_LOG: "MONTHLY_GDCS_ADMISSION_REPORT_LAST_LOG",
} as const;

async function upsertSystemSetting(code: string, value: string) {
  const existing = await prisma.assessmentConfig.findFirst({
    where: { categoryType: "SYSTEM_SETTING", code },
  });
  if (existing) {
    await prisma.assessmentConfig.update({
      where: { id: existing.id },
      data: { name: value },
    });
  } else {
    await prisma.assessmentConfig.create({
      data: {
        categoryType: "SYSTEM_SETTING",
        code,
        name: value,
        status: "ACTIVE",
        sortOrder: 0,
      },
    });
  }
}

export async function getMonthlyGdcsScheduleConfig(): Promise<MonthlyGdcsScheduleConfig> {
  const rows = await prisma.assessmentConfig.findMany({
    where: {
      categoryType: "SYSTEM_SETTING",
      code: { in: Object.values(SCHEDULE_CODES) },
    },
  });
  const map = new Map(rows.map((r) => [r.code, r.name]));
  return {
    enabled: map.get(SCHEDULE_CODES.ENABLED) === "true",
    scheduleDay:
      map.get(SCHEDULE_CODES.DAY) === "FIRST_DAY_NEXT_MONTH"
        ? "FIRST_DAY_NEXT_MONTH"
        : "LAST_DAY",
    includeCampusSupportCc: map.get(SCHEDULE_CODES.INCLUDE_SUPPORT_CC) === "true",
    skipEmptyCampus: map.get(SCHEDULE_CODES.SKIP_EMPTY) !== "false",
    extraKtdbclEmails: map.get(SCHEDULE_CODES.EXTRA_KTDBCL) || "",
    lastSentMonth: map.get(SCHEDULE_CODES.LAST_SENT_MONTH) || "",
    lastSentAt: map.get(SCHEDULE_CODES.LAST_SENT_AT) || "",
    lastLog: map.get(SCHEDULE_CODES.LAST_LOG) || "",
  };
}

export async function saveMonthlyGdcsScheduleConfig(
  patch: Partial<MonthlyGdcsScheduleConfig>
): Promise<MonthlyGdcsScheduleConfig> {
  if (typeof patch.enabled === "boolean") {
    await upsertSystemSetting(SCHEDULE_CODES.ENABLED, String(patch.enabled));
  }
  if (patch.scheduleDay) {
    await upsertSystemSetting(SCHEDULE_CODES.DAY, patch.scheduleDay);
  }
  if (typeof patch.includeCampusSupportCc === "boolean") {
    await upsertSystemSetting(
      SCHEDULE_CODES.INCLUDE_SUPPORT_CC,
      String(patch.includeCampusSupportCc)
    );
  }
  if (typeof patch.skipEmptyCampus === "boolean") {
    await upsertSystemSetting(SCHEDULE_CODES.SKIP_EMPTY, String(patch.skipEmptyCampus));
  }
  if (typeof patch.extraKtdbclEmails === "string") {
    await upsertSystemSetting(SCHEDULE_CODES.EXTRA_KTDBCL, patch.extraKtdbclEmails.trim());
  }
  if (typeof patch.lastSentMonth === "string") {
    await upsertSystemSetting(SCHEDULE_CODES.LAST_SENT_MONTH, patch.lastSentMonth);
  }
  if (typeof patch.lastSentAt === "string") {
    await upsertSystemSetting(SCHEDULE_CODES.LAST_SENT_AT, patch.lastSentAt);
  }
  if (typeof patch.lastLog === "string") {
    await upsertSystemSetting(SCHEDULE_CODES.LAST_LOG, patch.lastLog);
  }
  return getMonthlyGdcsScheduleConfig();
}

export async function getMonthlyGdcsSendHistory(month?: string) {
  const logs = await prisma.auditLog.findMany({
    where: { action: "MONTHLY_GDCS_ADMISSION_REPORT_SENT" },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return logs
    .map((l) => {
      let meta: any = {};
      try {
        meta = l.newValues ? JSON.parse(l.newValues) : {};
      } catch {}
      return {
        id: l.id,
        createdAt: l.createdAt.toISOString(),
        userName: meta.actorUserName || l.userEmail || "Hệ thống",
        month: meta.month || "",
        targetScope: meta.targetScope || "",
        to: meta.to || [],
        cc: meta.cc || [],
        totalStudents: meta.totalStudents ?? 0,
        passed: meta.passed ?? 0,
        passedEnrolled: meta.passedEnrolled ?? 0,
        status: meta.status || "SUCCESS",
        trigger: meta.trigger || "MANUAL",
      };
    })
    .filter((item) => (!month ? true : item.month === month));
}

// ============================================================================
// MAIN REPORT BUILDER (DB QUERY + AGGREGATION)
// ============================================================================

export async function buildMonthlyGdcsReport(params: {
  month?: string; // "MM/YYYY"
  academicYearId?: string | null;
  campusFilter?: string; // "ALL" | "CS1".."CS5"
  levelFilter?: string; // "ALL" | "MN" | "TH" | "THCS" | "THPT"
  systemFilter?: string; // "ALL" | system name
}): Promise<MonthlyGdcsReportPayload> {
  const month =
    params.month && /^\d{2}\/\d{4}$/.test(params.month)
      ? params.month
      : getCurrentVietnamMonthYear();
  const campusFilter = (params.campusFilter || "ALL").toUpperCase();
  const levelFilter = (params.levelFilter || "ALL").toUpperCase();
  const systemFilter = params.systemFilter || "ALL";

  let academicYear = params.academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: params.academicYearId } })
    : await prisma.academicYear.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { startDate: "desc" },
      });

  const periodWhere = academicYear ? { academicYearId: academicYear.id } : {};

  const [k12Students, preschoolStudents, campuses] = await Promise.all([
    prisma.inputAssessmentStudent.findMany({
      where: { period: periodWhere },
      include: {
        period: { select: { name: true, campusId: true, academicYearId: true } },
        batch: { select: { name: true, startDate: true, endDate: true, campusId: true } },
        enrollmentClass: { select: { id: true, className: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.preschoolInputAssessmentStudent.findMany({
      where: { period: periodWhere },
      include: {
        period: { select: { name: true, campusId: true, academicYearId: true } },
        batch: { select: { name: true, startDate: true, endDate: true, campusId: true } },
        enrollmentClass: { select: { id: true, className: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.campus.findMany({ select: { id: true, campusCode: true, campusName: true } }),
  ]);

  const campusById = new Map(campuses.map((c) => [c.id, c]));

  // Fallback cross-check: lookup official Student.class by studentCode for rows missing enrollmentClassId
  const codesNeedLookup = new Set<string>();
  for (const s of k12Students) {
    if (!s.enrollmentClassId && s.studentCode) codesNeedLookup.add(s.studentCode.trim());
  }
  for (const s of preschoolStudents) {
    if (!s.enrollmentClassId && s.studentCode) codesNeedLookup.add(s.studentCode.trim());
  }

  const officialClassByCode = new Map<string, string>();
  if (codesNeedLookup.size > 0) {
    const officialStudents = await prisma.student.findMany({
      where: {
        studentCode: { in: Array.from(codesNeedLookup) },
        ...(academicYear ? { academicYearId: academicYear.id } : {}),
        status: "ACTIVE",
      },
      select: {
        studentCode: true,
        class: { select: { className: true } },
      },
    });
    for (const os of officialStudents) {
      if (os.studentCode && os.class?.className) {
        officialClassByCode.set(os.studentCode.trim().toUpperCase(), os.class.className);
      }
    }
  }

  const resolveCampus = (
    admissionCampus?: string | null,
    registeredCampus?: string | null,
    batchCampusId?: string | null,
    periodCampusId?: string | null
  ): { code: CampusCodeKey | "OTHER"; label: string } => {
    const candidates = [
      admissionCampus,
      registeredCampus,
      batchCampusId ? campusById.get(batchCampusId)?.campusCode : null,
      batchCampusId ? campusById.get(batchCampusId)?.campusName : null,
      periodCampusId ? campusById.get(periodCampusId)?.campusCode : null,
      periodCampusId ? campusById.get(periodCampusId)?.campusName : null,
    ];
    for (const c of candidates) {
      const code = extractCampusCode(c);
      if (code) return { code, label: CAMPUS_FULL_NAMES[code] };
    }
    return { code: "OTHER", label: admissionCampus || registeredCampus || "Chưa xác định" };
  };

  const formatDob = (d?: Date | null) => {
    if (!d) return null;
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(d);
    } catch {
      return null;
    }
  };

  const allNormalizedRows: MonthlyReportStudentRow[] = [];
  const monthSet = new Set<string>([month, getCurrentVietnamMonthYear()]);
  const systemSet = new Set<string>();

  for (const s of k12Students) {
    const mk = resolveMonthYearKey(s.batch?.endDate, s.batch?.startDate, s.createdAt);
    if (mk) monthSet.add(mk);
    const sys = String(s.surveySystem || "").trim();
    if (sys) systemSet.add(sys);

    const campus = resolveCampus(
      s.admissionCampus,
      s.registeredCampus,
      s.batch?.campusId,
      s.period?.campusId
    );
    const levelCode = resolveEducationLevel("K12", s.grade);
    const outcome = classifySurveyOutcome({
      source: "K12",
      admissionResult: s.admissionResult,
      isAbsent: s.isAbsent,
    });
    const fallbackClass = officialClassByCode.get(String(s.studentCode || "").trim().toUpperCase());
    const enroll = classifyEnrollment({
      enrollmentStatus: s.enrollmentStatus,
      enrollmentClassId: s.enrollmentClassId,
      enrollmentClassName: s.enrollmentClass?.className,
      fallbackClassName: fallbackClass,
    });

    allNormalizedRows.push({
      id: s.id,
      source: "K12",
      studentCode: s.studentCode,
      fullName: s.fullName,
      dateOfBirth: formatDob(s.dateOfBirth),
      gender: s.gender || null,
      campusCode: campus.code,
      campusLabel: campus.label,
      levelCode,
      levelLabel: EDUCATION_LEVEL_LABELS[levelCode],
      grade: s.grade || "",
      surveySystem: sys || "—",
      monthKey: mk,
      periodName: s.period?.name || "",
      batchName: s.batch?.name || "",
      outcomeCategory: outcome.category,
      outcomeDetail: outcome.detailLabel,
      rawAdmissionResult: s.admissionResult || "",
      isEnrolled: enroll.isEnrolled,
      enrollmentStatusCode: enroll.statusCode,
      enrollmentStatusLabel: enroll.statusLabel,
      enrollmentClassName: enroll.className,
      enrollmentDate: s.enrollmentDate ? s.enrollmentDate.toISOString() : null,
    });
  }

  for (const s of preschoolStudents) {
    const mk = resolveMonthYearKey(s.batch?.endDate, s.batch?.startDate, s.createdAt);
    if (mk) monthSet.add(mk);
    const sys = String(s.surveySystem || "").trim();
    if (sys) systemSet.add(sys);

    const campus = resolveCampus(
      s.admissionCampus,
      s.registeredCampus,
      s.batch?.campusId,
      s.period?.campusId
    );
    const outcome = classifySurveyOutcome({
      source: "PRESCHOOL",
      admissionResult: s.admissionResult,
      finalApprovedOutcome: s.finalApprovedOutcome,
      devAssessmentResult: s.devAssessmentResult,
      probationaryResult: s.probationaryResult,
      isAbsent: s.isAbsent,
    });
    const fallbackClass = officialClassByCode.get(String(s.studentCode || "").trim().toUpperCase());
    const enroll = classifyEnrollment({
      enrollmentStatus: s.enrollmentStatus,
      enrollmentClassId: s.enrollmentClassId,
      enrollmentClassName: s.enrollmentClass?.className,
      fallbackClassName: fallbackClass,
    });

    allNormalizedRows.push({
      id: s.id,
      source: "PRESCHOOL",
      studentCode: s.studentCode,
      fullName: s.fullName,
      dateOfBirth: formatDob(s.dateOfBirth),
      gender: s.gender || null,
      campusCode: campus.code,
      campusLabel: campus.label,
      levelCode: "MN",
      levelLabel: EDUCATION_LEVEL_LABELS.MN,
      grade: s.grade || "Mầm non",
      surveySystem: sys || "—",
      monthKey: mk,
      periodName: s.period?.name || "",
      batchName: s.batch?.name || "",
      outcomeCategory: outcome.category,
      outcomeDetail: outcome.detailLabel,
      rawAdmissionResult: s.admissionResult || s.finalApprovedOutcome || "",
      isEnrolled: enroll.isEnrolled,
      enrollmentStatusCode: enroll.statusCode,
      enrollmentStatusLabel: enroll.statusLabel,
      enrollmentClassName: enroll.className,
      enrollmentDate: s.enrollmentDate ? s.enrollmentDate.toISOString() : null,
    });
  }

  // Filter rows for requested month + filters
  const filteredRows = allNormalizedRows
    .filter((r) => {
      if (r.monthKey !== month) return false;
      if (campusFilter !== "ALL" && r.campusCode !== campusFilter) return false;
      if (levelFilter !== "ALL" && r.levelCode !== levelFilter) return false;
      if (systemFilter !== "ALL" && r.surveySystem !== systemFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.campusCode !== b.campusCode) return a.campusCode.localeCompare(b.campusCode);
      const lvRank: Record<EducationLevelCode, number> = { MN: 0, TH: 1, THCS: 2, THPT: 3 };
      if (lvRank[a.levelCode] !== lvRank[b.levelCode]) return lvRank[a.levelCode] - lvRank[b.levelCode];
      return a.fullName.localeCompare(b.fullName, "vi");
    });

  const agg = aggregateMonthlyReport(filteredRows);

  const availableMonths = Array.from(monthSet).sort((a, b) => {
    const [ma, ya] = a.split("/").map(Number);
    const [mb, yb] = b.split("/").map(Number);
    return yb * 12 + mb - (ya * 12 + ma);
  });

  return {
    month,
    academicYearId: academicYear?.id || null,
    academicYearName: academicYear?.name || "Tất cả năm học",
    campusFilter,
    levelFilter,
    systemFilter,
    availableMonths,
    availableSystems: Array.from(systemSet).sort((a, b) => a.localeCompare(b, "vi")),
    rows: filteredRows,
    generatedAt: new Date().toISOString(),
    ...agg,
  };
}

// ============================================================================
// EMAIL DISPATCHER (GĐCS TỪNG CƠ SỞ + GĐBAN KT&ĐBCL)
// ============================================================================

export interface DispatchTargetResult {
  scope: string;
  label: string;
  to: string[];
  cc: string[];
  totalStudents: number;
  status: "SENT" | "SKIPPED" | "FAILED";
  reason?: string;
}

export async function dispatchMonthlyGdcsReports(params: {
  month: string;
  academicYearId?: string | null;
  targetScope: "ALL" | "KTDBCL_ONLY" | CampusCodeKey;
  baseUrl: string;
  notes?: string;
  includeCampusSupportCc?: boolean;
  skipEmptyCampus?: boolean;
  trigger: "MANUAL" | "CRON";
  actorUserId?: string | null;
  actorUserName?: string | null;
}): Promise<{
  success: boolean;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  results: DispatchTargetResult[];
}> {
  const routing = await getMonthlyGdcsEmailRouting();
  const scheduleCfg = await getMonthlyGdcsScheduleConfig();
  const includeSupportCc =
    typeof params.includeCampusSupportCc === "boolean"
      ? params.includeCampusSupportCc
      : scheduleCfg.includeCampusSupportCc;
  const skipEmpty =
    typeof params.skipEmptyCampus === "boolean"
      ? params.skipEmptyCampus
      : scheduleCfg.skipEmptyCampus;

  const cleanBase = (params.baseUrl || "https://ssm.skylineschool.edu.vn").replace(/\/$/, "");
  const results: DispatchTargetResult[] = [];
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  const writeAudit = async (item: DispatchTargetResult, report: MonthlyGdcsReportPayload) => {
    try {
      await prisma.auditLog.create({
        data: {
          userId: params.actorUserId || "SYSTEM_CRON",
          userEmail: params.actorUserName || (params.trigger === "CRON" ? "cron@skylineschool.edu.vn" : "admin@skylineschool.edu.vn"),
          action: "MONTHLY_GDCS_ADMISSION_REPORT_SENT",
          targetTable: "MONTHLY_GDCS_REPORT",
          targetId: `${params.month}:${item.scope}`,
          newValues: JSON.stringify({
            month: params.month,
            targetScope: item.scope,
            label: item.label,
            to: item.to,
            cc: item.cc,
            totalStudents: report.summary.total,
            passed: report.summary.passed,
            passedEnrolled: report.summary.passedEnrolled,
            status: item.status,
            reason: item.reason || "",
            trigger: params.trigger,
            actorUserName: params.actorUserName || (params.trigger === "CRON" ? "Hệ thống Cron" : "Quản trị viên"),
          }),
        },
      });
    } catch (err) {
      console.warn("[monthly-gdcs-report] Failed to write AuditLog:", err);
    }
  };

  // 1. Send per-campus reports to GĐCS
  const targetCampuses: CampusCodeKey[] =
    params.targetScope === "ALL"
      ? CAMPUS_CODES
      : params.targetScope === "KTDBCL_ONLY"
        ? []
        : [params.targetScope];

  for (const cs of targetCampuses) {
    const report = await buildMonthlyGdcsReport({
      month: params.month,
      academicYearId: params.academicYearId,
      campusFilter: cs,
    });

    const to = routing.campuses[cs]?.gdcs || [];
    const ccSet = new Set<string>(routing.ktdbclEmails);
    if (includeSupportCc) {
      for (const e of routing.campuses[cs]?.supportCc || []) ccSet.add(e);
    }
    for (const t of to) ccSet.delete(t);
    const cc = Array.from(ccSet);

    if (skipEmpty && report.summary.total === 0) {
      const skippedItem: DispatchTargetResult = {
        scope: cs,
        label: CAMPUS_FULL_NAMES[cs],
        to,
        cc,
        totalStudents: 0,
        status: "SKIPPED",
        reason: `Không có học sinh khảo sát trong tháng ${params.month}`,
      };
      skippedCount += 1;
      results.push(skippedItem);
      continue;
    }

    if (to.length === 0) {
      const failedItem: DispatchTargetResult = {
        scope: cs,
        label: CAMPUS_FULL_NAMES[cs],
        to,
        cc,
        totalStudents: report.summary.total,
        status: "FAILED",
        reason: `Chưa cấu hình email GĐCS cho ${cs}`,
      };
      failedCount += 1;
      results.push(failedItem);
      continue;
    }

    const portalUrl = `${cleanBase}/admin/input-assessments/reports?tab=monthly_gdcs&month=${encodeURIComponent(params.month)}&campus=${cs}`;
    const html = buildMonthlyGdcsEmailHtml(report, {
      recipientTitle: `Giám đốc Cơ sở ${CAMPUS_FULL_NAMES[cs]}`,
      campusScopeLabel: CAMPUS_FULL_NAMES[cs],
      notes: params.notes,
      portalUrl,
      includeCampusTable: false,
    });
    const excelBuffer = generateMonthlyGdcsExcelBuffer(report);
    const fileSlug = params.month.replace("/", "_");

    const mailRes = await sendEmail({
      to,
      cc: cc.length > 0 ? cc : undefined,
      subject: `[SSM Sky-Line] Báo cáo Tháng ${params.month} – Kết quả Khảo sát đầu vào (${cs})`,
      html,
      attachments: [
        {
          filename: `Bao_cao_KS_Dau_vao_Thang_${fileSlug}_${cs}.xlsx`,
          content: excelBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      ],
      skipDedup: params.trigger === "MANUAL",
    });

    const item: DispatchTargetResult = {
      scope: cs,
      label: CAMPUS_FULL_NAMES[cs],
      to,
      cc,
      totalStudents: report.summary.total,
      status: mailRes.success ? "SENT" : "FAILED",
      reason: mailRes.success ? undefined : mailRes.error || "Lỗi gửi SMTP",
    };

    if (mailRes.success) sentCount += 1;
    else failedCount += 1;
    results.push(item);
    await writeAudit(item, report);
  }

  // 2. Send system-wide consolidated report to GĐBan KT&ĐBCL
  if (params.targetScope === "ALL" || params.targetScope === "KTDBCL_ONLY") {
    const fullReport = await buildMonthlyGdcsReport({
      month: params.month,
      academicYearId: params.academicYearId,
      campusFilter: "ALL",
    });
    const to = routing.ktdbclEmails;
    if (to.length === 0) {
      failedCount += 1;
      results.push({
        scope: "ALL",
        label: "Tổng hợp Toàn hệ thống (GĐBan KT&ĐBCL)",
        to: [],
        cc: [],
        totalStudents: fullReport.summary.total,
        status: "FAILED",
        reason: "Chưa cấu hình email GĐBan KT&ĐBCL",
      });
    } else {
      const portalUrl = `${cleanBase}/admin/input-assessments/reports?tab=monthly_gdcs&month=${encodeURIComponent(params.month)}&campus=ALL`;
      const html = buildMonthlyGdcsEmailHtml(fullReport, {
        recipientTitle: "Giám đốc Ban Khảo thí & Đảm bảo Chất lượng",
        campusScopeLabel: "Toàn hệ thống Sky-Line (CS1 – CS5)",
        notes: params.notes,
        portalUrl,
        includeCampusTable: true,
      });
      const excelBuffer = generateMonthlyGdcsExcelBuffer(fullReport);
      const fileSlug = params.month.replace("/", "_");

      const mailRes = await sendEmail({
        to,
        subject: `[SSM Sky-Line] Báo cáo Tổng hợp Tháng ${params.month} – Kết quả Khảo sát đầu vào (Toàn hệ thống)`,
        html,
        attachments: [
          {
            filename: `Bao_cao_Tong_hop_KS_Dau_vao_Thang_${fileSlug}_Toan_He_Thong.xlsx`,
            content: excelBuffer,
            contentType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        ],
        skipDedup: params.trigger === "MANUAL",
      });

      const item: DispatchTargetResult = {
        scope: "ALL",
        label: "Tổng hợp Toàn hệ thống (GĐBan KT&ĐBCL)",
        to,
        cc: [],
        totalStudents: fullReport.summary.total,
        status: mailRes.success ? "SENT" : "FAILED",
        reason: mailRes.success ? undefined : mailRes.error || "Lỗi gửi SMTP",
      };
      if (mailRes.success) sentCount += 1;
      else failedCount += 1;
      results.push(item);
      await writeAudit(item, fullReport);
    }
  }

  return {
    success: failedCount === 0,
    sentCount,
    skippedCount,
    failedCount,
    results,
  };
}
