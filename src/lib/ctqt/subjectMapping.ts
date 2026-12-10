import { prisma } from "@/lib/db";
import { CTQT_LEVEL_CONFIGS, detectCtqtLevel, isCtqtClass } from "@/lib/ctqt/config";
import {
  isDualGvvnGvnnSubject,
  resolveTeacherGroup,
  type TeacherGroupCode,
} from "@/lib/timetable/teacherGroupHelper";

export type CtqtSubjectCode =
  | "ENG"
  | "SCI"
  | "MAT"
  | "GLOBAL_STUDIES"
  | "AE"
  | "IELTS"
  | "AR";

export interface SubjectLike {
  id: string;
  subjectCode?: string | null;
  subjectName?: string | null;
  category?: string | null;
}

export interface TaTeacherCandidate {
  teacherId: string;
  teacherName?: string | null;
  teacherCode?: string | null;
  teacherRole: TeacherGroupCode;
  weeklyPeriods?: number | null;
}

export type CtqtSyncState =
  | "SYNCED"
  | "CONFLICT"
  | "ONLY_TA"
  | "ONLY_CTQT"
  | "UNASSIGNED";

/**
 * Canonical mapping between CTQT gradebook subjectCode and Subject table codes/names.
 * Ordered by priority (most canonical first).
 */
export const CTQT_TO_SUBJECT_ALIASES: Record<CtqtSubjectCode, string[]> = {
  ENG: ["ESL", "ENG", "TIẾNG ANH QUỐC TẾ"],
  SCI: ["SCI", "SCIENCE"],
  MAT: ["MAT", "MATH", "MATHEMATICS"],
  GLOBAL_STUDIES: ["INT-GLOBAL", "GLOBAL_STUDIES", "GLOBAL STUDIES"],
  AE: ["INT-AE", "AE", "ACADEMIC ENGLISH"],
  IELTS: ["IELTS", "IELTS PREPARATION SKILLS"],
  AR: ["INT-AR", "AR", "A.R", "ACADEMIC RESEARCH"],
};

const SUBJECT_KEY_TO_CTQT = new Map<string, CtqtSubjectCode>();
for (const [ctqtCode, aliases] of Object.entries(CTQT_TO_SUBJECT_ALIASES) as Array<
  [CtqtSubjectCode, string[]]
>) {
  SUBJECT_KEY_TO_CTQT.set(ctqtCode.toUpperCase(), ctqtCode);
  for (const alias of aliases) {
    SUBJECT_KEY_TO_CTQT.set(alias.trim().toUpperCase(), ctqtCode);
  }
}

/**
 * Resolve a Subject row (from TeachingAssignment) to a canonical CTQT subjectCode.
 * Returns null if the subject is not one of the 7 CTQT gradebook subjects.
 */
export function resolveCtqtCodeFromSubject(
  subject?: { subjectCode?: string | null; subjectName?: string | null } | null
): CtqtSubjectCode | null {
  if (!subject) return null;
  const codeKey = String(subject.subjectCode || "").trim().toUpperCase();
  if (codeKey && SUBJECT_KEY_TO_CTQT.has(codeKey)) {
    return SUBJECT_KEY_TO_CTQT.get(codeKey) || null;
  }
  const nameKey = String(subject.subjectName || "").trim().toUpperCase();
  if (nameKey && SUBJECT_KEY_TO_CTQT.has(nameKey)) {
    return SUBJECT_KEY_TO_CTQT.get(nameKey) || null;
  }
  return null;
}

/**
 * Resolve a CTQT subjectCode to its canonical Subject row in the Subject table.
 * Prefers subjects with category containing "BILINGUAL".
 */
