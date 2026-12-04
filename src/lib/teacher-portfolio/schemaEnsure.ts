import { prisma } from "@/lib/db"

let portfolioSchemaPromise: Promise<void> | null = null

const PORTFOLIO_DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "teacher_portfolio_summaries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "teacherId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "semester" TEXT NOT NULL DEFAULT 'ALL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "strengths" TEXT NOT NULL DEFAULT '',
    "improvements" TEXT NOT NULL DEFAULT '',
    "nextGoals" TEXT NOT NULL DEFAULT '',
    "lockedSnapshotJson" TEXT,
    "lockedByUserId" TEXT,
    "lockedByName" TEXT,
    "lockedAt" DATETIME,
    "updatedByUserId" TEXT,
    "updatedByName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE("teacherId", "academicYearId", "semester")
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_portfolio_summaries_lookup_idx" ON "teacher_portfolio_summaries"("teacherId", "academicYearId", "semester")`,
  `CREATE TABLE IF NOT EXISTS "teacher_portfolio_summary_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "summaryId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "revisionReason" TEXT NOT NULL DEFAULT '',
    "strengths" TEXT NOT NULL DEFAULT '',
    "improvements" TEXT NOT NULL DEFAULT '',
    "nextGoals" TEXT NOT NULL DEFAULT '',
    "snapshotJson" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("summaryId") REFERENCES "teacher_portfolio_summaries"("id") ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_portfolio_summary_versions_idx" ON "teacher_portfolio_summary_versions"("summaryId", "versionNumber" DESC)`,
  `CREATE TABLE IF NOT EXISTS "teacher_portfolio_profiles" (
    "teacherId" TEXT NOT NULL PRIMARY KEY,
    "headline" TEXT NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',
    "qualification" TEXT NOT NULL DEFAULT '',
    "specialization" TEXT NOT NULL DEFAULT '',
    "certificates" TEXT NOT NULL DEFAULT '',
    "teachingPhilosophy" TEXT NOT NULL DEFAULT '',
    "updatedByUserId" TEXT,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
]

export function resetTeacherPortfolioSchemaForTest(): void {
  portfolioSchemaPromise = null
}

/**
 * Ensures additive tables for Teacher Portfolio annual/semester summaries and locked versions.
 * Strictly idempotent across SQLite and Turso Cloud; never mutates or seeds existing data.
 */
export async function ensureTeacherPortfolioSchema(): Promise<void> {
  if (!portfolioSchemaPromise) {
    portfolioSchemaPromise = (async () => {
      const pAny = prisma as any
      if (typeof pAny.$executeRawUnsafe !== "function") return
      for (const sql of PORTFOLIO_DDL_STATEMENTS) {
        try {
          await pAny.$executeRawUnsafe(sql)
        } catch (err) {
          console.warn("[ensureTeacherPortfolioSchema] DDL warning:", err)
        }
      }
    })().catch((err) => {
      portfolioSchemaPromise = null
      console.error("[ensureTeacherPortfolioSchema] Init error:", err)
    })
  }
  return portfolioSchemaPromise
}
