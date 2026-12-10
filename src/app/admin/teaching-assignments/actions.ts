"use server"
import { prisma } from "@/lib/db"
import { revalidatePath } from "next/cache"
import { requireAdminOrLeadershipSession } from "@/lib/security-guard"
import { ensureTimetableSchema } from "@/lib/timetable/schemaInit"
import {
  hydrateSlotsFromAssignments,
  reconcileQuotasAndAssignments,
  type SpecialAssignmentRow,
} from "@/lib/timetable/quotaReconciler"
import {
  isDualGvvnGvnnSubject,
  resolveTeacherGroup,
  type TeacherGroupCode,
} from "@/lib/timetable/teacherGroupHelper"
import { syncTeachingAssignmentsToCtqt } from "@/lib/ctqt/subjectMapping"
import type { SlotRecord } from "@/lib/timetable/types"

export async function saveAssignment(data: {
  teacherId: string
  classIds: string[]
  subjectId: string
  academicYearId: string
  semesters: number[]
  weeklyPeriods?: number | null
}) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    await ensureTimetableSchema().catch(() => {})

    const [teacherRow, subRow, teacherGroupRaw] = await Promise.all([
      prisma.teacher.findUnique({
        where: { id: data.teacherId },
        select: { id: true, teacherCode: true, teacherName: true },
      }),
      prisma.subject.findUnique({
        where: { id: data.subjectId },
        select: { id: true, subjectCode: true, subjectName: true },
      }),
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((prisma as any)
            .$queryRawUnsafe(
              `SELECT "teacherGroup" FROM "Teacher" WHERE "id" = ? LIMIT 1`,
              data.teacherId
            )
            .catch(() => []) as Promise<Array<{ teacherGroup?: string | null }>>)
        : Promise.resolve([] as Array<{ teacherGroup?: string | null }>),
    ])

    const targetRole: TeacherGroupCode = resolveTeacherGroup({
      teacherGroup: teacherGroupRaw[0]?.teacherGroup,
      teacherName: teacherRow?.teacherName,
    })

    const hasExplicitPeriods =
      data.weeklyPeriods !== null &&
      data.weeklyPeriods !== undefined &&
      !Number.isNaN(Number(data.weeklyPeriods))
    const normalizedPeriods = hasExplicitPeriods
      ? Math.max(0, Math.round(Number(data.weeklyPeriods) * 100) / 100)
      : null

    const preserveOppositeGroup =
      hasExplicitPeriods ||
      isDualGvvnGvnnSubject({
        subjectCode: subRow?.subjectCode,
        subjectName: subRow?.subjectName,
      })

    if (preserveOppositeGroup && typeof (prisma as any).$queryRawUnsafe === "function") {
      // Only delete existing rows of the SAME teacher group (GVVN vs GVNN), keeping the opposite group intact
      const existingRows = (await (prisma as any)
        .$queryRawUnsafe(
          `SELECT ta."id", ta."classId", ta."semester", ta."teacherRole", t."teacherGroup", t."teacherName"
           FROM "TeachingAssignment" ta
           LEFT JOIN "Teacher" t ON t."id" = ta."teacherId"
           WHERE ta."subjectId" = ? AND ta."academicYearId" = ?`,
          data.subjectId,
          data.academicYearId
        )
        .catch(() => [])) as Array<{
        id: string
        classId: string
        semester: number
        teacherRole?: string | null
        teacherGroup?: string | null
        teacherName?: string | null
      }>

      const targetClassSet = new Set(data.classIds)
      const targetSemSet = new Set(data.semesters)
      const idsToReplace = existingRows
        .filter((r) => {
          if (!targetClassSet.has(r.classId) || !targetSemSet.has(Number(r.semester))) return false
          const rRoleUpper = String(r.teacherRole || "").trim().toUpperCase()
          const rowGroup: TeacherGroupCode =
            rRoleUpper === "GVNN"
              ? "GVNN"
              : rRoleUpper === "GVVN"
                ? "GVVN"
                : resolveTeacherGroup({
                    teacherGroup: r.teacherGroup,
                    teacherName: r.teacherName,
                  })
          return rowGroup === targetRole
        })
        .map((r) => r.id)

      if (idsToReplace.length > 0) {
        await prisma.teachingAssignment.deleteMany({
          where: { id: { in: idsToReplace } },
        })
      }
    } else {
      await prisma.teachingAssignment.deleteMany({
        where: {
          classId: { in: data.classIds },
          subjectId: data.subjectId,
          academicYearId: data.academicYearId,
          semester: { in: data.semesters },
        },
      })
    }

    const added = []
    for (const classId of data.classIds) {
      for (const sem of data.semesters) {
        const a = await prisma.teachingAssignment.create({
          data: {
            teacherId: data.teacherId,
            classId: classId,
            subjectId: data.subjectId,
            academicYearId: data.academicYearId,
            semester: sem,
          },
          include: { subject: true, class: true },
        })
        if (typeof (prisma as any).$executeRawUnsafe === "function") {
          await (prisma as any).$executeRawUnsafe(
            `UPDATE "TeachingAssignment" SET "weeklyPeriods" = ?, "teacherRole" = ? WHERE "id" = ?`,
            normalizedPeriods,
            targetRole,
            a.id
          )
        }
        added.push({
          id: a.id,
          teacherId: a.teacherId,
          classId: a.classId,
          className: a.class.className,
          subjectId: a.subjectId,
          subjectCode: a.subject.subjectCode || "",
          subjectName: a.subject.subjectName,
          academicYearId: a.academicYearId,
          semester: a.semester,
          weeklyPeriods: normalizedPeriods,
          teacherRole: targetRole,
        })
      }
    }

    // Auto-synchronize primary & alternating (luân phiên) slots on DRAFT timetable versions
    try {
      const draftVersions = await prisma.timetableVersion.findMany({
        where: {
          academicYearId: data.academicYearId,
          semester: { in: data.semesters },
          status: "DRAFT",
        },
        select: { id: true },
      })

      const draftVersionIds = draftVersions.map((v) => v.id)
      if (teacherRow && draftVersionIds.length > 0 && data.classIds.length > 0) {
        // For dual GVVN/GVNN subjects, never overwrite slots already assigned to the opposite teacher!
        await prisma.timetableSlot.updateMany({
          where: {
            versionId: { in: draftVersionIds },
            classId: { in: data.classIds },
            subjectId: data.subjectId,
            status: "ACTIVE",
            ...(preserveOppositeGroup ? { teacherId: null } : {}),
          },
          data: {
            teacherId: teacherRow.id,
            teacherName: teacherRow.teacherName,
          },
        })

        if (!preserveOppositeGroup) {
          const altOr: Array<Record<string, unknown>> = [{ altSubjectId: data.subjectId }]
          if (subRow?.subjectName) altOr.push({ altSubjectName: subRow.subjectName })
          if (subRow?.subjectCode) altOr.push({ altSubjectName: subRow.subjectCode })

          await prisma.timetableSlot.updateMany({
            where: {
              versionId: { in: draftVersionIds },
              classId: { in: data.classIds },
              status: "ACTIVE",
              OR: altOr as any,
            },
            data: {
              altSubjectId: data.subjectId,
              altTeacherId: teacherRow.id,
              altTeacherCode: teacherRow.teacherCode || null,
              altTeacherName: teacherRow.teacherName,
            },
          })
        }
      }
    } catch (syncErr) {
      console.error("[saveAssignment] Failed to sync DRAFT timetable slots:", syncErr)
    }

    // Auto-synchronize to CTQT gradebook assignments (preserves delegatedTeacherId & review status)
    try {
      const ctqtTargets = data.classIds.flatMap((classId) =>
        data.semesters.map((semester) => ({
          classId,
          subjectId: data.subjectId,
          semester: Number(semester),
        }))
      )
      await syncTeachingAssignmentsToCtqt({
        academicYearId: data.academicYearId,
        targets: ctqtTargets,
        overwriteConflicts: true,
      })
    } catch (ctqtSyncErr) {
      console.error("[saveAssignment] Failed to sync CTQT assignments:", ctqtSyncErr)
    }

    revalidatePath('/admin/teaching-assignments')
    revalidatePath('/admin/thoi-khoa-bieu', 'layout')
    revalidatePath('/admin/ktdbcl/diem-ctqt')
    return {
      success: true as const,
      added,
      preservedOppositeGroup: preserveOppositeGroup,
      targetRole,
    }
  } catch (e: any) {
    return { success: false as const, error: e.message }
  }
}

