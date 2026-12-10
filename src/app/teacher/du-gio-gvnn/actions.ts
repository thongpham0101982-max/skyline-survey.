"use server";

import { isSlotBelongsToForeignEsl, isExactWalkthroughForm } from "./utils";

import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { sendEmail } from "@/lib/mail";
import { assertActiveTeachers } from "@/lib/active-teacher-guard";
import {
  renderForeignObservationEvaluationForHost,
  renderForeignObservationEvaluationForObserver,
  SKYLINE_SSM_LOGIN_URL
} from "@/lib/email-templates";

function getTeacherResolvedEmail(teacher: any): string | null {
  if (!teacher) return null;
  const isRealEmail = (e?: string | null): boolean => {
    if (!e) return false;
    const clean = e.trim().toLowerCase();
    if (!clean.includes("@") || clean.includes(" ") || clean.length < 6) return false;
    const local = clean.split("@")[0];
    if (/^\d+$/.test(local)) return false; // Exclude numeric staff codes
    return !clean.includes("noreply");
  };

  let tEmail = (teacher.email || "").trim();
  if (tEmail && !tEmail.includes("@")) tEmail = `${tEmail}@skylineschool.edu.vn`;
  if (isRealEmail(tEmail)) return tEmail;

  let uEmail = (teacher.user?.email || "").trim();
  if (uEmail && !uEmail.includes("@")) uEmail = `${uEmail}@skylineschool.edu.vn`;
  if (isRealEmail(uEmail)) return uEmail;

  return null;
}

