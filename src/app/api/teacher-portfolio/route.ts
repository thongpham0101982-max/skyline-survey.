import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { getTeacherDirectory } from "@/lib/teacher-portfolio/directoryService"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const user = session.user as any
    const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
      email: user.email,
      name: user.name,
    })

    if (scope.roleTier === "UNAUTHORIZED") {
      return NextResponse.json(
        { error: "Tài khoản không có quyền truy cập phân hệ Hồ sơ giáo viên." },
        { status: 403 }
      )
    }

    const sp = request.nextUrl.searchParams
    const data = await getTeacherDirectory(
      {
        academicYearId: sp.get("yearId") || sp.get("academicYearId"),
        campusId: sp.get("campusId"),
        level: sp.get("level"),
        departmentId: sp.get("departmentId"),
        semester: sp.get("semester"),
        role: sp.get("role"),
        subjectId: sp.get("subjectId"),
        search: sp.get("search"),
      },
      scope
    )

    return NextResponse.json(data)
  } catch (error: any) {
    console.error("[GET /api/teacher-portfolio] Error:", error)
    return NextResponse.json(
      { error: error?.message || "Lỗi tải danh sách Hồ sơ giáo viên." },
      { status: 500 }
    )
  }
}
