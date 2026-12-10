"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { getAdminSession } from "@/lib/session"
import { assertActiveTeachers } from "@/lib/active-teacher-guard"
import {
  ClassSubjectConfigInput,
  GradeEntryType,
  StudyTermsType,
  inferDefaultGradeEntryType,
  listClassSubjectConfigs,
  normalizeGradeEntryType,
  normalizeStudyTerms,
  parseWeightNumber,
  updateClassSubjectSortOrderOnly,
  upsertClassSubjectConfigRow,
} from "@/lib/class-subject-config-db"

export interface ClassSubjectConfigRowDTO {
  subjectId: string
  subjectCode: string
  subjectName: string
  subjectCategory: string
  sortOrder: number
  moetCode: string
  isStudied: boolean
  isSpecialized: boolean
  customSubjectName: string
  studyTerms: StudyTermsType
  weightSem1: number
  weightSem2: number
  weightFullYear: number
  teacherSem1Id: string
  teacherSem2Id: string
  gradeEntryType: GradeEntryType
}

export interface ClassSubjectTeacherOption {
  id: string
  teacherCode: string
  teacherName: string
  campusId: string
}

export interface ClassSubjectConfigResponse {
  success: boolean
  error?: string
  classInfo?: {
    id: string
    className: string
    classCode: string
    grade: string
    level: string
    educationSystem: string
    campusId: string
    campusName: string
    academicYearId: string
    academicYearName: string
    siblingClassCount: number
  }
  rows?: ClassSubjectConfigRowDTO[]
  teachers?: ClassSubjectTeacherOption[]
}

async function assertClassAccess(classId: string) {
  const session = await getAdminSession()
  if (!session.userId) {
    return { error: "Unauthorized: Vui lòng đăng nhập", session: null, classObj: null }
  }

  const classObj = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      campus: { select: { id: true, campusName: true } },
      academicYear: { select: { id: true, name: true } },
    },
  })

  if (!classObj) {
    return { error: "Không tìm thấy lớp học!", session, classObj: null }
  }

  if (!session.isFullAccess && !session.allowedCampusIds.includes(classObj.campusId)) {
    return { error: "Bạn không có quyền cấu hình lớp thuộc cơ sở này!", session, classObj: null }
  }

  return { error: null, session, classObj }
}

