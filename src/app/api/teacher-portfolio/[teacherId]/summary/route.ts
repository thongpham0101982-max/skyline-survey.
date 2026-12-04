import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { PortfolioAccessError, saveOrLockTeacherSummary } from "@/lib/teacher-portfolio/detailService"
import type { PortfolioSemesterFilter } from "@/lib/teacher-portfolio/types"

export const dynamic = "force-dynamic"

export async function POST(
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

    const body = await request.json()
    const academicYearId = String(body.academicYearId || "").trim()
    if (!academicYearId) {
      return NextResponse.json({ error: "Thiếu năm học áp dụng." }, { status: 400 })
    }

    const semester: PortfolioSemesterFilter =
      body.semester === "HK1" || body.semester === "HK2" ? body.semester : "ALL"
    const action =
      body.action === "LOCK" || body.action === "REVISE_LOCKED" ? body.action : "SAVE_DRAFT"

    const summary = await saveOrLockTeacherSummary({
      teacherId,
      academicYearId,
      semester,
      strengths: String(body.strengths || ""),
      improvements: String(body.improvements || ""),
      nextGoals: String(body.nextGoals || ""),
      action,
      revisionReason: body.revisionReason ? String(body.revisionReason) : undefined,
      scope,
    })

    return NextResponse.json({ ok: true, summary })
  } catch (error: any) {
    if (error instanceof PortfolioAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode })
    }
    console.error("[POST /api/teacher-portfolio/[teacherId]/summary] Error:", error)
    return NextResponse.json(
      { error: error?.message || "Lỗi lưu nhận xét tổng kết." },
      { status: 500 }
    )
  }
}
