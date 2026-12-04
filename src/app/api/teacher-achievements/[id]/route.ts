import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import {
  deleteTeacherAchievement,
  getTeacherAchievementDetail,
  updateTeacherAchievement,
} from "@/lib/teacher-achievements/service"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const { id } = await context.params
    const scope = await resolveTeacherAchievementScope(
      (session.user as any)?.id || "",
      (session.user as any)?.role || "",
      { email: session.user.email, name: session.user.name }
    )

    const detail = await getTeacherAchievementDetail(scope, id)
    if (detail.forbidden) {
      return NextResponse.json({ error: "Bạn không có quyền xem bản ghi này." }, { status: 403 })
    }
    if (!detail.item) {
      return NextResponse.json({ error: "Không tìm thấy bản ghi thành tích." }, { status: 404 })
    }

    return NextResponse.json({ item: detail.item })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/[id]] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tải chi tiết thành tích." },
      { status: 500 }
    )
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const { id } = await context.params
    const scope = await resolveTeacherAchievementScope(
      (session.user as any)?.id || "",
      (session.user as any)?.role || "",
      { email: session.user.email, name: session.user.name }
    )

    const body = await req.json()
    const result = await updateTeacherAchievement(scope, id, body)
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode || 400 })
    }

    return NextResponse.json({ item: result.item })
  } catch (err: any) {
    console.error("[PATCH /api/teacher-achievements/[id]] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi cập nhật bản ghi thành tích." },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const { id } = await context.params
    const scope = await resolveTeacherAchievementScope(
      (session.user as any)?.id || "",
      (session.user as any)?.role || "",
      { email: session.user.email, name: session.user.name }
    )

    const result = await deleteTeacherAchievement(scope, id)
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode || 400 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error("[DELETE /api/teacher-achievements/[id]] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi xóa bản ghi thành tích." },
      { status: 500 }
    )
  }
}
