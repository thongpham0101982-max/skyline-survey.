import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { getSurveyFormAgeGroup, normalizePreschoolGradeKey } from "@/lib/preschool"
import { sendEmail } from "@/lib/mail"
import {
  checkPreschoolDevFormCompleteness,
  renderPreschoolPsychologyScreeningEmailHtml,
  resolvePsychologyDepartmentHeadRecipients,
  resolveRequestPublicBaseUrl,
} from "@/lib/preschool-approval-service"
import { appendPreschoolAuditLog, ensurePreschoolWorkflowSchema } from "@/lib/preschool-workflow-db"

function isPreschoolCampusMatch(effCampus: string | null | undefined, cCode: string | null | undefined, cName: string | null | undefined): boolean {
  if (!effCampus) return false;
  const normEff = effCampus.toUpperCase();
  const normCode = (cCode || "").toUpperCase();
  const normName = (cName || "").toUpperCase();
  if (normEff === normCode || normEff === normName) return true;
  if (normEff.includes("CS1") || normEff.includes("RIVERSIDE")) {
    return normCode.includes("CS1") || normCode.includes("RIVERSIDE") || normName.includes("CS1") || normName.includes("RIVERSIDE");
  }
  if (normEff.includes("CS2") || normEff.includes("CENTRAL")) {
    return normCode.includes("CS2") || normCode.includes("CENTRAL") || normName.includes("CS2") || normName.includes("CENTRAL");
  }
  if (normEff.includes("CS3") || normEff.includes("GLOBAL")) {
    return normCode.includes("CS3") || normCode.includes("GLOBAL") || normName.includes("CS3") || normName.includes("GLOBAL");
  }
  if (normEff.includes("CS4") || normEff.includes("HILL")) {
    return normCode.includes("CS4") || normCode.includes("HILL") || normName.includes("CS4") || normName.includes("HILL");
  }
  if (normEff.includes("CS5") || normEff.includes("BEACH")) {
    return normCode.includes("CS5") || normCode.includes("BEACH") || normName.includes("CS5") || normName.includes("BEACH");
  }
  return normEff.includes(normCode) || normEff.includes(normName) || normCode.includes(normEff) || normName.includes(normEff);
}