export function resolveSubjectForCtqtCode<T extends SubjectLike>(
  ctqtCode: string,
  subjects: T[]
): T | null {
  const norm = String(ctqtCode || "").trim().toUpperCase() as CtqtSubjectCode;
  const aliases = CTQT_TO_SUBJECT_ALIASES[norm] || [norm];
  const upperAliases = aliases.map((a) => a.trim().toUpperCase());

  const isBilingual = (s: T) =>
    String(s.category || "").toUpperCase().includes("BILINGUAL");

  // Pass 1: exact subjectCode match, preferring BILINGUAL
  for (const alias of upperAliases) {
    const bilingualHit = subjects.find(
      (s) =>
        isBilingual(s) &&
        String(s.subjectCode || "").trim().toUpperCase() === alias
    );
    if (bilingualHit) return bilingualHit;
  }
  for (const alias of upperAliases) {
    const hit = subjects.find(
      (s) => String(s.subjectCode || "").trim().toUpperCase() === alias
    );
    if (hit) return hit;
  }

  // Pass 2: exact subjectName match, preferring BILINGUAL
  for (const alias of upperAliases) {
    const bilingualHit = subjects.find(
      (s) =>
        isBilingual(s) &&
        String(s.subjectName || "").trim().toUpperCase() === alias
    );
    if (bilingualHit) return bilingualHit;
  }
  for (const alias of upperAliases) {
    const hit = subjects.find(
      (s) => String(s.subjectName || "").trim().toUpperCase() === alias
    );
    if (hit) return hit;
  }

  return null;
}

/**
 * Check if a class + CTQT subjectCode combination is valid for CTQT gradebook.
 */
export function isValidCtqtSubjectForClass(
  ctqtCode: string,
  cls?: {
    className?: string | null;
    grade?: string | null;
    level?: string | null;
    educationSystem?: string | null;
  } | null
): boolean {
  if (!cls) return false;
  if (
    !isCtqtClass(
      cls.className || "",
      cls.educationSystem || undefined,
      cls.level || undefined,
      cls.grade || undefined
    )
  ) {
    return false;
  }
  const level = detectCtqtLevel(
    cls.className || undefined,
    cls.grade || undefined,
    cls.level || undefined
  );
  const config = CTQT_LEVEL_CONFIGS[level];
  if (!config) return false;
  const normCode = String(ctqtCode || "").trim().toUpperCase();
  return config.subjects.some((s) => s.code === normCode);
}

/**
 * Choose which teacher should be the CTQT primaryTeacherId (grade owner)
 * from one or more TeachingAssignment candidates on the same (class, subject, semester).
 * - Preserves existingPrimaryTeacherId if that teacher is still assigned in TeachingAssignment.
 * - Otherwise prefers GVNN (for international subjects) when both GVVN and GVNN teach the class.
 */
export function choosePrimaryCtqtTeacher(
  candidates: TaTeacherCandidate[],
  existingPrimaryTeacherId?: string | null
): TaTeacherCandidate | null {
  if (!candidates || candidates.length === 0) return null;
  if (existingPrimaryTeacherId) {
    const stillAssigned = candidates.find(
      (c) => c.teacherId === existingPrimaryTeacherId
    );
    if (stillAssigned) return stillAssigned;
  }
  if (candidates.length === 1) return candidates[0];
  const gvnn = candidates.find((c) => c.teacherRole === "GVNN");
  return gvnn || candidates[0];
}

/**
 * Compute sync status between CtqtTeachingAssignment and TeachingAssignment for a class-subject cell.
 */
export function computeCtqtSyncState(
  ctqtPrimaryTeacherId: string | null | undefined,
  taTeachers: Array<{ teacherId: string }>
): CtqtSyncState {
  const hasCtqt = Boolean(ctqtPrimaryTeacherId);
  const hasTa = taTeachers.length > 0;
  if (!hasCtqt && !hasTa) return "UNASSIGNED";
  if (hasCtqt && !hasTa) return "ONLY_CTQT";
  if (!hasCtqt && hasTa) return "ONLY_TA";
  const matched = taTeachers.some((t) => t.teacherId === ctqtPrimaryTeacherId);
  return matched ? "SYNCED" : "CONFLICT";
}

/**
 * Synchronize TeachingAssignment -> CtqtTeachingAssignment for affected CTQT class/subject/semester tuples.
 * Preserves existing delegatedTeacherId and review status (DRAFT/SUBMITTED/APPROVED/REVISION_REQUESTED).
 * Never deletes CtqtTeachingAssignment records that have delegation or non-DRAFT status.
 */
