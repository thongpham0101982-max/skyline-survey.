"use server"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { logActivity } from "@/lib/audit"
import { revalidatePath } from "next/cache"
import { normalizePersonName } from "@/lib/nameNormalizer"
import { normalizeGenderValue } from "@/lib/genderNormalizer"
import { syncAssessmentStudentInfoWithMasterAction } from "@/app/admin/classes/[id]/actions"

export interface UpdateHomeroomStudentInput {
  classId: string
  studentId: string
  studentName: string
  gender: string | null
  dateOfBirth: string | null
}

export async function updateHomeroomStudentBasicInfoAction(input: UpdateHomeroomStudentInput) {
  try {
    const session = await auth()
    const user = session?.user as any
    const userId = user?.id
    const role = String(user?.role || "").toUpperCase()

    if (!userId) {
      return { success: false, error: "Vui lòng đăng nhập lại để thực hiện thao tác này." }
    }

    const classId = String(input.classId || "").trim()
    const studentId = String(input.studentId || "").trim()
    const rawName = String(input.studentName || "").trim()

    if (!classId || !studentId) {
      return { success: false, error: "Thiếu thông tin lớp học hoặc học sinh." }
    }

    if (!rawName || rawName.length < 2) {
      return { success: false, error: "Họ và tên học sinh không được để trống." }
    }

    // 1. Kiểm tra lớp học & quyền GVCN (hoặc Admin)
    const classInfo = await prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, className: true, homeroomTeacherId: true },
    })

    if (!classInfo) {
      return { success: false, error: "Không tìm thấy lớp học." }
    }

    const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN"
    let isGVCNOfThisClass = false

    if (!isAdmin) {
      const teacher = await prisma.teacher.findUnique({
        where: { userId },
        select: { id: true },
      })
      if (teacher && classInfo.homeroomTeacherId) {
        isGVCNOfThisClass =
          classInfo.homeroomTeacherId === teacher.id ||
          classInfo.homeroomTeacherId.includes(teacher.id)
      }
    }

    if (!isAdmin && !isGVCNOfThisClass) {
      return {
        success: false,
        error: "Bạn không có quyền chỉnh sửa học sinh của lớp này (chỉ GVCN lớp được phép).",
      }
    }

    // 2. Kiểm tra học sinh thuộc đúng lớp này (chống IDOR)
    const existingStudent = await prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        classId: true,
        studentCode: true,
        studentName: true,
        gender: true,
        dateOfBirth: true,
      },
    })

    if (!existingStudent || existingStudent.classId !== classId) {
      return { success: false, error: "Học sinh không thuộc lớp chủ nhiệm này." }
    }

    // 3. Chuẩn hóa dữ liệu
    const normalizedName = normalizePersonName(rawName)
    const normalizedGender = normalizeGenderValue(input.gender)

    let parsedDob: Date | null = null
    if (input.dateOfBirth && String(input.dateOfBirth).trim() !== "") {
      const dobStr = String(input.dateOfBirth).trim()
      const isoMatch = dobStr.match(/^(\d{4})-(\d{2})-(\d{2})/)
      if (isoMatch) {
        parsedDob = new Date(
          Date.UTC(
            parseInt(isoMatch[1], 10),
            parseInt(isoMatch[2], 10) - 1,
            parseInt(isoMatch[3], 10)
          )
        )
      } else {
        const dt = new Date(dobStr)
        if (isNaN(dt.getTime())) {
          return { success: false, error: "Ngày sinh không hợp lệ." }
        }
        parsedDob = dt
      }
    }

    // 4. Cập nhật CSDL
    const updated = await prisma.student.update({
      where: { id: studentId },
      data: {
        studentName: normalizedName,
        gender: normalizedGender,
        dateOfBirth: parsedDob,
      },
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        gender: true,
        dateOfBirth: true,
      },
    })

    // 5. Đồng bộ thông tin sang hồ sơ khảo sát đầu vào (nếu có) & ghi AuditLog
    await syncAssessmentStudentInfoWithMasterAction(
      existingStudent.studentCode,
      normalizedName,
      normalizedGender,
      parsedDob
    )

    await logActivity(
      userId,
      user?.email || user?.name || "TEACHER",
      "GVCN_UPDATE_STUDENT_PROFILE",
      "Student",
      studentId,
      {
        studentName: existingStudent.studentName,
        gender: existingStudent.gender,
        dateOfBirth: existingStudent.dateOfBirth,
      },
      {
        studentName: updated.studentName,
        gender: updated.gender,
        dateOfBirth: updated.dateOfBirth,
        classId,
        className: classInfo.className,
      }
    )

    revalidatePath(`/teacher/classes/${classId}`)
    revalidatePath(`/admin/classes/${classId}`)

    return {
      success: true,
      student: {
        id: updated.id,
        studentName: updated.studentName,
        gender: updated.gender,
        dateOfBirth: updated.dateOfBirth ? updated.dateOfBirth.toISOString() : null,
      },
    }
  } catch (err: any) {
    console.error("updateHomeroomStudentBasicInfoAction error:", err)
    return {
      success: false,
      error: err?.message || "Lỗi hệ thống khi lưu thông tin học sinh.",
    }
  }
}
