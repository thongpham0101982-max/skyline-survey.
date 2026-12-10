import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { resolveRewardAccessContext } from "@/lib/rewards/access"
import { resolveAchievementLevelLabel } from "@/lib/achievementFormatters"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveRewardAccessContext()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    if (!ctx.canReadRewards) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId")?.trim() || ""
    const campusId = searchParams.get("campusId")?.trim() || ""
    const classId = searchParams.get("classId")?.trim() || ""
    const semester = (searchParams.get("semester")?.trim().toUpperCase() || "CN") as
      | "CN"
      | "HK2"
      | "HK1"
    const q = searchParams.get("q")?.trim() || ""
    const mode = searchParams.get("mode")?.trim() || "students"

    if (campusId && !ctx.canAccessSystemScope && !ctx.allowedCampusIds.includes(campusId)) {
      return NextResponse.json({ error: "Forbidden: Ngoài phạm vi cơ sở được cấp" }, { status: 403 })
    }

    const campusFilter = campusId
      ? { campusId }
      : ctx.canAccessSystemScope
        ? {}
        : { campusId: { in: ctx.allowedCampusIds.length > 0 ? ctx.allowedCampusIds : ["__NONE__"] } }

    if (mode === "achievements") {
      const records = await prisma.studentAchievement.findMany({
        where: {
          achievement: academicYearId ? { academicYearId } : undefined,
          student: {
            ...campusFilter,
            ...(classId ? { classId } : {}),
            ...(q
              ? {
                  OR: [
                    { studentName: { contains: q } },
                    { studentCode: { contains: q } },
                  ],
                }
              : {}),
          },
        },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              studentName: true,
              class: { select: { className: true } },
              campus: { select: { campusName: true } },
            },
          },
          achievement: {
            include: {
              exam: {
                include: { category: true, round: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 80,
      })

      return NextResponse.json({
        achievements: records.map((r) => ({
          id: r.id,
          studentId: r.studentId,
          studentCode: r.student.studentCode,
          studentName: r.student.studentName,
          className: r.student.class?.className || "",
          campusName: r.student.campus?.campusName || "",
          awardTitle:
            r.achievement.name?.trim() ||
            resolveAchievementLevelLabel(r.achievement.level, r.achievement.category),
          examName: r.achievement.exam?.name || null,
          examLevel:
            r.achievement.exam?.round?.name || r.achievement.exam?.category?.name || null,
        })),
      })
    }

    // Fetch visible campuses & classes in scope for class-based selection
    const [campuses, classes] = await Promise.all([
      prisma.campus.findMany({
        where: ctx.canAccessSystemScope
          ? {}
          : { id: { in: ctx.allowedCampusIds.length > 0 ? ctx.allowedCampusIds : ["__NONE__"] } },
        select: { id: true, campusCode: true, campusName: true },
        orderBy: { campusName: "asc" },
      }),
      prisma.class.findMany({
        where: {
          ...(academicYearId ? { academicYearId } : {}),
          ...campusFilter,
        },
        select: {
          id: true,
          className: true,
          grade: true,
          level: true,
          campusId: true,
          campus: { select: { campusName: true } },
          _count: { select: { students: true } },
        },
        orderBy: [{ grade: "asc" }, { className: "asc" }],
      }),
    ])

    const validSemester = ["CN", "HK2", "HK1"].includes(semester) ? semester : "CN"

    const students = await prisma.student.findMany({
      where: {
        ...(academicYearId ? { academicYearId } : {}),
        ...campusFilter,
        ...(classId ? { classId } : {}),
        ...(q
          ? {
              OR: [
                { studentName: { contains: q } },
                { studentCode: { contains: q } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        classId: true,
        class: { select: { className: true, grade: true } },
        campus: { select: { id: true, campusName: true } },
        termSummaries: {
          where: { semester: { in: [validSemester, "CN", "HK2", "HK1"] } },
          select: {
            semester: true,
            academicRating: true,
            conductRating: true,
            gpa: true,
            reward: true,
            rewardUnexpected: true,
            promoted: true,
            notes: true,
          },
        },
      },
      orderBy: [{ class: { className: "asc" } }, { studentName: "asc" }],
      // When a specific class is selected, return the entire class roster; otherwise cap at 120 rows
      take: classId ? 200 : 120,
    })

    const mappedStudents = students.map((s) => {
      const summaries = s.termSummaries || []
      const exactSummary = summaries.find((ts) => ts.semester === validSemester) || null
      const fallbackSummary =
        exactSummary ||
        summaries.find((ts) => ts.semester === "CN") ||
        summaries.find((ts) => ts.semester === "HK2") ||
        summaries.find((ts) => ts.semester === "HK1") ||
        null

      return {
        id: s.id,
        studentCode: s.studentCode,
        studentName: s.studentName,
        classId: s.classId,
        className: s.class?.className || "",
        grade: s.class?.grade || "",
        campusId: s.campus?.id || null,
        campusName: s.campus?.campusName || "",
        summary: exactSummary
          ? {
              semester: exactSummary.semester,
              isFallback: false,
              academicRating: exactSummary.academicRating || null,
              conductRating: exactSummary.conductRating || null,
              gpa: exactSummary.gpa ?? null,
              reward: exactSummary.reward || null,
              rewardUnexpected: exactSummary.rewardUnexpected || null,
              promoted: exactSummary.promoted ?? null,
              notes: exactSummary.notes || null,
            }
          : fallbackSummary
            ? {
                semester: fallbackSummary.semester,
                isFallback: true,
                academicRating: fallbackSummary.academicRating || null,
                conductRating: fallbackSummary.conductRating || null,
                gpa: fallbackSummary.gpa ?? null,
                reward: fallbackSummary.reward || null,
                rewardUnexpected: fallbackSummary.rewardUnexpected || null,
                promoted: fallbackSummary.promoted ?? null,
                notes: fallbackSummary.notes || null,
              }
            : null,
      }
    })

    return NextResponse.json({
      semester: validSemester,
      campuses,
      classes: classes.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        level: c.level,
        campusId: c.campusId,
        campusName: c.campus?.campusName || "",
        studentCount: c._count?.students || 0,
      })),
      students: mappedStudents,
    })
  } catch (error) {
    console.error("[API] GET /api/admin/rewards/students error:", error)
    return NextResponse.json({ error: "Không thể tìm kiếm học sinh." }, { status: 500 })
  }
}