export async function syncTeachingAssignmentsToCtqt(params: {
  academicYearId: string;
  semester?: number;
  targets?: Array<{ classId: string; subjectId: string; semester: number }>;
  overwriteConflicts?: boolean;
}): Promise<{
  createdCount: number;
  updatedCount: number;
  skippedConflictCount: number;
  unchangedCount: number;
}> {
  const { academicYearId, semester, targets, overwriteConflicts = false } = params;
  if (!academicYearId) {
    return { createdCount: 0, updatedCount: 0, skippedConflictCount: 0, unchangedCount: 0 };
  }

  const subjects = await prisma.subject.findMany({
    select: { id: true, subjectCode: true, subjectName: true, category: true },
  });

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const ctqtSubjectIds = new Set<string>();
  const subjectIdToCtqtCode = new Map<string, CtqtSubjectCode>();

  for (const s of subjects) {
    const code = resolveCtqtCodeFromSubject(s);
    if (code) {
      ctqtSubjectIds.add(s.id);
      subjectIdToCtqtCode.set(s.id, code);
    }
  }

  if (ctqtSubjectIds.size === 0) {
    return { createdCount: 0, updatedCount: 0, skippedConflictCount: 0, unchangedCount: 0 };
  }

  // Filter targets if provided
  let targetClassIds: string[] | undefined;
  let targetSemesters: number[] | undefined;
  let targetTupleKeys: Set<string> | null = null;

  if (targets && targets.length > 0) {
    const relevantTargets = targets.filter((t) => ctqtSubjectIds.has(t.subjectId));
    if (relevantTargets.length === 0) {
      return { createdCount: 0, updatedCount: 0, skippedConflictCount: 0, unchangedCount: 0 };
    }
    targetClassIds = Array.from(new Set(relevantTargets.map((t) => t.classId)));
    targetSemesters = Array.from(new Set(relevantTargets.map((t) => Number(t.semester))));
    targetTupleKeys = new Set(
      relevantTargets.map((t) => {
        const code = subjectIdToCtqtCode.get(t.subjectId)!;
        return `${t.classId}|${code}|${Number(t.semester)}`;
      })
    );
  } else if (semester !== undefined) {
    targetSemesters = [Number(semester)];
  }

  const classes = await prisma.class.findMany({
    where: {
      ...(targetClassIds ? { id: { in: targetClassIds } } : { academicYearId, status: "ACTIVE" }),
    },
    select: {
      id: true,
      className: true,
      grade: true,
      level: true,
      educationSystem: true,
    },
  });

  const ctqtClassMap = new Map(
    classes
      .filter((c) =>
        isCtqtClass(
          c.className,
          c.educationSystem || undefined,
          c.level || undefined,
          c.grade || undefined
        )
      )
      .map((c) => [c.id, c])
  );

  if (ctqtClassMap.size === 0) {
    return { createdCount: 0, updatedCount: 0, skippedConflictCount: 0, unchangedCount: 0 };
  }

  const ctqtClassIds = Array.from(ctqtClassMap.keys());

  const [taRows, existingCtqts, teacherGroupRows, taMetaRows] = await Promise.all([
    prisma.teachingAssignment.findMany({
      where: {
        academicYearId,
        classId: { in: ctqtClassIds },
        subjectId: { in: Array.from(ctqtSubjectIds) },
        ...(targetSemesters ? { semester: { in: targetSemesters } } : {}),
      },
      include: {
        teacher: { select: { id: true, teacherName: true, teacherCode: true } },
      },
    }),
    prisma.ctqtTeachingAssignment.findMany({
      where: {
        academicYearId,
        classId: { in: ctqtClassIds },
        ...(targetSemesters ? { semester: { in: targetSemesters } } : {}),
      },
    }),
    typeof (prisma as any).$queryRawUnsafe === "function"
      ? ((prisma as any)
          .$queryRawUnsafe(`SELECT "id", "teacherGroup" FROM "Teacher"`)
          .catch(() => []) as Promise<Array<{ id: string; teacherGroup?: string | null }>>)
      : Promise.resolve([] as Array<{ id: string; teacherGroup?: string | null }>),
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
  ]);

  const teacherGroupMap = new Map(teacherGroupRows.map((r) => [r.id, r.teacherGroup || null]));
  const taMetaMap = new Map(taMetaRows.map((r) => [r.id, r]));

  // Group TA candidates by `${classId}|${ctqtCode}|${semester}`
  const taGrouped = new Map<string, TaTeacherCandidate[]>();
  for (const row of taRows) {
    const ctqtCode = subjectIdToCtqtCode.get(row.subjectId);
    const cls = ctqtClassMap.get(row.classId);
    if (!ctqtCode || !cls || !isValidCtqtSubjectForClass(ctqtCode, cls)) continue;

    const tupleKey = `${row.classId}|${ctqtCode}|${row.semester}`;
    if (targetTupleKeys && !targetTupleKeys.has(tupleKey)) continue;

    const meta = taMetaMap.get(row.id);
    const roleUpper = String(meta?.teacherRole || "").trim().toUpperCase();
    const role: TeacherGroupCode =
      roleUpper === "GVNN"
        ? "GVNN"
        : roleUpper === "GVVN"
          ? "GVVN"
          : resolveTeacherGroup({
              teacherGroup: teacherGroupMap.get(row.teacherId),
              teacherName: row.teacher?.teacherName,
            });

    if (!taGrouped.has(tupleKey)) taGrouped.set(tupleKey, []);
    const list = taGrouped.get(tupleKey)!;
    if (!list.some((x) => x.teacherId === row.teacherId)) {
      list.push({
        teacherId: row.teacherId,
        teacherName: row.teacher?.teacherName,
        teacherCode: row.teacher?.teacherCode,
        teacherRole: role,
        weeklyPeriods:
          meta?.weeklyPeriods !== null && meta?.weeklyPeriods !== undefined
            ? Number(meta.weeklyPeriods)
            : null,
      });
    }
  }

  const existingCtqtMap = new Map(
    existingCtqts.map((c) => [`${c.classId}|${c.subjectCode}|${c.semester}`, c])
  );

  let createdCount = 0;
  let updatedCount = 0;
  let skippedConflictCount = 0;
  let unchangedCount = 0;

  for (const [tupleKey, candidates] of taGrouped.entries()) {
    const [classId, subjectCode, semStr] = tupleKey.split("|");
    const semInt = Number(semStr);
    const existing = existingCtqtMap.get(tupleKey);

    if (!existing) {
      const chosen = choosePrimaryCtqtTeacher(candidates, null);
      if (!chosen) continue;
      await prisma.ctqtTeachingAssignment.create({
        data: {
          academicYearId,
          semester: semInt,
          classId,
          subjectCode,
          primaryTeacherId: chosen.teacherId,
          status: "DRAFT",
        },
      });
      createdCount++;
      continue;
    }

    // Existing CTQT assignment found
    const stillAssigned = candidates.some((c) => c.teacherId === existing.primaryTeacherId);
    if (stillAssigned) {
      unchangedCount++;
      continue;
    }

    // Conflict: existing primaryTeacherId is not in current TeachingAssignment list
    if (!overwriteConflicts) {
      skippedConflictCount++;
      continue;
    }

    const chosen = choosePrimaryCtqtTeacher(candidates, null);
    if (!chosen) continue;

    // Update primaryTeacherId ONLY, preserving delegatedTeacherId and status!
    await prisma.ctqtTeachingAssignment.update({
      where: { id: existing.id },
      data: {
        primaryTeacherId: chosen.teacherId,
      },
    });
    updatedCount++;
  }

  return {
    createdCount,
    updatedCount,
    skippedConflictCount,
    unchangedCount,
  };
}

