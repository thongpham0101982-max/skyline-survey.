import { prisma } from "@/lib/db"
import crypto from "crypto"

export interface CareerGuidanceAssignmentRow {
  id: string
  academicYearId: string
  teacherId: string
  teacherName: string
  teacherCode: string
  scopeType: "CLASS" | "STUDENT"
  classId: string | null
  className: string
  studentId: string | null
  studentName: string
  studentCode: string
  onlyHolland: boolean
  note: string
  autoSyncedCount: number
  assignedByName: string
  status: string
  createdAt: string
  updatedAt: string
}

let tableEnsured = false

export async function ensureCareerGuidanceAssignmentTable() {
  if (tableEnsured) return
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CareerGuidanceAssignment" (
      "id" TEXT PRIMARY KEY,
      "academicYearId" TEXT NOT NULL,
      "teacherId" TEXT NOT NULL,
      "teacherName" TEXT NOT NULL,
      "teacherCode" TEXT DEFAULT '',
      "scopeType" TEXT NOT NULL DEFAULT 'CLASS',
      "classId" TEXT,
      "className" TEXT DEFAULT '',
      "studentId" TEXT,
      "studentName" TEXT DEFAULT '',
      "studentCode" TEXT DEFAULT '',
      "onlyHolland" INTEGER DEFAULT 0,
      "note" TEXT DEFAULT '',
      "autoSyncedCount" INTEGER DEFAULT 0,
      "assignedByUserId" TEXT DEFAULT '',
      "assignedByName" TEXT DEFAULT '',
      "status" TEXT NOT NULL DEFAULT 'ACTIVE',
      "createdAt" TEXT NOT NULL,
      "updatedAt" TEXT NOT NULL
    )
  `)
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "idx_cga_teacher_year" ON "CareerGuidanceAssignment" ("teacherId", "academicYearId")`
  )
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "idx_cga_class_year" ON "CareerGuidanceAssignment" ("classId", "academicYearId")`
  )
  tableEnsured = true
}

export async function getTeacherCareerGuidanceAssignments(
  teacherId: string,
  academicYearId?: string
): Promise<CareerGuidanceAssignmentRow[]> {
  await ensureCareerGuidanceAssignmentTable()
  const rows = academicYearId
    ? await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "CareerGuidanceAssignment"
         WHERE "teacherId" = ? AND "academicYearId" = ? AND "status" = 'ACTIVE'
         ORDER BY "createdAt" DESC`,
        teacherId,
        academicYearId
      )
    : await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "CareerGuidanceAssignment"
         WHERE "teacherId" = ? AND "status" = 'ACTIVE'
         ORDER BY "createdAt" DESC`,
        teacherId
      )

  return (rows || []).map(normalizeRow)
}

export async function hasTeacherCareerGuidanceAssignment(
  teacherId: string,
  academicYearId?: string
): Promise<boolean> {
  try {
    await ensureCareerGuidanceAssignmentTable()
    const rows = academicYearId
      ? await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id" FROM "CareerGuidanceAssignment"
           WHERE "teacherId" = ? AND "academicYearId" = ? AND "status" = 'ACTIVE'
           LIMIT 1`,
          teacherId,
          academicYearId
        )
      : await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id" FROM "CareerGuidanceAssignment"
           WHERE "teacherId" = ? AND "status" = 'ACTIVE'
           LIMIT 1`,
          teacherId
        )
    if (rows && rows.length > 0) return true

    const existingAssignment = await prisma.learningSupportAssignment
      .findFirst({
        where: {
          teacherId,
          ...(academicYearId ? { academicYearId } : {}),
          target: { supportType: "CAREER_INTENSIVE" }
        },
        select: { id: true }
      })
      .catch(() => null)
    return Boolean(existingAssignment)
  } catch {
    return false
  }
}

export function normalizeRow(r: any): CareerGuidanceAssignmentRow {
  return {
    id: r.id,
    academicYearId: r.academicYearId || "",
    teacherId: r.teacherId || "",
    teacherName: r.teacherName || "",
    teacherCode: r.teacherCode || "",
    scopeType: r.scopeType === "STUDENT" ? "STUDENT" : "CLASS",
    classId: r.classId || null,
    className: r.className || "",
    studentId: r.studentId || null,
    studentName: r.studentName || "",
    studentCode: r.studentCode || "",
    onlyHolland: Boolean(r.onlyHolland),
    note: r.note || "",
    autoSyncedCount: Number(r.autoSyncedCount || 0),
    assignedByName: r.assignedByName || "",
    status: r.status || "ACTIVE",
    createdAt: r.createdAt || "",
    updatedAt: r.updatedAt || ""
  }
}

/**
 * Automatically creates/ensures LearningSupportTarget (supportType = "CAREER_INTENSIVE")
 * and LearningSupportAssignment for the assigned teacher so every assigned student
 * immediately appears in the teacher's "5. Hướng nghiệp chuyên sâu" tab.
 */
export async function syncStudentsToCareerIntensiveForTeacher(params: {
  teacherId: string
  teacherName: string
  academicYearId: string
  studentIds: string[]
  note?: string
}): Promise<{ syncedCount: number; newlyCreatedTargets: number; linkedAssignments: number }> {
  const { teacherId, teacherName, academicYearId, studentIds, note } = params
  const uniqueIds = Array.from(new Set((studentIds || []).filter(Boolean)))
  if (uniqueIds.length === 0) {
    return { syncedCount: 0, newlyCreatedTargets: 0, linkedAssignments: 0 }
  }

  let newlyCreatedTargets = 0
  let linkedAssignments = 0

  for (const studentId of uniqueIds) {
    let target = await prisma.learningSupportTarget.findFirst({
      where: {
        studentId,
        academicYearId,
        supportType: "CAREER_INTENSIVE"
      }
    })

    if (!target) {
      target = await prisma.learningSupportTarget.create({
        data: {
          studentId,
          academicYearId,
          supportType: "CAREER_INTENSIVE",
          sourceType: "CAREER_INTENSIVE",
          status: "ACTIVE",
          terminationStatus: "ACTIVE",
          reason: "Hướng nghiệp chuyên sâu (Phân công GV phụ trách)",
          notes: note
            ? `[Phân công GV phụ trách hướng nghiệp: ${teacherName}] ${note}`
            : `[Phân công GV phụ trách hướng nghiệp: ${teacherName}] Tự động gán học sinh vào Sổ theo dõi Hướng nghiệp chuyên sâu.`,
          createdById: teacherId
        }
      })
      newlyCreatedTargets++
    }

    const existingAssign = await prisma.learningSupportAssignment.findFirst({
      where: {
        teacherId,
        targetId: target.id,
        academicYearId
      }
    })

    if (!existingAssign) {
      await prisma.learningSupportAssignment.create({
        data: {
          teacherId,
          targetId: target.id,
          academicYearId,
          notes: note || `Phân công GV phụ trách hướng nghiệp (${teacherName})`
        }
      })
      linkedAssignments++
    }
  }

  return {
    syncedCount: uniqueIds.length,
    newlyCreatedTargets,
    linkedAssignments
  }
}

export function isPsychologyDepartmentTeacher(teacher: {
  departmentRel?: { name?: string | null; code?: string | null } | null
  departmentAssignments?: Array<{ department?: { name?: string | null; code?: string | null } | null }>
  mainSubjectRel?: { subjectName?: string | null; subjectCode?: string | null } | null
  TeachingAssignment?: Array<{ subject?: { subjectName?: string | null; subjectCode?: string | null } | null }>
}): boolean {
  const matchDept = (name?: string | null, code?: string | null) => {
    const n = (name || "").toLowerCase()
    const c = (code || "").toUpperCase()
    return (
      c.includes("TLHN") ||
      c.includes("TAM_LY") ||
      c === "TLY" ||
      n.includes("tâm lý") ||
      n.includes("tam ly") ||
      n.includes("tlhn") ||
      n.includes("tham vấn") ||
      n.includes("hướng nghiệp")
    )
  }

  if (matchDept(teacher.departmentRel?.name, teacher.departmentRel?.code)) return true
  if (
    (teacher.departmentAssignments || []).some(da =>
      matchDept(da.department?.name, da.department?.code)
    )
  ) {
    return true
  }

  const matchSubj = (name?: string | null, code?: string | null) => {
    const n = (name || "").toLowerCase()
    const c = (code || "").toUpperCase()
    return c === "TLY" || n.includes("tâm lý") || n.includes("tam ly") || n.includes("psychology")
  }
  if (matchSubj(teacher.mainSubjectRel?.subjectName, teacher.mainSubjectRel?.subjectCode)) return true
  if (
    (teacher.TeachingAssignment || []).some(ta =>
      matchSubj(ta.subject?.subjectName, ta.subject?.subjectCode)
    )
  ) {
    return true
  }
  return false
}

export async function createCareerGuidanceAssignment(params: {
  academicYearId: string
  teacherId: string
  scopeType: "CLASS" | "STUDENT"
  classId?: string | null
  studentIds?: string[]
  onlyHolland?: boolean
  note?: string
  assignedByUserId?: string
  assignedByName?: string
}) {
  await ensureCareerGuidanceAssignmentTable()

  const teacher = await prisma.teacher.findUnique({
    where: { id: params.teacherId },
    select: {
      id: true,
      userId: true,
      teacherName: true,
      teacherCode: true,
      status: true,
      departmentRel: { select: { name: true, code: true } },
      departmentAssignments: {
        include: { department: { select: { name: true, code: true } } }
      },
      mainSubjectRel: { select: { subjectName: true, subjectCode: true } },
      TeachingAssignment: {
        include: { subject: { select: { subjectName: true, subjectCode: true } } }
      }
    }
  })
  if (!teacher) {
    throw new Error("Không tìm thấy giáo viên được phân công")
  }
  if (teacher.status !== "ACTIVE") {
    throw new Error(`Không thể gán hoặc phân công nhiệm vụ cho giáo viên đang ở trạng thái Off (ngừng hoạt động): ${teacher.teacherName} (${teacher.teacherCode}).`)
  }
  if (!isPsychologyDepartmentTeacher(teacher)) {
    throw new Error("Chức năng Phân công GV hướng nghiệp chỉ áp dụng cho Giáo viên thuộc Tổ Tâm lý – Hướng nghiệp.")
  }

  let targetYearId = params.academicYearId
  if (!targetYearId) {
    const activeY = await prisma.academicYear.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" }
    })
    targetYearId = activeY?.id || ""
  }
  if (!targetYearId) {
    throw new Error("Không xác định được năm học hiện hành")
  }

  const nowIso = new Date().toISOString()

  if (params.scopeType === "CLASS") {
    if (!params.classId) throw new Error("Vui lòng chọn lớp học để phân công")
    const cls = await prisma.class.findUnique({
      where: { id: params.classId },
      select: { id: true, className: true }
    })
    if (!cls) throw new Error("Không tìm thấy lớp học")

    const classStudents = await prisma.student.findMany({
      where: {
        classId: cls.id,
        status: { notIn: ["TRANSFERRED_OUT", "TRANSFERRED", "DROPPED"] }
      },
      select: { id: true, studentCode: true }
    })

    let studentIdsToSync = classStudents.map(s => s.id)

    if (params.onlyHolland && studentIdsToSync.length > 0) {
      const placeholders = studentIdsToSync.map(() => "?").join(", ")
      const hollandSet = new Set<string>()
      const hRows = await prisma
        .$queryRawUnsafe<any[]>(
          `SELECT DISTINCT "studentId" FROM "StudentHollandAssessment"
           WHERE "status" = 'COMPLETED' AND "studentId" IN (${placeholders})`,
          ...studentIdsToSync
        )
        .catch(() => [])
      for (const r of hRows) if (r.studentId) hollandSet.add(r.studentId)

      const pRows = await prisma
        .$queryRawUnsafe<any[]>(
          `SELECT DISTINCT "studentId" FROM "StudentPsychAssessment"
           WHERE "testCode" = 'HOLLAND' AND "status" = 'COMPLETED' AND "studentId" IN (${placeholders})`,
          ...studentIdsToSync
        )
        .catch(() => [])
      for (const r of pRows) if (r.studentId) hollandSet.add(r.studentId)

      studentIdsToSync = studentIdsToSync.filter(id => hollandSet.has(id))
    }

    const syncRes = await syncStudentsToCareerIntensiveForTeacher({
      teacherId: teacher.id,
      teacherName: teacher.teacherName,
      academicYearId: targetYearId,
      studentIds: studentIdsToSync,
      note: params.note
    })

    // Upsert assignment record for (teacherId, classId, academicYearId)
    const existingRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "CareerGuidanceAssignment"
       WHERE "teacherId" = ? AND "classId" = ? AND "academicYearId" = ? AND "scopeType" = 'CLASS' AND "status" = 'ACTIVE'
       LIMIT 1`,
      teacher.id,
      cls.id,
      targetYearId
    )

    let assignmentId = existingRows[0]?.id || `cga_${crypto.randomBytes(8).toString("hex")}`
    if (existingRows.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "CareerGuidanceAssignment"
         SET "onlyHolland" = ?, "note" = ?, "autoSyncedCount" = ?, "assignedByUserId" = ?, "assignedByName" = ?, "updatedAt" = ?
         WHERE "id" = ?`,
        params.onlyHolland ? 1 : 0,
        params.note || "",
        syncRes.syncedCount,
        params.assignedByUserId || "",
        params.assignedByName || "",
        nowIso,
        assignmentId
      )
    } else {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "CareerGuidanceAssignment" (
          "id", "academicYearId", "teacherId", "teacherName", "teacherCode",
          "scopeType", "classId", "className", "studentId", "studentName", "studentCode",
          "onlyHolland", "note", "autoSyncedCount", "assignedByUserId", "assignedByName",
          "status", "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, 'CLASS', ?, ?, NULL, '', '', ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
        assignmentId,
        targetYearId,
        teacher.id,
        teacher.teacherName,
        teacher.teacherCode || "",
        cls.id,
        cls.className,
        params.onlyHolland ? 1 : 0,
        params.note || "",
        syncRes.syncedCount,
        params.assignedByUserId || "",
        params.assignedByName || "",
        nowIso,
        nowIso
      )
    }

    // Send in-app notification to the assigned Psychology teacher
    if (teacher.userId) {
      const scopeDetail = params.onlyHolland
        ? "Chỉ học sinh đã hoàn thành khảo sát Holland"
        : "Toàn bộ học sinh của lớp"
      await prisma.notification
        .create({
          data: {
            userId: teacher.userId,
            title: `Phân công phụ trách Hướng nghiệp chuyên sâu — Lớp ${cls.className}`,
            message: `Bạn được phân công phụ trách Hướng nghiệp chuyên sâu Lớp ${cls.className} (${syncRes.syncedCount} học sinh đã tự động gán vào tab 5. Hướng nghiệp chuyên sâu). Phạm vi: ${scopeDetail}.${params.note ? ` Ghi chú: ${params.note}.` : ""} Người phân công: ${params.assignedByName || "Quản trị viên"}.`,
            link: "/teacher/ho-tro-hoc-tap",
            type: "ASSIGNMENT",
            category: "CAREER_GUIDANCE",
            priority: "HIGH",
            sourceModule: "CAREER_GUIDANCE_ASSIGNMENT",
            sourceId: assignmentId
          }
        })
        .catch(() => {})
    }

    return {
      assignmentId,
      scopeLabel: `Lớp ${cls.className}`,
      ...syncRes
    }
  }

  // scopeType === "STUDENT"
  const rawStudentIds = Array.from(new Set((params.studentIds || []).filter(Boolean)))
  if (rawStudentIds.length === 0) {
    throw new Error("Vui lòng chọn ít nhất 01 học sinh để phân công")
  }

  const students = await prisma.student.findMany({
    where: { id: { in: rawStudentIds } },
    include: { class: { select: { id: true, className: true } } }
  })

  const syncRes = await syncStudentsToCareerIntensiveForTeacher({
    teacherId: teacher.id,
    teacherName: teacher.teacherName,
    academicYearId: targetYearId,
    studentIds: students.map(s => s.id),
    note: params.note
  })

  for (const st of students) {
    const existingRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "CareerGuidanceAssignment"
       WHERE "teacherId" = ? AND "studentId" = ? AND "academicYearId" = ? AND "scopeType" = 'STUDENT' AND "status" = 'ACTIVE'
       LIMIT 1`,
      teacher.id,
      st.id,
      targetYearId
    )
    if (existingRows.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "CareerGuidanceAssignment"
         SET "note" = ?, "autoSyncedCount" = 1, "assignedByUserId" = ?, "assignedByName" = ?, "updatedAt" = ?
         WHERE "id" = ?`,
        params.note || "",
        params.assignedByUserId || "",
        params.assignedByName || "",
        nowIso,
        existingRows[0].id
      )
    } else {
      const assignmentId = `cga_${crypto.randomBytes(8).toString("hex")}`
      await prisma.$executeRawUnsafe(
        `INSERT INTO "CareerGuidanceAssignment" (
          "id", "academicYearId", "teacherId", "teacherName", "teacherCode",
          "scopeType", "classId", "className", "studentId", "studentName", "studentCode",
          "onlyHolland", "note", "autoSyncedCount", "assignedByUserId", "assignedByName",
          "status", "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, 'STUDENT', ?, ?, ?, ?, ?, 0, ?, 1, ?, ?, 'ACTIVE', ?, ?)`,
        assignmentId,
        targetYearId,
        teacher.id,
        teacher.teacherName,
        teacher.teacherCode || "",
        st.class?.id || null,
        st.class?.className || "",
        st.id,
        st.studentName,
        st.studentCode || "",
        params.note || "",
        params.assignedByUserId || "",
        params.assignedByName || "",
        nowIso,
        nowIso
      )
    }
  }

  if (teacher.userId && students.length > 0) {
    const classNames = Array.from(new Set(students.map(s => s.class?.className).filter(Boolean)))
    const studentPreview = students
      .slice(0, 5)
      .map(s => `${s.studentName} (${s.studentCode})`)
      .join(", ")
    const moreSuffix = students.length > 5 ? ` và ${students.length - 5} HS khác` : ""
    await prisma.notification
      .create({
        data: {
          userId: teacher.userId,
          title: `Phân công phụ trách Hướng nghiệp chuyên sâu — ${classNames.length > 0 ? `Lớp ${classNames.join(", ")}` : `${students.length} học sinh`}`,
          message: `Bạn được phân công phụ trách Hướng nghiệp chuyên sâu cho ${students.length} học sinh${classNames.length > 0 ? ` (Lớp ${classNames.join(", ")})` : ""}: ${studentPreview}${moreSuffix}.${params.note ? ` Ghi chú: ${params.note}.` : ""} Người phân công: ${params.assignedByName || "Quản trị viên"}.`,
          link: "/teacher/ho-tro-hoc-tap",
          type: "ASSIGNMENT",
          category: "CAREER_GUIDANCE",
          priority: "HIGH",
          sourceModule: "CAREER_GUIDANCE_ASSIGNMENT",
          sourceId: students[0].id
        }
      })
      .catch(() => {})
  }

  return {
    scopeLabel: `${students.length} học sinh`,
    ...syncRes
  }
}

