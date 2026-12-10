import { prisma } from "@/lib/db"

export interface InactiveTeacherInfo {
  id: string
  teacherCode: string
  teacherName: string
  status: string
}

export interface InactiveUserInfo {
  id: string
  fullName: string
  email: string
  status: string
  teacherStatus?: string | null
}

export type ActiveGuardResult<T> =
  | { ok: true; inactive: [] }
  | { ok: false; error: string; inactive: T[] }

/**
 * Prisma where filter for active users (excludes users who are INACTIVE or linked to an Off/INACTIVE teacher).
 */
export const ACTIVE_USER_ASSIGNABLE_WHERE = {
  status: "ACTIVE",
  OR: [{ teacher: null }, { teacher: { status: "ACTIVE" } }],
} as const

/**
 * Prisma where filter for active teachers (excludes teachers who are Off/INACTIVE).
 */
export const ACTIVE_TEACHER_WHERE = {
  status: "ACTIVE",
} as const

function normalizeIds(ids: Array<string | null | undefined>): string[] {
  return Array.from(
    new Set(
      ids
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0)
    )
  )
}

/**
 * Validate that all provided Teacher IDs exist (if found) with status === "ACTIVE"
 * and their linked User (if any) is also ACTIVE.
 * Rejects any teacher whose status is Off (not "ACTIVE").
 */
export async function assertActiveTeachers(
  teacherIds: Array<string | null | undefined>
): Promise<ActiveGuardResult<InactiveTeacherInfo>> {
  const uniqueIds = normalizeIds(teacherIds)
  if (uniqueIds.length === 0) {
    return { ok: true, inactive: [] }
  }

  const teachers = await prisma.teacher.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      teacherCode: true,
      teacherName: true,
      status: true,
      user: { select: { status: true } },
    },
  })

  const inactive: InactiveTeacherInfo[] = teachers
    .filter((t) => t.status !== "ACTIVE" || (t.user && t.user.status !== "ACTIVE"))
    .map((t) => ({
      id: t.id,
      teacherCode: t.teacherCode,
      teacherName: t.teacherName,
      status: t.status !== "ACTIVE" ? t.status : t.user?.status || "INACTIVE",
    }))

  if (inactive.length > 0) {
    const names = inactive.map((t) => `${t.teacherName} (${t.teacherCode})`).join(", ")
    return {
      ok: false,
      error: `Không thể gán hoặc phân công nhiệm vụ cho giáo viên đang ở trạng thái Off (ngừng hoạt động): ${names}.`,
      inactive,
    }
  }

  return { ok: true, inactive: [] }
}

/**
 * Validate that all provided User IDs have User.status === "ACTIVE" and,
 * if linked to a Teacher profile, Teacher.status === "ACTIVE".
 */
export async function assertActiveUsers(
  userIds: Array<string | null | undefined>
): Promise<ActiveGuardResult<InactiveUserInfo>> {
  const uniqueIds = normalizeIds(userIds)
  if (uniqueIds.length === 0) {
    return { ok: true, inactive: [] }
  }

  const users = await prisma.user.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      fullName: true,
      email: true,
      status: true,
      teacher: {
        select: {
          teacherCode: true,
          teacherName: true,
          status: true,
        },
      },
    },
  })

  const inactive: InactiveUserInfo[] = users
    .filter((u) => u.status !== "ACTIVE" || (u.teacher && u.teacher.status !== "ACTIVE"))
    .map((u) => ({
      id: u.id,
      fullName: u.teacher?.teacherName || u.fullName,
      email: u.teacher?.teacherCode || u.email,
      status: u.status,
      teacherStatus: u.teacher?.status ?? null,
    }))

  if (inactive.length > 0) {
    const names = inactive.map((u) => `${u.fullName} (${u.email})`).join(", ")
    return {
      ok: false,
      error: `Không thể gán hoặc phân công nhiệm vụ cho giáo viên/nhân sự đang ở trạng thái Off (ngừng hoạt động): ${names}.`,
      inactive,
    }
  }

  return { ok: true, inactive: [] }
}

/**
 * Return the subset of Teacher IDs that are currently ACTIVE (for safe bulk clone/copy operations).
 */
export async function getActiveTeacherIdSet(
  teacherIds: Array<string | null | undefined>
): Promise<Set<string>> {
  const uniqueIds = normalizeIds(teacherIds)
  if (uniqueIds.length === 0) {
    return new Set()
  }

  const activeTeachers = await prisma.teacher.findMany({
    where: {
      id: { in: uniqueIds },
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
    select: { id: true },
  })

  return new Set(activeTeachers.map((t) => t.id))
}
