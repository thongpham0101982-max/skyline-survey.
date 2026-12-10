import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  buildMonthlyGdcsReport,
  CampusCodeKey,
  extractCampusCode,
  generateMonthlyGdcsExcelBuffer,
} from "@/lib/services/monthly-gdcs-report";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    const role = String((session.user as any)?.role || "").toUpperCase();
    const isFullAccess =
      role.includes("ADMIN") ||
      role.includes("KTDBCL") ||
      role.includes("KHAO_THI") ||
      role.includes("DBCL") ||
      role.includes("KT_DBCL") ||
      role.includes("SYSTEM") ||
      role === "DIRECTOR";
    const isScopedStaff =
      role === "GDCS" ||
      role === "BGH" ||
      role === "BGH_MN" ||
      role === "GIAO_VU" ||
      role === "GIAO_VU_CS" ||
      role === "TVAN" ||
      role === "STAFF";

    if (!isFullAccess && !isScopedStaff) {
      return NextResponse.json({ error: "Không có quyền xuất báo cáo tháng GĐCS" }, { status: 403 });
    }

    const url = new URL(request.url);
    const month = url.searchParams.get("month") || undefined;
    const academicYearId = url.searchParams.get("academicYearId") || undefined;
    let campus = (url.searchParams.get("campus") || "ALL").toUpperCase();
    const level = (url.searchParams.get("level") || "ALL").toUpperCase();
    const system = url.searchParams.get("system") || "ALL";

    if (!isFullAccess) {
      const userId = (session.user as any)?.id;
      const assignments = userId
        ? await prisma.userCampusAssignment.findMany({
            where: { userId },
            include: { campus: { select: { campusCode: true, campusName: true } } },
          })
        : [];
      const allowedCodes = Array.from(
        new Set(
          assignments
            .map((a) => extractCampusCode(a.campus?.campusCode || a.campus?.campusName))
            .filter(Boolean) as CampusCodeKey[]
        )
      );
      if (allowedCodes.length === 0) {
        return NextResponse.json({ error: "Tài khoản chưa được phân quyền cơ sở" }, { status: 403 });
      }
      if (!allowedCodes.includes(campus as CampusCodeKey)) {
        campus = allowedCodes[0];
      }
    }

    const report = await buildMonthlyGdcsReport({
      month,
      academicYearId,
      campusFilter: campus,
      levelFilter: level,
      systemFilter: system,
    });

    const buffer = generateMonthlyGdcsExcelBuffer(report);
    const monthSlug = report.month.replace(/[^0-9_]/g, "_");
    const safeCampus = campus.replace(/[^A-Z0-9_-]/g, "") || "ToanHeThong";
    const campusSlug = safeCampus === "ALL" ? "ToanHeThong" : safeCampus;
    const fileName = `Bao_cao_Thang_${monthSlug}_KS_Dau_vao_${campusSlug}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    console.error("[GET /api/admin/input-assessments/monthly-gdcs-report/export] Error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi xuất file Excel" },
      { status: 500 }
    );
  }
}
