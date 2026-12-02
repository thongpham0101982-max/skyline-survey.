import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveAdvisoryCaller } from "@/lib/advisory/rbac-guard";
import { calculateHollandResult } from "@/lib/advisory/holland-skl-psych";

export const dynamic = "force-dynamic";

function parseCareerComment(raw: string) {
  const text = (raw || "").trim();
  if (!text) return { discussion: "", homework: "", tools: [] as string[] };

  let discussion = text;
  let homework = "";
  let tools: string[] = [];

  const toolsMatch = discussion.match(/(?:^|\n)Công cụ tham khảo:\s*([^\n]+)/i);
  if (toolsMatch) {
    tools = toolsMatch[1]
      .split(/[,;•]/)
      .map((s) => s.trim())
      .filter(Boolean);
    discussion = discussion.replace(toolsMatch[0], "").trim();
  }

  const hwMatch = discussion.match(/(?:^|\n)Nhiệm vụ sau buổi tư vấn:\s*([\s\S]*)$/i);
  if (hwMatch) {
    homework = hwMatch[1].trim();
    discussion = discussion.replace(hwMatch[0], "").trim();
  }

  return { discussion, homework, tools };
}

function isCareerIntensiveTarget(t: any): boolean {
  if (!t) return false;
  if (t.supportType === "CAREER_INTENSIVE") return true;
  if (t.sourceType === "CAREER_INTENSIVE" || t.sourceType === "HUONG_NGHIEP") return true;
  const isAdmission =
    t.sourceType === "ADMISSION" ||
    Boolean(t.notes && String(t.notes).includes("Cam kết Khảo sát đầu vào"));
  if (isAdmission) return false;
  const r = String(t.reason || "").trim().toLowerCase();
  return r.includes("hướng nghiệp") || r.includes("huong nghiep");
}

