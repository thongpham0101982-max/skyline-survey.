import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { generateImportErrorFileBuffer } from "@/lib/teacher-achievements/excelService"
import type { ImportPreviewRow } from "@/lib/teacher-achievements/types"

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
      return NextResponse.json({ error: "Bạn không có quyền tải file lỗi." }, { status: 403 })
    }

    const body = await req.json()
    const previewToken = String(body?.previewToken || "").trim()
    if (!previewToken) {
      return NextResponse.json({ error: "Thiếu previewToken." }, { status: 400 })
    }

    const pAny = prisma as any
    const logs: any[] = await pAny
      .$queryRawUnsafe(
        `SELECT * FROM "teacher_achievement_import_logs" WHERE "previewToken" = ? LIMIT 1`,
        previewToken
      )
      .catch(() => [])
    const log = logs?.[0]
    if (!log) {
      return NextResponse.json({ error: "Không tìm thấy phiên xem trước." }, { status: 404 })
    }
    if (String(log.actorUserId) !== scope.userId && scope.roleTier !== "SYSTEM_QA_EXEC") {
      return NextResponse.json({ error: "Không có quyền tải file lỗi của tài khoản khác." }, { status: 403 })
    }

    const rows: ImportPreviewRow[] = JSON.parse(String(log.previewPayloadJson || "[]"))
    const buffer = generateImportErrorFileBuffer(rows)
    const fileName = `Loi_Nhap_Thanh_Tich_GV_${log.batchCode}.xlsx`

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (err: any) {
    console.error("[POST /api/teacher-achievements/import/error-file] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi xuất file lỗi Excel." },
      { status: 500 }
    )
  }
}
