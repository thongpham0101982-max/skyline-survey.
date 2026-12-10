import crypto from "crypto"
import { prisma } from "@/lib/db"

export type GradeEntryType = "CT_BO" | "NOI_BO" | "SONG_NGU"
export type StudyTermsType = "BOTH" | "HK1" | "HK2"

export interface ClassSubjectConfigRecord {
  id: string
  classId: string
  subjectId: string
  academicYearId: string
  sortOrder: number
  moetCode: string | null
  isStudied: boolean
  isSpecialized: boolean
  customSubjectName: string | null
  studyTerms: StudyTermsType
  weightSem1: number
  weightSem2: number
  weightFullYear: number
  teacherSem1Id: string | null
  teacherSem2Id: string | null
  gradeEntryType: GradeEntryType
}

export interface ClassSubjectConfigInput {
  subjectId: string
  sortOrder: number
  moetCode?: string | null
  isStudied: boolean
  isSpecialized: boolean
  customSubjectName?: string | null
  studyTerms: StudyTermsType
  weightSem1: number
  weightSem2: number
  weightFullYear: number
  teacherSem1Id?: string | null
  teacherSem2Id?: string | null
  gradeEntryType: GradeEntryType
}

export const GRADE_ENTRY_TYPE_OPTIONS: { value: GradeEntryType; label: string }[] = [
  { value: "CT_BO", label: "CT Bộ" },
  { value: "NOI_BO", label: "Nội bộ" },
  { value: "SONG_NGU", label: "Song ngữ" },
]

export const STUDY_TERMS_OPTIONS: { value: StudyTermsType; label: string }[] = [
  { value: "BOTH", label: "HK1 & HK2" },
  { value: "HK1", label: "Học kỳ 1" },
  { value: "HK2", label: "Học kỳ 2" },
]

export function inferDefaultGradeEntryType(subjectCategory?: string | null, subjectCode?: string | null): GradeEntryType {
  const cat = (subjectCategory || "").toUpperCase().trim()
  const code = (subjectCode || "").toUpperCase().trim()
  if (cat === "BILINGUAL" || cat === "INTERNATIONAL" || code.startsWith("INT-") || code.startsWith("INT_")) {
    return "SONG_NGU"
  }
  if (cat === "SKL" || cat === "INTERNAL" || cat === "KSDV") {
    return "NOI_BO"
  }
  return "CT_BO"
}

export function normalizeGradeEntryType(value?: string | null): GradeEntryType {
  const v = (value || "").toUpperCase().trim()
  if (v === "NOI_BO" || v === "NỘI BỘ" || v === "INTERNAL") return "NOI_BO"
  if (v === "SONG_NGU" || v === "SONG NGỮ" || v === "BILINGUAL") return "SONG_NGU"
  return "CT_BO"
}

export function normalizeStudyTerms(value?: string | null): StudyTermsType {
  const v = (value || "").toUpperCase().trim()
  if (v === "HK1" || v === "1") return "HK1"
  if (v === "HK2" || v === "2") return "HK2"
  return "BOTH"
}

export function parseWeightNumber(value: unknown, fallback = 1): number {
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return fallback
  return Math.round(num * 100) / 100
}

function toBool(val: unknown): boolean {
  if (typeof val === "boolean") return val
  if (typeof val === "number") return val !== 0
  if (typeof val === "bigint") return val !== BigInt(0)
  if (typeof val === "string") return val === "1" || val.toLowerCase() === "true"
  return false
}

let classSubjectConfigTableEnsured = false

/**
 * Ensures the ClassSubjectConfig table exists on both local SQLite and Turso Cloud.
 * Idempotent and safe — never drops or mutates existing data.
 */
