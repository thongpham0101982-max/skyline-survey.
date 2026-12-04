import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import {
  createTeacherAchievement,
  listTeacherAchievements,
} from "@/lib/teacher-achievements/service"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const userId = (session.user as any)?.id || ""
    const roleCode = (session.user as any)?.role || ""
    const scope = await resolveTeacherAchievementScope(userId, roleCode, {
      email: session.user.email,
      name: session.user.name,
    })

    if (!scope.canRead) {
      return NextResponse.json(
        { error: "Bạn không có quyền truy cập phân hệ Quản lý kết quả, thành tích giáo viên." },
        { status: 403 }
      )
    }

    const sp = req.nextUrl.searchParams
    const result = await listTeacherAchievements(scope, {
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
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 20),
    })

    return NextResponse.json({
      ...result,
      scope,
    })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tải danh sách thành tích giáo viên." },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const userId = (session.user as any)?.id || ""
    const roleCode = (session.user as any)?.role || ""
    const scope = await resolveTeacherAchievementScope(userId, roleCode, {
      email: session.user.email,
      name: session.user.name,
    })

    if (!scope.canCreate) {
      return NextResponse.json({ error: "Bạn không có quyền thêm mới thành tích." }, { status: 403 })
    }

    const body = await req.json()
    const result = await createTeacherAchievement(scope, body)
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode || 400 })
    }

    return NextResponse.json({ item: result.item }, { status: 201 })
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi khi lưu thành tích giáo viên." },
      { status: 500 }
    )
  }
}
