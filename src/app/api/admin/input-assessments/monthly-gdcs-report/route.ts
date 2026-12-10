import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSafeAppBaseUrl } from "@/lib/security-guard";
import {
  buildMonthlyGdcsEmailHtml,
  buildMonthlyGdcsReport,
  CAMPUS_CODES,
  CAMPUS_FULL_NAMES,
  CampusCodeKey,
  dispatchMonthlyGdcsReports,
  extractCampusCode,
  getMonthlyGdcsEmailRouting,
  getMonthlyGdcsScheduleConfig,
  getMonthlyGdcsSendHistory,
  saveMonthlyGdcsScheduleConfig,
} from "@/lib/services/monthly-gdcs-report";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function isFullAccessMonthlyReportRole(role: string): boolean {
  return (
    role.includes("ADMIN") ||
    role.includes("KTDBCL") ||
    role.includes("KHAO_THI") ||
    role.includes("DBCL") ||
    role.includes("KT_DBCL") ||
    role.includes("SYSTEM") ||
    role === "DIRECTOR"
  );
}

function isAllowedCampusScopedMonthlyReportRole(role: string): boolean {
  return (
    role === "GDCS" ||
    role === "BGH" ||
    role === "BGH_MN" ||
    role === "GIAO_VU" ||
    role === "GIAO_VU_CS" ||
    role === "TVAN" ||
    role === "STAFF"
  );
}