export async function GET(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller();
    if (!caller.authenticated || (caller.actorRole !== "TEACHER" && caller.actorRole !== "ADMIN")) {
      return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("classId") || "";
    const academicYearId = searchParams.get("academicYearId") || "";

    if (!classId) {
      return NextResponse.json({ error: "Thiếu mã lớp (classId)" }, { status: 400 });
    }

    const students = await prisma.student.findMany({
      where: { classId, status: { not: "INACTIVE" } },
      select: {
        id: true,
        studentCode: true,
        studentName: true,
        classId: true,
      },
      orderBy: { studentName: "asc" },
    });

    if (students.length === 0) {
      return NextResponse.json({
        success: true,
        summary: {
          totalStudents: 0,
          hollandCompletedCount: 0,
          careerIntensiveCount: 0,
          totalIntensiveSessions: 0,
          totalConsultationLogs: 0,
        },
        byStudentId: {},
      });
    }

    const studentIds = students.map((s) => s.id);
    const studentCodes = students.map((s) => s.studentCode).filter(Boolean);
    const idPlaceholders = studentIds.map(() => "?").join(", ");
    const codePlaceholders = studentCodes.map(() => "?").join(", ");

    // Fetch Holland assessments (primary + fallback psych table), Career Intensive targets, and GV Consultation logs in parallel
    const [hollandRows, psychHollandRows, supportTargets, consultationLogs] = await Promise.all([
      prisma
        .$queryRawUnsafe<any[]>(
          `SELECT * FROM "StudentHollandAssessment"
           WHERE "status" = 'COMPLETED'
             AND ("studentId" IN (${idPlaceholders})${
               studentCodes.length > 0 ? ` OR "studentCode" IN (${codePlaceholders})` : ""
             })
           ORDER BY "updatedAt" DESC`,
          ...studentIds,
          ...studentCodes
        )
        .catch(() => []),

      prisma
        .$queryRawUnsafe<any[]>(
          `SELECT * FROM "StudentPsychAssessment"
           WHERE "testCode" = 'HOLLAND' AND "status" = 'COMPLETED'
             AND ("studentId" IN (${idPlaceholders})${
               studentCodes.length > 0 ? ` OR "studentCode" IN (${codePlaceholders})` : ""
             })
           ORDER BY "updatedAt" DESC`,
          ...studentIds,
          ...studentCodes
        )
        .catch(() => []),

      prisma.learningSupportTarget
        .findMany({
          where: { studentId: { in: studentIds } },
          include: {
            createdBy: { select: { id: true, teacherName: true } },
            assignments: {
              include: { teacher: { select: { id: true, teacherName: true } } },
              orderBy: { createdAt: "desc" },
            },
            evaluations: { orderBy: { createdAt: "desc" } },
          },
          orderBy: { updatedAt: "desc" },
        })
        .catch(() => []),

      prisma.academicConsultationLog
        .findMany({
          where: {
            studentId: { in: studentIds },
            ...(academicYearId ? { academicYearId } : {}),
          },
          include: {
            teacher: { select: { id: true, teacherName: true } },
          },
          orderBy: { meetingDate: "desc" },
        })
        .catch(() => []),
    ]);

    // Resolve evaluator teacher names for LearningSupportEvaluation
    const careerTargets = supportTargets.filter(isCareerIntensiveTarget);
    const evaluatorIds = Array.from(
      new Set(
        careerTargets
          .flatMap((t: any) => (t.evaluations || []).map((e: any) => e.evaluatorId))
          .filter(Boolean)
      )
    ) as string[];

    const evaluatorTeachers =
      evaluatorIds.length > 0
        ? await prisma.teacher
            .findMany({
              where: { id: { in: evaluatorIds } },
              select: { id: true, teacherName: true },
            })
            .catch(() => [])
        : [];
    const teacherNameById = new Map<string, string>(
      evaluatorTeachers.map((t) => [t.id, t.teacherName])
    );

    // Map studentCode -> studentId for matching
    const studentIdByCode = new Map<string, string>();
    students.forEach((s) => {
      if (s.studentCode) studentIdByCode.set(s.studentCode, s.id);
    });

    // Build Holland map per studentId
    const hollandByStudentId = new Map<string, any>();
    for (const r of hollandRows) {
      const sid = studentIds.includes(r.studentId)
        ? r.studentId
        : studentIdByCode.get(r.studentCode || "");
      if (!sid || hollandByStudentId.has(sid)) continue;

      let top3: any[] = [];
      let reportSummary: any = null;
      let answers: Record<string, any> = {};
      try {
        top3 = r.top3Json ? JSON.parse(r.top3Json) : [];
      } catch {}
      try {
        reportSummary = r.reportSummaryJson ? JSON.parse(r.reportSummaryJson) : null;
      } catch {}
      if (!reportSummary && r.answersJson) {
        try {
          answers = JSON.parse(r.answersJson);
          reportSummary = calculateHollandResult(answers);
        } catch {}
      }

      hollandByStudentId.set(sid, {
        hollandCode: r.hollandCode || reportSummary?.hollandCode || "",
        scores: {
          R: Number(r.scoreR || reportSummary?.scores?.R || 0),
          I: Number(r.scoreI || reportSummary?.scores?.I || 0),
          A: Number(r.scoreA || reportSummary?.scores?.A || 0),
          S: Number(r.scoreS || reportSummary?.scores?.S || 0),
          E: Number(r.scoreE || reportSummary?.scores?.E || 0),
          C: Number(r.scoreC || reportSummary?.scores?.C || 0),
        },
        top3,
        recommendedCareerClusters:
          reportSummary?.recommendedCareerClusters ||
          reportSummary?.careerClusters ||
          [],
        combinedInterpretation: reportSummary?.combinedInterpretation || "",
        studentReflection: r.studentReflection || "",
        advisorReviewNote: r.advisorReviewNote || "",
        advisorName: r.advisorName || null,
        submittedAt: r.submittedAt || r.updatedAt || null,
      });
    }

    for (const p of psychHollandRows) {
      const sid = studentIds.includes(p.studentId)
        ? p.studentId
        : studentIdByCode.get(p.studentCode || "");
      if (!sid || hollandByStudentId.has(sid)) continue;

      let scoresSummary: any = {};
      let profileAnalysis: any = {};
      try {
        scoresSummary = p.scoresSummaryJson ? JSON.parse(p.scoresSummaryJson) : {};
      } catch {}
      try {
        profileAnalysis = p.profileAnalysisJson ? JSON.parse(p.profileAnalysisJson) : {};
      } catch {}
      const sc = scoresSummary?.HOLLAND?.scores || scoresSummary?.scores || {};
      hollandByStudentId.set(sid, {
        hollandCode: p.primaryResultCode || scoresSummary?.HOLLAND?.top3Code || "",
        scores: {
          R: Number(sc.R || 0),
          I: Number(sc.I || 0),
          A: Number(sc.A || 0),
          S: Number(sc.S || 0),
          E: Number(sc.E || 0),
          C: Number(sc.C || 0),
        },
        top3: scoresSummary?.HOLLAND?.top3 || [],
        recommendedCareerClusters:
          profileAnalysis?.recommendedCareerClusters ||
          profileAnalysis?.suggestedMajors ||
          [],
        combinedInterpretation: profileAnalysis?.summary || profileAnalysis?.interpretation || "",
        studentReflection: "",
        advisorReviewNote: p.counselorNote || "",
        advisorName: null,
        submittedAt: p.submittedAt || p.updatedAt || null,
      });
    }

    // Group Career Intensive targets per studentId
    const intensiveByStudentId = new Map<string, any>();
    const targetsByStudent = new Map<string, any[]>();
    careerTargets.forEach((t: any) => {
      const arr = targetsByStudent.get(t.studentId) || [];
      arr.push(t);
      targetsByStudent.set(t.studentId, arr);
    });

    targetsByStudent.forEach((tList, sid) => {
      const primary = tList[0];
      const evalMap = new Map<string, any>();
      tList.forEach((t) => {
        (t.evaluations || []).forEach((ev: any) => {
          if (!evalMap.has(ev.id)) evalMap.set(ev.id, ev);
        });
      });
      const allEvals = Array.from(evalMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      const assignedCounselors = Array.from(
        new Set(
          tList
            .flatMap((t) => (t.assignments || []).map((a: any) => a.teacher?.teacherName))
            .filter(Boolean)
        )
      ) as string[];

      const sessions = allEvals.map((ev: any) => {
        const parsed = parseCareerComment(ev.comment || "");
        return {
          id: ev.id,
          periodType: ev.periodType || "SESSION",
          periodName: ev.periodName || "Phiên tư vấn hướng nghiệp",
          trackingLevel: ev.trackingLevel || ev.updatedStatus || "Đang theo dõi",
          comment: ev.comment || "",
          discussion: parsed.discussion,
          homework: parsed.homework,
          tools: parsed.tools,
          updatedStatus: ev.updatedStatus || "",
          createdAt: ev.createdAt ? new Date(ev.createdAt).toISOString() : "",
          counselorName:
            (ev.evaluatorId && teacherNameById.get(ev.evaluatorId)) ||
            assignedCounselors[0] ||
            primary.createdBy?.teacherName ||
            "GV Tâm lý / Hướng nghiệp",
        };
      });

      intensiveByStudentId.set(sid, {
        targetId: primary.id,
        status: primary.status || "ACTIVE",
        terminationStatus: primary.terminationStatus || "",
        outcome: primary.outcome || "",
        notes: primary.notes || "",
        reason: primary.reason || "",
        assignedCounselors,
        latestLevel: sessions[0]?.trackingLevel || primary.outcome || "Đang theo dõi",
        sessionCount: sessions.length,
        sessions,
      });
    });

    // Group GV Consultation Logs per studentId
    const logsByStudentId = new Map<string, any[]>();
    consultationLogs.forEach((log: any) => {
      const arr = logsByStudentId.get(log.studentId) || [];
      arr.push({
        id: log.id,
        meetingDate: log.meetingDate ? new Date(log.meetingDate).toISOString() : "",
        content: log.content || "",
        difficulties: log.difficulties || "",
        nextActions: log.nextActions || "",
        notes: log.notes || "",
        studentReflection: log.studentReflection || "",
        academicTopic: log.academicTopic || "",
        status: log.status || "COMPLETED",
        teacherName: log.teacher?.teacherName || "Giáo viên",
      });
      logsByStudentId.set(log.studentId, arr);
    });

    const byStudentId: Record<string, any> = {};
    let hollandCompletedCount = 0;
    let careerIntensiveCount = 0;
    let totalIntensiveSessions = 0;
    let totalConsultationLogs = 0;

    students.forEach((st) => {
      const holland = hollandByStudentId.get(st.id) || null;
      const careerIntensive = intensiveByStudentId.get(st.id) || null;
      const consultationList = logsByStudentId.get(st.id) || [];

      if (holland) hollandCompletedCount++;
      if (careerIntensive) {
        careerIntensiveCount++;
        totalIntensiveSessions += careerIntensive.sessionCount || 0;
      }
      totalConsultationLogs += consultationList.length;

      byStudentId[st.id] = {
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        holland,
        careerIntensive,
        consultationLogs: consultationList,
      };
    });

    return NextResponse.json({
      success: true,
      summary: {
        totalStudents: students.length,
        hollandCompletedCount,
        careerIntensiveCount,
        totalIntensiveSessions,
        totalConsultationLogs,
      },
      byStudentId,
    });
  } catch (error: any) {
    console.error("[GET /api/special-subjects/career-insights] Error:", error);
    return NextResponse.json(
      { error: error?.message || "Lỗi tải dữ liệu Hướng nghiệp chuyên sâu & Nhật ký tư vấn" },
      { status: 500 }
    );
  }
}