export async function updateAssignmentWeeklyPeriods(
  id: string,
  weeklyPeriods: number | null
) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    await ensureTimetableSchema().catch(() => {})
    const norm =
      weeklyPeriods === null || weeklyPeriods === undefined || Number.isNaN(Number(weeklyPeriods))
        ? null
        : Math.max(0, Math.round(Number(weeklyPeriods) * 100) / 100)
    if (typeof (prisma as any).$executeRawUnsafe === "function") {
      await (prisma as any).$executeRawUnsafe(
        `UPDATE "TeachingAssignment" SET "weeklyPeriods" = ? WHERE "id" = ?`,
        norm,
        id
      )
    }
    revalidatePath('/admin/teaching-assignments')
    revalidatePath('/admin/thoi-khoa-bieu', 'layout')
    return { success: true as const, weeklyPeriods: norm }
  } catch (e: any) {
    return { success: false as const, error: e.message }
  }
}

export async function deleteAssignment(id: string) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    await prisma.teachingAssignment.delete({ where: { id } })
    revalidatePath('/admin/teaching-assignments')
    revalidatePath('/admin/thoi-khoa-bieu', 'layout')
    return { success: true as const }
  } catch (e: any) {
    return { success: false as const, error: e.message }
  }
}

export async function syncAllAssignmentsToTimetableAction(academicYearId: string) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    if (!academicYearId) {
      return { success: false as const, error: "Vui lòng chọn Năm học cần đồng bộ." }
    }
    await ensureTimetableSchema()

    const draftVersions = await prisma.timetableVersion.findMany({
      where: {
        academicYearId,
        status: "DRAFT",
      },
      select: {
        id: true,
        code: true,
        campusId: true,
        semester: true,
      },
    })

    if (draftVersions.length === 0) {
      return {
        success: true as const,
        versionCount: 0,
        updatedCount: 0,
        filledPrimaryCount: 0,
        filledAltCount: 0,
      }
    }

    const [
      classes,
      subjects,
      rawTeachers,
      rawSubjectQuotas,
      rawAllTas,
      allCtqts,
      rawSpecialRows,
      teacherGroupRows,
      quotaSplitRows,
      taMetaRows,
    ] = await Promise.all([
      prisma.class.findMany({
        where: { academicYearId, status: "ACTIVE" },
        select: {
          id: true,
          className: true,
          grade: true,
          level: true,
          campusId: true,
          educationSystem: true,
          homeroomTeacherId: true,
        },
      }),
      prisma.subject.findMany({
        select: {
          id: true,
          subjectCode: true,
          subjectName: true,
          category: true,
        },
      }),
      prisma.teacher.findMany({
        select: {
          id: true,
          teacherCode: true,
          teacherName: true,
          campusId: true,
          departmentId: true,
        },
      }),
      prisma.subjectQuota.findMany({ where: { academicYearId } }),
      prisma.teachingAssignment.findMany({ where: { academicYearId } }),
      prisma.ctqtTeachingAssignment
        .findMany({ where: { academicYearId, status: "ACTIVE" } })
        .catch(() => []),
      (prisma as any).specialTeachingAssignment
        ? (prisma as any).specialTeachingAssignment
            .findMany({
              where: { academicYearId, status: "ACTIVE" },
              include: {
                subject: {
                  select: { id: true, code: true, name: true, legacySubjectId: true },
                },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((prisma as any)
            .$queryRawUnsafe(`SELECT "id", "teacherGroup" FROM "Teacher"`)
            .catch(() => []) as Promise<Array<{ id: string; teacherGroup?: string | null }>>)
        : Promise.resolve([] as Array<{ id: string; teacherGroup?: string | null }>),
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((prisma as any)
            .$queryRawUnsafe(
              `SELECT "id", "teacherSplitJson" FROM "SubjectQuota" WHERE "academicYearId" = ?`,
              academicYearId
            )
            .catch(() => []) as Promise<Array<{ id: string; teacherSplitJson?: string | null }>>)
        : Promise.resolve([] as Array<{ id: string; teacherSplitJson?: string | null }>),
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((prisma as any)
            .$queryRawUnsafe(
              `SELECT "id", "weeklyPeriods", "teacherRole" FROM "TeachingAssignment" WHERE "academicYearId" = ?`,
              academicYearId
            )
            .catch(() => []) as Promise<
            Array<{ id: string; weeklyPeriods?: number | null; teacherRole?: string | null }>
          >)
        : Promise.resolve(
            [] as Array<{ id: string; weeklyPeriods?: number | null; teacherRole?: string | null }>
          ),
    ])

    const groupMap = new Map(teacherGroupRows.map((r) => [r.id, r.teacherGroup || null]))
    const splitMap = new Map(quotaSplitRows.map((r) => [r.id, r.teacherSplitJson || ""]))
    const taMetaMap = new Map(
      taMetaRows.map((r) => [
        r.id,
        {
          weeklyPeriods:
            r.weeklyPeriods !== null && r.weeklyPeriods !== undefined
              ? Number(r.weeklyPeriods)
              : null,
          teacherRole: r.teacherRole || null,
        },
      ])
    )

    const teachers = rawTeachers.map((t) => ({
      ...t,
      teacherGroup: resolveTeacherGroup({
        teacherGroup: groupMap.get(t.id),
        teacherName: t.teacherName,
      }),
    }))
    const subjectQuotas = rawSubjectQuotas.map((q) => ({
      ...q,
      teacherSplitJson: splitMap.get(q.id) || "",
    }))
    const allTas = rawAllTas.map((ta) => {
      const m = taMetaMap.get(ta.id)
      return {
        ...ta,
        weeklyPeriods: m?.weeklyPeriods ?? null,
        teacherRole: m?.teacherRole ?? null,
      }
    })

    const teacherCodeById = new Map(teachers.map((t) => [t.id, t.teacherCode || null]))
    const subjectCodeById = new Map(subjects.map((s) => [s.id, s.subjectCode || null]))

    const allSpecials: SpecialAssignmentRow[] = (rawSpecialRows || []).map((r: any) => ({
      classId: r.classId,
      teacherId: r.teacherId,
      academicYearId: r.academicYearId,
      semester: Number(r.semester || 1),
      legacySubjectId: r.subject?.legacySubjectId || null,
      specialSubjectCode: r.subject?.code || null,
      specialSubjectName: r.subject?.name || null,
    }))

    let totalUpdated = 0
    let totalPrimary = 0
    let totalAlt = 0

    for (const ver of draftVersions) {
      const campusClasses = classes.filter((c) => c.campusId === ver.campusId)
      const campusClassIds = campusClasses.map((c) => c.id)
      if (campusClassIds.length === 0) continue

      const currentSlotsRaw = await prisma.timetableSlot.findMany({
        where: {
          versionId: ver.id,
          classId: { in: campusClassIds },
          status: "ACTIVE",
        },
      })
      if (currentSlotsRaw.length === 0) continue

      const currentSlots: SlotRecord[] = currentSlotsRaw.map((s) => ({
        id: s.id,
        versionId: s.versionId || undefined,
        campusId: s.campusId || ver.campusId,
        academicYearId: s.academicYearId || academicYearId,
        semester: s.semester ?? ver.semester,
        level: s.level || "",
        grade: s.grade || "",
        classId: s.classId || "",
        className: s.className,
        dayOfWeek: s.dayOfWeek,
        session: s.session as "MORNING" | "AFTERNOON",
        periodNumber: s.periodNumber,
        subjectId: s.subjectId,
        subjectCode: s.subjectId ? subjectCodeById.get(s.subjectId) || null : null,
        subjectName: s.subjectName,
        teacherId: s.teacherId,
        teacherCode: s.teacherId ? teacherCodeById.get(s.teacherId) || null : null,
        teacherName: s.teacherName,
        coTeacherId: s.coTeacherId,
        coTeacherCode:
          s.coTeacherCode || (s.coTeacherId ? teacherCodeById.get(s.coTeacherId) || null : null),
        coTeacherName: s.coTeacherName,
        assistantTeacherId: s.assistantTeacherId,
        assistantTeacherCode: s.assistantTeacherCode,
        assistantTeacherName: s.assistantTeacherName,
        roomId: s.roomId,
        roomCode: s.roomCode,
        roomName: s.roomName,
        weekType: (s.weekType || "ALL") as "ALL" | "EVEN" | "ODD",
        altSubjectId: s.altSubjectId,
        altSubjectName: s.altSubjectName,
        altTeacherId: s.altTeacherId,
        altTeacherCode:
          s.altTeacherCode || (s.altTeacherId ? teacherCodeById.get(s.altTeacherId) || null : null),
        altTeacherName: s.altTeacherName,
        altRoomId: s.altRoomId,
        altRoomName: s.altRoomName,
        isLocked: s.isLocked,
        blockGroupId: s.blockGroupId,
        colorCode: s.colorCode,
        notes: s.notes,
      }))

      const rawById = new Map(currentSlotsRaw.map((s) => [s.id, s]))
      const campusIdSet = new Set(campusClassIds)

      const quotaItems = reconcileQuotasAndAssignments({
        classes: campusClasses,
        subjects,
        teachers,
        subjectQuotas: subjectQuotas as any,
        teachingAssignments: allTas.filter(
          (t) => t.semester === ver.semester && campusIdSet.has(t.classId)
        ) as any,
        ctqtAssignments: allCtqts.filter(
          (c) => c.semester === ver.semester && campusIdSet.has(c.classId)
        ) as any,
        specialAssignments: allSpecials.filter(
          (sp) => sp.semester === ver.semester && campusIdSet.has(sp.classId)
        ),
        scheduledSlots: currentSlots,
        cycleWeeks: 2,
      })

      const hydrated = hydrateSlotsFromAssignments({
        slots: currentSlots,
        quotaItems,
        subjects,
        mode: "FILL_MISSING",
      })

      if (hydrated.updatedCount === 0) continue

      await prisma.$transaction(async (tx) => {
        for (const s of hydrated.slots) {
          if (!s.id) continue
          const orig = rawById.get(s.id)
          if (!orig) continue
          const diff =
            orig.subjectId !== (s.subjectId || null) ||
            orig.teacherId !== (s.teacherId || null) ||
            orig.teacherName !== (s.teacherName || null) ||
            orig.coTeacherId !== (s.coTeacherId || null) ||
            orig.altSubjectId !== (s.altSubjectId || null) ||
            orig.altTeacherId !== (s.altTeacherId || null) ||
            orig.altTeacherName !== (s.altTeacherName || null)
          if (!diff) continue

          await tx.timetableSlot.update({
            where: { id: s.id },
            data: {
              subjectId: s.subjectId || orig.subjectId,
              teacherId: s.teacherId || null,
              teacherName: s.teacherName || null,
              coTeacherId: s.coTeacherId || null,
              coTeacherCode: s.coTeacherCode || null,
              coTeacherName: s.coTeacherName || null,
              altSubjectId: s.altSubjectId || null,
              altSubjectName: s.altSubjectName || null,
              altTeacherId: s.altTeacherId || null,
              altTeacherCode: s.altTeacherCode || null,
              altTeacherName: s.altTeacherName || null,
            },
          })
        }

        await tx.timetableVersion.update({
          where: { id: ver.id },
          data: {
            revision: { increment: 1 },
            updatedAt: new Date(),
          },
        })
      })

      totalUpdated += hydrated.updatedCount
      totalPrimary += hydrated.filledPrimaryCount
      totalAlt += hydrated.filledAltCount
    }

    revalidatePath('/admin/teaching-assignments')
    revalidatePath('/admin/thoi-khoa-bieu', 'layout')
    return {
      success: true as const,
      versionCount: draftVersions.length,
      updatedCount: totalUpdated,
      filledPrimaryCount: totalPrimary,
      filledAltCount: totalAlt,
    }
  } catch (e: any) {
    return { success: false as const, error: e.message || "Lỗi khi đồng bộ sang Thời khóa biểu." }
  }
}

async function fetchFormattedYearAssignments(academicYearId: string) {
  const [rows, taMetaRows, teacherGroupRows, teachers] = await Promise.all([
    prisma.teachingAssignment.findMany({
      where: { academicYearId },
      include: { subject: true, class: true },
    }),
    typeof (prisma as any).$queryRawUnsafe === "function"
      ? ((prisma as any)
          .$queryRawUnsafe(
            `SELECT "id", "weeklyPeriods", "teacherRole" FROM "TeachingAssignment" WHERE "academicYearId" = ?`,
            academicYearId
          )
          .catch(() => []) as Promise<
          Array<{ id: string; weeklyPeriods?: number | null; teacherRole?: string | null }>
        >)
      : Promise.resolve([]),
    typeof (prisma as any).$queryRawUnsafe === "function"
      ? ((prisma as any)
          .$queryRawUnsafe(`SELECT "id", "teacherGroup" FROM "Teacher"`)
          .catch(() => []) as Promise<Array<{ id: string; teacherGroup?: string | null }>>)
      : Promise.resolve([]),
    prisma.teacher.findMany({ select: { id: true, teacherName: true } }),
  ])

  const groupRawMap = new Map(teacherGroupRows.map((r) => [r.id, r.teacherGroup || null]))
  const teacherGroupLookup = new Map(
    teachers.map((t) => [
      t.id,
      resolveTeacherGroup({
        teacherGroup: groupRawMap.get(t.id),
        teacherName: t.teacherName,
      }),
    ])
  )
  const taMetaMap = new Map(
    taMetaRows.map((m) => [
      m.id,
      {
        weeklyPeriods:
          m.weeklyPeriods !== null && m.weeklyPeriods !== undefined
            ? Number(m.weeklyPeriods)
            : null,
        teacherRole: m.teacherRole ? String(m.teacherRole) : null,
      },
    ])
  )

  return rows
    .filter((a) => a.class && a.subject)
    .map((a) => {
      const meta = taMetaMap.get(a.id)
      const role = meta?.teacherRole || teacherGroupLookup.get(a.teacherId) || "GVVN"
      return {
        id: a.id,
        teacherId: a.teacherId,
        classId: a.classId,
        className: a.class.className,
        subjectId: a.subjectId,
        subjectCode: a.subject.subjectCode || "",
        subjectName: a.subject.subjectName,
        academicYearId: a.academicYearId,
        semester: a.semester,
        weeklyPeriods: meta?.weeklyPeriods ?? null,
        teacherRole: role,
      }
    })
}

export async function batchSaveAssignmentsAction(payload: {
  academicYearId: string
  additions: Array<{
    teacherId: string
    classId: string
    subjectId: string
    semester: number
    weeklyPeriods?: number | null
  }>
  removals: Array<{
    teacherId: string
    classId: string
    subjectId: string
    semester: number
  }>
}) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    if (!payload.academicYearId) {
      return { success: false as const, error: "Thiếu thông tin Năm học." }
    }
    await ensureTimetableSchema().catch(() => {})

    const [teachers, teacherGroupRows, subjects] = await Promise.all([
      prisma.teacher.findMany({ select: { id: true, teacherName: true } }),
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((prisma as any)
            .$queryRawUnsafe(`SELECT "id", "teacherGroup" FROM "Teacher"`)
            .catch(() => []) as Promise<Array<{ id: string; teacherGroup?: string | null }>>)
        : Promise.resolve([]),
      prisma.subject.findMany({ select: { id: true, subjectCode: true, subjectName: true } }),
    ])

    const groupRawMap = new Map(teacherGroupRows.map((r) => [r.id, r.teacherGroup || null]))
    const teacherRoleById = new Map<string, TeacherGroupCode>(
      teachers.map((t) => [
        t.id,
        resolveTeacherGroup({
          teacherGroup: groupRawMap.get(t.id),
          teacherName: t.teacherName,
        }),
      ])
    )
    const subjectById = new Map(subjects.map((s) => [s.id, s]))

    // 1. Process removals first
    for (const rem of payload.removals || []) {
      await prisma.teachingAssignment.deleteMany({
        where: {
          teacherId: rem.teacherId,
          classId: rem.classId,
          subjectId: rem.subjectId,
          academicYearId: payload.academicYearId,
          semester: Number(rem.semester),
        },
      })
    }

    // 2. Process additions (respecting dual GVVN/GVNN subjects)
    for (const add of payload.additions || []) {
      const subRow = subjectById.get(add.subjectId)
      const targetRole: TeacherGroupCode = teacherRoleById.get(add.teacherId) || "GVVN"
      const hasExplicitPeriods =
        add.weeklyPeriods !== null &&
        add.weeklyPeriods !== undefined &&
        !Number.isNaN(Number(add.weeklyPeriods))
      const normalizedPeriods = hasExplicitPeriods
        ? Math.max(0, Math.round(Number(add.weeklyPeriods) * 100) / 100)
        : null

      const preserveOppositeGroup =
        hasExplicitPeriods ||
        isDualGvvnGvnnSubject({
          subjectCode: subRow?.subjectCode,
          subjectName: subRow?.subjectName,
        })

      if (preserveOppositeGroup && typeof (prisma as any).$queryRawUnsafe === "function") {
        const existingRows = (await (prisma as any)
          .$queryRawUnsafe(
            `SELECT ta."id", ta."teacherRole", t."teacherGroup", t."teacherName"
             FROM "TeachingAssignment" ta
             LEFT JOIN "Teacher" t ON t."id" = ta."teacherId"
             WHERE ta."classId" = ? AND ta."subjectId" = ? AND ta."academicYearId" = ? AND ta."semester" = ?`,
            add.classId,
            add.subjectId,
            payload.academicYearId,
            Number(add.semester)
          )
          .catch(() => [])) as Array<{
          id: string
          teacherRole?: string | null
          teacherGroup?: string | null
          teacherName?: string | null
        }>

        const idsToReplace = existingRows
          .filter((r) => {
            const rRoleUpper = String(r.teacherRole || "").trim().toUpperCase()
            const rowGroup: TeacherGroupCode =
              rRoleUpper === "GVNN"
                ? "GVNN"
                : rRoleUpper === "GVVN"
                  ? "GVVN"
                  : resolveTeacherGroup({
                      teacherGroup: r.teacherGroup,
                      teacherName: r.teacherName,
                    })
            return rowGroup === targetRole
          })
          .map((r) => r.id)

        if (idsToReplace.length > 0) {
          await prisma.teachingAssignment.deleteMany({
            where: { id: { in: idsToReplace } },
          })
        }
      } else {
        await prisma.teachingAssignment.deleteMany({
          where: {
            classId: add.classId,
            subjectId: add.subjectId,
            academicYearId: payload.academicYearId,
            semester: Number(add.semester),
          },
        })
      }

      const created = await prisma.teachingAssignment.create({
        data: {
          teacherId: add.teacherId,
          classId: add.classId,
          subjectId: add.subjectId,
          academicYearId: payload.academicYearId,
          semester: Number(add.semester),
        },
      })

      if (typeof (prisma as any).$executeRawUnsafe === "function") {
        await (prisma as any).$executeRawUnsafe(
          `UPDATE "TeachingAssignment" SET "weeklyPeriods" = ?, "teacherRole" = ? WHERE "id" = ?`,
          normalizedPeriods,
          targetRole,
          created.id
        )
      }
    }

    // Auto-synchronize affected CTQT subjects/classes into CtqtTeachingAssignment (preserving delegation & review status)
    try {
      const ctqtTargets = [
        ...(payload.additions || []).map((a) => ({
          classId: a.classId,
          subjectId: a.subjectId,
          semester: Number(a.semester),
        })),
        ...(payload.removals || []).map((r) => ({
          classId: r.classId,
          subjectId: r.subjectId,
          semester: Number(r.semester),
        })),
      ]
      if (ctqtTargets.length > 0) {
        await syncTeachingAssignmentsToCtqt({
          academicYearId: payload.academicYearId,
          targets: ctqtTargets,
          overwriteConflicts: true,
        })
      }
    } catch (ctqtSyncErr) {
      console.error("[batchSaveAssignmentsAction] Failed to sync CTQT assignments:", ctqtSyncErr)
    }

    const updatedYearAssignments = await fetchFormattedYearAssignments(payload.academicYearId)

    revalidatePath('/admin/teaching-assignments')
    revalidatePath('/admin/thoi-khoa-bieu', 'layout')
    revalidatePath('/admin/ktdbcl/diem-ctqt')
    return {
      success: true as const,
      addedCount: (payload.additions || []).length,
      removedCount: (payload.removals || []).length,
      yearAssignments: updatedYearAssignments,
    }
  } catch (e: any) {
    return { success: false as const, error: e.message || "Lỗi khi lưu phân công hàng loạt." }
  }
}