export async function ensureClassSubjectConfigTable(): Promise<void> {
  if (classSubjectConfigTableEnsured) return

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ClassSubjectConfig" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "classId" TEXT NOT NULL,
      "subjectId" TEXT NOT NULL,
      "academicYearId" TEXT NOT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "moetCode" TEXT,
      "isStudied" BOOLEAN NOT NULL DEFAULT false,
      "isSpecialized" BOOLEAN NOT NULL DEFAULT false,
      "customSubjectName" TEXT,
      "studyTerms" TEXT NOT NULL DEFAULT 'BOTH',
      "weightSem1" REAL NOT NULL DEFAULT 1,
      "weightSem2" REAL NOT NULL DEFAULT 1,
      "weightFullYear" REAL NOT NULL DEFAULT 1,
      "teacherSem1Id" TEXT,
      "teacherSem2Id" TEXT,
      "gradeEntryType" TEXT NOT NULL DEFAULT 'CT_BO',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ClassSubjectConfig_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "ClassSubjectConfig_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "ClassSubjectConfig_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `)

  const indexStatements = [
    `CREATE UNIQUE INDEX IF NOT EXISTS "ClassSubjectConfig_classId_subjectId_key" ON "ClassSubjectConfig"("classId", "subjectId")`,
    `CREATE INDEX IF NOT EXISTS "ClassSubjectConfig_classId_idx" ON "ClassSubjectConfig"("classId")`,
    `CREATE INDEX IF NOT EXISTS "ClassSubjectConfig_academicYearId_idx" ON "ClassSubjectConfig"("academicYearId")`,
    `CREATE INDEX IF NOT EXISTS "ClassSubjectConfig_subjectId_idx" ON "ClassSubjectConfig"("subjectId")`,
  ]

  for (const stmt of indexStatements) {
    try {
      await prisma.$executeRawUnsafe(stmt)
    } catch {
      // Index already exists
    }
  }

  classSubjectConfigTableEnsured = true
}

export async function listClassSubjectConfigs(classId: string): Promise<ClassSubjectConfigRecord[]> {
  await ensureClassSubjectConfigTable()
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT "id", "classId", "subjectId", "academicYearId", "sortOrder", "moetCode",
            "isStudied", "isSpecialized", "customSubjectName", "studyTerms",
            "weightSem1", "weightSem2", "weightFullYear",
            "teacherSem1Id", "teacherSem2Id", "gradeEntryType"
     FROM "ClassSubjectConfig"
     WHERE "classId" = ?
     ORDER BY "sortOrder" ASC`,
    classId
  )
  return (rows || []).map((r) => ({
    id: String(r.id),
    classId: String(r.classId),
    subjectId: String(r.subjectId),
    academicYearId: String(r.academicYearId),
    sortOrder: Number(r.sortOrder ?? 0),
    moetCode: r.moetCode != null ? String(r.moetCode) : null,
    isStudied: toBool(r.isStudied),
    isSpecialized: toBool(r.isSpecialized),
    customSubjectName: r.customSubjectName != null ? String(r.customSubjectName) : null,
    studyTerms: normalizeStudyTerms(r.studyTerms),
    weightSem1: parseWeightNumber(r.weightSem1, 1),
    weightSem2: parseWeightNumber(r.weightSem2, 1),
    weightFullYear: parseWeightNumber(r.weightFullYear, 1),
    teacherSem1Id: r.teacherSem1Id != null ? String(r.teacherSem1Id) : null,
    teacherSem2Id: r.teacherSem2Id != null ? String(r.teacherSem2Id) : null,
    gradeEntryType: normalizeGradeEntryType(r.gradeEntryType),
  }))
}

