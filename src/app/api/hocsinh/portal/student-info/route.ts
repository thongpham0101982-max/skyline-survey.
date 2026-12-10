import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getDefaultAcademicYear } from "@/lib/academicYear"
import { checkRateLimit } from "@/lib/security-guard"
import { buildSignedStudentPhotoUrl } from "@/lib/student-photo-access"
import fs from "fs"
import path from "path"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1"
    const rate = checkRateLimit(`student-photo-lookup:${clientIp}`, 30, 15 * 60 * 1000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Quá nhiều yêu cầu tra cứu. Vui lòng thử lại sau ít phút." },
        { status: 429 }
      )
    }

    const { searchParams } = new URL(req.url)
    const studentCode = searchParams.get("studentCode")?.trim()
    const dateOfBirth = searchParams.get("dateOfBirth")?.trim()

    if (!studentCode) {
      return NextResponse.json({ error: "Thiếu Mã học sinh." }, { status: 400 })
    }

    // 1. Check if portal is open
    const portalOpenConfig = await prisma.assessmentConfig.findFirst({
      where: { categoryType: "SYSTEM_SETTING", code: "STUDENT_PHOTO_PORTAL_OPEN" }
    })
    if (!portalOpenConfig || portalOpenConfig.name !== "true") {
      return NextResponse.json({ error: "Cổng thu nhận ảnh hồ sơ hiện đang đóng." }, { status: 403 })
    }

    // Get portal notes for instructions
    const portalNotesConfig = await prisma.assessmentConfig.findFirst({
      where: { categoryType: "SYSTEM_SETTING", code: "STUDENT_PHOTO_PORTAL_NOTES" }
    })
    const notes = portalNotesConfig?.name || ""

    // 2. Query Student
    const defaultYear = await getDefaultAcademicYear(prisma)
    let student = await prisma.student.findFirst({
      where: { 
        studentCode,
        ...(defaultYear ? { academicYearId: defaultYear.id } : {})
      },
      include: {
        class: true,
        campus: true,
        academicYear: true
      }
    })
    
    if (!student) {
      const allStudents = await prisma.student.findMany({
        where: { studentCode },
        include: {
          class: true,
          campus: true,
          academicYear: true
        }
      })
      if (allStudents.length > 0) {
        allStudents.sort((a, b) => {
          const dateA = a.academicYear?.startDate ? new Date(a.academicYear.startDate).getTime() : 0
          const dateB = b.academicYear?.startDate ? new Date(b.academicYear.startDate).getTime() : 0
          return dateB - dateA
        })
        student = allStudents[0]
      }
    }

    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy học sinh với mã này." }, { status: 404 })
    }

    // 3. Always require Date of Birth verification to prevent unauthenticated PII enumeration
    if (!dateOfBirth) {
      return NextResponse.json({ error: "Vui lòng cung cấp ngày sinh để xác thực." }, { status: 400 })
    }
    if (!student.dateOfBirth) {
      return NextResponse.json(
        { error: "Hồ sơ học sinh chưa có ngày sinh để xác thực. Vui lòng liên hệ Giáo vụ hoặc GVCN." },
        { status: 403 }
      )
    }
    const dbDate = new Date(student.dateOfBirth)
    const inputDate = new Date(dateOfBirth)
    if (isNaN(inputDate.getTime())) {
      return NextResponse.json({ error: "Ngày sinh không hợp lệ." }, { status: 400 })
    }
    const dbDateStr = `${dbDate.getFullYear()}-${String(dbDate.getMonth() + 1).padStart(2, '0')}-${String(dbDate.getDate()).padStart(2, '0')}`
    const inputDateStr = `${inputDate.getFullYear()}-${String(inputDate.getMonth() + 1).padStart(2, '0')}-${String(inputDate.getDate()).padStart(2, '0')}`

    if (dbDateStr !== inputDateStr) {
      return NextResponse.json({ error: "Ngày sinh không chính xác." }, { status: 400 })
    }

    // 4. Check if student already has a photo in DB or local
    const photo = await prisma.studentPhoto.findUnique({
      where: { studentId: student.id }
    }).catch(() => null)

    let hasPhoto = !!photo
    if (!hasPhoto) {
      try {
        const uploadDir = path.join(process.cwd(), "public", "uploads", "students")
        const filePath = path.join(uploadDir, `${student.id}.jpg`)
        hasPhoto = fs.existsSync(filePath)
      } catch (e) {}
    }
    const photoUrl = hasPhoto ? buildSignedStudentPhotoUrl(student.id) : null


    return NextResponse.json({
      studentId: student.id,
      studentCode: student.studentCode,
      studentName: student.studentName,
      className: student.class?.className || "",
      campusName: student.campus?.campusName || "",
      hasPhoto,
      photoUrl,
      notes
    })
  } catch (error: any) {
    console.error("GET Student Info Error:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
