import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized: Vui lòng đăng nhập" }, { status: 401 })
    }
    const userRole = ((session.user as any)?.role || "").toUpperCase().trim()
    const isAllowed = ["ADMIN", "ADMINISTRATOR", "SUPER_ADMIN", "SUPERADMIN"].includes(userRole)
    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden: Thao tác xóa dữ liệu học tập chỉ dành cho Quản trị viên cấp cao" }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const academicYearInput = String(body.academicYear || "").trim()
    if (!academicYearInput) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chỉ định năm học cần reset (academicYear)." },
        { status: 400 }
      )
    }

    // Find exact AcademicYear by id or name — never fall back to unscoped wipe
    const academicYear = await prisma.academicYear.findFirst({
      where: {
        OR: [
          { id: academicYearInput },
          { name: academicYearInput },
          { name: { contains: academicYearInput } },
        ],
      },
    })

    if (!academicYear) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy năm học "${academicYearInput}" — đã hủy thao tác để bảo vệ dữ liệu.` },
        { status: 404 }
      )
    }

    const students = await prisma.student.findMany({
      where: { academicYearId: academicYear.id },
      select: { id: true },
    })
    const studentIds = students.map((s) => s.id)

    if (studentIds.length === 0) {
      return NextResponse.json({
        success: true,
        message: `Năm học ${academicYear.name} không có học sinh nào — không có bản ghi KQHT nào bị xóa.`,
        deletedScoresCount: 0,
        deletedSummariesCount: 0,
      })
    }

    const [deletedScores, deletedSummaries] = await prisma.$transaction([
      prisma.studentTermScore.deleteMany({
        where: { studentId: { in: studentIds } },
      }),
      prisma.studentTermSummary.deleteMany({
        where: { studentId: { in: studentIds } },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: `Đã reset dữ liệu Kết quả Học tập (MOET) năm học ${academicYear.name}!`,
      deletedScoresCount: deletedScores.count,
      deletedSummariesCount: deletedSummaries.count,
    })
  } catch (error: any) {
    console.error("Error resetting KQHT data:", error)
    return NextResponse.json({
      success: false,
      message: "Lỗi reset dữ liệu KQHT: " + error.message
    }, { status: 500 })
  }
}