export async function batchImportAssignmentsAction(payload: {
  academicYearId: string
  mode: "REPLACE_TEACHERS" | "MERGE"
  affectedTeacherIds: string[]
  items: Array<{
    teacherId: string
    classId: string
    subjectId: string
    semester: number
    weeklyPeriods?: number | null
  }>
}) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return { success: false as const, error: "Unauthorized" }
    if (!payload.academicYearId) {
      return { success: false as const, error: "Thiếu thông tin Năm học." }
    }
    await ensureTimetableSchema().catch(() => {})

    if (payload.mode === "REPLACE_TEACHERS" && payload.affectedTeacherIds.length > 0) {
      await prisma.teachingAssignment.deleteMany({
        where: {
          academicYearId: payload.academicYearId,
          teacherId: { in: payload.affectedTeacherIds },
        },
      })
    }

    const res = await batchSaveAssignmentsAction({
      academicYearId: payload.academicYearId,
      additions: payload.items,
      removals: [],
    })

    if (!res.success) return res

    return {
      success: true as const,
      importedCount: payload.items.length,
      affectedTeacherCount: payload.affectedTeacherIds.length,
      yearAssignments: res.yearAssignments,
    }
  } catch (e: any) {
    return { success: false as const, error: e.message || "Lỗi khi nhập phân công từ Excel." }
  }
}