export async function getClassSubjectConfigAction(classId: string): Promise<ClassSubjectConfigResponse> {
  try {
    const { error, session, classObj } = await assertClassAccess(classId)
    if (error || !classObj || !session) {
      return { success: false, error: error || "Không thể tải cấu hình lớp học" }
    }

    const [subjects, savedConfigs, existingAssignments, teachers, siblingClasses] = await Promise.all([
      prisma.subject.findMany({
        where: { status: "ACTIVE" },
        select: {
          id: true,
          subjectCode: true,
          subjectName: true,
          category: true,
        },
        orderBy: [{ subjectName: "asc" }],
      }),
      listClassSubjectConfigs(classId),
      prisma.teachingAssignment.findMany({
        where: {
          classId: classObj.id,
          academicYearId: classObj.academicYearId,
        },
        select: {
          subjectId: true,
          teacherId: true,
          semester: true,
        },
      }),
      prisma.teacher.findMany({
        where: {
          status: "ACTIVE",
          ...(session.isFullAccess ? {} : { campusId: { in: session.allowedCampusIds } }),
        },
        select: {
          id: true,
          teacherCode: true,
          teacherName: true,
          campusId: true,
        },
        orderBy: [{ teacherName: "asc" }],
      }),
      classObj.grade
        ? prisma.class.findMany({
            where: {
              academicYearId: classObj.academicYearId,
              campusId: classObj.campusId,
              grade: classObj.grade,
              status: "ACTIVE",
            },
            select: { id: true },
          })
        : Promise.resolve([{ id: classObj.id }]),
    ])

    const configMap = new Map(savedConfigs.map((c) => [c.subjectId, c]))
    const sem1TeacherMap = new Map<string, string>()
    const sem2TeacherMap = new Map<string, string>()

    for (const a of existingAssignments) {
      if (a.semester === 1 && !sem1TeacherMap.has(a.subjectId)) {
        sem1TeacherMap.set(a.subjectId, a.teacherId)
      }
      if (a.semester === 2 && !sem2TeacherMap.has(a.subjectId)) {
        sem2TeacherMap.set(a.subjectId, a.teacherId)
      }
    }

    const hasSavedConfig = savedConfigs.length > 0

    const rows: ClassSubjectConfigRowDTO[] = subjects.map((subj, idx) => {
      const cfg = configMap.get(subj.id)
      const fallbackSem1 = sem1TeacherMap.get(subj.id) || ""
      const fallbackSem2 = sem2TeacherMap.get(subj.id) || ""
      const hasAssignment = Boolean(fallbackSem1 || fallbackSem2)

      return {
        subjectId: subj.id,
        subjectCode: subj.subjectCode,
        subjectName: subj.subjectName,
        subjectCategory: subj.category || "MOET",
        sortOrder: cfg ? cfg.sortOrder : idx + 1,
        moetCode: cfg?.moetCode ?? subj.subjectCode,
        isStudied: cfg ? cfg.isStudied : (!hasSavedConfig && hasAssignment),
        isSpecialized: cfg ? cfg.isSpecialized : false,
        customSubjectName: cfg?.customSubjectName ?? "",
        studyTerms: cfg ? cfg.studyTerms : "BOTH",
        weightSem1: cfg ? cfg.weightSem1 : 1,
        weightSem2: cfg ? cfg.weightSem2 : 1,
        weightFullYear: cfg ? cfg.weightFullYear : 1,
        teacherSem1Id: cfg ? (cfg.teacherSem1Id || fallbackSem1) : fallbackSem1,
        teacherSem2Id: cfg ? (cfg.teacherSem2Id || fallbackSem2) : fallbackSem2,
        gradeEntryType: cfg
          ? cfg.gradeEntryType
          : inferDefaultGradeEntryType(subj.category, subj.subjectCode),
      }
    })

    // Sort: studied subjects first, then by sortOrder ascending, then subjectName
    rows.sort((a, b) => {
      if (a.isStudied !== b.isStudied) return a.isStudied ? -1 : 1
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
      return a.subjectName.localeCompare(b.subjectName, "vi")
    })

    // Re-normalize sequential 1-based sortOrder for clean display
    rows.forEach((r, idx) => {
      r.sortOrder = idx + 1
    })

    return {
      success: true,
      classInfo: {
        id: classObj.id,
        className: classObj.className,
        classCode: classObj.classCode,
        grade: classObj.grade || "",
        level: classObj.level || "",
        educationSystem: classObj.educationSystem || "",
        campusId: classObj.campusId,
        campusName: classObj.campus?.campusName || "",
        academicYearId: classObj.academicYearId,
        academicYearName: classObj.academicYear?.name || "",
        siblingClassCount: siblingClasses.length,
      },
      rows,
      teachers,
    }
  } catch (e: any) {
    console.error("getClassSubjectConfigAction error:", e)
    return { success: false, error: e?.message || "Lỗi tải cấu hình môn học của lớp" }
  }
}

async function syncTeachingAssignmentForSemester(
  classId: string,
  subjectId: string,
  academicYearId: string,
  semester: 1 | 2,
  newTeacherId: string | null,
  previousTeacherId: string | null,
  isActiveInTerm: boolean
) {
  const effectiveTeacherId = isActiveInTerm ? newTeacherId : null

  if (previousTeacherId && previousTeacherId !== effectiveTeacherId) {
    await prisma.teachingAssignment.deleteMany({
      where: {
        classId,
        subjectId,
        academicYearId,
        semester,
        teacherId: previousTeacherId,
      },
    })
  }

  if (effectiveTeacherId) {
    const existing = await prisma.teachingAssignment.findFirst({
      where: {
        classId,
        subjectId,
        academicYearId,
        semester,
        teacherId: effectiveTeacherId,
      },
      select: { id: true },
    })

    if (!existing) {
      await prisma.teachingAssignment.create({
        data: {
          classId,
          subjectId,
          academicYearId,
          semester,
          teacherId: effectiveTeacherId,
        },
      })
    }
  }
}

