import { prisma } from "@/lib/db"
import { DEFAULT_TEACHER_COMPETENCIES } from "./types"

let achievementSchemaPromise: Promise<void> | null = null

const ACHIEVEMENT_DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "teacher_competency_catalog" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "teacher_achievements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recordCode" TEXT NOT NULL UNIQUE,
    "groupType" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "teacherCodeSnapshot" TEXT NOT NULL,
    "teacherNameSnapshot" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "academicYearNameSnapshot" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "campusCodeSnapshot" TEXT NOT NULL,
    "campusNameSnapshot" TEXT NOT NULL,
    "departmentId" TEXT,
    "departmentCodeSnapshot" TEXT,
    "departmentNameSnapshot" TEXT,
    "assignmentSourceNote" TEXT,
    "achievementType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "recognitionLevel" TEXT,
    "organizingUnit" TEXT,
    "recognizingUnit" TEXT,
    "recordedDate" TEXT,
    "decisionNumber" TEXT,
    "applicationScope" TEXT,
    "workSummary" TEXT,
    "resultSummary" TEXT,
    "primaryCompetencyCode" TEXT,
    "linkedCoachingAchievementId" TEXT,
    "evidenceUrl" TEXT,
    "evidenceFileName" TEXT,
    "sourceStudentAchievementId" TEXT,
    "coachingRole" TEXT,
    "examNameSnapshot" TEXT,
    "examLevelSnapshot" TEXT,
    "studentOrTeamSnapshot" TEXT,
    "awardSnapshot" TEXT,
    "businessDedupKey" TEXT NOT NULL UNIQUE,
    "importBatchId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "returnReason" TEXT,
    "submittedById" TEXT,
    "submittedByName" TEXT,
    "submittedAt" DATETIME,
    "confirmedById" TEXT,
    "confirmedByName" TEXT,
    "confirmedAt" DATETIME,
    "returnedById" TEXT,
    "returnedByName" TEXT,
    "returnedAt" DATETIME,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,
    "updatedByName" TEXT,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_year_group_status_idx" ON "teacher_achievements"("academicYearId", "groupType", "status")`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_teacher_year_idx" ON "teacher_achievements"("teacherId", "academicYearId")`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_campus_dept_idx" ON "teacher_achievements"("campusId", "departmentId")`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_source_ach_idx" ON "teacher_achievements"("sourceStudentAchievementId")`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_import_batch_idx" ON "teacher_achievements"("importBatchId")`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievements_competency_idx" ON "teacher_achievements"("primaryCompetencyCode")`,
  `CREATE TABLE IF NOT EXISTS "teacher_achievement_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "achievementId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "reason" TEXT,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("achievementId") REFERENCES "teacher_achievements"("id") ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievement_history_ach_idx" ON "teacher_achievement_history"("achievementId", "createdAt" DESC)`,
  `CREATE TABLE IF NOT EXISTS "teacher_achievement_import_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchCode" TEXT NOT NULL UNIQUE,
    "previewToken" TEXT NOT NULL UNIQUE,
    "fileName" TEXT NOT NULL,
    "fileSha256" TEXT,
    "scopeSummary" TEXT,
    "mode" TEXT,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PREVIEWED',
    "previewPayloadJson" TEXT,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "committedAt" DATETIME
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievement_import_logs_actor_idx" ON "teacher_achievement_import_logs"("actorUserId", "createdAt" DESC)`,
  `CREATE TABLE IF NOT EXISTS "teacher_achievement_email_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "academicYearId" TEXT NOT NULL,
    "academicYearName" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL,
    "campusId" TEXT,
    "recipientsJson" TEXT NOT NULL DEFAULT '[]',
    "ccEmails" TEXT,
    "subject" TEXT NOT NULL,
    "deadlineDate" TEXT,
    "customNote" TEXT,
    "totalTeachersInDept" INTEGER NOT NULL DEFAULT 0,
    "teachersWithAchievements" INTEGER NOT NULL DEFAULT 0,
    "totalRecords" INTEGER NOT NULL DEFAULT 0,
    "confirmedCount" INTEGER NOT NULL DEFAULT 0,
    "pendingCount" INTEGER NOT NULL DEFAULT 0,
    "draftCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "errorMessage" TEXT,
    "sentById" TEXT NOT NULL,
    "sentByName" TEXT NOT NULL,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "teacher_achievement_email_logs_year_idx" ON "teacher_achievement_email_logs"("academicYearId", "sentAt" DESC)`,
]

export function resetTeacherAchievementSchemaForTest(): void {
  achievementSchemaPromise = null
}

/**
 * Ensures additive tables for Teacher Achievements & Competency Catalog exist.
 * Idempotent across SQLite and Turso Cloud. Initializes only the 6 agreed
 * competency configuration groups if the catalog table is empty.
 */
export async function ensureTeacherAchievementSchema(): Promise<void> {
  if (!achievementSchemaPromise) {
    achievementSchemaPromise = (async () => {
      const pAny = prisma as any
      if (typeof pAny.$executeRawUnsafe !== "function") return
      for (const sql of ACHIEVEMENT_DDL_STATEMENTS) {
        try {
          await pAny.$executeRawUnsafe(sql)
        } catch (err) {
          console.warn("[ensureTeacherAchievementSchema] DDL warning:", err)
        }
      }
      // Initialize the 6 agreed competency configuration groups if empty
      try {
        const existing: any[] = await pAny.$queryRawUnsafe(
          `SELECT COUNT(*) as cnt FROM "teacher_competency_catalog"`
        )
        const count = Number(existing?.[0]?.cnt || 0)
        if (count === 0) {
          for (const item of DEFAULT_TEACHER_COMPETENCIES) {
            await pAny.$executeRawUnsafe(
              `INSERT OR IGNORE INTO "teacher_competency_catalog" ("code", "name", "description", "sortOrder", "isActive") VALUES (?, ?, ?, ?, 1)`,
              item.code,
              item.name,
              item.description,
              item.sortOrder
            )
          }
        }
      } catch (err) {
        console.warn("[ensureTeacherAchievementSchema] Competency catalog init warning:", err)
      }
    })().catch((err) => {
      achievementSchemaPromise = null
      console.error("[ensureTeacherAchievementSchema] Init error:", err)
    })
  }
  return achievementSchemaPromise
}
