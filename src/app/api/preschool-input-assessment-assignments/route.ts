// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertActiveUsers } from "@/lib/active-teacher-guard";
import { auth } from "@/lib/auth";
import { sendEmail, formatVietnamEmailDateTime } from "@/lib/mail";
import {
  PRESCHOOL_ASSIGNMENT_PERMISSION_MODULES,
  isBatchAllowedForSender,
  resolveAssignmentSenderContext,
  resolveEmailCampusBranding,
} from "@/lib/entrance-assignment-mail";
import {
  getClientIpFromRequest,
  requireEntranceOperationsSession,
  writeSecurityAuditLog,
} from "@/lib/security-guard";
import { executeEntranceWorkflowAction } from "@/lib/entrance-progress/entranceProgressEngine";
import { ensurePreschoolWorkflowSchema } from "@/lib/preschool-workflow-db";
import { PRESCHOOL_FORM_REGISTRY } from "@/lib/preschool-workflow";
import { expandPreschoolGradeAliases, matchesPreschoolGrade } from "@/lib/preschool";

async function ensurePreschoolAssignmentScheduleTable() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PreschoolAssignmentSchedule" (
        "id" TEXT PRIMARY KEY,
        "assignmentId" TEXT NOT NULL UNIQUE,
        "surveyDate" TEXT,
        "surveyStartTime" TEXT,
        "surveyEndTime" TEXT,
        "surveyTimeNote" TEXT,
        "updatedAt" TEXT NOT NULL
      )
    `);
  } catch (err) {
    console.error("ensurePreschoolAssignmentScheduleTable error:", err);
  }
}

function formatPreschoolSurveyDateVi(isoDate?: string | null): string {
  if (!isoDate) return "";
  const raw = String(isoDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}/${dt.getFullYear()}`;
}

function formatPreschoolScheduleDisplay(info?: {
  surveyDate?: string | null;
  surveyStartTime?: string | null;
  surveyEndTime?: string | null;
  surveyTimeNote?: string | null;
}): string {
  if (!info) return "";
  const datePart = formatPreschoolSurveyDateVi(info.surveyDate);
  const start = String(info.surveyStartTime || "").trim();
  const end = String(info.surveyEndTime || "").trim();
  const timePart = start && end ? `${start} – ${end}` : start || end;
  const notePart = String(info.surveyTimeNote || "").trim();
  return [datePart, timePart, notePart].filter(Boolean).join(" • ");
}

