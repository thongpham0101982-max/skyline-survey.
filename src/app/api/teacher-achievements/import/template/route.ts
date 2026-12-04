import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { generateImportTemplateBuffer } from "@/lib/teacher-achievements/excelService"

export const dynamic = "force-dynamic"

export async function GET() {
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
    if (!scope.canImportExcel) {
      return NextResponse.json({ error: "Bạn không có quyền tải mẫu nhập Excel." }, { status: 403 })
    }

    const buffer = await generateImportTemplateBuffer(scope)
    const fileName = `Mau_Nhap_Thanh_Tich_Giao_Vien_SSM_${new Date().toISOString().slice(0, 10)}.xlsx`

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/import/template] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tạo file mẫu Excel." },
      { status: 500 }
    )
  }
}
