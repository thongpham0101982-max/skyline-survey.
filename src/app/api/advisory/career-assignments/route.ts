import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { resolveAdvisoryCaller, isManagementRole } from "@/lib/advisory/rbac-guard"
import {
  ensureCareerGuidanceAssignmentTable,
  createCareerGuidanceAssignment,
  isPsychologyDepartmentTeacher,
  normalizeRow
} from "@/lib/advisory/career-guidance-assignments"

export const dynamic = "force-dynamic"

function jsonResponse(data: any, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

async function canManageCareerAssignments(caller: Awaited<ReturnType<typeof resolveAdvisoryCaller>>) {
  if (!caller.authenticated) return false
  if (isManagementRole(caller)) return true
  if (caller.teacherId) {
    const teacher = await prisma.teacher
      .findUnique({
        where: { id: caller.teacherId },
        include: { departmentRel: true }
      })
      .catch(() => null)
    const deptName = (teacher?.departmentRel?.name || "").toLowerCase()
    const deptCode = (teacher?.departmentRel?.code || "").toUpperCase()
    const pos = (teacher?.position || "").toUpperCase()
    if (
      deptCode.includes("TLHN") ||
      deptName.includes("tâm lý") ||
      deptName.includes("tlhn") ||
      deptName.includes("tham vấn") ||
      pos.includes("TTCM") ||
      pos.includes("TO_TRUONG")
    ) {
      return true
    }
  }
  return false
}

export async function GET(req: Request) {
  try {
    await ensureCareerGuidanceAssignmentTable()
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated) {
      return jsonResponse({ error: "Chưa đăng nhập hệ thống" }, 401)
    }

    const { searchParams } = new URL(req.url)
    let academicYearId = searchParams.get("academicYearId") || ""
    const includeOptions = searchParams.get("includeOptions") === "1"

    if (!academicYearId) {
      const activeY = await prisma.academicYear.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" }
      })
      academicYearId = activeY?.id || ""
    }

    const canManage = await canManageCareerAssignments(caller)

    const rows = academicYearId
      ? await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "CareerGuidanceAssignment"
           WHERE "academicYearId" = ? AND "status" = 'ACTIVE'
           ORDER BY "updatedAt" DESC`,
          academicYearId
        )
      : await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "CareerGuidanceAssignment"
           WHERE "status" = 'ACTIVE'
           ORDER BY "updatedAt" DESC`
        )

    const assignments = (rows || []).map(normalizeRow)
    const myAssignments = caller.teacherId
      ? assignments.filter(a => a.teacherId === caller.teacherId)
      : []

    let teachers: any[] = []
    let classes: any[] = []

    if (includeOptions) {
      const [teacherList, classList] = await Promise.all([
        prisma.teacher.findMany({
          where: { status: "ACTIVE" },
          include: {
            departmentRel: { select: { name: true, code: true } },
            departmentAssignments: {
              include: { department: { select: { name: true, code: true } } }
            },
            mainSubjectRel: { select: { subjectName: true, subjectCode: true } },
            TeachingAssignment: {
              include: { subject: { select: { subjectName: true, subjectCode: true } } }
            }
          },
          orderBy: { teacherName: "asc" }
        }),
        prisma.class.findMany({
          where: academicYearId ? { academicYearId } : undefined,
          include: {
            campus: { select: { campusName: true } },
            _count: {
              select: {
                students: { where: { status: { notIn: ["TRANSFERRED_OUT", "TRANSFERRED", "DROPPED"] } } }
              }
            }
          },
          orderBy: [{ grade: "asc" }, { className: "asc" }]
        })
      ])

      teachers = teacherList
        .filter(t => isPsychologyDepartmentTeacher(t))
        .map(t => ({
          id: t.id,
          teacherCode: t.teacherCode,
          teacherName: t.teacherName,
          departmentName:
            t.departmentRel?.name ||
            t.departmentAssignments?.find(da => da.department?.name)?.department?.name ||
            "Tổ Tâm lý – Hướng nghiệp",
          departmentCode: t.departmentRel?.code || "",
          position: t.position || ""
        }))

      classes = classList.map(c => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        campusName: c.campus?.campusName || "",
        studentCount: c._count.students
      }))
    }

    return jsonResponse({
      success: true,
      academicYearId,
      canManage,
      assignments,
      myAssignments,
      ...(includeOptions ? { teachers, classes } : {})
    })
  } catch (error: any) {
    console.error("[GET /api/advisory/career-assignments] Error:", error)
    return jsonResponse({ error: error?.message || "Lỗi tải danh sách phân công hướng nghiệp" }, 500)
  }
}

