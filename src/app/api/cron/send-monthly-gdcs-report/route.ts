import { NextResponse } from "next/server";
import { getSafeAppBaseUrl } from "@/lib/security-guard";
import {
  dispatchMonthlyGdcsReports,
  getMonthlyGdcsScheduleConfig,
  getPreviousMonthYear,
  saveMonthlyGdcsScheduleConfig,
} from "@/lib/services/monthly-gdcs-report";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const force = url.searchParams.get("force") === "true";
    const overrideMonth = url.searchParams.get("month") || "";

    const scheduleCfg = await getMonthlyGdcsScheduleConfig();
    if (!scheduleCfg.enabled && !force) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Tính năng tự động gửi Báo cáo Tháng GĐCS đang ở trạng thái TẮT (OFF).",
      });
    }

    // Vietnam time (GMT+7)
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const vnDate = new Date(utc + 7 * 3600000);

    const yyyy = vnDate.getFullYear();
    const mm = vnDate.getMonth(); // 0-11
    const dayOfMonth = vnDate.getDate();
    const lastDay = new Date(yyyy, mm + 1, 0).getDate();
    const currentMonthKey = `${String(mm + 1).padStart(2, "0")}/${yyyy}`;

    let shouldRunToday = false;
    let targetMonth = currentMonthKey;

    if (scheduleCfg.scheduleDay === "FIRST_DAY_NEXT_MONTH") {
      shouldRunToday = dayOfMonth === 1;
      targetMonth = getPreviousMonthYear(currentMonthKey);
    } else {
      shouldRunToday = dayOfMonth === lastDay;
      targetMonth = currentMonthKey;
    }

    if (overrideMonth && /^\d{2}\/\d{4}$/.test(overrideMonth)) {
      targetMonth = overrideMonth;
    }

    if (!shouldRunToday && !force) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `Hôm nay là ngày ${dayOfMonth}/${mm + 1}/${yyyy}, chưa đúng lịch gửi (${
          scheduleCfg.scheduleDay === "FIRST_DAY_NEXT_MONTH"
            ? "Ngày 01 đầu tháng"
            : `Ngày cuối tháng (${lastDay})`
        }).`,
      });
    }

    if (scheduleCfg.lastSentMonth === targetMonth && !force) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: `Báo cáo Tháng ${targetMonth} đã được gửi tự động trước đó.`,
      });
    }

    const baseUrl = getSafeAppBaseUrl(request);

    const dispatchRes = await dispatchMonthlyGdcsReports({
      month: targetMonth,
      targetScope: "ALL",
      baseUrl,
      notes: `Báo cáo định kỳ tự động Tháng ${targetMonth} từ Ban Khảo thí & ĐBCL Hệ thống Giáo dục Sky-Line.`,
      includeCampusSupportCc: scheduleCfg.includeCampusSupportCc,
      skipEmptyCampus: scheduleCfg.skipEmptyCampus,
      trigger: "CRON",
      actorUserName: "Hệ thống Tự động (Cron)",
    });

    const logSummary = `Tự động gửi ngày ${vnDate.toLocaleDateString("vi-VN")} cho Tháng ${targetMonth}: Thành công ${dispatchRes.sentCount}, Bỏ qua ${dispatchRes.skippedCount}, Lỗi ${dispatchRes.failedCount}`;

    await saveMonthlyGdcsScheduleConfig({
      lastSentMonth: targetMonth,
      lastSentAt: new Date().toISOString(),
      lastLog: logSummary,
    });

    return NextResponse.json({
      executed: true,
      month: targetMonth,
      ...dispatchRes,
    });
  } catch (error: any) {
    console.error("[Cron send-monthly-gdcs-report] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
