import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { listStudentAchievementSources } from "@/lib/teacher-achievements/service"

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
    if (!scope.canRead) {
      return NextResponse.json({ error: "Bạn không có quyền truy cập." }, { status: 403 })
    }

    const sp = req.nextUrl.searchParams
    const items = await listStudentAchievementSources(scope, {
      academicYearId: sp.get("academicYearId") || undefined,
      search: sp.get("search") || undefined,
      limit: Number(sp.get("limit") || 150),
    })

    return NextResponse.json({ items })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/student-results] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tải danh sách kết quả kỳ thi học sinh." },
      { status: 500 }
    )
  }
}
