import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { resolveAdvisoryCaller, isManagementRole } from "@/lib/advisory/rbac-guard"
import { fetchCareerIntensiveGuidanceForStudents } from "@/lib/advisory/career-intensive-sync"
import { mapGoalsWithHollandAndCareer } from "@/lib/advisory/holland-goal-mapping"

export const dynamic = "force-dynamic"

function jsonResponse(data: any, status = 200) {
  const res = NextResponse.json(data, { status })
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
  return res
}

export async function GET(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated || !isManagementRole(caller)) {
      return jsonResponse({ error: "Chỉ Ban giám hiệu / Quản trị viên mới có quyền sử dụng chế độ xem theo vai trò." }, 403)
    }

    const { searchParams } = new URL(req.url)
    const mode = searchParams.get("mode") || "catalog"
    let academicYearId = searchParams.get("academicYearId") || ""
    const campusId = searchParams.get("campusId") || ""
    const classId = searchParams.get("classId") || ""
    const studentId = searchParams.get("studentId") || ""

    if (!academicYearId) {
      const activeYear = await prisma.academicYear.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { startDate: "desc" }
      })
      academicYearId = activeYear?.id || ""
    }

    // 1. Catalog of classes + homeroom teachers
    if (mode === "catalog") {
      const where: any = {}
      if (academicYearId) where.academicYearId = academicYearId
      if (campusId) {
        where.campusId = campusId
      } else if (!caller.isFullAdmin && caller.campusIds.length > 0) {
        where.campusId = { in: caller.campusIds }
      }

      const classes = await prisma.class.findMany({
        where,
        include: {
          campus: { select: { id: true, campusName: true, campusCode: true } },
          teachers: {
            where: { roleInClass: "GVCN" },
            include: { teacher: { select: { id: true, teacherName: true, teacherCode: true } } }
          },
          _count: {
            select: {
              students: {
                where: { status: { notIn: ["TRANSFERRED_OUT", "TRANSFERRED", "DROPPED"] } }
              }
            }
          }
        },
        orderBy: [{ grade: "asc" }, { className: "asc" }]
      })

      const hrIds = Array.from(
        new Set(classes.map(c => c.homeroomTeacherId).filter((v): v is string => Boolean(v)))
      )
      const hrTeachers =
        hrIds.length > 0
          ? await prisma.teacher
              .findMany({
                where: {
                  OR: [{ id: { in: hrIds } }, { teacherCode: { in: hrIds } }]
                },
                select: { id: true, teacherName: true, teacherCode: true }
              })
              .catch(() => [])
          : []
      const teacherByIdOrCode = new Map<string, { id: string; teacherName: string; teacherCode: string }>()
      for (const t of hrTeachers) {
        teacherByIdOrCode.set(t.id, t)
        if (t.teacherCode) teacherByIdOrCode.set(t.teacherCode, t)
      }

      return jsonResponse({
        success: true,
        academicYearId,
        classes: classes.map(c => {
          const fromAssign = c.teachers?.[0]?.teacher || null
          const fromId = c.homeroomTeacherId ? teacherByIdOrCode.get(c.homeroomTeacherId) || null : null
          const gvcn = fromAssign || fromId
          return {
            id: c.id,
            className: c.className,
            grade: c.grade,
            campusId: c.campusId,
            campusName: c.campus?.campusName || "",
            campusCode: c.campus?.campusCode || "",
            homeroomTeacherId: gvcn?.id || c.homeroomTeacherId || null,
            homeroomTeacherName: gvcn?.teacherName || "Chưa gán GVCN",
            homeroomTeacherCode: gvcn?.teacherCode || "",
            studentCount: c._count.students
          }
        })
      })
    }

    // 2. Students list for a selected class
    if (mode === "students") {
      if (!classId) {
        return jsonResponse({ error: "Thiếu classId" }, 400)
      }

      const students = await prisma.student.findMany({
        where: {
          classId,
          status: { notIn: ["TRANSFERRED_OUT", "TRANSFERRED", "DROPPED"] }
        },
        include: {
          parents: {
            where: { status: "ACTIVE" },
            include: { parent: { select: { id: true, parentName: true, phone: true } } }
          },
          _count: {
            select: {
              goals: true,
              consultationLogs: true
            }
          }
        },
        orderBy: { studentName: "asc" }
      })

      const studentIds = students.map(s => s.id)
      const hollandMap = new Map<string, string>()

      if (studentIds.length > 0) {
        const placeholders = studentIds.map(() => "?").join(", ")
        const hRows = await prisma
          .$queryRawUnsafe<any[]>(
            `SELECT "studentId", "hollandCode" FROM "StudentHollandAssessment"
             WHERE "status" = 'COMPLETED' AND "studentId" IN (${placeholders})
             ORDER BY "updatedAt" DESC`,
            ...studentIds
          )
          .catch(() => [])
        for (const r of hRows) {
          if (r.studentId && !hollandMap.has(r.studentId)) {
            hollandMap.set(r.studentId, r.hollandCode || "")
          }
        }
        const pRows = await prisma
          .$queryRawUnsafe<any[]>(
            `SELECT "studentId", "primaryResultCode" FROM "StudentPsychAssessment"
             WHERE "testCode" = 'HOLLAND' AND "status" = 'COMPLETED' AND "studentId" IN (${placeholders})
             ORDER BY "updatedAt" DESC`,
            ...studentIds
          )
          .catch(() => [])
        for (const r of pRows) {
          if (r.studentId && !hollandMap.has(r.studentId)) {
            hollandMap.set(r.studentId, r.primaryResultCode || "")
          }
        }
      }

      return jsonResponse({
        success: true,
        students: students.map(s => ({
          id: s.id,
          studentCode: s.studentCode,
          studentName: s.studentName,
          gender: s.gender || "",
          goalCount: s._count.goals,
          consultationCount: s._count.consultationLogs,
          hollandCode: hollandMap.get(s.id) || "",
          parents: s.parents
            .filter(l => l.parent)
            .map(l => ({
              id: l.parent!.id,
              parentName: l.parent!.parentName,
              phone: l.parent!.phone || "",
              relationship: l.relationship || "Phụ huynh"
            }))
        }))
      })
    }

    // 3. Detailed student preview (powers GVCN / PHHS / HOC_SINH perspectives)
    if (mode === "student_detail") {
      if (!studentId) {
        return jsonResponse({ error: "Thiếu studentId" }, 400)
      }

      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: {
          class: {
            include: {
              campus: { select: { id: true, campusName: true } },
              teachers: {
                where: { roleInClass: "GVCN" },
                include: { teacher: { select: { id: true, teacherName: true, teacherCode: true } } }
              }
            }
          },
          parents: {
            where: { status: "ACTIVE" },
            include: {
              parent: { select: { id: true, parentName: true, phone: true, email: true, parentCode: true } }
            }
          }
        }
      })

      if (!student) {
        return jsonResponse({ error: "Không tìm thấy học sinh" }, 404)
      }

      let gvcnTeacher = student.class?.teachers?.[0]?.teacher || null
      if (!gvcnTeacher && student.class?.homeroomTeacherId) {
        gvcnTeacher = await prisma.teacher
          .findFirst({
            where: {
              OR: [
                { id: student.class.homeroomTeacherId },
                { teacherCode: student.class.homeroomTeacherId }
              ]
            },
            select: { id: true, teacherName: true, teacherCode: true }
          })
          .catch(() => null)
      }

      // Resolve all IDs for same studentCode (cross-year / duplicate safety)
      const sameCodeStudents = student.studentCode
        ? await prisma.student.findMany({
            where: { studentCode: student.studentCode },
            select: { id: true }
          })
        : [{ id: student.id }]
      const allIds = Array.from(new Set([student.id, ...sameCodeStudents.map(s => s.id)]))
      const placeholders = allIds.map(() => "?").join(", ")

      const [goals, consultations, parentExchanges, careerIntensiveGuidance] = await Promise.all([
        prisma.studentGoal
          .findMany({
            where: { studentId: { in: allIds } },
            include: { actions: { orderBy: { createdAt: "asc" } } },
            orderBy: { createdAt: "desc" },
            take: 30
          })
          .catch(() => []),
        prisma.academicConsultationLog
          .findMany({
            where: { studentId: { in: allIds } },
            include: { teacher: { select: { id: true, teacherName: true } } },
            orderBy: { meetingDate: "desc" },
            take: 25
          })
          .catch(() => []),
        prisma.parentAdvisorExchange
          .findMany({
            where: { studentId: { in: allIds } },
            orderBy: { createdAt: "desc" },
            take: 15
          })
          .catch(() => []),
        fetchCareerIntensiveGuidanceForStudents(allIds).catch(() => null)
      ])

      // Fetch Holland from StudentHollandAssessment or fallback StudentPsychAssessment
      let holland: any = null
      const hRows = await prisma
        .$queryRawUnsafe<any[]>(
          `SELECT * FROM "StudentHollandAssessment"
           WHERE "status" = 'COMPLETED'
             AND ("studentId" IN (${placeholders}) OR ("studentCode" IS NOT NULL AND "studentCode" = ?))
           ORDER BY "updatedAt" DESC
           LIMIT 1`,
          ...allIds,
          student.studentCode || ""
        )
        .catch(() => [])

      if (hRows.length > 0) {
        const r = hRows[0]
        let reportSummary: any = {}
        let linkedGoalIds: string[] = []
        try {
          reportSummary = r.reportSummaryJson ? JSON.parse(r.reportSummaryJson) : {}
        } catch {}
        try {
          linkedGoalIds = r.linkedGoalIdsJson ? JSON.parse(r.linkedGoalIdsJson) : []
        } catch {}
        holland = {
          id: r.id,
          status: r.status,
          hollandCode: r.hollandCode || "",
          scores: {
            R: Number(r.scoreR || 0),
            I: Number(r.scoreI || 0),
            A: Number(r.scoreA || 0),
            S: Number(r.scoreS || 0),
            E: Number(r.scoreE || 0),
            C: Number(r.scoreC || 0)
          },
          combinedInterpretation: reportSummary?.combinedInterpretation || "",
          recommendedCareerClusters: Array.isArray(reportSummary?.recommendedCareerClusters)
            ? reportSummary.recommendedCareerClusters
            : [],
          studentReflection: r.studentReflection || "",
          advisorReviewNote: r.advisorReviewNote || "",
          advisorName: r.advisorName || "",
          isPublishedToParent: Boolean(r.isPublishedToParent),
          parentAcknowledged: Boolean(r.parentAcknowledged),
          parentFeedback: r.parentFeedback || "",
          linkedGoalIds,
          submittedAt: r.submittedAt || r.updatedAt || null
        }
      } else {
        const pRows = await prisma
          .$queryRawUnsafe<any[]>(
            `SELECT * FROM "StudentPsychAssessment"
             WHERE "testCode" = 'HOLLAND' AND "status" = 'COMPLETED'
               AND ("studentId" IN (${placeholders}) OR ("studentCode" IS NOT NULL AND "studentCode" = ?))
             ORDER BY "updatedAt" DESC
             LIMIT 1`,
            ...allIds,
            student.studentCode || ""
          )
          .catch(() => [])
        if (pRows.length > 0) {
          const p = pRows[0]
          let scoresSummary: any = {}
          let profileAnalysis: any = {}
          try {
            scoresSummary = p.scoresSummaryJson ? JSON.parse(p.scoresSummaryJson) : {}
          } catch {}
          try {
            profileAnalysis = p.profileAnalysisJson ? JSON.parse(p.profileAnalysisJson) : {}
          } catch {}
          const sc = scoresSummary?.HOLLAND?.scores || scoresSummary?.scores || {}
          holland = {
            id: p.id,
            status: "COMPLETED",
            hollandCode: p.primaryResultCode || scoresSummary?.HOLLAND?.top3Code || "",
            scores: {
              R: Number(sc.R || 0),
              I: Number(sc.I || 0),
              A: Number(sc.A || 0),
              S: Number(sc.S || 0),
              E: Number(sc.E || 0),
              C: Number(sc.C || 0)
            },
            combinedInterpretation:
              profileAnalysis?.combinedInterpretation ||
              profileAnalysis?.description ||
              profileAnalysis?.summary ||
              "",
            recommendedCareerClusters: Array.isArray(profileAnalysis?.recommendedCareerClusters)
              ? profileAnalysis.recommendedCareerClusters
              : [],
            studentReflection: p.studentReflection || "",
            advisorReviewNote: p.advisorReviewNote || "",
            advisorName: p.advisorName || "",
            isPublishedToParent: Boolean(p.isPublishedToParent ?? 1),
            parentAcknowledged: Boolean(p.parentAcknowledged),
            parentFeedback: p.parentFeedback || "",
            linkedGoalIds: (() => {
              try {
                return p.linkedGoalIdsJson ? JSON.parse(p.linkedGoalIdsJson) : []
              } catch {
                return []
              }
            })(),
            submittedAt: p.submittedAt || p.updatedAt || null
          }
        }
      }

      const { mappedGoals, periodicEvaluationBasis } = mapGoalsWithHollandAndCareer({
        goals,
        holland,
        careerGuidance: careerIntensiveGuidance
      })

      return jsonResponse({
        success: true,
        student: {
          id: student.id,
          studentCode: student.studentCode,
          studentName: student.studentName,
          classId: student.classId,
          className: student.class?.className || "",
          grade: student.class?.grade || "",
          campusName: student.class?.campus?.campusName || "",
          homeroomTeacherId: gvcnTeacher?.id || student.class?.homeroomTeacherId || null,
          homeroomTeacherName: gvcnTeacher?.teacherName || "Chưa phân công GVCN",
          homeroomTeacherCode: gvcnTeacher?.teacherCode || ""
        },
        parents: student.parents
          .filter(l => l.parent)
          .map(l => ({
            id: l.parent!.id,
            parentCode: l.parent!.parentCode,
            parentName: l.parent!.parentName,
            phone: l.parent!.phone || "",
            email: l.parent!.email || "",
            relationship: l.relationship || "Phụ huynh"
          })),
        goals: goals.map(g => ({
          id: g.id,
          category: g.category,
          semester: g.semester,
          targetText: g.targetText,
          smartSpecific: g.smartSpecific,
          smartMeasurable: g.smartMeasurable,
          smartAchievable: g.smartAchievable,
          smartRelevant: g.smartRelevant,
          smartTimeBound: g.smartTimeBound,
          achievementLevel: g.achievementLevel || "DANG_TIEN_TRIEN",
          status: g.status,
          studentCommitment: g.studentCommitment,
          parentMessage: g.parentMessage,
          teacherComment: g.teacherComment,
          teacherSupportRequest: g.teacherSupportRequest,
          parentSupportRequest: g.parentSupportRequest,
          signedByStudent: g.signedByStudent,
          signedByParent: g.signedByParent,
          signedByTeacher: g.signedByTeacher,
          actions: g.actions.map(a => ({
            id: a.id,
            actionText: a.actionText,
            status: a.status,
            deadline: a.deadline
          }))
        })),
        consultations: consultations.map(c => ({
          id: c.id,
          meetingDate: c.meetingDate,
          teacherName: c.teacher?.teacherName || "GVCN",
          content: c.content,
          difficulties: c.difficulties,
          nextActions: c.nextActions,
          studentReflection: c.studentReflection,
          status: c.status
        })),
        parentExchanges: parentExchanges.map(e => ({
          id: e.id,
          parentName: e.parentName || "Phụ huynh",
          topic: e.topic,
          message: e.message,
          homeSupportSummary: e.homeSupportSummary,
          status: e.status,
          advisorResponse: e.advisorResponse,
          createdAt: e.createdAt
        })),
        holland,
        careerIntensiveGuidance,
        mappedGoals,
        periodicEvaluationBasis
      })
    }

    return jsonResponse({ error: "Chế độ truy vấn không hợp lệ" }, 400)
  } catch (error: any) {
    console.error("[GET /api/admin/advisory/role-preview] Error:", error)
    return jsonResponse({ error: error?.message || "Lỗi máy chủ khi tải dữ liệu xem theo vai trò" }, 500)
  }
}