function isPreschoolAssignmentMatch(aGrade: string, formAgeGroup: string, isStage2: boolean): boolean {
  const ag = (aGrade || "").trim();
  const form = (formAgeGroup || "").trim();
  if (!ag || ag.toLowerCase() === "tất cả" || ag.toLowerCase() === "all") return true;

  const agKey = normalizePreschoolGradeKey(ag);
  const formKey = normalizePreschoolGradeKey(form);

  if (agKey === "NT_ALL" && (formKey === "NT_12_18" || formKey === "NT_18_24" || formKey === "NT_24_36")) {
    return true;
  }
  if (agKey === "MG_ALL" && (formKey === "MG_BE" || formKey === "MG_NHO" || formKey === "MG_LON")) {
    return true;
  }

  if (agKey && formKey) {
    if (isStage2) {
      return agKey === formKey;
    }
    // Stage 1: Nhà trẻ 24-36m uses 18-24m form; MG Bé uses 24-36m form; MG Nhỡ uses 3-4t; MG Lớn uses 4-5t
    if (formKey === "NT_12_18") return agKey === "NT_12_18";
    if (formKey === "NT_18_24") return agKey === "NT_18_24" || agKey === "NT_24_36";
    if (formKey === "NT_24_36") return agKey === "NT_24_36" || agKey === "MG_BE";
    if (formKey === "MG_BE") return agKey === "MG_BE" || agKey === "MG_NHO";
    if (formKey === "MG_NHO") return agKey === "MG_NHO" || agKey === "MG_LON";
    if (formKey === "MG_LON") return agKey === "MG_LON";
  }

  return ag.toLowerCase() === form.toLowerCase();
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const { searchParams } = new URL(req.url)
    const studentId = searchParams.get("studentId")
    const periodId = searchParams.get("periodId")
    const batchId = searchParams.get("batchId")
    const psychologistsMode = searchParams.get("psychologists")

    // Mode 0: List active Psychology Department (Tổ TLHN / Tổ Tâm lý) teachers for immediate B7A referral
    if (psychologistsMode === "1") {
      try {
        const depts = await prisma.department.findMany({
          where: { status: "ACTIVE" },
          include: {
            teachers: {
              where: { status: "ACTIVE" },
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
          },
        })
        const psyDepts = depts.filter((d) => {
          const hay = `${d.code || ""} ${d.name || ""}`.toLowerCase()
          return hay.includes("tâm lý") || hay.includes("tam ly") || hay.includes("tlhn") || hay.includes("tham vấn") || hay.includes("tham van") || hay.startsWith("to_tl")
        })
        const list: any[] = []
        const seen = new Set<string>()
        for (const dept of psyDepts) {
          for (const t of dept.teachers || []) {
            const uid = t.user?.id || t.id
            if (seen.has(uid)) continue
            seen.add(uid)
            const posText = `${t.position || ""} ${t.positions || ""}`.toUpperCase()
            const isHead = posText.includes("TTCM") || posText.includes("TỔ TRƯỞNG") || posText.includes("TO TRUONG") || posText.includes("TRƯỞNG TỔ") || posText.includes("HEAD")
            const realEmail = (t.email && t.email.includes("@") ? t.email : (t.user?.email && t.user.email.includes("@") ? t.user.email : "")).trim()
            list.push({
              id: uid,
              teacherId: t.id,
              userId: t.user?.id || null,
              fullName: t.teacherName || t.user?.fullName || "",
              email: realEmail,
              position: t.position || "",
              departmentName: dept.name || "Tổ TLHN",
              isHead,
            })
          }
        }
        list.sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.fullName.localeCompare(b.fullName, "vi"))
        return NextResponse.json({ psychologists: list })
      } catch (e: any) {
        return NextResponse.json({ psychologists: [], error: e?.message || "Không tải được danh sách Tổ Tâm lý" })
      }
    }

    // Mode 1: Get all scores for a specific student
    if (studentId) {
      const student = await (prisma as any).preschoolInputAssessmentStudent.findUnique({
        where: { id: studentId },
        select: { admissionCampus: true }
      });
      if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });
      
      const currentUser = session?.user as any;
      const userRole = (currentUser?.role || "").toUpperCase();
      const isGDCSUser = ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAO_VU_CS"].includes(userRole);
      
      if (isGDCSUser && currentUser?.id) {
        const assignments = await prisma.userCampusAssignment.findMany({
          where: { userId: currentUser.id },
          include: { campus: true }
        });
        const hasMatch = assignments.some(a => 
          isPreschoolCampusMatch(student.admissionCampus, a.campus.campusCode, a.campus.campusName) ||
          student.admissionCampus === a.campusId
        );
        if (!hasMatch) {
          return NextResponse.json({ error: "Forbidden: Bạn không có quyền xem học sinh của cơ sở khác." }, { status: 403 });
        }
      }

      const scores = await (prisma as any).preschoolDevScore.findMany({
        where: { studentId },
        include: { criteria: { include: { area: true } } }
      })
      return NextResponse.json(scores)
    }

    // Mode 2: Get summary for all students in a period
    if (periodId) {
      const where: any = {}
      if (periodId !== "all") {
        where.periodId = periodId;
      }
      if (batchId && batchId !== "all" && batchId !== "null") {
        where.OR = [
          { batchId: batchId },
          { batchId: null }
        ];
      } else if (batchId === "null") {
        where.batchId = null;
      }

            const students = await (prisma as any).preschoolInputAssessmentStudent.findMany({
        where: {
          ...where,
          isAbsent: { not: true }
        },
        select: { 
          id: true, 
          studentCode: true, 
          fullName: true, 
          grade: true, 
          gender: true, 
          dateOfBirth: true, 
          admissionCampus: true, 
          batchId: true, 
          periodId: true,
          devProfessionalComment: true, 
          devPsychologyComment: true, 
          devImportantNote: true, 
          devAssessmentResult: true, 
          admissionResult: true,
          enrollmentStatus: true,
          enrollmentClassId: true,
          enrollmentClass: {
            select: {
              id: true,
              className: true,
              classCode: true
            }
          },
          bghApprovalStatus: true,
          bghApprovalComment: true,
          bghApprovalUser: true,
          bghApprovalDate: true,
          gdcsApprovalStatus: true,
          gdcsApprovalComment: true,
          gdcsApprovalUser: true,
          gdcsApprovalDate: true,
          probationaryResult: true,
          probationaryClass: true,
          probationaryTeacher: true,
          probationaryPeriod: true,
          probationaryComment: true,
          probationaryBghStatus: true,
          probationaryBghComment: true,
          probationaryBghUser: true,
          probationaryBghDate: true,
          probationaryBghLog: true,
          probationaryTeacherLog: true,
          probationaryScoreText: true,
          batch: {
            select: {
              startDate: true,
              endDate: true
            }
          }
        }
      })

      const studentIds = students.map((s: any) => s.id)
      
      // Fetch all scores for all students in this period
      const scores = await (prisma as any).preschoolDevScore.findMany({
        where: { studentId: { in: studentIds } },
        include: { criteria: { include: { area: true } } }
      })

      // Count scores per student
      const scoreCounts = await (prisma as any).preschoolDevScore.groupBy({
        by: ["studentId"],
        where: { studentId: { in: studentIds } },
        _count: { id: true }
      })

      const scoreMap: Record<string, number> = {}
      for (const sc of scoreCounts) {
        scoreMap[sc.studentId] = sc._count.id
      }

      // Get total criteria count per ageGroup (INPUT only, exclude PROBATION)
      const criteriaCounts = await (prisma as any).preschoolDevCriteria.groupBy({
        by: ["ageGroup"],
        where: { status: "ACTIVE", area: { type: "INPUT", status: "ACTIVE" } },
        _count: { id: true }
      })
      const criteriaMap: Record<string, number> = {}
      for (const cc of criteriaCounts) {
        criteriaMap[cc.ageGroup] = cc._count.id
      }

      // Fetch all teacher & medical assignments for this period
      const assignments = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findMany({
        where: periodId !== "all" ? { periodId } : {},
        select: {
          periodId: true,
          batchId: true,
          grade: true,
          user: { select: { fullName: true } }
        }
      })

      // Fetch latest PreschoolAssessmentRound & trial psychology screening columns per student
      const latestRoundByStudent: Record<string, any> = {}
      const trialPsyByStudent: Record<string, any> = {}
      if (studentIds.length > 0) {
        try {
          const placeholders = studentIds.map(() => "?").join(",")
          const roundRows = await prisma.$queryRawUnsafe<any[]>(
            `SELECT "studentId", "roundNumber", "assignedTeacherName", "assignedMedicalName",
                    "assignedPsychologistName", "heightCm", "weightKg", "bmi", "physicalStatus",
                    "medicalCheckedAt", "medicalUserName", "teacherSubmittedAt", "teacherUserName"
             FROM "PreschoolAssessmentRound"
             WHERE "studentId" IN (${placeholders})
             ORDER BY "roundNumber" ASC`,
            ...studentIds
          )
          for (const r of roundRows || []) {
            latestRoundByStudent[r.studentId] = r
          }
        } catch {}

        try {
          const placeholders = studentIds.map(() => "?").join(",")
          const psyRows = await prisma.$queryRawUnsafe<any[]>(
            `SELECT "id", "trialPsychologyScreening", "trialPsychologistId", "trialPsychologistName",
                    "trialPsychologistEmail", "trialPsychologyEmailSentAt", "trialPsychologyStatus",
                    "trialPsychologyConfirmedAt", "trialPsychologyFeedback", "trialPsychologyConclusion",
                    "trialPsychologyCriteriaJson"
             FROM "PreschoolInputAssessmentStudent"
             WHERE "id" IN (${placeholders})`,
            ...studentIds
          )
          for (const pr of psyRows || []) {
            trialPsyByStudent[pr.id] = {
              trialPsychologyScreening: Boolean(Number(pr.trialPsychologyScreening || 0)),
              trialPsychologistId: pr.trialPsychologistId || "",
              trialPsychologistName: pr.trialPsychologistName || "",
              trialPsychologistEmail: pr.trialPsychologistEmail || "",
              trialPsychologyEmailSentAt: pr.trialPsychologyEmailSentAt || null,
              trialPsychologyStatus: pr.trialPsychologyStatus || "",
              trialPsychologyConfirmedAt: pr.trialPsychologyConfirmedAt || null,
              trialPsychologyFeedback: pr.trialPsychologyFeedback || "",
              trialPsychologyConclusion: pr.trialPsychologyConclusion || "",
              trialPsychologyCriteriaJson: pr.trialPsychologyCriteriaJson || "",
            }
          }
        } catch {}
      }

      // Map scores by studentId
      const studentScoresMap: Record<string, any[]> = {}
      for (const sc of scores) {
        if (!studentScoresMap[sc.studentId]) {
          studentScoresMap[sc.studentId] = []
        }
        studentScoresMap[sc.studentId].push(sc)
      }

      let result = students.map((s: any) => {
        const studentScoresList = studentScoresMap[s.id] || []
        
        const theChatScores = studentScoresList.filter((sc: any) => sc.criteria?.area?.code === "THE_CHAT")
        const nhanThucScores = studentScoresList.filter((sc: any) => sc.criteria?.area?.code === "NHAN_THUC")
        const ngonNguScores = studentScoresList.filter((sc: any) => sc.criteria?.area?.code === "NGON_NGU")
        const tinhCamXhTmScores = studentScoresList.filter((sc: any) => sc.criteria?.area?.code === "TINH_CAM_XH_TM")

        const formatSummary = (arr: any[]) => {
          if (arr.length === 0) return "Chưa đánh giá"
          return arr.map(sc => {
            const critName = sc.criteria?.name || ""
            const resLabel = sc.result === "DAT" ? "Đạt" : sc.result === "KHONG_DAT" ? "Không đạt" : "Chưa thể hiện"
            let noteText = ""
            if (sc.note) {
              if (sc.note.includes("|")) {
                const parts = sc.note.split("|")
                const metric = parts[0]?.trim()
                const obs = parts[1]?.trim()
                noteText = metric && obs ? `(${metric} - ${obs})` : metric ? `(${metric})` : `(${obs})`
              } else {
                noteText = `(${sc.note})`
              }
            }
            return `${critName}: ${resLabel} ${noteText}`.trim()
          }).join("; ")
        }

        const teacherComment = [
          s.devProfessionalComment ? `Chuyên môn: ${s.devProfessionalComment}` : "",
          s.devPsychologyComment ? `Tâm lý: ${s.devPsychologyComment}` : "",
          s.devImportantNote ? `Lưu ý: ${s.devImportantNote}` : ""
        ].filter(Boolean).join(". ")

        let generalResult = "";
        const bgh = s.bghApprovalStatus || "";
        const gdcs = s.gdcsApprovalStatus || "";
        const isApproved = (val: string) => val === "DAT" || val === "DAT_MIEN_HOC_THU" || val === "DAT_HOC_THU";

        if (bgh && gdcs) {
          if (isApproved(bgh) && isApproved(gdcs)) {
            if (gdcs === "DAT_HOC_THU" || (gdcs === "DAT" && bgh === "DAT_HOC_THU")) {
              generalResult = "Đạt - Học Thử";
            } else if (bgh === "DAT_MIEN_HOC_THU" || gdcs === "DAT_MIEN_HOC_THU" || bgh === "DAT" || gdcs === "DAT") {
              generalResult = "Đạt - Miễn Học Thử";
            } else {
              generalResult = "Đạt";
            }
          }
        }
        
        if (!generalResult) {
          if (bgh === "KHONG_DAT" || gdcs === "KHONG_DAT") {
            generalResult = "Không đạt";
          } else if (bgh === "Y_KIEN_KHAC" || gdcs === "Y_KIEN_KHAC") {
            generalResult = "Ý kiến khác";
          } else {
            generalResult = "Chưa duyệt";
          }
        }

        const firstScore = studentScoresList[0];
        const surveyDate = firstScore ? firstScore.createdAt : new Date();
        const sAgeGroup = getSurveyFormAgeGroup(s.grade, surveyDate);
        const batchStartDate = s.batch?.startDate ? new Date(s.batch.startDate) : null;
        const isStage2 = batchStartDate ? (!isNaN(batchStartDate.getTime()) && batchStartDate.getMonth() >= 0 && batchStartDate.getMonth() <= 4) : false;
        const matches = assignments.filter((a: any) => {
          if (a.periodId !== s.periodId) return false;
          if (a.grade === "Y_TE_B4A") return false;
          if (!isPreschoolAssignmentMatch(a.grade, sAgeGroup, isStage2)) return false;
          return !a.batchId || a.batchId === s.batchId;
        });
        const medicalMatches = assignments.filter((a: any) => {
          if (a.periodId !== s.periodId) return false;
          if (a.grade !== "Y_TE_B4A") return false;
          return !a.batchId || a.batchId === s.batchId;
        });
        const latestRound = latestRoundByStudent[s.id] || null;

        const teacherNameSet = new Set<string>();
        if (latestRound?.assignedTeacherName) teacherNameSet.add(latestRound.assignedTeacherName);
        if (latestRound?.teacherUserName) teacherNameSet.add(latestRound.teacherUserName);
        for (const m of matches) {
          if (m.user?.fullName) teacherNameSet.add(m.user.fullName);
        }
        const assignedTeachers = Array.from(teacherNameSet).join(", ") || "Chưa phân công";

        const medicalNameSet = new Set<string>();
        if (latestRound?.assignedMedicalName) medicalNameSet.add(latestRound.assignedMedicalName);
        if (latestRound?.medicalUserName) medicalNameSet.add(latestRound.medicalUserName);
        for (const m of medicalMatches) {
          if (m.user?.fullName) medicalNameSet.add(m.user.fullName);
        }
        const assignedMedicalStaff = Array.from(medicalNameSet).join(", ") || "";

        const datCount = studentScoresList.filter((sc: any) => sc.result === "DAT").length;
        const khongDatCount = studentScoresList.filter((sc: any) => sc.result === "KHONG_DAT").length;

        const trialPsy = trialPsyByStudent[s.id] || {};

        return {
          ...s,
          ...trialPsy,
          assignedTeachers,
          assignedMedicalStaff,
          b4aHealth: latestRound
            ? {
                heightCm: latestRound.heightCm ?? null,
                weightKg: latestRound.weightKg ?? null,
                bmi: latestRound.bmi ?? null,
                physicalStatus: latestRound.physicalStatus ?? null,
                medicalCheckedAt: latestRound.medicalCheckedAt ?? null,
                medicalUserName: latestRound.medicalUserName ?? null,
              }
            : null,
          datCount,
          khongDatCount,
          scoredCount: scoreMap[s.id] || 0,
          totalCriteria: criteriaMap[sAgeGroup] || 0,
          resolvedAgeGroup: sAgeGroup,
          theChatSummary: formatSummary(theChatScores),
          nhanThucSummary: formatSummary(nhanThucScores),
          ngonNguSummary: formatSummary(ngonNguScores),
          tinhCamXhTmSummary: formatSummary(tinhCamXhTmScores),
          scores: studentScoresList.map((sc) => ({
            id: sc.id,
            criteriaId: sc.criteriaId,
            result: sc.result,
            note: sc.note,
            criteria: sc.criteria ? {
              id: sc.criteria.id,
              code: sc.criteria.code,
              name: sc.criteria.name,
              ageGroup: sc.criteria.ageGroup,
              area: sc.criteria.area ? {
                id: sc.criteria.area.id,
                code: sc.criteria.area.code,
                name: sc.criteria.area.name
              } : null
            } : null
          })),
          teacherComment,
          generalResult
        }
      })

      // GĐCS restriction: only see students belonging to their assigned campus(es)
      const currentUser = session?.user as any;
      const userRole = (currentUser?.role || "").toUpperCase();
      const isGDCSUser = ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAO_VU_CS"].includes(userRole);

      if (isGDCSUser && currentUser?.id) {
        const assignments = await prisma.userCampusAssignment.findMany({
          where: { userId: currentUser.id },
          include: { campus: true }
        });
        result = result.filter((s: any) => {
          if (!s.admissionCampus) return false;
          return assignments.some(a => 
            isPreschoolCampusMatch(s.admissionCampus, a.campus.campusCode, a.campus.campusName) ||
            s.admissionCampus === a.campusId
          );
        });
      }

      return NextResponse.json(result)
    }

    return NextResponse.json({ error: "Need studentId or periodId" }, { status: 400 })
  } catch (e: any) {
    console.error("Preschool Dev Scores API error:", e);
    return NextResponse.json({ error: "Đã xảy ra lỗi hệ thống khi lưu trữ/truy xuất dữ liệu." }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session || !session.user) {
      return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." }, { status: 401 })
    }

    const currentUser = session.user as any
    const userRole = (currentUser?.role || "").toUpperCase()
    const userId = currentUser?.id || ""

    const isGlobalAdmin = ["ADMIN", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "KTDBCL"].includes(userRole)
    let isBghRole = isGlobalAdmin || ["BGH MN", "BGH_MN", "BGH_MAM_NON", "BGH MẦM NON", "BGH MÂM NON", "BGH", "BGH_CS"].includes(userRole)
    const isGDCSUser = ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAO_VU_CS"].includes(userRole)

    if (!isGlobalAdmin && !isBghRole && !isGDCSUser && userRole) {
      try {
        const dbPerms = await prisma.permission.findMany({
          where: { roleCode: userRole, module: { in: ["XET_DUYET_MAM_NON"] } }
        })
        isBghRole = dbPerms.some((p: any) => p.canRead || p.canUpdate || p.canCreate)
      } catch (e) {
        console.error("Error fetching permissions for BGH check in dev scores API:", e)
      }
    }

    const body = await req.json()
    const {
      studentId,
      scores,
      devProfessionalComment,
      devPsychologyComment,
      devImportantNote,
      devAssessmentResult,
      bghApprovalStatus,
      bghApprovalComment,
      gdcsApprovalStatus,
      gdcsApprovalComment,
      needPsychologyImmediate,
      psychologistUserId,
      psychologistName,
      psychologistEmail,
    } = body

    if (!studentId || !Array.isArray(scores)) {
      return NextResponse.json({ error: "Cần studentId và mảng scores" }, { status: 400 })
    }

    // Fetch student's current record to verify and safeguard permissions
    const student = await (prisma as any).preschoolInputAssessmentStudent.findUnique({
      where: { id: studentId },
      include: { period: true, batch: true }
    })
    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy học sinh" }, { status: 404 })
    }

    // Fetch user campus assignments to check for campus-bound rules
    const userAssignments = await prisma.userCampusAssignment.findMany({
      where: { userId },
      include: { campus: true }
    });

    const hasCampusMatch = isGlobalAdmin || userAssignments.length === 0 || userAssignments.some(ca => 
      isPreschoolCampusMatch(student.admissionCampus, ca.campus.campusCode, ca.campus.campusName) ||
      student.admissionCampus === ca.campusId
    );

    // BGH check: Global Admin or BGH MN roles with campus match
    const canApproveBGH = (isGlobalAdmin || isBghRole) && hasCampusMatch;

    // GDCS check: Global Admin or GDCS roles with campus match
    const canApproveGDCS = (isGlobalAdmin || isGDCSUser) && hasCampusMatch;

    const isApprover = canApproveBGH || canApproveGDCS || isGlobalAdmin;

    // Fetch existing scores for this student to detect actual changes (avoiding heavy transactions when approving)
    const existingScores = await (prisma as any).preschoolDevScore.findMany({
      where: { studentId },
      select: { id: true, criteriaId: true, result: true, note: true }
    });

    const existingScoreMap = new Map<string, any>();
    for (const es of existingScores) {
      existingScoreMap.set(es.criteriaId, es);
    }

    const validScores = scores.filter((s: any) => s.criteriaId && s.result);
    const changedScores: any[] = [];

    for (const s of validScores) {
      const existing = existingScoreMap.get(s.criteriaId);
      const newNote = s.note || null;
      if (!existing) {
        changedScores.push({ ...s, isNew: true });
      } else if (existing.result !== s.result || (existing.note || null) !== newNote) {
        changedScores.push({ ...s, id: existing.id, isNew: false });
      }
    }

    // Check lock only if someone is attempting to modify scores and is not an approver (or period/batch locked for evaluation entry)
    const isPeriodLocked = student.period?.status !== "ACTIVE";
    const isBatchLocked = student.batch?.status === "LOCKED" || student.batch?.status === "CLOSED";
    if (changedScores.length > 0 && !isApprover && (isPeriodLocked || isBatchLocked)) {
      return NextResponse.json({ error: "Hạng mục khảo sát mầm non (Kỳ/Đợt) đã bị Khóa. Không thể sửa điểm!" }, { status: 403 });
    }

    // Execute only changed scores in parallel (ultra-fast, avoid transaction timeout)
    if (changedScores.length > 0) {
      await Promise.all(
        changedScores.map((s) => {
          if (s.isNew) {
            return (prisma as any).preschoolDevScore.create({
              data: {
                studentId,
                criteriaId: s.criteriaId,
                result: s.result,
                note: s.note || null,
                assessorId: s.assessorId || null
              }
            });
          } else {
            return (prisma as any).preschoolDevScore.update({
              where: { id: s.id },
              data: {
                result: s.result,
                note: s.note || null,
                assessorId: s.assessorId || null
              }
            });
          }
        })
      );
    }

    // Kiểm tra hoàn thành phiếu đánh giá phát triển (B5/B4B) trước khi cho phép BGH đề xuất trình B10 hoặc GĐCS phê duyệt
    const approvalStatusesRequiringCompleteForm = new Set([
      "DE_XUAT_DAT",
      "DE_XUAT_CHUA_DAT",
      "DAT",
      "DAT_MIEN_HOC_THU",
      "KHONG_DAT",
      "CHUA_DAT",
    ]);
    const isSettingNewBghApproval =
      canApproveBGH &&
      typeof bghApprovalStatus === "string" &&
      approvalStatusesRequiringCompleteForm.has(bghApprovalStatus.toUpperCase()) &&
      bghApprovalStatus !== student.bghApprovalStatus;
    const isSettingGdcsApproval =
      canApproveGDCS &&
      typeof gdcsApprovalStatus === "string" &&
      approvalStatusesRequiringCompleteForm.has(gdcsApprovalStatus.toUpperCase());

    if (isSettingNewBghApproval || isSettingGdcsApproval) {
      const completeness = await checkPreschoolDevFormCompleteness(studentId, validScores);
      if (!completeness.ready) {
        return NextResponse.json(
          {
            error:
              completeness.reason ||
              "Phiếu đánh giá phát triển chưa hoàn thành đầy đủ tiêu chí B5/B4B. Vui lòng yêu cầu bổ sung phiếu trước khi duyệt.",
            code: "PRESCHOOL_FORM_INCOMPLETE",
            completeness,
          },
          { status: 400 }
        );
      }
    }

    // Determine user full name for logging approval
    let approverName = currentUser?.fullName || currentUser?.name;
    if (!approverName && userId) {
      try {
        const u = await prisma.user.findUnique({
          where: { id: userId },
          select: { fullName: true }
        });
        if (u?.fullName) approverName = u.fullName;
      } catch {}
    }
    approverName = approverName || currentUser?.email || "Người duyệt";

    // Determine updated BGH status and comment safely (never overwrite if not allowed)
    let updatedBghStatus = student.bghApprovalStatus;
    let updatedBghComment = student.bghApprovalComment;
    let finalBghUser = student.bghApprovalUser;
    let finalBghDate = student.bghApprovalDate;

    if (canApproveBGH && bghApprovalStatus !== undefined) {
      updatedBghStatus = bghApprovalStatus || null;
      updatedBghComment = bghApprovalComment !== undefined ? bghApprovalComment : student.bghApprovalComment;
      finalBghUser = bghApprovalStatus ? approverName : null;
      finalBghDate = bghApprovalStatus ? new Date() : null;
    }

    // Determine updated GDCS status and comment safely (never overwrite if not allowed)
    let updatedGdcsStatus = student.gdcsApprovalStatus;
    let updatedGdcsComment = student.gdcsApprovalComment;
    let finalGdcsUser = student.gdcsApprovalUser;
    let finalGdcsDate = student.gdcsApprovalDate;

    if (canApproveGDCS && gdcsApprovalStatus !== undefined) {
      updatedGdcsStatus = gdcsApprovalStatus || null;
      updatedGdcsComment = gdcsApprovalComment !== undefined ? gdcsApprovalComment : student.gdcsApprovalComment;
      finalGdcsUser = gdcsApprovalStatus ? approverName : null;
      finalGdcsDate = gdcsApprovalStatus ? new Date() : null;
    }

    // Recalculate final admissionResult
    const finalBgh = updatedBghStatus || "";
    const finalGdcs = updatedGdcsStatus || "";
    const isApproved = (s: string) =>
      s === "DAT" || s === "DAT_MIEN_HOC_THU" || s === "DAT_HOC_THU" || s === "DE_XUAT_DAT";

    let finalAdmissionResult = undefined;
    const hasBghOrGdcsStatus = Boolean(finalBgh || finalGdcs);

    if (hasBghOrGdcsStatus) {
      if (isApproved(finalBgh) && isApproved(finalGdcs)) {
        if (finalGdcs === "DAT_HOC_THU" || (finalGdcs === "DAT" && finalBgh === "DAT_HOC_THU")) {
          finalAdmissionResult = "Đạt - Học Thử";
        } else if (finalBgh === "DAT_MIEN_HOC_THU" || finalGdcs === "DAT_MIEN_HOC_THU" || finalBgh === "DAT" || finalGdcs === "DAT" || finalBgh === "DE_XUAT_DAT") {
          finalAdmissionResult = "Đạt - Miễn Học Thử";
        } else {
          finalAdmissionResult = "Đạt";
        }
      } else if (finalGdcs === "KHONG_DAT" || finalGdcs === "CHUA_DAT" || finalBgh === "KHONG_DAT" || finalBgh === "DE_XUAT_CHUA_DAT") {
        finalAdmissionResult = finalGdcs ? "Không đạt" : "Chưa duyệt";
      } else if (finalBgh === "Y_KIEN_KHAC" || finalGdcs === "Y_KIEN_KHAC") {
        finalAdmissionResult = "Ý kiến khác";
      } else {
        finalAdmissionResult = "Chưa duyệt";
      }
    } else {
      const finalDevResult = devAssessmentResult !== undefined ? devAssessmentResult : student.devAssessmentResult;
      if (finalDevResult === "DAT") {
        finalAdmissionResult = "Đạt";
      } else if (finalDevResult === "KHONG_DAT") {
        finalAdmissionResult = "Chưa duyệt";
      } else if (finalDevResult === "HOC_THU") {
        finalAdmissionResult = "Học thử";
      } else {
        finalAdmissionResult = "";
      }
    }

    // Save general comments and approvals to student record
    await (prisma as any).preschoolInputAssessmentStudent.update({
      where: { id: studentId },
      data: {
        devProfessionalComment: devProfessionalComment !== undefined ? devProfessionalComment : undefined,
        devPsychologyComment: devPsychologyComment !== undefined ? devPsychologyComment : undefined,
        devImportantNote: devImportantNote !== undefined ? devImportantNote : undefined,
        devAssessmentResult: devAssessmentResult !== undefined ? devAssessmentResult : undefined,
        admissionResult: finalAdmissionResult,
        bghApprovalStatus: updatedBghStatus,
        bghApprovalComment: updatedBghComment,
        bghApprovalUser: finalBghUser,
        bghApprovalDate: finalBghDate,
        gdcsApprovalStatus: updatedGdcsStatus,
        gdcsApprovalComment: updatedGdcsComment,
        gdcsApprovalUser: finalGdcsUser,
        gdcsApprovalDate: finalGdcsDate,
      }
    })

    // Đồng bộ 2 chiều sang PreschoolAssessmentRound & workflowStatus (B6/B9A & B10)
    try {
      const nowIso = new Date().toISOString();
      const mappedReviewDecision =
        updatedBghStatus === "DE_XUAT_DAT" || updatedBghStatus === "DAT" || updatedBghStatus === "DAT_MIEN_HOC_THU"
          ? "DE_XUAT_DAT"
          : updatedBghStatus === "DE_XUAT_CHUA_DAT" || updatedBghStatus === "KHONG_DAT"
            ? "DE_XUAT_CHUA_DAT"
            : updatedBghStatus === "HEN_TRAI_NGHIEM" || updatedBghStatus === "DAT_HOC_THU"
              ? "HEN_TRAI_NGHIEM_BO_SUNG"
              : null;

      const mappedGdcsDecision =
        updatedGdcsStatus === "DAT" || updatedGdcsStatus === "DAT_MIEN_HOC_THU"
          ? "DAT"
          : updatedGdcsStatus === "KHONG_DAT" || updatedGdcsStatus === "CHUA_DAT"
            ? "CHUA_DAT"
            : null;

      let nextWfStatus: string | null = null;
      if (mappedGdcsDecision) {
        nextWfStatus = "DA_DUYET";
      } else if (mappedReviewDecision === "HEN_TRAI_NGHIEM_BO_SUNG") {
        nextWfStatus = "CHO_TRAI_NGHIEM";
      } else if (mappedReviewDecision === "DE_XUAT_DAT" || mappedReviewDecision === "DE_XUAT_CHUA_DAT") {
        nextWfStatus = "CHO_DUYET";
      }

      if (nextWfStatus || mappedGdcsDecision) {
        await prisma.$executeRawUnsafe(
          `UPDATE "PreschoolInputAssessmentStudent"
           SET "workflowStatus" = COALESCE(?, "workflowStatus"),
               "finalApprovedOutcome" = COALESCE(?, "finalApprovedOutcome"),
               "updatedAt" = ?
           WHERE "id" = ?`,
          nextWfStatus,
          mappedGdcsDecision,
          nowIso,
          studentId
        );
      }

      const roundRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "id" FROM "PreschoolAssessmentRound" WHERE "studentId" = ? ORDER BY "roundNumber" DESC LIMIT 1`,
        studentId
      );
      const latestRoundId = roundRows?.[0]?.id;
      if (latestRoundId) {
        if (mappedReviewDecision && canApproveBGH && bghApprovalStatus !== undefined) {
          await prisma.$executeRawUnsafe(
            `UPDATE "PreschoolAssessmentRound"
             SET "reviewDecision" = ?, "reviewComment" = ?, "reviewedBy" = ?, "reviewedByName" = ?, "reviewedAt" = ?, "updatedAt" = ?
             WHERE "id" = ?`,
            mappedReviewDecision,
            updatedBghComment || null,
            userId || null,
            finalBghUser || approverName,
            (finalBghDate instanceof Date ? finalBghDate.toISOString() : nowIso),
            nowIso,
            latestRoundId
          );
        }
        if (mappedGdcsDecision && canApproveGDCS && gdcsApprovalStatus !== undefined) {
          await prisma.$executeRawUnsafe(
            `UPDATE "PreschoolAssessmentRound"
             SET "gdcsDecision" = ?, "gdcsComment" = ?, "gdcsUserId" = ?, "gdcsUserName" = ?, "gdcsApprovedAt" = ?, "status" = 'COMPLETED', "updatedAt" = ?
             WHERE "id" = ?`,
            mappedGdcsDecision,
            updatedGdcsComment || null,
            userId || null,
            finalGdcsUser || approverName,
            (finalGdcsDate instanceof Date ? finalGdcsDate.toISOString() : nowIso),
            nowIso,
            latestRoundId
          );
        }
      }
    } catch (syncRoundErr) {
      console.error("Sync PreschoolAssessmentRound error:", syncRoundErr);
    }

    // Xử lý đề nghị Khảo sát Tâm lý ngay lập tức (B7A) từ GV khảo sát: gửi email khẩn tới GV Tâm lý + CC Tổ trưởng Tổ Tâm lý
    let psychologyEmailSent = false;
    let psychologyRecipients: string[] = [];
    if (needPsychologyImmediate === true) {
      try {
        await ensurePreschoolWorkflowSchema();
        const nowIso = new Date().toISOString();
        let resolvedPsyId: string | null = psychologistUserId ? String(psychologistUserId).trim() : null;
        let resolvedPsyName: string = String(psychologistName || "").trim();
        let resolvedPsyEmail: string = String(psychologistEmail || "").trim();

        if (resolvedPsyId && (!resolvedPsyEmail || !resolvedPsyEmail.includes("@") || !resolvedPsyName)) {
          try {
            const teacherRow = await prisma.teacher.findFirst({
              where: { OR: [{ userId: resolvedPsyId }, { id: resolvedPsyId }] },
              include: { user: { select: { id: true, fullName: true, email: true } } },
            });
            if (teacherRow) {
              resolvedPsyId = teacherRow.user?.id || teacherRow.id;
              resolvedPsyName = resolvedPsyName || teacherRow.teacherName || teacherRow.user?.fullName || "";
              const realEmail =
                teacherRow.email && teacherRow.email.includes("@")
                  ? teacherRow.email.trim()
                  : teacherRow.user?.email && teacherRow.user.email.includes("@")
                    ? teacherRow.user.email.trim()
                    : "";
              if (realEmail) resolvedPsyEmail = realEmail;
            }
          } catch {}
        }

        const psyHeads = await resolvePsychologyDepartmentHeadRecipients();
        const primaryTo =
          resolvedPsyEmail && resolvedPsyEmail.includes("@")
            ? resolvedPsyEmail.toLowerCase()
            : psyHeads.emails[0] || "";
        const ccList = psyHeads.emails.filter((m) => m && m !== primaryTo);

        const existingPsyRows = await prisma.$queryRawUnsafe<any[]>(
          `SELECT "trialPsychologyStatus" FROM "PreschoolInputAssessmentStudent" WHERE "id" = ? LIMIT 1`,
          studentId
        );
        const existingStatus = existingPsyRows?.[0]?.trialPsychologyStatus;
        const nextPsyStatus =
          existingStatus && ["CONFIRMED", "COMPLETED", "EVALUATED"].includes(String(existingStatus).toUpperCase())
            ? existingStatus
            : "PENDING";

        await prisma.$executeRawUnsafe(
          `UPDATE "PreschoolInputAssessmentStudent"
           SET "trialPsychologyScreening" = 1,
               "trialPsychologistId" = COALESCE(?, "trialPsychologistId"),
               "trialPsychologistName" = COALESCE(?, "trialPsychologistName"),
               "trialPsychologistEmail" = COALESCE(?, "trialPsychologistEmail"),
               "trialPsychologyStatus" = ?,
               "updatedAt" = ?
           WHERE "id" = ?`,
          resolvedPsyId,
          resolvedPsyName || (psyHeads.names[0] ? `${psyHeads.names[0]} (Tổ trưởng Tổ Tâm lý)` : null),
          primaryTo || null,
          nextPsyStatus,
          nowIso,
          studentId
        );

        if (primaryTo) {
          const baseUrl = resolveRequestPublicBaseUrl(req);
          const recipientLabel = resolvedPsyName || psyHeads.names[0] || "Thầy/Cô Tổ Tâm lý";
          const noteText =
            String(devPsychologyComment || "").trim() ||
            String(devImportantNote || "").trim() ||
            `GV khảo sát (${approverName}) đề nghị khảo sát tâm lý ngay lập tức cho trẻ.`;

          const html = renderPreschoolPsychologyScreeningEmailHtml({
            student: {
              id: student.id,
              fullName: student.fullName || "Học sinh",
              studentCode: student.studentCode || "",
              grade: student.grade || "Mầm non",
              admissionCampus: student.admissionCampus || "Hệ thống Giáo dục Sky-Line",
              probationaryClass: student.probationaryClass || "Khảo sát đầu vào trực tiếp",
              probationaryTeacher: approverName,
              probationaryPeriod: `Khảo sát ngay (${new Date().toLocaleString("vi-VN")})`,
            },
            psychologistId: resolvedPsyId || undefined,
            psychologistName: recipientLabel,
            psychologistEmail: primaryTo,
            note: `${noteText}${psyHeads.names.length > 0 ? ` (Đã đồng gửi Tổ trưởng Tổ Tâm lý: ${psyHeads.names.join(", ")})` : ""}`,
            assignedByName: approverName,
            baseUrl,
          });

          const sent = await sendEmail({
            to: primaryTo,
            cc: ccList.length > 0 ? ccList : undefined,
            subject: `[Sky-Line SSM · KHẨN] Yêu cầu Khảo sát Tâm lý ngay (B7A) — Bé ${student.fullName || ""} (${student.studentCode || ""})`,
            html,
          });

          if (sent?.success) {
            psychologyEmailSent = true;
            psychologyRecipients = [primaryTo, ...ccList];
            await prisma.$executeRawUnsafe(
              `UPDATE "PreschoolInputAssessmentStudent"
               SET "trialPsychologyEmailSentAt" = ?, "updatedAt" = ?
               WHERE "id" = ?`,
              nowIso,
              nowIso,
              studentId
            );
          }

          await appendPreschoolAuditLog({
            studentId,
            action: psychologyEmailSent ? "SEND_PSYCHOLOGY_SCREENING_EMAIL" : "REQUEST_PSYCHOLOGY_SCREENING",
            fromStatus: null,
            toStatus: null,
            actorId: userId || null,
            actorName: approverName,
            actorRole: userRole || "TEACHER",
            source: "TEACHER_PORTAL",
            note: psychologyEmailSent
              ? `GV đề nghị Khảo sát Tâm lý ngay (B7A) — Đã gửi email khẩn tới ${primaryTo}${ccList.length > 0 ? ` (CC Tổ trưởng Tổ Tâm lý: ${ccList.join(", ")})` : ""}`
              : `GV đề nghị Khảo sát Tâm lý ngay (B7A) — Chưa gửi được email (${primaryTo})`,
            payload: {
              primaryTo,
              ccList,
              psychologistName: recipientLabel,
              emailSent: psychologyEmailSent,
            },
          }).catch(() => {});
        }
      } catch (psyErr) {
        console.error("Immediate psychology email error in preschool-dev-scores:", psyErr);
      }
    }

    return NextResponse.json({
      success: true,
      count: changedScores.length,
      psychologyEmailSent,
      psychologyRecipients,
    })
  } catch (e: any) {
    console.error("Preschool Dev Scores POST error:", e);
    return NextResponse.json({ error: e.message || "Đã xảy ra lỗi khi lưu kết quả đánh giá." }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const currentUser = session?.user as any
  const userRole = (currentUser?.role || "").toUpperCase()
  const isGlobalAdmin = userRole === "ADMIN" || ["KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "KHAO_THI", "ĐBCL", "DBCL"].includes(userRole) || userRole === "BGH MN" || userRole === "BGH_MN"
  if (!isGlobalAdmin) {
    return NextResponse.json({ error: "Forbidden: Chỉ quản trị viên mới được phép xóa điểm." }, { status: 403 })
  }
  try {
    const { searchParams } = new URL(req.url)
    const studentId = searchParams.get("studentId")
    
    if (studentId) {
      await (prisma as any).preschoolDevScore.deleteMany({ where: { studentId } })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: "Need studentId" }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