async function resolveSessionCampusRestriction(session: any): Promise<{
  allowed: boolean;
  isFullAccess: boolean;
  allowedCampusCode: CampusCodeKey | null;
  allowedCampusCodes: CampusCodeKey[];
}> {
  const role = String(session?.user?.role || "").toUpperCase();
  if (!role || role === "PARENT" || role === "STUDENT") {
    return { allowed: false, isFullAccess: false, allowedCampusCode: null, allowedCampusCodes: [] };
  }
  if (isFullAccessMonthlyReportRole(role)) {
    return { allowed: true, isFullAccess: true, allowedCampusCode: null, allowedCampusCodes: [] };
  }
  if (!isAllowedCampusScopedMonthlyReportRole(role)) {
    return { allowed: false, isFullAccess: false, allowedCampusCode: null, allowedCampusCodes: [] };
  }

  // Campus-scoped roles: fail-closed if no campus assignment exists
  const userId = session?.user?.id;
  if (userId) {
    const assignments = await prisma.userCampusAssignment.findMany({
      where: { userId },
      include: { campus: { select: { campusCode: true, campusName: true } } },
    });
    const assignedCodes = new Set<CampusCodeKey>();
    for (const a of assignments) {
      const c = extractCampusCode(a.campus?.campusCode || a.campus?.campusName);
      if (c) assignedCodes.add(c);
    }
    const list = Array.from(assignedCodes);
    if (list.length > 0) {
      return {
        allowed: true,
        isFullAccess: false,
        allowedCampusCode: list.length === 1 ? list[0] : null,
        allowedCampusCodes: list,
      };
    }
  }

  return { allowed: false, isFullAccess: false, allowedCampusCode: null, allowedCampusCodes: [] };
}

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    const scope = await resolveSessionCampusRestriction(session);
    if (!scope.allowed) {
      return NextResponse.json({ error: "Không có quyền xem báo cáo tháng GĐCS" }, { status: 403 });
    }

    const url = new URL(request.url);
    const month = url.searchParams.get("month") || undefined;
    const academicYearId = url.searchParams.get("academicYearId") || undefined;
    const requestedCampus = (url.searchParams.get("campus") || "ALL").toUpperCase();
    const level = (url.searchParams.get("level") || "ALL").toUpperCase();
    const system = url.searchParams.get("system") || "ALL";

    let effectiveCampus = requestedCampus;
    if (!scope.isFullAccess) {
      if (scope.allowedCampusCode) {
        effectiveCampus = scope.allowedCampusCode;
      } else if (scope.allowedCampusCodes.includes(requestedCampus as CampusCodeKey)) {
        effectiveCampus = requestedCampus;
      } else {
        effectiveCampus = scope.allowedCampusCodes[0];
      }
    }

    const [report, routing, schedule, history, academicYears] = await Promise.all([
      buildMonthlyGdcsReport({
        month,
        academicYearId,
        campusFilter: effectiveCampus,
        levelFilter: level,
        systemFilter: system,
      }),
      getMonthlyGdcsEmailRouting(),
      getMonthlyGdcsScheduleConfig(),
      getMonthlyGdcsSendHistory(month),
      prisma.academicYear.findMany({
        select: { id: true, name: true, status: true },
        orderBy: { startDate: "desc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      report,
      routing: scope.isFullAccess ? routing : undefined,
      schedule: scope.isFullAccess ? schedule : undefined,
      history: scope.isFullAccess ? history : [],
      academicYears,
      accessScope: {
        isFullAccess: scope.isFullAccess,
        allowedCampusCode: scope.allowedCampusCode,
      },
    });
  } catch (error: any) {
    console.error("[GET /api/admin/input-assessments/monthly-gdcs-report] Error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải báo cáo tháng GĐCS" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    const scope = await resolveSessionCampusRestriction(session);
    if (!scope.allowed) {
      return NextResponse.json({ error: "Không có quyền thao tác báo cáo tháng GĐCS" }, { status: 403 });
    }

    const body = await request.json();
    const action = String(body?.action || "");

    const baseUrl = getSafeAppBaseUrl(request);

    if (action === "save_schedule") {
      if (!scope.isFullAccess) {
        return NextResponse.json({ error: "Chỉ Ban KT&ĐBCL / Quản trị mới có quyền thay đổi lịch gửi báo cáo" }, { status: 403 });
      }
      const updated = await saveMonthlyGdcsScheduleConfig({
        enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
        scheduleDay:
          body.scheduleDay === "FIRST_DAY_NEXT_MONTH"
            ? "FIRST_DAY_NEXT_MONTH"
            : "LAST_DAY",
        includeCampusSupportCc:
          typeof body.includeCampusSupportCc === "boolean"
            ? body.includeCampusSupportCc
            : undefined,
        skipEmptyCampus:
          typeof body.skipEmptyCampus === "boolean" ? body.skipEmptyCampus : undefined,
        extraKtdbclEmails:
          typeof body.extraKtdbclEmails === "string" ? body.extraKtdbclEmails : undefined,
      });
      return NextResponse.json({ success: true, schedule: updated });
    }

    if (action === "preview") {
      const month = String(body.month || "");
      const academicYearId = body.academicYearId || null;
      const targetScope = String(body.targetScope || "KTDBCL_ONLY").toUpperCase();
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";
      const includeCampusSupportCc = Boolean(body.includeCampusSupportCc);

      const routing = await getMonthlyGdcsEmailRouting();
      const isCampusTarget = CAMPUS_CODES.includes(targetScope as CampusCodeKey);
      const campusCode = isCampusTarget ? (targetScope as CampusCodeKey) : null;

      const report = await buildMonthlyGdcsReport({
        month,
        academicYearId,
        campusFilter: campusCode || "ALL",
      });

      let to: string[] = [];
      let cc: string[] = [];
      let subject = "";
      let recipientTitle = "";
      let campusScopeLabel = "";
      let portalUrl = "";

      if (campusCode) {
        to = routing.campuses[campusCode]?.gdcs || [];
        const ccSet = new Set<string>(routing.ktdbclEmails);
        if (includeCampusSupportCc) {
          for (const e of routing.campuses[campusCode]?.supportCc || []) ccSet.add(e);
        }
        for (const t of to) ccSet.delete(t);
        cc = Array.from(ccSet);
        subject = `[SSM Sky-Line] Báo cáo Tháng ${report.month} – Kết quả Khảo sát đầu vào (${campusCode})`;
        recipientTitle = `Giám đốc Cơ sở ${CAMPUS_FULL_NAMES[campusCode]}`;
        campusScopeLabel = CAMPUS_FULL_NAMES[campusCode];
        portalUrl = `${baseUrl}/admin/input-assessments/reports?tab=monthly_gdcs&month=${encodeURIComponent(report.month)}&campus=${campusCode}`;
      } else {
        to = routing.ktdbclEmails;
        cc = [];
        subject = `[SSM Sky-Line] Báo cáo Tổng hợp Tháng ${report.month} – Kết quả Khảo sát đầu vào (Toàn hệ thống)`;
        recipientTitle = "Giám đốc Ban Khảo thí & Đảm bảo Chất lượng";
        campusScopeLabel = "Toàn hệ thống Sky-Line (CS1 – CS5)";
        portalUrl = `${baseUrl}/admin/input-assessments/reports?tab=monthly_gdcs&month=${encodeURIComponent(report.month)}&campus=ALL`;
      }

      const html = buildMonthlyGdcsEmailHtml(report, {
        recipientTitle,
        campusScopeLabel,
        notes,
        portalUrl,
        includeCampusTable: !campusCode,
      });

      return NextResponse.json({
        success: true,
        preview: {
          subject,
          to,
          cc,
          html,
          totalStudents: report.summary.total,
          passed: report.summary.passed,
          failed: report.summary.failed,
          passedEnrolled: report.summary.passedEnrolled,
          passedNotEnrolled: report.summary.passedNotEnrolled,
        },
      });
    }

    if (action === "send") {
      if (!scope.isFullAccess) {
        return NextResponse.json({ error: "Chỉ Ban KT&ĐBCL / Quản trị mới có quyền gửi báo cáo tháng" }, { status: 403 });
      }
      const month = String(body.month || "");
      const academicYearId = body.academicYearId || null;
      const targetScope = String(body.targetScope || "ALL").toUpperCase() as
        | "ALL"
        | "KTDBCL_ONLY"
        | CampusCodeKey;
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";
      const includeCampusSupportCc =
        typeof body.includeCampusSupportCc === "boolean"
          ? body.includeCampusSupportCc
          : undefined;
      const skipEmptyCampus =
        typeof body.skipEmptyCampus === "boolean" ? body.skipEmptyCampus : undefined;

      const dispatchRes = await dispatchMonthlyGdcsReports({
        month,
        academicYearId,
        targetScope,
        baseUrl,
        notes,
        includeCampusSupportCc,
        skipEmptyCampus,
        trigger: "MANUAL",
        actorUserId: (session.user as any)?.id || null,
        actorUserName: session.user?.name || session.user?.email || "Quản trị viên",
      });

      return NextResponse.json(dispatchRes);
    }

    return NextResponse.json({ error: "Action không hợp lệ" }, { status: 400 });
  } catch (error: any) {
    console.error("[POST /api/admin/input-assessments/monthly-gdcs-report] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Lỗi xử lý yêu cầu báo cáo tháng GĐCS" },
      { status: 500 }
    );
  }
}
