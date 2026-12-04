import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { previewTeacherAchievementsImport } from "@/lib/teacher-achievements/excelService"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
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
      return NextResponse.json({ error: "Bạn không có quyền nhập Excel." }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get("file") as File | null
    if (!file) {
      return NextResponse.json({ error: "Vui lòng chọn tệp .xlsx để kiểm tra." }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const res = await previewTeacherAchievementsImport(scope, buffer, file.name || "import.xlsx")

    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: res.statusCode || 400 })
    }

    return NextResponse.json(res.preview)
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements/import/preview] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi kiểm tra file Excel." },
      { status: 500 }
    )
  }
}
