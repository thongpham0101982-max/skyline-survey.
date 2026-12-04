import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { getTeacherPortfolioDetail, PortfolioAccessError } from "@/lib/teacher-portfolio/detailService"

export const dynamic = "force-dynamic"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const { teacherId } = await context.params
    const user = session.user as any
    const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
      email: user.email,
      name: user.name,
    })

    const sp = request.nextUrl.searchParams
    const resolvedTeacherId =
      teacherId === "me" && scope.actorTeacherId ? scope.actorTeacherId : teacherId

    const data = await getTeacherPortfolioDetail({
      teacherId: resolvedTeacherId,
      academicYearId: sp.get("yearId") || sp.get("academicYearId"),
      semester: sp.get("semester"),
      qualityPeriod: sp.get("qualityPeriod"),
      scope,
    })

    return NextResponse.json(data)
  } catch (error: any) {
    if (error instanceof PortfolioAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode })
    }
    console.error("[GET /api/teacher-portfolio/[teacherId]] Error:", error)
    return NextResponse.json(
      { error: error?.message || "Lỗi tải chi tiết Hồ sơ giáo viên." },
      { status: 500 }
    )
  }
}
