import { prisma } from "@/lib/db"

let schemaEnsured = false

/**
 * Ensures the additive DepartmentQualityEmailLog table exists on both local SQLite
 * and Turso Cloud. Runs idempotently once per process and never seeds or mutates data.
 */
export async function ensureDepartmentQualitySchema(): Promise<void> {
  if (schemaEnsured) return

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "DepartmentQualityEmailLog" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "idempotencyKey" TEXT,
      "academicYearId" TEXT NOT NULL,
      "academicYearName" TEXT,
      "evaluationPeriod" TEXT NOT NULL,
      "departmentId" TEXT NOT NULL,
      "departmentName" TEXT NOT NULL,
      "campusId" TEXT NOT NULL DEFAULT 'ALL',
      "campusName" TEXT,
      "level" TEXT NOT NULL DEFAULT 'ALL',
      "subjectId" TEXT NOT NULL DEFAULT 'ALL',
      "grade" TEXT NOT NULL DEFAULT 'ALL',
      "scopeSummary" TEXT,
      "senderUserId" TEXT NOT NULL,
      "senderName" TEXT,
      "senderEmail" TEXT,
      "recipientTeacherId" TEXT,
      "recipientName" TEXT,
      "recipientEmail" TEXT,
      "subjectLine" TEXT NOT NULL,
      "bodySummaryJson" TEXT,
      "reportLink" TEXT,
      "status" TEXT NOT NULL,
      "provider" TEXT,
      "messageId" TEXT,
      "errorMessage" TEXT,
      "retryOfId" TEXT,
      "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  const indexStatements = [
    `CREATE UNIQUE INDEX IF NOT EXISTS "DepartmentQualityEmailLog_idempotencyKey_key" ON "DepartmentQualityEmailLog"("idempotencyKey")`,
    `CREATE INDEX IF NOT EXISTS "DepartmentQualityEmailLog_dept_period_idx" ON "DepartmentQualityEmailLog"("academicYearId", "departmentId", "evaluationPeriod")`,
    `CREATE INDEX IF NOT EXISTS "DepartmentQualityEmailLog_sentAt_idx" ON "DepartmentQualityEmailLog"("sentAt")`,
  ]

  for (const sql of indexStatements) {
    try {
      await prisma.$executeRawUnsafe(sql)
    } catch {
      // Ignore if already exists
    }
  }

  schemaEnsured = true
}
