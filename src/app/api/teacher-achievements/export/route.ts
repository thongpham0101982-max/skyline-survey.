import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { generateAchievementsReportBuffer } from "@/lib/teacher-achievements/excelService"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const scope = await resolveTeacherAchievementScope(
      (session.user as any)?.id || "",
      (session.user as any)?.role || "",
      { email: session.user.email, name: session.user.name }
    )
    if (!scope.canExportExcel) {
      return NextResponse.json({ error: "Bạn không có quyền xuất báo cáo Excel." }, { status: 403 })
    }

    const sp = req.nextUrl.searchParams
    const buffer = await generateAchievementsReportBuffer(scope, {
      academicYearId: sp.get("academicYearId") || undefined,
      campusId: sp.get("campusId") || undefined,
      departmentId: sp.get("departmentId") || undefined,
      groupType: sp.get("groupType") || undefined,
      status: sp.get("status") || undefined,
      achievementType: sp.get("achievementType") || undefined,
      recognitionLevel: sp.get("recognitionLevel") || undefined,
      recognizingUnit: sp.get("recognizingUnit") || undefined,
      primaryCompetencyCode: sp.get("primaryCompetencyCode") || undefined,
      teacherId: sp.get("teacherId") || undefined,
      importBatchId: sp.get("importBatchId") || undefined,
      search: sp.get("search") || undefined,
      sortBy: (sp.get("sortBy") as any) || "recordedDate",
      sortDir: (sp.get("sortDir") as any) || "desc",
    })

    const fileName = `Bao_Cao_Thanh_Tich_Giao_Vien_SSM_${new Date().toISOString().slice(0, 10)}.xlsx`
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/export] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi xuất báo cáo Excel." },
      { status: 500 }
    )
  }
}