export async function getConfiguredSubjectCountByClassIds(classIds: string[]): Promise<Record<string, number>> {
  if (!classIds.length) return {}
  await ensureClassSubjectConfigTable()
  const placeholders = classIds.map(() => "?").join(", ")
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT "classId", COUNT(*) as "cnt"
     FROM "ClassSubjectConfig"
     WHERE "classId" IN (${placeholders}) AND "isStudied" = 1
     GROUP BY "classId"`,
    ...classIds
  )
  const map: Record<string, number> = {}
  for (const r of rows || []) {
    map[String(r.classId)] = Number(r.cnt ?? 0)
  }
  return map
}

export async function upsertClassSubjectConfigRow(
  classId: string,
  academicYearId: string,
  item: ClassSubjectConfigInput,
  preserveTeachers = false
): Promise<void> {
  await ensureClassSubjectConfigTable()
  const id = `csc_${crypto.randomBytes(12).toString("hex")}`
  const nowIso = new Date().toISOString()
  const sortOrder = Math.max(0, Math.round(Number(item.sortOrder) || 0))
  const moetCode = item.moetCode?.trim() || null
  const isStudied = item.isStudied ? 1 : 0
  const isSpecialized = item.isSpecialized ? 1 : 0
  const customSubjectName = item.customSubjectName?.trim() || null
  const studyTerms = normalizeStudyTerms(item.studyTerms)
  const weightSem1 = parseWeightNumber(item.weightSem1, 1)
  const weightSem2 = parseWeightNumber(item.weightSem2, 1)
  const weightFullYear = parseWeightNumber(item.weightFullYear, 1)
  const teacherSem1Id = item.teacherSem1Id?.trim() || null
  const teacherSem2Id = item.teacherSem2Id?.trim() || null
  const gradeEntryType = normalizeGradeEntryType(item.gradeEntryType)

  if (preserveTeachers) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ClassSubjectConfig" (
        "id", "classId", "subjectId", "academicYearId", "sortOrder", "moetCode",
        "isStudied", "isSpecialized", "customSubjectName", "studyTerms",
        "weightSem1", "weightSem2", "weightFullYear",
        "teacherSem1Id", "teacherSem2Id", "gradeEntryType", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("classId", "subjectId") DO UPDATE SET
        "academicYearId" = excluded."academicYearId",
        "sortOrder" = excluded."sortOrder",
        "moetCode" = excluded."moetCode",
        "isStudied" = excluded."isStudied",
        "isSpecialized" = excluded."isSpecialized",
        "customSubjectName" = excluded."customSubjectName",
        "studyTerms" = excluded."studyTerms",
        "weightSem1" = excluded."weightSem1",
        "weightSem2" = excluded."weightSem2",
        "weightFullYear" = excluded."weightFullYear",
        "gradeEntryType" = excluded."gradeEntryType",
        "updatedAt" = excluded."updatedAt"`,
      id,
      classId,
      item.subjectId,
      academicYearId,
      sortOrder,
      moetCode,
      isStudied,
      isSpecialized,
      customSubjectName,
      studyTerms,
      weightSem1,
      weightSem2,
      weightFullYear,
      null,
      null,
      gradeEntryType,
      nowIso,
      nowIso
    )
    return
  }

  await prisma.$executeRawUnsafe(
    `INSERT INTO "ClassSubjectConfig" (
      "id", "classId", "subjectId", "academicYearId", "sortOrder", "moetCode",
      "isStudied", "isSpecialized", "customSubjectName", "studyTerms",
      "weightSem1", "weightSem2", "weightFullYear",
      "teacherSem1Id", "teacherSem2Id", "gradeEntryType", "createdAt", "updatedAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT("classId", "subjectId") DO UPDATE SET
      "academicYearId" = excluded."academicYearId",
      "sortOrder" = excluded."sortOrder",
      "moetCode" = excluded."moetCode",
      "isStudied" = excluded."isStudied",
      "isSpecialized" = excluded."isSpecialized",
      "customSubjectName" = excluded."customSubjectName",
      "studyTerms" = excluded."studyTerms",
      "weightSem1" = excluded."weightSem1",
      "weightSem2" = excluded."weightSem2",
      "weightFullYear" = excluded."weightFullYear",
      "teacherSem1Id" = excluded."teacherSem1Id",
      "teacherSem2Id" = excluded."teacherSem2Id",
      "gradeEntryType" = excluded."gradeEntryType",
      "updatedAt" = excluded."updatedAt"`,
    id,
    classId,
    item.subjectId,
    academicYearId,
    sortOrder,
    moetCode,
    isStudied,
    isSpecialized,
    customSubjectName,
    studyTerms,
    weightSem1,
    weightSem2,
    weightFullYear,
    teacherSem1Id,
    teacherSem2Id,
    gradeEntryType,
    nowIso,
    nowIso
  )
}

export async function updateClassSubjectSortOrderOnly(
  classId: string,
  academicYearId: string,
  orders: { subjectId: string; sortOrder: number; defaultGradeEntryType?: GradeEntryType; defaultMoetCode?: string | null }[]
): Promise<void> {
  await ensureClassSubjectConfigTable()
  const nowIso = new Date().toISOString()
  for (const item of orders) {
    const id = `csc_${crypto.randomBytes(12).toString("hex")}`
    const sortOrder = Math.max(0, Math.round(Number(item.sortOrder) || 0))
    const gradeEntryType = normalizeGradeEntryType(item.defaultGradeEntryType)
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ClassSubjectConfig" (
        "id", "classId", "subjectId", "academicYearId", "sortOrder", "moetCode",
        "isStudied", "isSpecialized", "studyTerms", "weightSem1", "weightSem2", "weightFullYear",
        "gradeEntryType", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 'BOTH', 1, 1, 1, ?, ?, ?)
      ON CONFLICT("classId", "subjectId") DO UPDATE SET
        "sortOrder" = excluded."sortOrder",
        "updatedAt" = excluded."updatedAt"`,
      id,
      classId,
      item.subjectId,
      academicYearId,
      sortOrder,
      item.defaultMoetCode || null,
      gradeEntryType,
      nowIso,
      nowIso
    )
  }
}