export async function getForeignObservationData(academicYearId?: string) {
  try {
    const session = await auth();
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized" };
    }

    const roleCode = (session.user as any)?.role || "TEACHER";
    const isAdmin = [
      "ADMIN",
      "ADMINISTRATOR",
      "BGH",
      "SUPER_ADMIN",
      "BAN_GIAM_HIEU",
      "TIEU_BAN_CHUYEN_MON",
      "TO_TRUONG_CHUYEN_MON"
    ].includes(roleCode.toUpperCase());

    const academicYears = await prisma.academicYear.findMany({
      orderBy: { startDate: "desc" }
    });

    const activeYear = academicYearId
      ? academicYears.find(y => y.id === academicYearId)
      : academicYears.find(y => y.status === "ACTIVE") || academicYears[0];

    const activeYearId = activeYear?.id;

    // Load current teacher
    let currentTeacher = await prisma.teacher.findFirst({
      where: {
        OR: [
          { email: session.user.email || "" },
          { id: session.user.id }
        ]
      },
      include: {
        departmentRel: {
          select: { id: true, code: true, name: true, blockCM: true }
        },
        departmentAssignments: {
          include: {
            department: { select: { id: true, code: true, name: true, blockCM: true } }
          }
        },
        campus: {
          select: { id: true, campusCode: true, campusName: true }
        }
      }
    });

    const activeYearTarget = currentTeacher && activeYearId
      ? await prisma.teacherAcademicYearTarget.findUnique({
          where: {
            teacherId_academicYearId: {
              teacherId: currentTeacher.id,
              academicYearId: activeYearId
            }
          }
        })
      : null;

    if (isAdmin && !currentTeacher) {
      currentTeacher = {
        id: session.user.id,
        teacherName: session.user.name || "BGH / Administrator",
        teacherCode: "ADMIN",
        email: session.user.email,
        position: "QLCM",
        departmentRel: { id: "ADMIN", name: "Ban Giám Hiệu / QLCM", code: "BGH" },
        requiredObserved: 0,
        requiredTaught: 0
      } as any;
    } else if (currentTeacher) {
      currentTeacher = {
        ...currentTeacher,
        observerType: activeYearTarget?.observerType || null,
        observeeType: activeYearTarget?.observeeType || null,
        requiredObserved: activeYearTarget?.requiredObserved || 0,
        observedUnit: activeYearTarget?.observedUnit || "tháng",
        requiredTaught: activeYearTarget?.requiredTaught || 0,
        taughtUnit: activeYearTarget?.taughtUnit || "tháng"
      } as any;
    }

    // Concurrently fetch all independent datasets with Promise.all
    const [allDepartments, rawTeachers, allTargets, campuses, classes] = await Promise.all([
      prisma.department.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" }
      }),
      prisma.teacher.findMany({
        where: { status: "ACTIVE" },
        include: {
          departmentRel: {
            select: { id: true, code: true, name: true, blockCM: true }
          },
          departmentAssignments: {
            include: {
              department: { select: { id: true, code: true, name: true, blockCM: true } }
            }
          },
          mainSubjectRel: {
            select: { id: true, subjectName: true }
          },
          campus: {
            select: { id: true, campusCode: true, campusName: true }
          },
          classes: {
            select: {
              classId: true,
              class: {
                select: {
                  id: true,
                  className: true,
                  grade: true,
                  level: true,
                  campusId: true
                }
              }
            }
          }
        },
        orderBy: { teacherName: "asc" }
      }),
      activeYearId
        ? prisma.teacherAcademicYearTarget.findMany({
            where: { academicYearId: activeYearId }
          })
        : Promise.resolve([]),
      prisma.campus.findMany({
        where: { NOT: { status: "INACTIVE" } },
        orderBy: { campusName: "asc" }
      }),
      prisma.class.findMany({
        where: {
          status: "ACTIVE",
          ...(activeYearId ? { academicYearId: activeYearId } : {})
        },
        select: {
          id: true,
          classCode: true,
          className: true,
          level: true,
          grade: true,
          campusId: true,
          academicYearId: true
        },
        orderBy: { className: "asc" }
      })
    ]);

    const targetsMap = new Map(allTargets.map(t => [t.teacherId, t]));

    const teachers = rawTeachers.map(t => {
      const target = targetsMap.get(t.id);
      return {
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        email: t.email,
        position: t.position || "GV",
        campusId: t.campusId,
        campus: t.campus?.campusName || "",
        campusObj: t.campus,
        department: t.departmentRel?.name || "",
        departmentId: t.departmentId || t.departmentRel?.id || "",
        departmentRel: t.departmentRel,
        departmentAssignments: (t.departmentAssignments || []).map((da: any) => ({
          id: da.id,
          departmentId: da.departmentId || da.department?.id,
          departmentName: da.department?.name || "",
          departmentCode: da.department?.code || "",
          position: da.position
        })),
        classes: t.classes || [],
        observerType: target?.observerType || null,
        observeeType: target?.observeeType || null,
        requiredObserved: target?.requiredObserved || 0,
        observedUnit: target?.observedUnit || "tháng",
        requiredTaught: target?.requiredTaught || 0,
        taughtUnit: target?.taughtUnit || "tháng"
      };
    });

    let teacherStats = { taughtCount: 0, observedCount: 0, eslTaughtCount: 0, eslObservedCount: 0 };
    if (currentTeacher?.id) {
      const yearSlotCondition: any = activeYear
        ? {
            OR: [
              { academicYearId: activeYear.id },
              {
                AND: [
                  { academicYearId: null },
                  {
                    date: {
                      gte: activeYear.startDate,
                      lte: activeYear.endDate
                    }
                  }
                ]
              }
            ]
          }
        : {};

      const teacherSlots = await prisma.observationSlot.findMany({
        where: {
          status: { in: ["ACTIVE", "PENDING_TEACHER_APPROVAL", "REJECTED", "OPEN", "EXPIRED"] },
          AND: [
            yearSlotCondition,
            {
              OR: [
                { teacherId: currentTeacher.id },
                { registrations: { some: { teacherId: currentTeacher.id } } }
              ]
            }
          ]
        },
        include: {
          registrations: {
            include: { evaluation: true }
          }
        }
      }).catch(() => []);

      teacherSlots.forEach((slot: any) => {
        const weight = slot.isDoublePeriod ? 2 : 1;
        const isEsl = (slot.subjectName || "").includes("ESL") ||
          (slot.subjectName || "").toLowerCase().includes("tiếng anh (esl)") ||
          (slot.topic || "").toLowerCase().includes("foreign english") ||
          slot.requestOrigin === "FOREIGN_WALKTHROUGH";

        if (slot.teacherId === currentTeacher.id) {
          const hasEval = slot.registrations?.some((r: any) => r.evaluation && r.evaluation.reEvaluationStatus !== "DRAFT");
          if (hasEval) {
            teacherStats.taughtCount += weight;
            if (isEsl) teacherStats.eslTaughtCount += weight;
          }
        }

        const myReg = slot.registrations?.find((r: any) => r.teacherId === currentTeacher.id);
        if (myReg && myReg.isApproved && myReg.evaluation && myReg.evaluation.reEvaluationStatus !== "DRAFT") {
          teacherStats.observedCount += weight;
          if (isEsl) teacherStats.eslObservedCount += weight;
        }
      });
    }

    return {
      success: true,
      currentTeacher,
      departments: allDepartments,
      teachers,
      campuses,
      classes,
      academicYears,
      selectedYearId: activeYearId,
      teacherStats
    };
  } catch (error: any) {
    console.error("Error in getForeignObservationData:", error);
    return { success: false, error: error.message };
  }
}

