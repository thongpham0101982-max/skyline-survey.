import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { transitionTeacherAchievementStatus } from "@/lib/teacher-achievements/service"

export const dynamic = "force-dynamic"

export async function POST(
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
    const action = String(body?.action || "").trim() as "SUBMIT" | "CONFIRM" | "RETURN_TO_DRAFT"
    const reason = body?.reason ? String(body.reason) : null

    const result = await transitionTeacherAchievementStatus(scope, id, action, reason)
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode || 400 })
    }

    return NextResponse.json({ item: result.item })
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements/[id]/status] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi chuyển trạng thái thành tích." },
      { status: 500 }
    )
  }
}