async function fetchPreschoolAssignmentSchedulesMap(assignmentIds: string[]): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  if (!assignmentIds.length) return map;
  try {
    await ensurePreschoolAssignmentScheduleTable();
    const placeholders = assignmentIds.map(() => "?").join(",");
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT "assignmentId", "surveyDate", "surveyStartTime", "surveyEndTime", "surveyTimeNote"
       FROM "PreschoolAssignmentSchedule"
       WHERE "assignmentId" IN (${placeholders})`,
      ...assignmentIds
    );
    for (const r of rows) {
      map.set(r.assignmentId, {
        surveyDate: r.surveyDate || "",
        surveyStartTime: r.surveyStartTime || "",
        surveyEndTime: r.surveyEndTime || "",
        surveyTimeNote: r.surveyTimeNote || "",
      });
    }
  } catch (err) {
    console.error("fetchPreschoolAssignmentSchedulesMap error:", err);
  }
  return map;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await ensurePreschoolWorkflowSchema();
    const { searchParams } = new URL(req.url);
    const periodId = searchParams.get("periodId");
    const batchId = searchParams.get("batchId");
    const grade = searchParams.get("grade");
    const exactBatch = searchParams.get("exactBatch") === "1";

    if (!periodId) {
      return NextResponse.json({ error: "Missing periodId parameter" }, { status: 400 });
    }

    const where: any = { periodId };
    
    if (batchId && batchId !== "all" && batchId !== "null") {
      if (exactBatch) {
        where.batchId = batchId;
      } else {
        where.OR = [
          { batchId: batchId },
          { batchId: null }
        ];
      }
    } else if (batchId === "null") {
      where.batchId = null;
    }

    if (grade && grade !== "all") {
      const parts = grade.split(",").map(x => x.trim()).filter(Boolean);
      const mappedGrades = new Set<string>();
      for (const p of parts) {
        for (const alias of expandPreschoolGradeAliases(p)) {
          mappedGrades.add(alias);
        }
      }
      where.grade = { in: Array.from(mappedGrades) };
    }

    const assignments = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findMany({
      where,
      include: {
        user: {
          select: { id: true, fullName: true, email: true, role: true }
        },
        delegatedUser: {
          select: { id: true, fullName: true, email: true, role: true }
        },
        period: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: "desc" }
    });

    // Bổ sung surveySystem & formCode từ cột mở rộng
    if (assignments.length > 0) {
      try {
        const ids = assignments.map((a: any) => a.id);
        const placeholders = ids.map(() => "?").join(",");
        const metaRows = await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id", "surveySystem", "formCode" FROM "PreschoolInputAssessmentTeacherAssignment" WHERE "id" IN (${placeholders})`,
          ...ids
        );
        const metaMap = new Map(metaRows.map((r) => [r.id, r]));
        const schedMap = await fetchPreschoolAssignmentSchedulesMap(ids);
        for (const a of assignments) {
          const m = metaMap.get(a.id);
          const s = schedMap.get(a.id);
          a.surveySystem = m?.surveySystem || null;
          a.formCode = m?.formCode || null;
          a.surveyDate = s?.surveyDate || "";
          a.surveyStartTime = s?.surveyStartTime || "";
          a.surveyEndTime = s?.surveyEndTime || "";
          a.surveyTimeNote = s?.surveyTimeNote || "";
        }
      } catch {}
    }

    return NextResponse.json(assignments);
  } catch (error) {
    console.error("Preschool assignments GET error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const senderCtx = await resolveAssignmentSenderContext(PRESCHOOL_ASSIGNMENT_PERMISSION_MODULES);
  if (!senderCtx) {
    return NextResponse.json(
      { error: "Tài khoản của bạn không có quyền thực hiện thao tác phân công / gửi email Mầm non." },
      { status: 403 }
    );
  }
  const ctx = senderCtx.auth;

  try {
    await ensurePreschoolWorkflowSchema();
    const body = await req.json();
    const {
      action,
      periodId,
      batchId,
      grade,
      userIds,
      assignmentId,
      delegatedUserId,
      surveySystem,
      formCode,
      surveyDate,
      surveyStartTime,
      surveyEndTime,
      surveyTimeNote,
    } = body;

    // --- Action: Update Delegation ---
    if (action === "UPDATE_DELEGATION") {
      if (!assignmentId) {
        return NextResponse.json({ error: "Missing assignmentId" }, { status: 400 });
      }

      if (delegatedUserId) {
        const activeCheck = await assertActiveUsers([delegatedUserId]);
        if (!activeCheck.ok) {
          return NextResponse.json({ error: activeCheck.error }, { status: 400 });
        }
      }

      await (prisma as any).preschoolInputAssessmentTeacherAssignment.update({
        where: { id: assignmentId },
        data: { delegatedUserId: delegatedUserId || null }
      });

      return NextResponse.json({ success: true });
    }

    // --- Action: Save Assignments ---
    if (action === "ASSIGN") {
      if (!periodId || !grade || !Array.isArray(userIds)) {
        return NextResponse.json({ error: "Missing required parameters" }, { status: 400 });
      }
      if (userIds.length > 0) {
        const cleanSurveyDate = String(surveyDate || "").trim();
        const cleanStartTime = String(surveyStartTime || "").trim();
        const cleanEndTime = String(surveyEndTime || "").trim();
        if (!cleanSurveyDate || !cleanStartTime || !cleanEndTime) {
          return NextResponse.json(
            { error: "Vui lòng chọn bắt buộc Ngày khảo sát và Thời gian khảo sát (Từ giờ – Đến giờ) trước khi xác nhận phân công." },
            { status: 400 }
          );
        }
        if (cleanEndTime <= cleanStartTime) {
          return NextResponse.json(
            { error: "Giờ kết thúc (Đến giờ) phải lớn hơn Giờ bắt đầu (Từ giờ)." },
            { status: 400 }
          );
        }
      }

      const normalizedBatchId = (batchId && batchId !== "all" && batchId !== "null") ? batchId : null;

      const grades = Array.isArray(grade) ? grade : [grade];
      const transactionOperations = [];
      let totalCreated = 0;
      let totalDeleted = 0;

      // Allow multi-teacher assignment per grade/age group
      const finalUserIds = Array.from(new Set(userIds.filter(Boolean)));
      const activeCheck = await assertActiveUsers(finalUserIds);
      if (!activeCheck.ok) {
        return NextResponse.json({ error: activeCheck.error }, { status: 400 });
      }

      for (const g of grades) {
        // Find existing assignments for this period, batch, and grade
        const existing = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findMany({
          where: { periodId, batchId: normalizedBatchId, grade: g }
        });
        const existingUserIds = existing.map((a: any) => a.userId);

        const toDelete = existing.filter((a: any) => !finalUserIds.includes(a.userId));
        const toCreate = finalUserIds.filter((id: string) => !existingUserIds.includes(id));

        totalCreated += toCreate.length;
        totalDeleted += toDelete.length;

        if (toDelete.length > 0) {
          transactionOperations.push(
            (prisma as any).preschoolInputAssessmentTeacherAssignment.deleteMany({
              where: { id: { in: toDelete.map((a: any) => a.id) } }
            })
          );
        }

        for (const userId of toCreate) {
          transactionOperations.push(
            (prisma as any).preschoolInputAssessmentTeacherAssignment.create({
              data: { periodId, batchId: normalizedBatchId, userId, grade: g }
            })
          );
        }
      }

      if (transactionOperations.length > 0) {
        await (prisma as any).$transaction(transactionOperations);
      }

      // Lưu Ngày & Thời gian khảo sát cho các lượt phân công Mầm non
      const hasSchedulePayload = Boolean(
        String(surveyDate || "").trim() ||
        String(surveyStartTime || "").trim() ||
        String(surveyEndTime || "").trim() ||
        String(surveyTimeNote || "").trim()
      );
      if (finalUserIds.length > 0 && hasSchedulePayload) {
        try {
          await ensurePreschoolAssignmentScheduleTable();
          const savedRows = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findMany({
            where: {
              periodId,
              batchId: normalizedBatchId,
              grade: { in: grades },
              userId: { in: finalUserIds },
            },
            select: { id: true },
          });
          const nowIso = new Date().toISOString();
          for (const row of savedRows) {
            await prisma.$executeRawUnsafe(
              `INSERT INTO "PreschoolAssignmentSchedule" ("id", "assignmentId", "surveyDate", "surveyStartTime", "surveyEndTime", "surveyTimeNote", "updatedAt")
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT("assignmentId") DO UPDATE SET
                 "surveyDate" = excluded."surveyDate",
                 "surveyStartTime" = excluded."surveyStartTime",
                 "surveyEndTime" = excluded."surveyEndTime",
                 "surveyTimeNote" = excluded."surveyTimeNote",
                 "updatedAt" = excluded."updatedAt"`,
              `psched_${row.id}`,
              row.id,
              String(surveyDate || "").trim() || null,
              String(surveyStartTime || "").trim() || null,
              String(surveyEndTime || "").trim() || null,
              String(surveyTimeNote || "").trim() || null,
              nowIso
            );
          }
        } catch (schedErr) {
          console.error("Save preschool assignment schedule error:", schedErr);
        }
      }

      // Lưu surveySystem & formCode mà Nhóm trưởng đã chọn cho các lượt phân công
      if (finalUserIds.length > 0 && (surveySystem !== undefined || formCode !== undefined)) {
        const cleanSys = surveySystem && surveySystem !== "ALL" ? String(surveySystem).trim() : null;
        const cleanForm = formCode ? String(formCode).trim() : null;
        for (const g of grades) {
          for (const uid of finalUserIds) {
            try {
              if (normalizedBatchId) {
                await prisma.$executeRawUnsafe(
                  `UPDATE "PreschoolInputAssessmentTeacherAssignment"
                   SET "surveySystem" = ?, "formCode" = ?
                   WHERE "periodId" = ? AND "batchId" = ? AND "userId" = ? AND "grade" = ?`,
                  cleanSys,
                  cleanForm,
                  periodId,
                  normalizedBatchId,
                  uid,
                  g
                );
              } else {
                await prisma.$executeRawUnsafe(
                  `UPDATE "PreschoolInputAssessmentTeacherAssignment"
                   SET "surveySystem" = ?, "formCode" = ?
                   WHERE "periodId" = ? AND "batchId" IS NULL AND "userId" = ? AND "grade" = ?`,
                  cleanSys,
                  cleanForm,
                  periodId,
                  uid,
                  g
                );
              }
            } catch {}
          }
        }
      }

      // Nếu phân công Tổ Y tế (B4A), tự động đồng bộ NV Y tế mặc định sang các hồ sơ PreschoolAssessmentRound thuộc kỳ/đợt này
      if (grades.includes("Y_TE_B4A") && finalUserIds.length > 0) {
        try {
          const primaryMedicalUser = await (prisma as any).user.findUnique({
            where: { id: finalUserIds[0] },
            select: { id: true, fullName: true },
          });
          if (primaryMedicalUser?.id) {
            const targetStudents = await (prisma as any).preschoolInputAssessmentStudent.findMany({
              where: {
                periodId,
                ...(normalizedBatchId ? { batchId: normalizedBatchId } : {}),
              },
              select: { id: true },
            });
            const sIds = targetStudents.map((st: any) => st.id);
            if (sIds.length > 0) {
              const placeholders = sIds.map(() => "?").join(",");
              await prisma.$executeRawUnsafe(
                `UPDATE "PreschoolAssessmentRound"
                 SET "assignedMedicalId" = ?, "assignedMedicalName" = ?, "updatedAt" = ?
                 WHERE "studentId" IN (${placeholders}) AND ("assignedMedicalId" IS NULL OR "assignedMedicalId" = '')`,
                primaryMedicalUser.id,
                primaryMedicalUser.fullName || "NV Y tế",
                new Date().toISOString(),
                ...sIds
              );
            }
          }
        } catch {}
      }

      // Tạo thông báo trên hệ thống (NotificationBell) cho Giáo viên Mầm non được phân công hiển thị rõ Kỳ, Đợt, Số lượng HS khảo sát
      try {
        if (totalCreated > 0 && finalUserIds.length > 0 && periodId) {
          const [periodObj, batchObj, preschoolStudents] = await Promise.all([
            (prisma as any).preschoolInputAssessmentPeriod.findUnique({ where: { id: periodId }, select: { name: true } }),
            normalizedBatchId ? (prisma as any).preschoolInputAssessmentBatch.findUnique({ where: { id: normalizedBatchId }, select: { name: true } }) : Promise.resolve(null),
            (prisma as any).preschoolInputAssessmentStudent.findMany({
              where: {
                periodId,
                ...(normalizedBatchId ? { batchId: normalizedBatchId } : {})
              },
              select: { id: true, grade: true, admissionResult: true }
            })
          ]);
          const periodName = periodObj?.name || "Kỳ khảo sát đầu vào";
          const batchName = batchObj?.name || "Tất cả các đợt";
          const gradeSummary = grades.join(", ");
          const studentCount = preschoolStudents.filter((st: any) => {
            return grades.some((g: string) => {
              const gNorm = String(g || "").toLowerCase().trim();
              const gUp = String(g || "").toUpperCase().trim();
              if (!gNorm || gNorm === "tất cả" || gUp === "Y_TE_B4A" || gUp === "TAM_LY_B7" || gUp === "B7_TAM_LY") return true;
              if (gNorm.includes("học thử") || gUp === "HOC_TRAI_NGHIEM_B6" || gUp === "HOC_TRAI_NGHIEM") return st.admissionResult === "Học thử" || true;
              return matchesPreschoolGrade(st.grade || "", g);
            });
          }).length || preschoolStudents.length;

          const formSummary = formCode
            ? ` • Mẫu phiếu: ${formCode}${PRESCHOOL_FORM_REGISTRY[formCode]?.shortTitle ? ` (${PRESCHOOL_FORM_REGISTRY[formCode].shortTitle})` : ""}`
            : "";

          for (const targetUserId of finalUserIds) {
            await prisma.notification.create({
              data: {
                userId: targetUserId,
                title: `[Phân công Phỏng vấn định hướng Mầm non] ${batchName} - ${periodName}`,
                message: `Thầy/Cô được phân công Phỏng vấn định hướng Mầm non • Kỳ: ${periodName} • Đợt: ${batchName} • Nhóm tuổi: ${gradeSummary}${formSummary} • Số lượng: ${studentCount} HS khảo sát.`,
                link: `/teacher/input-assessments?type=preschool&periodId=${periodId}&batchId=${normalizedBatchId || "all"}`,
                type: "TASK_ASSIGNED",
                category: "INPUT_ASSESSMENT",
                priority: "HIGH",
                sourceModule: "PHAN_CONG_KHAO_SAT",
                sourceId: normalizedBatchId || periodId
              }
            });
          }
        }
      } catch (notifErr) {
        console.error("Create preschool assignment notification error:", notifErr);
      }

      return NextResponse.json({ success: true, createdCount: totalCreated, deletedCount: totalDeleted });
    }

    // --- Action: Notify Single or All ---
    if (action === "NOTIFY_SINGLE" || action === "NOTIFY_ALL") {
      let targetAssignments = [];

      if (action === "NOTIFY_SINGLE") {
        if (!assignmentId) {
          return NextResponse.json({ error: "Missing assignmentId" }, { status: 400 });
        }
        const single = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findUnique({
          where: { id: assignmentId },
          include: {
            user: {
              include: {
                teacher: {
                  include: {
                    departmentRel: true
                  }
                }
              }
            },
            period: true,
            batch: {
              include: {
                campus: {
                  select: { id: true, campusCode: true, campusName: true }
                }
              }
            }
          }
        });
        if (single) targetAssignments.push(single);
      } else {
        // NOTIFY_ALL
        const { assignmentIds } = body;
        let whereClause: any = {};

        if (Array.isArray(assignmentIds) && assignmentIds.length > 0) {
          whereClause = { id: { in: assignmentIds } };
        } else {
          if (!periodId || !grade) {
            return NextResponse.json({ error: "Missing periodId or grade" }, { status: 400 });
          }
          const normalizedBatchId = (batchId && batchId !== "all" && batchId !== "null") ? batchId : null;
          
          let gradeQuery: any = grade;
          if (typeof grade === "string" && grade.includes(",")) {
            gradeQuery = { in: grade.split(",") };
          } else if (Array.isArray(grade)) {
            gradeQuery = { in: grade };
          }
          whereClause = { periodId, batchId: normalizedBatchId, grade: gradeQuery };
        }

        const list = await (prisma as any).preschoolInputAssessmentTeacherAssignment.findMany({
          where: whereClause,
          include: {
            user: {
              include: {
                teacher: {
                  include: {
                    departmentRel: true
                  }
                }
              }
            },
            period: true,
            batch: {
              include: {
                campus: {
                  select: { id: true, campusCode: true, campusName: true }
                }
              }
            }
          }
        });
        targetAssignments = list;
      }

      if (targetAssignments.length === 0) {
        return NextResponse.json({ success: true, sentCount: 0, message: "No assignments found to notify" });
      }

      // Enforce campus scoping according to the logged-in teacher/staff permissions
      const allowedAssignments = targetAssignments.filter((a: any) =>
        isBatchAllowedForSender(senderCtx, a.batch, a.period?.name)
      );
      if (allowedAssignments.length === 0) {
        return NextResponse.json(
          { error: "Tài khoản của bạn không có quyền gửi email cho đợt khảo sát thuộc cơ sở khác." },
          { status: 403 }
        );
      }
      targetAssignments = allowedAssignments;
      const preschoolNotifySchedMap = await fetchPreschoolAssignmentSchedulesMap(
        targetAssignments.map((a: any) => a.id)
      );

      const host = req.headers.get("host") || "skyline-survey.vercel.app";
      const protocol = req.headers.get("x-forwarded-proto") || "https";
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || `${protocol}://${host}`;

      let sentCount = 0;
      let failedCount = 0;
      const errors = [];

      for (const assign of targetAssignments) {
        const user = assign.user;
        const teacher = user?.teacher;

        // Robust email resolution
        let targetEmail = (teacher?.email || user?.email || "").trim();
        if (teacher?.teacherCode === "0201000094" || teacher?.teacherCode === "020100094" || user?.fullName?.includes("Phạm Nguyên Thông")) {
          targetEmail = "thongpn@skylineschool.edu.vn";
        } else if (targetEmail && !targetEmail.includes("@")) {
          targetEmail = `${targetEmail}@skylineschool.edu.vn`;
        }

        if (!targetEmail || !targetEmail.includes("@")) {
          failedCount++;
          errors.push(`Giáo viên ${user?.fullName || "Chưa xác định"} không có email hợp lệ: ${targetEmail || "Không có"}`);
          continue;
        }

        const periodName = assign.period?.name || "Kỳ khảo sát";
        const batchName = assign.batch?.name || "Tất cả các đợt";
        const gradeLabel = assign.grade;

        const formatPreschoolRoleOrGradeLabel = (raw: string) => {
          const v = String(raw || "").trim();
          if (v === "Y_TE_B4A") return "Tổ Y tế (B4A — Thể chất)";
          if (v === "HOC_TRAI_NGHIEM_B6") return "Học trải nghiệm (B6)";
          if (v === "TAM_LY_B7") return "Khảo sát Tâm lý (B7 — BM.09)";
          return v || "Mầm non";
        };
        const displayGradeLabel = formatPreschoolRoleOrGradeLabel(gradeLabel);

        const preschoolStudents = await (prisma as any).preschoolInputAssessmentStudent.findMany({
          where: {
            periodId: assign.periodId,
            ...(assign.batchId ? { batchId: assign.batchId } : {})
          },
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            dateOfBirth: true,
            gender: true,
            grade: true,
            surveyFormType: true,
            admissionResult: true,
          },
          orderBy: [{ grade: "asc" }, { studentCode: "asc" }],
        }).catch(() => []);

        const normalizePreschoolAgeGroupKey = (val: string) => {
          const s = String(val || "").toLowerCase().trim();
          if (s.includes("12") && s.includes("18")) return "NT_12_18";
          if (s.includes("18") && s.includes("24")) return "NT_18_24";
          if (s.includes("24") && s.includes("36")) return "NT_24_36";
          if (s.includes("3 đến 4") || s.includes("3-4") || s.includes("mẫu giáo bé")) return "MG_BE";
          if (s.includes("4 đến 5") || s.includes("4-5") || s.includes("mẫu giáo nhỡ")) return "MG_NHO";
          if (s.includes("5 đến 6") || s.includes("5-6") || s.includes("mẫu giáo lớn")) return "MG_LON";
          return s;
        };

        const isSpecialScope = ["Y_TE_B4A", "HOC_TRAI_NGHIEM_B6", "TAM_LY_B7"].includes(String(gradeLabel || "").trim());
        const gNorm = String(gradeLabel || "").toLowerCase().trim();
        const gKey = normalizePreschoolAgeGroupKey(gradeLabel);

        const matchedStudents = preschoolStudents.filter((st: any) => {
          if (isSpecialScope || !gNorm || gNorm === "tất cả") return true;
          if (gNorm.includes("học thử")) return st.admissionResult === "Học thử";
          const stGrade = String(st.grade || "").toLowerCase().trim();
          const stKey = normalizePreschoolAgeGroupKey(st.grade || "");
          return stKey === gKey || stGrade === gNorm || stGrade.includes(gNorm) || gNorm.includes(stGrade);
        });
        const matchedCount = matchedStudents.length;

        const MAX_DISPLAY_STUDENTS = 35;
        const displayStudents = matchedStudents.slice(0, MAX_DISPLAY_STUDENTS);
        const hasMoreStudents = matchedStudents.length > MAX_DISPLAY_STUDENTS;

        const studentsRowsHtml = displayStudents.length === 0 ? `
          <tr>
            <td colspan="5" style="padding: 16px; text-align: center; font-size: 12px; color: #94A3B8; font-style: italic;">
              Hiện chưa có hồ sơ trẻ thuộc nhóm tuổi này trong đợt khảo sát.
            </td>
          </tr>
        ` : displayStudents.map((st: any, sIdx: number) => {
          const bgRow = sIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
          const dobStr = st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "—";
          const studentDirectLink = `${baseUrl}/teacher/input-assessments?type=preschool&periodId=${assign.periodId}&batchId=${assign.batchId || "all"}&studentId=${st.id}`;
          return `
            <tr style="border-bottom: 1px solid #E2E8F0; background-color: ${bgRow};">
              <td style="padding: 8px 8px; font-size: 12px; color: #64748B; text-align: center; font-weight: 600;">${sIdx + 1}</td>
              <td style="padding: 8px 8px; font-size: 12px; color: #003B3A; font-family: monospace; font-weight: 700;">${st.studentCode || "—"}</td>
              <td style="padding: 8px 10px; font-size: 12.5px; color: #0F172A; font-weight: 700;">${st.fullName || "—"}<div style="font-size: 11px; color: #64748B; font-weight: 500;">NS: ${dobStr}</div></td>
              <td style="padding: 8px 8px; font-size: 11.5px; color: #00736E; text-align: center; font-weight: 700;">${st.grade || "—"}${st.surveyFormType ? `<div style="font-size: 10.5px; color: #B45309; font-weight: 700;">${st.surveyFormType}</div>` : ""}</td>
              <td style="padding: 8px 8px; text-align: center;">
                <a href="${studentDirectLink}" target="_blank" style="display: inline-block; padding: 5px 10px; background-color: #00A19A; color: #FFFFFF; font-size: 10.5px; font-weight: 700; text-decoration: none; border-radius: 6px; white-space: nowrap;">
                  📝 Nhập KQ
                </a>
              </td>
            </tr>
          `;
        }).join("");

        const branding = resolveEmailCampusBranding(senderCtx, assign.batch, periodName);
        const emailSubject = `${branding.subjectPrefix} Phân công Khảo sát Năng lực Đầu vào Mầm non - ${displayGradeLabel}${matchedCount > 0 ? ` (${matchedCount} bé)` : ""}`;

        const emailHtml = `
          <!DOCTYPE html>
          <html lang="vi">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${emailSubject}</title>
          </head>
          <body style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F1F5F9" style="table-layout: fixed;">
              <tr>
                <td align="center" style="padding: 28px 12px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 640px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0, 59, 58, 0.08); border: 1px solid #E2E8F0;">
                    
                    <!-- HEADER BANNER -->
                    <tr>
                      <td bgcolor="#003B3A" style="padding: 28px 24px; text-align: center; background-color: #003B3A; background: linear-gradient(135deg, #003B3A 0%, #005B58 60%, #00A19A 100%);">
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                          <tr>
                            <td align="center" style="padding-bottom: 12px;">
                              <span style="display: inline-block; padding: 6px 16px; background-color: #FFFFFF; border-radius: 9999px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);">
                                <img src="https://ssm.skylineschool.edu.vn/logo.png" alt="Sky-Line" height="24" style="height: 24px; width: auto; display: block; border: 0;" />
                              </span>
                            </td>
                          </tr>
                          <tr>
                            <td align="center" style="padding-bottom: 8px;">
                              <span style="display: inline-block; padding: 4px 14px; background-color: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; font-size: 11px; font-weight: 700; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                                BẬC MẦM NON • HỆ THỐNG GIÁO DỤC SKY-LINE
                              </span>
                            </td>
                          </tr>
                          <tr>
                            <td align="center">
                              <h1 style="margin: 0; font-size: 21px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.3px; line-height: 1.3; text-transform: uppercase;">
                                THÔNG BÁO PHÂN CÔNG KHẢO SÁT
                              </h1>
                            </td>
                          </tr>
                          <tr>
                            <td align="center" style="padding-top: 6px;">
                              <div style="font-size: 12.5px; font-weight: 600; color: #CCFBF1; letter-spacing: 0.5px;">
                                ĐÁNH GIÁ NĂNG LỰC ĐẦU VÀO TRẺ MẦM NON
                              </div>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <!-- GREETINGS -->
                    <tr>
                      <td style="padding: 28px 28px 16px 28px; color: #1E293B;">
                        <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #003B3A;">
                          Kính gửi Thầy/Cô ${user.fullName},
                        </p>
                        <p style="margin: 0 0 18px 0; font-size: 14px; color: #475569; line-height: 1.6;">
                          ${branding.announcerPhrase} Thầy/Cô đã được phân công thực hiện đánh giá năng lực đầu vào cho các bé bậc Mầm non. Chi tiết thông tin phân công như sau:
                        </p>
                      </td>
                    </tr>

                    <!-- INFO CARD -->
                    <tr>
                      <td style="padding: 0 28px 20px 28px;">
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#F0FDFA" style="background-color: #F0FDFA; border-radius: 12px; border: 1px solid #CCFBF1; border-left: 4px solid #00A19A; padding: 18px 20px;">
                          <tr>
                            <td style="padding: 6px 0; width: 32%; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">KỲ KHẢO SÁT:</td>
                            <td style="padding: 6px 0; font-size: 14px; font-weight: 800; color: #003B3A;">${periodName}</td>
                          </tr>
                          <tr>
                            <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">ĐỢT KHẢO SÁT:</td>
                            <td style="padding: 6px 0; font-size: 14px; font-weight: 800; color: #047857;">${batchName}</td>
                          </tr>
                          ${(() => {
                            const pSched = preschoolNotifySchedMap.get(assign.id);
                            const emailSurveyDate = formatPreschoolSurveyDateVi(pSched?.surveyDate || assign.batch?.startDate);
                            const st = String(pSched?.surveyStartTime || "").trim();
                            const et = String(pSched?.surveyEndTime || "").trim();
                            const emailSurveyTime = [st && et ? `${st} – ${et}` : (st || et), String(pSched?.surveyTimeNote || "").trim()].filter(Boolean).join(" • ");
                            return `
                              ${emailSurveyDate ? `<tr>
                                <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">NGÀY KHẢO SÁT:</td>
                                <td style="padding: 6px 0; font-size: 14px; font-weight: 800; color: #003B3A;">${emailSurveyDate}</td>
                              </tr>` : ""}
                              ${emailSurveyTime ? `<tr>
                                <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">THỜI GIAN KHẢO SÁT:</td>
                                <td style="padding: 6px 0; font-size: 14px; font-weight: 800; color: #00736E;">${emailSurveyTime}</td>
                              </tr>` : ""}
                            `;
                          })()}
                          ${teacher?.departmentRel?.name ? `
                          <tr>
                            <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">TỔ CHUYÊN MÔN:</td>
                            <td style="padding: 6px 0; font-size: 14px; font-weight: 700; color: #1E293B;">${teacher.departmentRel.name}</td>
                          </tr>
                          ` : ""}
                          <tr>
                            <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">NHÓM TUỔI / VAI TRÒ:</td>
                            <td style="padding: 6px 0; font-size: 14px; font-weight: 800; color: #1E293B;">
                              <span style="display: inline-block; padding: 4px 12px; background-color: #FEF3C7; color: #B45309; border: 1px solid #FDE68A; border-radius: 50px; font-size: 12px; font-weight: 800;">${displayGradeLabel}</span>
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">SĨ SỐ PHÂN CÔNG:</td>
                            <td style="padding: 6px 0; font-size: 13.5px; font-weight: 800; color: #B45309;">${matchedCount} bé cần khảo sát</td>
                          </tr>
                          <tr>
                            <td style="padding: 6px 0; width: 32%; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px; vertical-align: top;">${branding.isTeamLead ? "NHÓM TRƯỞNG PHÂN CÔNG:" : "ĐƠN VỊ THÔNG BÁO:"}</td>
                            <td style="padding: 6px 0; font-size: 13.5px; font-weight: 700; color: #1E293B; line-height: 1.5;">
                              <div>${branding.isTeamLead ? `${senderCtx.senderName} <span style="font-weight: 600; color: #00736E;">(${branding.senderUnitLabel})</span>` : `${branding.senderUnitLabel} <span style="font-weight: 500; color: #64748B;">(${senderCtx.senderName})</span>`}</div>
                              ${senderCtx.senderEmail || senderCtx.senderPhone ? `<div style="font-size: 12px; font-weight: 500; color: #475569; margin-top: 2px;">${[senderCtx.senderEmail ? `Email: <a href="mailto:${senderCtx.senderEmail}" style="color: #00736E; text-decoration: none; font-weight: 600;">${senderCtx.senderEmail}</a>` : "", senderCtx.senderPhone ? `SĐT: <strong>${senderCtx.senderPhone}</strong>` : ""].filter(Boolean).join(" • ")}</div>` : ""}
                            </td>
                          </tr>
                          <tr>
                            <td style="padding: 6px 0; font-size: 11px; font-weight: 800; color: #007A87; text-transform: uppercase; letter-spacing: 0.5px;">THÔNG TIN NGÀY GỬI:</td>
                            <td style="padding: 6px 0; font-size: 13.5px; font-weight: 700; color: #003B3A;">${formatVietnamEmailDateTime()}</td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <!-- STUDENT LIST TABLE -->
                    <tr>
                      <td style="padding: 0 28px 20px 28px;">
                        <div style="font-size: 11.5px; font-weight: 800; color: #003B3A; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 8px;">
                          📋 DANH SÁCH TRẺ CẦN KHẢO SÁT (${matchedCount} BÉ)
                        </div>
                        <div style="border: 1px solid #CBD5E1; border-radius: 10px; overflow: hidden;">
                          <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
                            <thead>
                              <tr bgcolor="#003B3A" style="background-color: #003B3A;">
                                <th style="padding: 9px 6px; text-align: center; font-size: 10.5px; font-weight: 700; color: #CCFBF1; width: 32px;">#</th>
                                <th style="padding: 9px 8px; text-align: left; font-size: 10.5px; font-weight: 700; color: #FFFFFF; width: 82px;">Mã bé</th>
                                <th style="padding: 9px 10px; text-align: left; font-size: 10.5px; font-weight: 700; color: #FFFFFF;">Họ và tên</th>
                                <th style="padding: 9px 8px; text-align: center; font-size: 10.5px; font-weight: 700; color: #CCFBF1; width: 120px;">Nhóm tuổi</th>
                                <th style="padding: 9px 8px; text-align: center; font-size: 10.5px; font-weight: 700; color: #FFFFFF; width: 92px;">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${studentsRowsHtml}
                            </tbody>
                          </table>
                        </div>
                        ${hasMoreStudents ? `<p style="margin: 6px 0 0 0; font-size: 11px; color: #64748B; font-style: italic;">Hiển thị ${MAX_DISPLAY_STUDENTS}/${matchedCount} bé đầu tiên. Vui lòng truy cập cổng khảo sát bên dưới để xem toàn bộ danh sách.</p>` : ""}
                      </td>
                    </tr>

                    <!-- ACTION CTA -->
                    <tr>
                      <td style="padding: 0 28px 28px 28px; text-align: center;">
                        <p style="margin: 0 0 16px 0; font-size: 13px; color: #475569; line-height: 1.55;">
                          Thầy/Cô được phân công vui lòng thực hiện đánh giá và hoàn tất nhập kết quả khảo sát cho các bé đầy đủ, đúng hạn.${branding.isTeamLead ? ` Mọi trao đổi chuyên môn vui lòng liên hệ <strong>${senderCtx.senderName}</strong> (${branding.senderUnitLabel}).` : ""}
                        </p>
                        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto; border-collapse: separate;">
                          <tr>
                            <td align="center" bgcolor="#00A19A" style="border-radius: 10px; background-color: #00A19A;">
                              <a href="${baseUrl}/teacher/input-assessments?type=preschool&periodId=${assign.periodId}&batchId=${assign.batchId || "all"}" target="_blank" style="display: inline-block; padding: 14px 34px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13.5px; color: #FFFFFF; font-weight: 800; text-decoration: none; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #00A19A;">
                                TRUY CẬP CỔNG KHẢO SÁT &rarr;
                              </a>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <!-- OFFICIAL BRAND FOOTER -->
                    <tr>
                      <td bgcolor="#003B3A" style="background-color: #003B3A; padding: 22px 24px; text-align: center; border-top: 3px solid #00A19A;">
                        <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #FFFFFF; letter-spacing: 0.5px; text-transform: uppercase;">
                          HỆ THỐNG GIÁO DỤC SKY-LINE (SKY-LINE EDUCATION SYSTEM)
                        </p>
                        <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; color: #CCFBF1;">
                          ${branding.footerDeptLabel}
                        </p>
                        <p style="margin: 0; font-size: 10px; color: rgba(255, 255, 255, 0.65); line-height: 1.5;">
                          Email liên hệ: <a href="mailto:${branding.replyTo}" style="color: #FDE047; text-decoration: none; font-weight: 600;">${branding.replyTo}</a> • Website: <a href="https://skylineschool.edu.vn" target="_blank" style="color: #FDE047; text-decoration: none; font-weight: 600;">skylineschool.edu.vn</a>
                        </p>
                        <p style="margin: 6px 0 0 0; font-size: 10px; color: rgba(255, 255, 255, 0.4);">
                          Email gửi tự động từ Hệ thống Khảo sát Tuyển sinh Sky-Line.
                        </p>
                      </td>
                    </tr>

                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `;

        try {
        try {
          if (assign.userId) {
            const schedLabel = formatPreschoolScheduleDisplay(preschoolNotifySchedMap.get(assign.id));
            await prisma.notification.create({
              data: {
                userId: assign.userId,
                title: `[Phân công Phỏng vấn định hướng Mầm non] ${batchName} - ${periodName}`,
                message: `Thầy/Cô được phân công Khảo sát Mầm non • Kỳ: ${periodName} • Đợt: ${batchName}${schedLabel ? ` • Thời gian khảo sát: ${schedLabel}` : ""} • Phạm vi: ${displayGradeLabel} • Số lượng: ${matchedCount} bé • Người phân công: ${senderCtx.senderName} (${branding.senderUnitLabel}).`,
                link: `/teacher/input-assessments?type=preschool&periodId=${assign.periodId}&batchId=${assign.batchId || "all"}`,
                type: "TASK_ASSIGNED",
                category: "INPUT_ASSESSMENT",
                priority: "HIGH",
                sourceModule: "PHAN_CONG_KHAO_SAT",
                sourceId: assign.batchId || assign.periodId
              }
            });
          }
        } catch (inAppErr) {
          console.error("Create preschool in-app notification on NOTIFY error:", inAppErr);
        }

          const ccList = Array.from(
            new Set(
              ["ktdbcl@skylineschool.edu.vn", branding.giaovuCcEmail, senderCtx.senderEmail]
                .flatMap((entry) => String(entry || "").split(/[,;]/))
                .map((e) => e.trim())
                .filter((e) => e && e.includes("@") && e.toLowerCase() !== targetEmail.toLowerCase())
            )
          );

          const mailRes = await sendEmail({
            from: branding.fromDisplayName,
            to: targetEmail,
            cc: ccList,
            subject: emailSubject,
            html: emailHtml,
            replyTo: branding.replyTo
          });

          if (mailRes && mailRes.success) {
            sentCount++;
          } else {
            failedCount++;
            errors.push(`Thất bại khi gửi cho ${user.fullName} (${targetEmail}): ${mailRes?.error || "Lỗi SMTP"}`);
          }
        } catch (err) {
          failedCount++;
          errors.push(`Lỗi khi gửi cho ${user.fullName} (${targetEmail}): ${err.message}`);
        }
      }

      try {
        await writeSecurityAuditLog({
          userId: senderCtx.userId,
          userEmail: senderCtx.senderEmail || ctx.userEmail,
          action: "SEND_PRESCHOOL_ASSESSMENT_ASSIGNMENT_EMAIL",
          targetTable: "PreschoolInputAssessmentTeacherAssignment",
          targetId: batchId || periodId || "BATCH_NOTIFY",
          newValues: {
            action,
            senderName: senderCtx.senderName,
            senderCampus: senderCtx.primaryCampus?.campusName || senderCtx.primaryCampus?.campusCode || null,
            sentCount,
            failedCount,
          },
          ipAddress: getClientIpFromRequest(req),
        });
      } catch {}

      if (sentCount > 0 && periodId) {
        try {
          const normalizedBatchId = (batchId && batchId !== "all" && batchId !== "null") ? batchId : null;
          await executeEntranceWorkflowAction({
            action: "CONFIRM",
            targetScope: normalizedBatchId ? "BATCH" : "PERIOD",
            periodId,
            batchId: normalizedBatchId,
            isPreschool: true,
            stageNumber: 3,
            status: "COMPLETED",
            note: `Đã gửi thông báo phân công khảo sát Mầm non cho ${sentCount} giáo viên.`,
            actor: {
              id: senderCtx.userId,
              fullName: senderCtx.senderName,
              role: senderCtx.role,
              isSuperAdmin: senderCtx.isSystemWide,
            },
          });
        } catch (wfErr) {
          console.warn("Preschool notify stage 3 workflow update warning:", wfErr);
        }
      }

      return NextResponse.json({
        success: true,
        sentCount,
        failedCount,
        errors
      });
    }

    return NextResponse.json({ error: "Invalid action type" }, { status: 400 });
  } catch (error) {
    console.error("Preschool assignments POST error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const ctx = await requireEntranceOperationsSession();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing assignment id" }, { status: 400 });
    }

    await (prisma as any).preschoolInputAssessmentTeacherAssignment.delete({
      where: { id }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Preschool assignments DELETE error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