export async function createForeignObservationWithEvaluation(data: {
  observerId?: string;
  academicYearId?: string;
  teacherId: string;
  campusId: string;
  classId?: string;
  className?: string;
  subjectName?: string;
  numberOfStudents?: string;
  lessonDuration?: string;
  date: string;
  period?: string;
  room?: string;
  topic?: string;
  targetSkills?: string[];
  indicators: Record<string, { rating: string; evidence?: string; studentImpact?: string }>;
  teacherVoice?: {
    workingWell?: string;
    challenges?: string;
    curriculumAdjustments?: string;
    supportNeeded?: string;
    reflectionQ1?: string;
    reflectionQ2?: string;
    reflectionQ3?: string;
    reflectionQ4?: string;
  };
  summary?: {
    keyStrengths?: string;
    keyChallenges?: string;
    studentProgressEvidence?: string;
    studentsNeedingSupport?: string;
    curriculumChallenges?: string;
    teacherSuggestedFocus?: string;
    supportRequired?: string;
    agreedActions?: string;
  };
  overallRating?: string;
  totalScore?: number;
  avgScore?: number;
  calculatedAvgScore?: number;
  isDraft?: boolean;
}) {
  try {
    const session = await auth();
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized" };
    }

    const hostTeacher = await prisma.teacher.findUnique({
      where: { id: data.teacherId },
      include: {
        campus: true,
        departmentRel: true,
        user: true
      }
    });

    if (!hostTeacher) {
      return { success: false, error: "Teacher to be observed not found" };
    }

    let evaluatorTeacher = null;
    if (data.observerId) {
      evaluatorTeacher = await prisma.teacher.findUnique({
        where: { id: data.observerId },
        include: { user: true, campus: true }
      });
    }
    if (!evaluatorTeacher && session.user?.id) {
      evaluatorTeacher = await prisma.teacher.findFirst({
        where: {
          OR: [
            { userId: session.user.id },
            { id: session.user.id },
            { email: session.user.email || "" }
          ]
        },
        include: { user: true, campus: true }
      });
    }
    if (!evaluatorTeacher && session.user?.email) {
      evaluatorTeacher = await prisma.teacher.findFirst({
        where: { email: session.user.email },
        include: { user: true, campus: true }
      });
    }
    if (!evaluatorTeacher && session.user.email) {
      try {
        evaluatorTeacher = await (prisma.teacher as any).create({
          data: {
            teacherCode: "ADMIN_" + (session.user.name || "GV").substring(0, 3).toUpperCase(),
            teacherName: session.user.name || "Administrator",
            email: session.user.email,
            position: "QLCM",
            status: "ACTIVE"
          } as any,
          include: { user: true, campus: true }
        });
      } catch (e) {
        evaluatorTeacher = await prisma.teacher.findFirst({
          include: { user: true, campus: true }
        });
      }
    }

    const evaluatorId = evaluatorTeacher?.id || hostTeacher.id;

    let academicYear = data.academicYearId
      ? await prisma.academicYear.findUnique({ where: { id: data.academicYearId } })
      : await prisma.academicYear.findFirst({ where: { status: "ACTIVE" } });
    if (!academicYear) {
      academicYear = await prisma.academicYear.findFirst({
        orderBy: { startDate: "desc" }
      });
    }

    let subject = await prisma.subject.findFirst({
      where: {
        OR: [
          { subjectCode: "INT-ENG" },
          { subjectCode: "ESL" },
          { subjectName: data.subjectName || "English" },
          { subjectName: "Tiếng Anh (ESL)" },
          { subjectName: "Tiếng Anh" },
          { subjectCode: "ENG" }
        ]
      }
    });

    if (!subject) {
      subject = await prisma.subject.create({
        data: {
          subjectCode: "INT-ENG",
          subjectName: data.subjectName || "English",
          category: "BILINGUAL",
          description: "English as a Second Language"
        }
      });
    }

    let classObj = null;
    if (data.classId) {
      classObj = await prisma.class.findUnique({
        where: { id: data.classId },
        include: { campus: true }
      });
    }

    let slotCampusId = data.campusId || classObj?.campusId || null;
    let slotCampusName = classObj?.campus?.campusName || null;

    if (!slotCampusName && (data.className || classObj?.className)) {
      const cName = data.className || classObj?.className || "";
      const m = cName.match(/[-_. ](CS\d+)/i);
      if (m) {
        const found = await prisma.campus.findFirst({
          where: {
            OR: [
              { campusName: m[1].toUpperCase() },
              { campusCode: m[1].toUpperCase() }
            ]
          }
        });
        if (found) {
          slotCampusId = found.id;
          slotCampusName = found.campusName;
        }
      }
    }

    if (!slotCampusId) slotCampusId = hostTeacher.campusId || null;
    if (!slotCampusName) slotCampusName = hostTeacher.campus?.campusName || null;

    const periodMap: Record<string, { start: string, end: string }> = {
      "Tiết 1": { start: "07:30", end: "08:15" },
      "Tiết 2": { start: "08:20", end: "09:05" },
      "Tiết 3": { start: "09:20", end: "10:05" },
      "Tiết 4": { start: "10:10", end: "10:55" },
      "Tiết 5": { start: "13:30", end: "14:15" },
      "Tiết 6": { start: "14:20", end: "15:05" },
      "Tiết 7": { start: "15:10", end: "15:55" },
      "Tiết 8": { start: "15:55", end: "16:40" }
    };
    const timeRange = periodMap[data.period || "Tiết 1"] || { start: "07:30", end: "08:15" };
    const observationDate = new Date(data.date);

    const activeHostCheck = await assertActiveTeachers([hostTeacher?.id]);
    if (!activeHostCheck.ok) {
      return { success: false, error: activeHostCheck.error };
    }

    const slot = await prisma.observationSlot.create({
      data: {
        teacherId: hostTeacher.id,
        targetDeptId: hostTeacher.departmentId || null,
        classId: data.classId || null,
        className: data.className || classObj?.className || "ESL Class",
        level: classObj?.level || hostTeacher.departmentRel?.blockCM || "Tiểu học",
        grade: classObj?.grade ? `Khối ${classObj.grade}` : (data.className || "Khối 1"),
        subjectId: subject?.id || null,
        subjectName: data.subjectName || subject?.subjectName || "Tiếng Anh (ESL)",
        topic: data.topic || "CLASS OBSERVATION & TEACHING SUPPORT",
        lessonPlanName: data.topic || "CLASS OBSERVATION & TEACHING SUPPORT",
        date: observationDate,
        startTime: data.period || timeRange.start,
        endTime: timeRange.end,
        room: data.room || "Phòng học",
        description: "Dự giờ GVNN / Tổ Tiếng Anh",
        visibilityType: "PUBLIC",
        maxSeats: 4,
        status: data.isDraft ? "DRAFT" : "COMPLETED",
        requestOrigin: "FOREIGN_WALKTHROUGH",
        academicYearId: academicYear?.id || null,
        campusId: slotCampusId,
        campusName: slotCampusName
      }
    });

    const registration = await prisma.observationRegistration.create({
      data: {
        slotId: slot.id,
        teacherId: evaluatorId,
        isApproved: true,
        approvedAt: new Date()
      }
    });

    const evaluationCriteria = [
      // Section A: Learning Environment & Student Engagement
      { id: 1, section: "A", name: "Students feel safe, respected and comfortable participating", weight: 1 },
      { id: 2, section: "A", name: "Classroom routines and behaviour support learning effectively", weight: 1 },
      { id: 3, section: "A", name: "Students are actively engaged in the learning activities", weight: 1 },
      { id: 4, section: "A", name: "Students have opportunities to ask questions, express ideas and interact with others", weight: 1 },
      { id: 5, section: "A", name: "The teacher builds positive and respectful relationships with students", weight: 1 },
      // Section B: Teaching & Learning
      { id: 6, section: "B", name: "Activities are aligned with the learning objectives and curriculum", weight: 1 },
      { id: 7, section: "B", name: "Instructions and explanations are clear and appropriate for students' level", weight: 1 },
      { id: 8, section: "B", name: "Teaching strategies help students understand, practise and apply learning", weight: 1 },
      { id: 9, section: "B", name: "The teacher checks students' understanding during the lesson", weight: 1 },
      { id: 10, section: "B", name: "Learning resources and technology are used purposefully", weight: 1 },
      // Section C: Differentiation & Student Support
      { id: 11, section: "C", name: "Tasks and support are appropriate for the range of student abilities", weight: 1 },
      { id: 12, section: "C", name: "Students who need additional support receive appropriate scaffolding", weight: 1 },
      { id: 13, section: "C", name: "Students are encouraged to develop independence in learning", weight: 1 },
      // Section D: Curriculum Implementation
      { id: 14, section: "D", name: "The planned content is appropriate for the students' current level", weight: 1 },
      { id: 15, section: "D", name: "The amount of curriculum content is realistic within the allocated teaching time", weight: 1 },
      { id: 16, section: "D", name: "Teaching materials/resources support effective curriculum delivery", weight: 1 },
      { id: 17, section: "D", name: "The teacher is able to implement the curriculum as intended", weight: 1 },
      // Section E: Assessment & Student Progress
      { id: 18, section: "E", name: "The teacher uses formative assessment/checks for understanding regularly", weight: 1 },
      { id: 19, section: "E", name: "Students receive clear feedback that helps them improve", weight: 1 },
      { id: 20, section: "E", name: "Students who are not making expected progress are identified and supported", weight: 1 }
    ];

    let totalScoreSum = 0;
    let totalScoreCount = 0;

    const criterionScores = evaluationCriteria.map(crit => {
      const ind = data.indicators[crit.id.toString()] || data.indicators[crit.id];
      const rating = ind?.rating || "3";
      let score = 3;
      if (rating === "4") score = 4;
      else if (rating === "3") score = 3;
      else if (rating === "2") score = 2;
      else if (rating === "1") score = 1;
      else if (rating === "NO" || rating === "N/O") score = 0;

      if (score > 0) {
        totalScoreSum += score;
        totalScoreCount++;
      }

      return {
        criterionId: crit.id,
        criterionName: crit.name,
        section: crit.section,
        rating,
        score,
        evidence: ind?.evidence || "",
        notes: ind?.studentImpact || ""
      };
    });

    const rawProvidedScore = typeof data.totalScore === "number" && !isNaN(data.totalScore)
      ? data.totalScore
      : (typeof data.avgScore === "number" && !isNaN(data.avgScore)
        ? data.avgScore
        : (typeof data.calculatedAvgScore === "number" && !isNaN(data.calculatedAvgScore)
          ? data.calculatedAvgScore
          : null));

    const calculatedAvgScore: number = rawProvidedScore !== null
      ? rawProvidedScore
      : (totalScoreCount > 0
        ? Number((totalScoreSum / totalScoreCount).toFixed(2))
        : 0);

    const tvRaw = data.teacherVoice || {};
    const normalizedTeacherVoice = {
      workingWell: tvRaw.workingWell || (tvRaw as any).reflectionQ1 || "",
      challenges: tvRaw.challenges || (tvRaw as any).reflectionQ2 || "",
      curriculumAdjustments: tvRaw.curriculumAdjustments || (tvRaw as any).reflectionQ3 || "",
      supportNeeded: tvRaw.supportNeeded || (tvRaw as any).reflectionQ4 || "",
      reflectionQ1: (tvRaw as any).reflectionQ1 || tvRaw.workingWell || "",
      reflectionQ2: (tvRaw as any).reflectionQ2 || tvRaw.challenges || "",
      reflectionQ3: (tvRaw as any).reflectionQ3 || tvRaw.curriculumAdjustments || "",
      reflectionQ4: (tvRaw as any).reflectionQ4 || tvRaw.supportNeeded || ""
    };

    const generalComment = JSON.stringify({
      targetSkills: data.targetSkills || [],
      numberOfStudents: data.numberOfStudents || "",
      lessonDuration: data.lessonDuration || "",
      subjectName: data.subjectName || "Tiếng Anh (ESL)",
      teacherVoice: normalizedTeacherVoice,
      summary: data.summary || {},
      overallRatingText: data.overallRating || "Effective Practice",
      period: data.period || "Tiết 1",
      room: data.room || "Phòng học",
      topic: data.topic || "",
      criterionScores
    });

    await prisma.observationEvaluation.create({
      data: {
        registrationId: registration.id,
        slotId: slot.id,
        evaluatorId: evaluatorId,
        score1: criterionScores[0]?.score ?? null,
        score2: criterionScores[1]?.score ?? null,
        score3: criterionScores[2]?.score ?? null,
        score4: criterionScores[3]?.score ?? null,
        score5: criterionScores[4]?.score ?? null,
        score6: criterionScores[5]?.score ?? null,
        score7: criterionScores[6]?.score ?? null,
        score8: criterionScores[7]?.score ?? null,
        score9: criterionScores[8]?.score ?? null,
        score10: criterionScores[9]?.score ?? null,
        totalScore: calculatedAvgScore,
        strengths: data.summary?.keyStrengths || "",
        improvements: data.summary?.keyChallenges || "",
        generalComment,
        overallRating: data.overallRating || "Effective Practice",
        reEvaluationStatus: data.isDraft ? "DRAFT" : null,
        submittedAt: new Date()
      }
    });

    // Update quotas
    if (!data.isDraft && academicYear?.id) {
      try {
        await prisma.teacherAcademicYearTarget.upsert({
          where: {
            teacherId_academicYearId: {
              teacherId: data.teacherId,
              academicYearId: academicYear.id
            }
          },
          update: {
            requiredTaught: { increment: 1 }
          },
          create: {
            teacherId: data.teacherId,
            academicYearId: academicYear.id,
            requiredTaught: 1,
            requiredObserved: 0
          }
        });

        if (evaluatorId) {
          await prisma.teacherAcademicYearTarget.upsert({
            where: {
              teacherId_academicYearId: {
                teacherId: evaluatorId,
                academicYearId: academicYear.id
              }
            },
            update: {
              requiredObserved: { increment: 1 }
            },
            create: {
              teacherId: evaluatorId,
              academicYearId: academicYear.id,
              requiredTaught: 0,
              requiredObserved: 1
            }
          });
        }
      } catch (e) {
        console.warn("Could not update target counts:", e);
      }
    }

    if (!data.isDraft) {
      try {
        const hostEmail = getTeacherResolvedEmail(hostTeacher);
        const evaluatorEmail = getTeacherResolvedEmail(evaluatorTeacher);
        const dateStr = observationDate.toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "short",
          day: "numeric"
        });
        const evaluatorName = evaluatorTeacher?.teacherName || session.user?.name || "Academic Supervisor";

        // 1. Send evaluation email to Foreign Teacher (Host)
        if (hostEmail) {
          const emailSubject = `[Sky-line SMS - ESL Observation] Lesson Evaluation Completed: ${data.topic || "English Lesson"}`;
          const emailHtml = renderForeignObservationEvaluationForHost({
            hostName: hostTeacher.teacherName,
            observerName: evaluatorName,
            topic: data.topic || "English Lesson",
            subjectName: data.subjectName || "Tiếng Anh (ESL)",
            className: data.className || "ESL Class",
            campusName: slotCampusName || "Sky-Line",
            dateStr: dateStr,
            period: data.period || "Tiết 1",
            room: data.room || "Phòng học",
            totalScore: calculatedAvgScore.toString(),
            rating: data.overallRating || "Effective Practice",
            strengths: data.summary?.keyStrengths || undefined,
            challenges: data.summary?.keyChallenges || undefined,
            directLink: `${SKYLINE_SSM_LOGIN_URL}/teacher/du-gio-gvnn`
          });

          await sendEmail({
            to: hostEmail,
            subject: emailSubject,
            html: emailHtml,
            from: "SKY-LINE ACADEMIC OBSERVATION"
          }).catch(err => console.error("Failed to send foreign teacher email:", err));

          const hostUserId = hostTeacher.userId || hostTeacher.user?.id;
          if (hostUserId) {
            await prisma.notification.create({
              data: {
                userId: hostUserId,
                title: "ESL Observation Evaluation Completed 🌟",
                message: `Your lesson "${data.topic || "English Lesson"}" (${data.className || "ESL Class"}) was evaluated by ${evaluatorName}. Rating: ${data.overallRating || "Effective Practice"}.`,
                link: "/teacher/du-gio-gvnn",
                isRead: false
              }
            }).catch(e => console.warn("Failed to create foreign teacher notification:", e));
          }
        }

        // 2. Send confirmation copy to Observer / Evaluator
        if (evaluatorEmail && evaluatorEmail !== hostEmail) {
          const observerSubject = `[Sky-line SMS - ESL Observation] Evaluation Confirmation: ${hostTeacher.teacherName} - ${data.topic || "English Lesson"}`;
          const observerHtml = renderForeignObservationEvaluationForObserver({
            observerName: evaluatorName,
            hostName: hostTeacher.teacherName,
            topic: data.topic || "English Lesson",
            subjectName: data.subjectName || "Tiếng Anh (ESL)",
            className: data.className || "ESL Class",
            campusName: slotCampusName || "Sky-Line",
            dateStr: dateStr,
            period: data.period || "Tiết 1",
            room: data.room || "Phòng học",
            totalScore: calculatedAvgScore.toString(),
            rating: data.overallRating || "Effective Practice",
            strengths: data.summary?.keyStrengths || undefined,
            challenges: data.summary?.keyChallenges || undefined,
            directLink: `${SKYLINE_SSM_LOGIN_URL}/teacher/du-gio-gvnn`
          });

          await sendEmail({
            to: evaluatorEmail,
            subject: observerSubject,
            html: observerHtml,
            from: "SKY-LINE ACADEMIC OBSERVATION"
          }).catch(err => console.error("Failed to send observer confirmation email:", err));

          const evaluatorUserId = evaluatorTeacher?.userId || evaluatorTeacher?.user?.id;
          if (evaluatorUserId) {
            await prisma.notification.create({
              data: {
                userId: evaluatorUserId,
                title: "Đã hoàn tất đánh giá tiết dạy GVNN 🌟",
                message: `Thầy/Cô đã hoàn tất phiếu đánh giá tiết dạy ESL của GV ${hostTeacher.teacherName} (${data.topic || "English Lesson"}).`,
                link: "/teacher/du-gio-gvnn",
                isRead: false
              }
            }).catch(e => console.warn("Failed to create evaluator notification:", e));
          }
        }
      } catch (mailErr) {
        console.error("Failed to process foreign observation email & notifications:", mailErr);
      }
    }
    revalidatePath("/teacher/du-gio-gvnn");
    revalidatePath("/admin/du-gio-gvnn");
    revalidatePath("/teacher/du-gio");
    revalidatePath("/teacher/du-gio-mam-non");
    revalidatePath("/admin/tong-hop-du-gio");

    return {
      success: true,
      message: data.isDraft
        ? "Draft saved successfully!"
        : "Observation and evaluation submitted successfully!"
    };
  } catch (error: any) {
    console.error("Error creating foreign observation:", error);
    return { success: false, error: error.message };
  }
}

