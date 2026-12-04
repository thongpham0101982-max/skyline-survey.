import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import {
  buildTtcmAchievementEmailPreview,
  canSendTtcmNotification,
  sendTtcmAchievementEmails,
} from "@/lib/teacher-achievements/emailService"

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
    if (!canSendTtcmNotification(scope)) {
      return NextResponse.json(
        { error: "Chỉ Ban KT&ĐBCL / Quản trị hoặc Giám đốc Cơ sở được sử dụng chức năng gửi email đến TTCM." },
        { status: 403 }
      )
    }

    const sp = req.nextUrl.searchParams
    const academicYearId = sp.get("academicYearId") || ""
    if (!academicYearId || academicYearId === "ALL") {
      return NextResponse.json({ error: "Vui lòng chọn một Năm học cụ thể." }, { status: 400 })
    }

    const data = await buildTtcmAchievementEmailPreview(scope, {
      academicYearId,
      campusId: sp.get("campusId") || undefined,
      departmentId: sp.get("departmentId") || undefined,
      deadlineDate: sp.get("deadlineDate") || undefined,
      customNote: sp.get("customNote") || undefined,
    })

    return NextResponse.json(data)
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/notify-ttcm] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tải bản xem trước email TTCM." },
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

    const scope = await resolveTeacherAchievementScope(
      (session.user as any)?.id || "",
      (session.user as any)?.role || "",
      { email: session.user.email, name: session.user.name }
    )
    if (!canSendTtcmNotification(scope)) {
      return NextResponse.json(
        { error: "Bạn không có quyền gửi email thông báo đến TTCM." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const academicYearId = String(body?.academicYearId || "").trim()
    const departmentIds: string[] = Array.isArray(body?.departmentIds)
      ? body.departmentIds.map(String).filter(Boolean)
      : []

    if (!academicYearId || academicYearId === "ALL") {
      return NextResponse.json({ error: "Vui lòng chọn năm học." }, { status: 400 })
    }
    if (departmentIds.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất một Tổ chuyên môn để gửi email." },
        { status: 400 }
      )
    }

    const result = await sendTtcmAchievementEmails(scope, {
      academicYearId,
      campusId: body?.campusId || null,
      departmentIds,
      deadlineDate: body?.deadlineDate || null,
      customNote: body?.customNote || null,
      ccEmails: body?.ccEmails || null,
      extraEmailsByDept: body?.extraEmailsByDept || undefined,
      selectedEmailsByDept: body?.selectedEmailsByDept || undefined,
    })

    return NextResponse.json(result)
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements/notify-ttcm] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi gửi email đến TTCM." },
      { status: 500 }
    )
  }
}
