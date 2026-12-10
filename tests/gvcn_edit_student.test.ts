import { describe, it, expect, vi, beforeEach } from "vitest"

const mockAuth = vi.fn()
const mockClassFindUnique = vi.fn()
const mockTeacherFindUnique = vi.fn()
const mockStudentFindUnique = vi.fn()
const mockStudentUpdate = vi.fn()
const mockLogActivity = vi.fn()
const mockSyncAssessment = vi.fn()
const mockRevalidatePath = vi.fn()

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}))

vi.mock("@/lib/db", () => ({
  prisma: {
    class: { findUnique: (...args: any[]) => mockClassFindUnique(...args) },
    teacher: { findUnique: (...args: any[]) => mockTeacherFindUnique(...args) },
    student: {
      findUnique: (...args: any[]) => mockStudentFindUnique(...args),
      update: (...args: any[]) => mockStudentUpdate(...args),
    },
  },
}))

vi.mock("@/lib/audit", () => ({
  logActivity: (...args: any[]) => mockLogActivity(...args),
}))

vi.mock("next/cache", () => ({
  revalidatePath: (...args: any[]) => mockRevalidatePath(...args),
}))

vi.mock("@/app/admin/classes/[id]/actions", () => ({
  syncAssessmentStudentInfoWithMasterAction: (...args: any[]) => mockSyncAssessment(...args),
}))

import { updateHomeroomStudentBasicInfoAction } from "@/app/teacher/classes/[id]/actions"

describe("updateHomeroomStudentBasicInfoAction — GVCN chỉnh sửa học sinh lớp chủ nhiệm", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("từ chối khi chưa đăng nhập", async () => {
    mockAuth.mockResolvedValue(null)
    const res = await updateHomeroomStudentBasicInfoAction({
      classId: "cls-1",
      studentId: "stu-1",
      studentName: "Nguyễn Thục Anh",
      gender: "Nữ",
      dateOfBirth: "2019-11-18",
    })
    expect(res.success).toBe(false)
    expect(mockStudentUpdate).not.toHaveBeenCalled()
  })

  it("từ chối giáo viên không phải GVCN của lớp", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u-2", role: "TEACHER", email: "gvbm@skyline.edu" } })
    mockClassFindUnique.mockResolvedValue({
      id: "cls-1",
      className: "2.2INT_CS5",
      homeroomTeacherId: "teacher-gvcn-1",
    })
    mockTeacherFindUnique.mockResolvedValue({ id: "teacher-other-2" })

    const res = await updateHomeroomStudentBasicInfoAction({
      classId: "cls-1",
      studentId: "stu-1",
      studentName: "Nguyễn Thục Anh",
      gender: "Nữ",
      dateOfBirth: "2019-11-18",
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain("không có quyền")
    expect(mockStudentUpdate).not.toHaveBeenCalled()
  })

  it("chặn IDOR khi GVCN sửa học sinh không thuộc lớp mình chủ nhiệm", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u-1", role: "TEACHER", email: "gvcn@skyline.edu" } })
    mockClassFindUnique.mockResolvedValue({
      id: "cls-1",
      className: "2.2INT_CS5",
      homeroomTeacherId: "teacher-gvcn-1",
    })
    mockTeacherFindUnique.mockResolvedValue({ id: "teacher-gvcn-1" })
    mockStudentFindUnique.mockResolvedValue({
      id: "stu-other",
      classId: "cls-OTHER",
      studentCode: "0601050999",
      studentName: "Học sinh lớp khác",
      gender: "Nam",
      dateOfBirth: null,
    })

    const res = await updateHomeroomStudentBasicInfoAction({
      classId: "cls-1",
      studentId: "stu-other",
      studentName: "Học sinh lớp khác",
      gender: "Nữ",
      dateOfBirth: "2019-11-18",
    })
    expect(res.success).toBe(false)
    expect(res.error).toContain("không thuộc lớp chủ nhiệm")
    expect(mockStudentUpdate).not.toHaveBeenCalled()
  })

  it("cho phép GVCN cập nhật Họ tên, Giới tính, Ngày sinh chuẩn hóa và ghi AuditLog", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u-1", role: "TEACHER", email: "gvcn@skyline.edu" } })
    mockClassFindUnique.mockResolvedValue({
      id: "cls-1",
      className: "2.2INT_CS5",
      homeroomTeacherId: "teacher-gvcn-1",
    })
    mockTeacherFindUnique.mockResolvedValue({ id: "teacher-gvcn-1" })
    mockStudentFindUnique.mockResolvedValue({
      id: "stu-1",
      classId: "cls-1",
      studentCode: "0601050463",
      studentName: "nguyễn thục anh",
      gender: "Nam",
      dateOfBirth: null,
    })
    mockStudentUpdate.mockResolvedValue({
      id: "stu-1",
      studentCode: "0601050463",
      studentName: "Nguyễn Thục Anh",
      gender: "Nữ",
      dateOfBirth: new Date("2019-11-18T00:00:00.000Z"),
    })

    const res = await updateHomeroomStudentBasicInfoAction({
      classId: "cls-1",
      studentId: "stu-1",
      studentName: "  nguyễn   thục anh ",
      gender: "nu",
      dateOfBirth: "2019-11-18",
    })

    expect(res.success).toBe(true)
    expect(res.student).toEqual({
      id: "stu-1",
      studentName: "Nguyễn Thục Anh",
      gender: "Nữ",
      dateOfBirth: "2019-11-18T00:00:00.000Z",
    })
    expect(mockStudentUpdate).toHaveBeenCalledWith({
      where: { id: "stu-1" },
      data: {
        studentName: "Nguyễn Thục Anh",
        gender: "Nữ",
        dateOfBirth: new Date("2019-11-18T00:00:00.000Z"),
      },
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        gender: true,
        dateOfBirth: true,
      },
    })
    expect(mockLogActivity).toHaveBeenCalledTimes(1)
    expect(mockSyncAssessment).toHaveBeenCalledTimes(1)
    expect(mockRevalidatePath).toHaveBeenCalledWith("/teacher/classes/cls-1")
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/classes/cls-1")
  })
})
