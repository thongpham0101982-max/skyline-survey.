import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { commitTeacherAchievementsImport } from "@/lib/teacher-achievements/excelService"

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
      return NextResponse.json({ error: "Bạn không có quyền xác nhận nhập Excel." }, { status: 403 })
    }

    const body = await req.json()
    const previewToken = String(body?.previewToken || "").trim()
    const mode = body?.mode === "VALID_ONLY" ? "VALID_ONLY" : "STRICT_ALL"

    if (!previewToken) {
      return NextResponse.json({ error: "Thiếu mã phiên xem trước (previewToken)." }, { status: 400 })
    }

    const res = await commitTeacherAchievementsImport(scope, previewToken, mode)
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: res.statusCode || 400 })
    }

    return NextResponse.json(res.result)
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements/import/commit] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi ghi dữ liệu nhập Excel." },
      { status: 500 }
    )
  }
}