export async function POST(req: Request) {
  try {
    await ensureCareerGuidanceAssignmentTable()
    const caller = await resolveAdvisoryCaller()
    if (!(await canManageCareerAssignments(caller))) {
      return jsonResponse(
        { error: "Chỉ Quản trị viên / BGH hoặc Tổ Tâm lý – Hướng nghiệp mới có quyền phân công." },
        403
      )
    }

    const body = await req.json()
    const {
      academicYearId = "",
      teacherId,
      scopeType = "CLASS",
      classId = null,
      studentIds = [],
      onlyHolland = false,
      note = ""
    } = body

    if (!teacherId) {
      return jsonResponse({ error: "Vui lòng chọn Giáo viên phụ trách hướng nghiệp" }, 400)
    }

    const result = await createCareerGuidanceAssignment({
      academicYearId,
      teacherId,
      scopeType: scopeType === "STUDENT" ? "STUDENT" : "CLASS",
      classId,
      studentIds,
      onlyHolland: Boolean(onlyHolland),
      note: String(note || "").trim(),
      assignedByUserId: caller.userId,
      assignedByName: caller.actorName
    })

    return jsonResponse({
      success: true,
      message: `Đã phân công GV phụ trách hướng nghiệp (${result.scopeLabel}) và tự động gán ${result.syncedCount} học sinh vào tab Hướng nghiệp chuyên sâu.`,
      result
    })
  } catch (error: any) {
    console.error("[POST /api/advisory/career-assignments] Error:", error)
    return jsonResponse({ error: error?.message || "Lỗi lưu phân công hướng nghiệp" }, 500)
  }
}

export async function DELETE(req: Request) {
  try {
    await ensureCareerGuidanceAssignmentTable()
    const caller = await resolveAdvisoryCaller()
    if (!(await canManageCareerAssignments(caller))) {
      return jsonResponse({ error: "Không có quyền gỡ phân công hướng nghiệp" }, 403)
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return jsonResponse({ error: "Thiếu mã phân công (id)" }, 400)

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "CareerGuidanceAssignment" WHERE "id" = ? LIMIT 1`,
      id
    )
    const record = rows[0]
    if (!record) return jsonResponse({ error: "Không tìm thấy bản ghi phân công" }, 404)

    await prisma.$executeRawUnsafe(
      `UPDATE "CareerGuidanceAssignment" SET "status" = 'REMOVED', "updatedAt" = ? WHERE "id" = ?`,
      new Date().toISOString(),
      id
    )

    // Also remove LearningSupportAssignment links for this teacher & scope (preserve LearningSupportTarget & existing evaluation logs!)
    if (record.scopeType === "CLASS" && record.classId) {
      const studentsInClass = await prisma.student.findMany({
        where: { classId: record.classId },
        select: { id: true }
      })
      const sIds = studentsInClass.map(s => s.id)
      if (sIds.length > 0) {
        await prisma.learningSupportAssignment.deleteMany({
          where: {
            teacherId: record.teacherId,
            academicYearId: record.academicYearId,
            target: {
              supportType: "CAREER_INTENSIVE",
              studentId: { in: sIds }
            }
          }
        })
      }
    } else if (record.scopeType === "STUDENT" && record.studentId) {
      await prisma.learningSupportAssignment.deleteMany({
        where: {
          teacherId: record.teacherId,
          academicYearId: record.academicYearId,
          target: {
            supportType: "CAREER_INTENSIVE",
            studentId: record.studentId
          }
        }
      })
    }

    return jsonResponse({
      success: true,
      message: "Đã gỡ phân công hướng nghiệp (giữ nguyên nhật ký tư vấn đã ghi nhận)."
    })
  } catch (error: any) {
    console.error("[DELETE /api/advisory/career-assignments] Error:", error)
    return jsonResponse({ error: error?.message || "Lỗi gỡ phân công hướng nghiệp" }, 500)
  }
}
