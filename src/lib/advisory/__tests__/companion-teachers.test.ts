import { describe, it, expect, vi, beforeEach } from "vitest"

const mockPrisma = vi.hoisted(() => ({
  teachingAssignment: { findMany: vi.fn() },
  specialTeachingAssignment: { findMany: vi.fn() },
  ctqtTeachingAssignment: { findMany: vi.fn() },
  teacherClassAssignment: { findMany: vi.fn() },
  class: { findUnique: vi.fn() },
  teacher: { findMany: vi.fn() }
}))

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }))

import { getClassSubjectTeachers, getTlhnTeachers } from "../companion-teachers"

describe("companion-teachers", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrisma.teachingAssignment.findMany.mockResolvedValue([])
    mockPrisma.specialTeachingAssignment.findMany.mockResolvedValue([])
    mockPrisma.ctqtTeachingAssignment.findMany.mockResolvedValue([])
    mockPrisma.teacherClassAssignment.findMany.mockResolvedValue([])
    mockPrisma.class.findUnique.mockResolvedValue(null)
    mockPrisma.teacher.findMany.mockResolvedValue([])
  })

  it("merges MOET, Special, and CTQT teaching assignments and deduplicates", async () => {
    mockPrisma.teachingAssignment.findMany.mockResolvedValue([
      {
        subjectId: "sub-toan",
        teacher: {
          id: "t1",
          teacherCode: "GV001",
          teacherName: "Nguyễn Văn A",
          email: "a@skylineschool.edu.vn",
          status: "ACTIVE",
          user: { email: "a@skylineschool.edu.vn" }
        },
        subject: { id: "sub-toan", subjectCode: "TOAN", subjectName: "Toán" }
      },
      // duplicate semester row
      {
        subjectId: "sub-toan",
        teacher: {
          id: "t1",
          teacherCode: "GV001",
          teacherName: "Nguyễn Văn A",
          email: "a@skylineschool.edu.vn",
          status: "ACTIVE",
          user: { email: "a@skylineschool.edu.vn" }
        },
        subject: { id: "sub-toan", subjectCode: "TOAN", subjectName: "Toán" }
      }
    ])

    mockPrisma.specialTeachingAssignment.findMany.mockResolvedValue([
      {
        subjectId: "spec-hn",
        teacher: {
          id: "t2",
          teacherCode: "GV002",
          teacherName: "Trần Thị B",
          email: null,
          status: "ACTIVE",
          user: { email: "b@skylineschool.edu.vn" }
        },
        subject: { id: "spec-hn", code: "HN", name: "Hướng nghiệp" }
      }
    ])

    mockPrisma.ctqtTeachingAssignment.findMany.mockResolvedValue([
      {
        subjectCode: "ENG",
        primaryTeacher: {
          id: "t3",
          teacherCode: "GV003",
          teacherName: "John Doe",
          email: "john@skylineschool.edu.vn",
          status: "ACTIVE",
          user: null
        },
        delegatedTeacher: null
      }
    ])

    const list = await getClassSubjectTeachers("cls-12-1")
    expect(list).toHaveLength(3)
    expect(list.map(x => `${x.subjectName} — ${x.teacherName}`)).toEqual([
      "Hướng nghiệp — Trần Thị B",
      "Tiếng Anh CTQT (ENG) — John Doe",
      "Toán — Nguyễn Văn A"
    ])
    expect(list[0].teacherEmail).toBe("b@skylineschool.edu.vn")
  })

  it("returns active TLHN teachers with TTCM sorted first", async () => {
    mockPrisma.teacher.findMany.mockResolvedValue([
      {
        id: "tl-2",
        teacherCode: "TL02",
        teacherName: "Lê Tâm Lý",
        email: "le@skylineschool.edu.vn",
        position: "GV",
        positions: null,
        departmentRel: { id: "d1", code: "TO_TLHN", name: "Tổ Tâm lý – Hướng nghiệp" },
        departmentAssignments: [],
        user: { email: "le@skylineschool.edu.vn" }
      },
      {
        id: "tl-1",
        teacherCode: "TL01",
        teacherName: "Phạm Tổ Trưởng",
        email: "pham@skylineschool.edu.vn",
        position: "TTCM",
        positions: "TTCM",
        departmentRel: { id: "d1", code: "TO_TLHN", name: "Tổ Tâm lý – Hướng nghiệp" },
        departmentAssignments: [],
        user: { email: "pham@skylineschool.edu.vn" }
      }
    ])

    const list = await getTlhnTeachers()
    expect(list).toHaveLength(2)
    expect(list[0].teacherName).toBe("Phạm Tổ Trưởng")
    expect(list[0].roleLabel).toContain("TTCM")
    expect(list[1].teacherName).toBe("Lê Tâm Lý")
  })
})
