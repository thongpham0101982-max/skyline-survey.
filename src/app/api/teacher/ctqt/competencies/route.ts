import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { staffAuth as auth, isPrivilegedGradebookRole } from "@/lib/security-guard";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Chưa đăng nhập" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("classId");
    const academicYearId = searchParams.get("academicYearId");
    const semester = parseInt(searchParams.get("semester") || "1", 10);

    if (!classId || !academicYearId) {
      return NextResponse.json({ success: false, error: "Thiếu classId hoặc academicYearId" }, { status: 400 });
    }

    const students = await prisma.student.findMany({
      where: { classId, status: "ACTIVE" },
      orderBy: { studentName: "asc" },
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        englishName: true,
      },
    });

    const studentIds = students.map(s => s.id);

    const competencies = await prisma.ctqtCompetencyEntry.findMany({
      where: {
        classId,
        academicYearId,
        semester,
        studentId: { in: studentIds },
      },
    });

    return NextResponse.json({ success: true, data: { students, competencies } });
  } catch (error: any) {
    console.error("Error in CTQT competencies GET:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Chưa đăng nhập" }, { status: 401 });
    }

    const body = await req.json();
    const { classId, academicYearId, semester, competencies } = body;

    if (!classId || !academicYearId || !semester || !Array.isArray(competencies)) {
      return NextResponse.json({ success: false, error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }

    // Chỉ vai trò quản lý sổ điểm hoặc GV có phân công CTQT tại lớp mới được đánh giá
    const sUser = session.user as any;
    if (!isPrivilegedGradebookRole(sUser?.role, Array.isArray(sUser?.roles) ? sUser.roles : [])) {
      const teacher = sUser?.id
        ? await prisma.teacher.findUnique({ where: { userId: sUser.id }, select: { id: true } })
        : null;
      const assigned = teacher
        ? await prisma.ctqtTeachingAssignment.findFirst({
            where: {
              classId,
              academicYearId,
              OR: [{ primaryTeacherId: teacher.id }, { delegatedTeacherId: teacher.id }],
            },
            select: { id: true },
          })
        : null;
      const isHomeroom = teacher
        ? await prisma.class.count({
            where: {
              id: classId,
              OR: [{ homeroomTeacherId: teacher.id }, { homeroomTeacherId: { contains: teacher.id } }],
            },
          })
        : 0;
      if (!assigned && !isHomeroom) {
        return NextResponse.json({ success: false, error: "Bạn không được phân công lớp này" }, { status: 403 });
      }
    }
    const classStudentIds = new Set(
      (await prisma.student.findMany({ where: { classId }, select: { id: true } })).map((s) => s.id)
    );
    if (competencies.some((c: any) => !c.studentId || !classStudentIds.has(c.studentId))) {
      return NextResponse.json({ success: false, error: "Danh sách có học sinh không thuộc lớp này" }, { status: 400 });
    }

    const evaluatorName = session?.user?.name || "GV Đánh giá";

    const englishNameUpdates = competencies
      .filter((c: any) => c.studentId && c.englishName !== undefined)
      .map((c: any) =>
        prisma.student.update({
          where: { id: c.studentId },
          data: {
            englishName: c.englishName && String(c.englishName).trim() !== "" ? String(c.englishName).trim() : null,
          },
        })
      );

    await prisma.$transaction([
      ...englishNameUpdates,
      ...competencies.map((c: any) =>
        prisma.ctqtCompetencyEntry.upsert({
          where: {
            academicYearId_semester_classId_studentId: {
              academicYearId,
              semester: parseInt(semester, 10),
              classId,
              studentId: c.studentId,
            },
          },
          update: {
            communication: c.communication || "E",
            collaboration: c.collaboration || "E",
            responsibility: c.responsibility || "E",
            criticalThinking: c.criticalThinking || "E",
            creativity: c.creativity || "E",
            problemSolving: c.problemSolving || "E",
            evaluatedBy: evaluatorName,
          },
          create: {
            academicYearId,
            semester: parseInt(semester, 10),
            classId,
            studentId: c.studentId,
            communication: c.communication || "E",
            collaboration: c.collaboration || "E",
            responsibility: c.responsibility || "E",
            criticalThinking: c.criticalThinking || "E",
            creativity: c.creativity || "E",
            problemSolving: c.problemSolving || "E",
            evaluatedBy: evaluatorName,
          },
        })
      ),
    ]);

    return NextResponse.json({ success: true, message: "Lưu đánh giá Năng lực cốt lõi thành công" });
  } catch (error: any) {
    console.error("Error in CTQT competencies POST:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
