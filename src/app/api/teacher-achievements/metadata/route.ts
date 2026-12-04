import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { resolveTeacherAchievementScope } from "@/lib/teacher-achievements/permissions"
import { getCompetencyCatalog } from "@/lib/teacher-achievements/service"
import {
  COACHING_ROLE_OPTIONS,
  SKY_LINE_LEVELS,
  SKY_LINE_SCOPES,
  SKY_LINE_TYPES,
  SO_NGANH_LEVELS,
  SO_NGANH_TYPES,
} from "@/lib/teacher-achievements/types"

export const dynamic = "force-dynamic"

export async function GET() {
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

    if (!scope.canRead) {
      return NextResponse.json({ error: "Bạn không có quyền truy cập." }, { status: 403 })
    }

    const teacherWhere: any = {}
    if (scope.roleTier === "TEACHER") {
      teacherWhere.id = scope.actorTeacherId || "__NONE__"
    } else if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
      teacherWhere.OR = [
        { campusId: { in: scope.allowedCampusIds } },
        ...(scope.actorTeacherId ? [{ id: scope.actorTeacherId }] : []),
      ]
    } else if (scope.roleTier === "DEPARTMENT_HEAD" && scope.allowedDepartmentIds.length > 0) {
      teacherWhere.OR = [
        { departmentId: { in: scope.allowedDepartmentIds } },
        { departmentAssignments: { some: { departmentId: { in: scope.allowedDepartmentIds } } } },
        ...(scope.actorTeacherId ? [{ id: scope.actorTeacherId }] : []),
      ]
    }

    const campusWhere: any = { status: "ACTIVE" }
    if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
      campusWhere.id = { in: scope.allowedCampusIds }
    }

    const deptWhere: any = { status: "ACTIVE" }
    if (scope.roleTier === "DEPARTMENT_HEAD" && scope.allowedDepartmentIds.length > 0) {
      deptWhere.id = { in: scope.allowedDepartmentIds }
    }

    const [academicYears, campuses, departments, teachers, competencies] = await Promise.all([
      prisma.academicYear.findMany({
        orderBy: { startDate: "desc" },
        select: { id: true, name: true, status: true, startDate: true, endDate: true },
      }),
      prisma.campus.findMany({
        where: campusWhere,
        orderBy: { campusCode: "asc" },
        select: { id: true, campusCode: true, campusName: true },
      }),
      prisma.department.findMany({
        where: deptWhere,
        orderBy: { name: "asc" },
        select: { id: true, code: true, name: true },
      }),
      prisma.teacher.findMany({
        where: teacherWhere,
        orderBy: { teacherName: "asc" },
        select: {
          id: true,
          teacherCode: true,
          teacherName: true,
          campusId: true,
          departmentId: true,
          status: true,
        },
        take: 1500,
      }),
      getCompetencyCatalog(),
    ])

    const activeAcademicYear = academicYears.find((y) => y.status === "ACTIVE") || academicYears[0] || null

    return NextResponse.json({
      scope,
      activeAcademicYearId: activeAcademicYear?.id || "",
      academicYears,
      campuses,
      departments,
      teachers,
      competencies,
      catalogs: {
        soNganhTypes: SO_NGANH_TYPES,
        skyLineTypes: SKY_LINE_TYPES,
        soNganhLevels: SO_NGANH_LEVELS,
        skyLineLevels: SKY_LINE_LEVELS,
        skyLineScopes: SKY_LINE_SCOPES,
        coachingRoles: COACHING_ROLE_OPTIONS,
      },
    })
  } catch (err: any) {
    console.error("[GET /api/teacher-achievements/metadata] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Lỗi tải danh mục thành tích giáo viên." },
      { status: 500 }
    )
  }
}