/**
 * Synchronize a CTQT primaryTeacherId assignment back into TeachingAssignment.
 * Respects dual GVVN/GVNN subjects so assigning one group never deletes the opposite group.
 */
export async function syncCtqtToTeachingAssignment(params: {
  academicYearId: string;
  semester: number;
  classId: string;
  subjectCode: string;
  teacherId: string;
}): Promise<{ synced: boolean; subjectId?: string }> {
  const { academicYearId, semester, classId, subjectCode, teacherId } = params;
  if (!academicYearId || !semester || !classId || !subjectCode || !teacherId) {
    return { synced: false };
  }

  const subjects = await prisma.subject.findMany({
    select: { id: true, subjectCode: true, subjectName: true, category: true },
  });
  const matchedSubject = resolveSubjectForCtqtCode(subjectCode, subjects);
  if (!matchedSubject) {
    return { synced: false };
  }

  const existingSame = await prisma.teachingAssignment.findFirst({
    where: {
      academicYearId,
      semester: Number(semester),
      classId,
      subjectId: matchedSubject.id,
      teacherId,
    },
    select: { id: true },
  });

  if (existingSame) {
    return { synced: true, subjectId: matchedSubject.id };
  }

  const [teacherRow, teacherGroupRaw] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: teacherId },
      select: { id: true, teacherName: true },
    }),
    typeof (prisma as any).$queryRawUnsafe === "function"
      ? ((prisma as any)
          .$queryRawUnsafe(
            `SELECT "teacherGroup" FROM "Teacher" WHERE "id" = ? LIMIT 1`,
            teacherId
          )
          .catch(() => []) as Promise<Array<{ teacherGroup?: string | null }>>)
      : Promise.resolve([] as Array<{ teacherGroup?: string | null }>),
  ]);

  const targetRole: TeacherGroupCode = resolveTeacherGroup({
    teacherGroup: teacherGroupRaw[0]?.teacherGroup,
    teacherName: teacherRow?.teacherName,
  });

  const preserveOppositeGroup = isDualGvvnGvnnSubject({
    subjectCode: matchedSubject.subjectCode,
    subjectName: matchedSubject.subjectName,
  });

  if (preserveOppositeGroup && typeof (prisma as any).$queryRawUnsafe === "function") {
    const existingRows = (await (prisma as any)
      .$queryRawUnsafe(
        `SELECT ta."id", ta."teacherRole", t."teacherGroup", t."teacherName"
         FROM "TeachingAssignment" ta
         LEFT JOIN "Teacher" t ON t."id" = ta."teacherId"
         WHERE ta."classId" = ? AND ta."subjectId" = ? AND ta."academicYearId" = ? AND ta."semester" = ?`,
        classId,
        matchedSubject.id,
        academicYearId,
        Number(semester)
      )
      .catch(() => [])) as Array<{
      id: string;
      teacherRole?: string | null;
      teacherGroup?: string | null;
      teacherName?: string | null;
    }>;

    const idsToReplace = existingRows
      .filter((r) => {
        const rRoleUpper = String(r.teacherRole || "").trim().toUpperCase();
        const rowGroup: TeacherGroupCode =
          rRoleUpper === "GVNN"
            ? "GVNN"
            : rRoleUpper === "GVVN"
              ? "GVVN"
              : resolveTeacherGroup({
                  teacherGroup: r.teacherGroup,
                  teacherName: r.teacherName,
                });
        return rowGroup === targetRole;
      })
      .map((r) => r.id);

    if (idsToReplace.length > 0) {
      await prisma.teachingAssignment.deleteMany({
        where: { id: { in: idsToReplace } },
      });
    }
  } else {
    await prisma.teachingAssignment.deleteMany({
      where: {
        classId,
        subjectId: matchedSubject.id,
        academicYearId,
        semester: Number(semester),
      },
    });
  }

  const created = await prisma.teachingAssignment.create({
    data: {
      teacherId,
      classId,
      subjectId: matchedSubject.id,
      academicYearId,
      semester: Number(semester),
    },
  });

  if (typeof (prisma as any).$executeRawUnsafe === "function") {
    await (prisma as any)
      .$executeRawUnsafe(
        `UPDATE "TeachingAssignment" SET "teacherRole" = ? WHERE "id" = ?`,
        targetRole,
        created.id
      )
      .catch(() => {});
  }

  return { synced: true, subjectId: matchedSubject.id };
}
