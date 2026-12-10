import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/db", () => ({
  prisma: {
    teacher: {
      findMany: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
  },
}))

import { prisma } from "@/lib/db"
import {
  assertActiveTeachers,
  assertActiveUsers,
  getActiveTeacherIdSet,
} from "./active-teacher-guard"

describe("active-teacher-guard", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("allows empty or nullish teacher ID lists without hitting DB", async () => {
    const res = await assertActiveTeachers([null, undefined, "", "   "])
    expect(res.ok).toBe(true)
    expect(prisma.teacher.findMany).not.toHaveBeenCalled()
  })

  it("allows ACTIVE teachers with ACTIVE user accounts", async () => {
    vi.mocked(prisma.teacher.findMany).mockResolvedValueOnce([
      {
        id: "t1",
        teacherCode: "GV001",
        teacherName: "Nguyen Van A",
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
    ] as any)

    const res = await assertActiveTeachers(["t1"])
    expect(res.ok).toBe(true)
    expect(res.inactive).toEqual([])
  })

  it("blocks INACTIVE (Off) teachers", async () => {
    vi.mocked(prisma.teacher.findMany).mockResolvedValueOnce([
      {
        id: "t1",
        teacherCode: "GV001",
        teacherName: "Nguyen Van A",
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
      {
        id: "t2",
        teacherCode: "GV002",
        teacherName: "Tran Thi Off",
        status: "INACTIVE",
        user: { status: "INACTIVE" },
      },
    ] as any)

    const res = await assertActiveTeachers(["t1", "t2"])
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toContain("Tran Thi Off (GV002)")
      expect(res.inactive).toHaveLength(1)
      expect(res.inactive[0].id).toBe("t2")
    }
  })

  it("blocks teacher when linked User account is INACTIVE even if Teacher.status is ACTIVE", async () => {
    vi.mocked(prisma.teacher.findMany).mockResolvedValueOnce([
      {
        id: "t3",
        teacherCode: "GV003",
        teacherName: "Le Van Desync",
        status: "ACTIVE",
        user: { status: "INACTIVE" },
      },
    ] as any)

    const res = await assertActiveTeachers(["t3"])
    expect(res.ok).toBe(false)
  })

  it("blocks User whose linked Teacher profile is INACTIVE (Off)", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      {
        id: "u1",
        fullName: "Pham Thi Off",
        email: "GV009",
        status: "ACTIVE",
        teacher: {
          teacherCode: "GV009",
          teacherName: "Pham Thi Off",
          status: "INACTIVE",
        },
      },
    ] as any)

    const res = await assertActiveUsers(["u1"])
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toContain("Pham Thi Off (GV009)")
    }
  })

  it("allows User with no Teacher profile when User.status is ACTIVE", async () => {
    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      {
        id: "u2",
        fullName: "Admin Staff",
        email: "admin@skylineschool.edu.vn",
        status: "ACTIVE",
        teacher: null,
      },
    ] as any)

    const res = await assertActiveUsers(["u2"])
    expect(res.ok).toBe(true)
  })

  it("getActiveTeacherIdSet returns only active teacher IDs", async () => {
    vi.mocked(prisma.teacher.findMany).mockResolvedValueOnce([{ id: "t1" }] as any)

    const set = await getActiveTeacherIdSet(["t1", "t2"])
    expect(set.has("t1")).toBe(true)
    expect(set.has("t2")).toBe(false)
  })
})
