import { prisma } from "@/lib/db"

let portraitSchemaInitialized = false
let portraitInitPromise: Promise<void> | null = null

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "student_portrait_evidences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "studentCode" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "academicYearName" TEXT,
    "grade" TEXT NOT NULL,
    "semester" TEXT NOT NULL DEFAULT 'HK1',
    "valueCodesJson" TEXT NOT NULL DEFAULT '[]',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "evidenceDate" DATETIME,
    "evidenceUrl" TEXT,
    "sourceType" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "createdById" TEXT,
    "createdByName" TEXT,
    "verifiedById" TEXT,
    "verifiedByName" TEXT,
    "verifiedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "student_portrait_evidences_studentId_academicYearId_idx" ON "student_portrait_evidences"("studentId", "academicYearId")`,
  `CREATE INDEX IF NOT EXISTS "student_portrait_evidences_studentCode_grade_semester_idx" ON "student_portrait_evidences"("studentCode", "grade", "semester")`,
  `CREATE INDEX IF NOT EXISTS "student_portrait_evidences_sourceType_sourceId_idx" ON "student_portrait_evidences"("sourceType", "sourceId")`,
  `CREATE TABLE IF NOT EXISTS "student_value_evaluations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "studentCode" TEXT NOT NULL,
    "academicYearId" TEXT,
    "grade" TEXT NOT NULL,
    "checkpointKey" TEXT NOT NULL,
    "checkpointType" TEXT NOT NULL DEFAULT 'SEMESTER',
    "semester" TEXT,
    "educationLevel" TEXT NOT NULL DEFAULT 'THCS',
    "valueCode" TEXT NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "portraitLevel" TEXT,
    "evidenceCountAtEval" INTEGER NOT NULL DEFAULT 0,
    "citedEvidenceIdsJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "evaluatedById" TEXT,
    "evaluatedByName" TEXT,
    "approvedById" TEXT,
    "approvedByName" TEXT,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "student_value_evaluations_studentCode_checkpointKey_valueCode_key" ON "student_value_evaluations"("studentCode", "checkpointKey", "valueCode")`,
  `CREATE INDEX IF NOT EXISTS "student_value_evaluations_studentId_checkpointKey_idx" ON "student_value_evaluations"("studentId", "checkpointKey")`,
  `CREATE INDEX IF NOT EXISTS "student_value_evaluations_studentCode_educationLevel_checkpointType_idx" ON "student_value_evaluations"("studentCode", "educationLevel", "checkpointType")`,
]

export async function ensureStudentPortraitSchema(): Promise<void> {
  if (portraitSchemaInitialized) return
  if (portraitInitPromise) return portraitInitPromise

  portraitInitPromise = (async () => {
    for (const stmt of DDL_STATEMENTS) {
      await prisma.$executeRawUnsafe(stmt)
    }
    portraitSchemaInitialized = true
  })().catch((err) => {
    portraitInitPromise = null
    throw err
  })

  return portraitInitPromise
}