export async function saveClassSubjectConfigAction(payload: {
  classId: string
  rows: ClassSubjectConfigInput[]
  applyToGrade?: boolean
}) {
  try {
    const { error, classObj } = await assertClassAccess(payload.classId)
    if (error || !classObj) {
      return { success: false, error: error || "Không có quyền cập nhật" }
    }

    const rowTeacherIds = (payload.rows || []).flatMap((r) => [r.teacherSem1Id, r.teacherSem2Id])
    const activeCheck = await assertActiveTeachers(rowTeacherIds)
    if (!activeCheck.ok) {
      return { success: false, error: activeCheck.error }
    }

    const previousConfigs = await listClassSubjectConfigs(classObj.id)
    const prevMap = new Map(previousConfigs.map((c) => [c.subjectId, c]))

    const normalizedRows: ClassSubjectConfigInput[] = (payload.rows || []).map((row, idx) => ({
      subjectId: String(row.subjectId),
      sortOrder: Math.max(1, Math.round(Number(row.sortOrder) || idx + 1)),
      moetCode: row.moetCode ? String(row.moetCode).trim() : null,
      isStudied: Boolean(row.isStudied),
      isSpecialized: Boolean(row.isStudied && row.isSpecialized),
      customSubjectName: row.customSubjectName ? String(row.customSubjectName).trim() : null,
      studyTerms: normalizeStudyTerms(row.studyTerms),
      weightSem1: parseWeightNumber(row.weightSem1, 1),
      weightSem2: parseWeightNumber(row.weightSem2, 1),
      weightFullYear: parseWeightNumber(row.weightFullYear, 1),
      teacherSem1Id: row.teacherSem1Id ? String(row.teacherSem1Id).trim() : null,
      teacherSem2Id: row.teacherSem2Id ? String(row.teacherSem2Id).trim() : null,
      gradeEntryType: normalizeGradeEntryType(row.gradeEntryType),
    }))

    // 1. Save for the current class & sync TeachingAssignment
    for (const item of normalizedRows) {
      const prev = prevMap.get(item.subjectId)
      await upsertClassSubjectConfigRow(classObj.id, classObj.academicYearId, item, false)

      const sem1Active = item.isStudied && (item.studyTerms === "BOTH" || item.studyTerms === "HK1")
      const sem2Active = item.isStudied && (item.studyTerms === "BOTH" || item.studyTerms === "HK2")

      await syncTeachingAssignmentForSemester(
        classObj.id,
        item.subjectId,
        classObj.academicYearId,
        1,
        item.teacherSem1Id || null,
        prev?.teacherSem1Id || null,
        sem1Active
      )
      await syncTeachingAssignmentForSemester(
        classObj.id,
        item.subjectId,
        classObj.academicYearId,
        2,
        item.teacherSem2Id || null,
        prev?.teacherSem2Id || null,
        sem2Active
      )
    }

    let updatedClassesCount = 1

    // 2. If "Áp dụng cấu hình này cho tất cả các lớp thuộc khối X" is checked:
    // Apply subject settings to sibling classes in the same grade, campus, and academicYear
    // while preserving each sibling class's own teacher assignments.
    if (payload.applyToGrade && classObj.grade) {
      const siblingClasses = await prisma.class.findMany({
        where: {
          academicYearId: classObj.academicYearId,
          campusId: classObj.campusId,
          grade: classObj.grade,
          status: "ACTIVE",
          id: { not: classObj.id },
        },
        select: { id: true },
      })

      for (const sibling of siblingClasses) {
        for (const item of normalizedRows) {
          await upsertClassSubjectConfigRow(sibling.id, classObj.academicYearId, item, true)
        }
        updatedClassesCount += 1
      }
    }

    const studiedCount = normalizedRows.filter((r) => r.isStudied).length
    revalidatePath("/admin/classes")

    return {
      success: true,
      updatedClassesCount,
      studiedCount,
    }
  } catch (e: any) {
    console.error("saveClassSubjectConfigAction error:", e)
    return { success: false, error: e?.message || "Lỗi lưu cấu hình môn học" }
  }
}

export async function saveClassSubjectOrderAction(payload: {
  classId: string
  orders: { subjectId: string; sortOrder: number; gradeEntryType?: GradeEntryType; moetCode?: string | null }[]
  applyToGrade?: boolean
}) {
  try {
    const { error, classObj } = await assertClassAccess(payload.classId)
    if (error || !classObj) {
      return { success: false, error: error || "Không có quyền cập nhật thứ tự" }
    }

    const formattedOrders = (payload.orders || []).map((o, idx) => ({
      subjectId: String(o.subjectId),
      sortOrder: Math.max(1, Math.round(Number(o.sortOrder) || idx + 1)),
      defaultGradeEntryType: o.gradeEntryType ? normalizeGradeEntryType(o.gradeEntryType) : undefined,
      defaultMoetCode: o.moetCode ?? null,
    }))

    await updateClassSubjectSortOrderOnly(classObj.id, classObj.academicYearId, formattedOrders)
    let updatedClassesCount = 1

    if (payload.applyToGrade && classObj.grade) {
      const siblingClasses = await prisma.class.findMany({
        where: {
          academicYearId: classObj.academicYearId,
          campusId: classObj.campusId,
          grade: classObj.grade,
          status: "ACTIVE",
          id: { not: classObj.id },
        },
        select: { id: true },
      })
      for (const sibling of siblingClasses) {
        await updateClassSubjectSortOrderOnly(sibling.id, classObj.academicYearId, formattedOrders)
        updatedClassesCount += 1
      }
    }

    revalidatePath("/admin/classes")
    return { success: true, updatedClassesCount }
  } catch (e: any) {
    console.error("saveClassSubjectOrderAction error:", e)
    return { success: false, error: e?.message || "Lỗi lưu thứ tự môn học" }
  }
}