/**
 * When a student submits a Holland assessment, automatically sync them into
 * LearningSupportTarget + LearningSupportAssignment for any active CareerGuidanceAssignment
 * covering their class or studentId, and notify the assigned counselor(s).
 */
export async function syncStudentHollandToAssignedCareerTeachers(params: {
  studentId: string
  studentName: string
  studentCode?: string
  classId?: string | null
  className?: string
  academicYearId?: string
  hollandCode?: string
}): Promise<void> {
  try {
    await ensureCareerGuidanceAssignmentTable()
    const { studentId, studentName, studentCode, classId, className, hollandCode } = params
    let academicYearId = params.academicYearId || ""
    if (!academicYearId) {
      const activeY = await prisma.academicYear.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" }
      })
      academicYearId = activeY?.id || ""
    }
    if (!studentId || !academicYearId) return

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "CareerGuidanceAssignment"
       WHERE "status" = 'ACTIVE'
         AND ("academicYearId" = ? OR "academicYearId" = '')
         AND (
           ("scopeType" = 'STUDENT' AND "studentId" = ?)
           OR ("scopeType" = 'CLASS' AND "classId" = ?)
         )`,
      academicYearId,
      studentId,
      classId || "__NONE__"
    )
    if (!rows || rows.length === 0) return

    const seenTeachers = new Set<string>()
    for (const r of rows) {
      if (!r?.teacherId || seenTeachers.has(r.teacherId)) continue
      seenTeachers.add(r.teacherId)

      await syncStudentsToCareerIntensiveForTeacher({
        teacherId: r.teacherId,
        teacherName: r.teacherName || "GV phụ trách hướng nghiệp",
        academicYearId,
        studentIds: [studentId],
        note: r.note || (hollandCode ? `HS hoàn thành Khảo sát Holland (${hollandCode})` : undefined)
      })

      const teacher = await prisma.teacher
        .findUnique({ where: { id: r.teacherId }, select: { userId: true } })
        .catch(() => null)
      if (teacher?.userId) {
        await prisma.notification
          .create({
            data: {
              userId: teacher.userId,
              title: `Học sinh hoàn thành Khảo sát Holland${hollandCode ? ` (${hollandCode})` : ""}`,
              message: `Học sinh ${studentName}${studentCode ? ` (${studentCode})` : ""}${className ? ` — Lớp ${className}` : ""} thuộc phạm vi phân công hướng nghiệp của bạn vừa nộp bài Khảo sát Holland. Dữ liệu đã tự động đồng bộ vào tab Hướng nghiệp chuyên sâu.`,
              link: "/teacher/ho-tro-hoc-tap",
              type: "INFO",
              category: "CAREER_GUIDANCE",
              sourceModule: "HOLLAND_SURVEY",
              sourceId: studentId
            }
          })
          .catch(() => {})
      }
    }
  } catch (e) {
    console.warn("[syncStudentHollandToAssignedCareerTeachers Warning]:", e)
  }
}
