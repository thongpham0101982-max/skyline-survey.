import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { resolveTeacherAssignmentsAtDate } from "@/lib/teacher-achievements/service"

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
    const teacherId = sp.get("teacherId") || ""
    const academicYearId = sp.get("academicYearId") || ""
    const recordedDate = sp.get("recordedDate") || null

    if (!teacherId || !academicYearId) {
      return NextResponse.json({ error: "Thiếu teacherId hoặc academicYearId." }, { status: 400 })
    }

    if (scope.roleTier === "TEACHER" && scope.actorTeacherId !== teacherId) {
      return NextResponse.json({ error: "Không có quyền xem phân công giáo viên khác." }, { status: 403 })
    }

    const result = await resolveTeacherAssignmentsAtDate(teacherId, academicYearId, recordedDate)
    return NextResponse.json(result)
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/teacher-assignments] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tra cứu phân công giáo viên." },
      { status: 500 }
    )
  }
}