export async function getForeignObservationSlots(params?: string | {
  academicYearId?: string;
  campusId?: string;
  deptId?: string;
  grade?: string;
  date?: string;
  month?: string;
  onlyMySlots?: boolean;
}) {
  try {
    const session = await auth();
    if (!session || !session.user) {
      return { success: false, error: "Unauthorized" };
    }

    const roleCode = (session.user as any)?.role || "TEACHER";
    const isAdmin = [
      "ADMIN",
      "ADMINISTRATOR",
      "BGH",
      "SUPER_ADMIN",
      "BAN_GIAM_HIEU",
      "TIEU_BAN_CHUYEN_MON",
      "TO_TRUONG_CHUYEN_MON"
    ].includes(roleCode.toUpperCase());

    const currentTeacher = await prisma.teacher.findFirst({
      where: {
        OR: [
          { userId: session.user.id },
          { email: session.user.email || "" },
          { id: session.user.id }
        ]
      }
    });

    const andConditions: any[] = [
      {
        OR: [
          { requestOrigin: "FOREIGN_WALKTHROUGH" },
          { description: { contains: "Dự giờ GVNN" } },
          { description: { contains: "GVNN" } },
          { topic: { contains: "Walkthrough" } },
          { topic: { contains: "Foreign" } },
          {
            registrations: {
              some: {
                evaluation: {
                  OR: [
                    { overallRating: { in: ["Strong Practice", "Effective", "Developing", "Needs Support", "Effective Practice"] } },
                    { generalComment: { contains: "criterionScores" } }
                  ]
                }
              }
            }
          }
        ]
      }
    ];

    const academicYearId = typeof params === "string" ? params : params?.academicYearId;
    if (academicYearId && academicYearId !== "all") {
      andConditions.push({ academicYearId });
    }

    const shouldRestrictToTeacher = typeof params === "object" && params?.onlyMySlots
      ? true
      : (!isAdmin);

    if (shouldRestrictToTeacher && currentTeacher) {
      andConditions.push({
        OR: [
          { teacherId: currentTeacher.id },
          { registrations: { some: { teacherId: currentTeacher.id } } }
        ]
      });
    }

    if (typeof params === "object" && params) {
      if (params.campusId && params.campusId !== "all") {
        andConditions.push({ campusId: params.campusId });
      }
      if (params.grade && params.grade !== "all") {
        andConditions.push({ grade: params.grade });
      }
      if (params.deptId && params.deptId !== "all") {
        andConditions.push({ targetDeptId: params.deptId });
      }
      if (params.date) {
        const start = new Date(params.date);
        start.setHours(0, 0, 0, 0);
        const end = new Date(params.date);
        end.setHours(23, 59, 59, 999);
        andConditions.push({ date: { gte: start, lte: end } });
      }
    }

    const slots = await prisma.observationSlot.findMany({
      where: { AND: andConditions },
      include: {
        teacher: {
          select: {
            id: true,
            teacherName: true,
            teacherCode: true,
            position: true,
            departmentId: true,
            departmentRel: true,
            campusId: true,
            campus: {
              select: { id: true, campusName: true }
            }
          }
        },
        registrations: {
          include: {
            teacher: {
              select: {
                id: true,
                teacherName: true,
                teacherCode: true,
                position: true
              }
            },
            evaluation: true
          }
        },
        academicYear: true
      },
      orderBy: { date: "desc" }
    });

    const filteredSlots = slots.filter(isExactWalkthroughForm);
    return { success: true, slots: filteredSlots };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
