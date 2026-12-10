import { prisma } from "@/lib/db"

let rewardsSchemaInitialized = false
let rewardsSchemaInitPromise: Promise<void> | null = null

const REWARDS_DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "RewardBatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchCode" TEXT NOT NULL UNIQUE,
    "name" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "eventDate" DATETIME,
    "scopeType" TEXT NOT NULL DEFAULT 'CAMPUS',
    "campusId" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "lockedVersion" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" DATETIME,
    "lockedById" TEXT,
    "lockedByName" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "updatedById" TEXT,
    "updatedByName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "RewardBatch_academicYearId_idx" ON "RewardBatch"("academicYearId")`,
  `CREATE INDEX IF NOT EXISTS "RewardBatch_campusId_idx" ON "RewardBatch"("campusId")`,
  `CREATE INDEX IF NOT EXISTS "RewardBatch_status_idx" ON "RewardBatch"("status")`,
  `CREATE INDEX IF NOT EXISTS "RewardBatch_scopeType_idx" ON "RewardBatch"("scopeType")`,

  `CREATE TABLE IF NOT EXISTS "RewardCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 1,
    "presenterName" TEXT,
    "presenterTitle" TEXT,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RewardCategory_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RewardBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "RewardCategory_batchId_code_key" ON "RewardCategory"("batchId", "code")`,
  `CREATE INDEX IF NOT EXISTS "RewardCategory_batchId_sortOrder_idx" ON "RewardCategory"("batchId", "sortOrder")`,

  `CREATE TABLE IF NOT EXISTS "RewardEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "awardOrder" INTEGER NOT NULL DEFAULT 1,
    "awardTitle" TEXT NOT NULL,
    "examName" TEXT,
    "examLevel" TEXT,
    "achievementId" TEXT,
    "certificateNo" TEXT,
    "rewardItem" TEXT,
    "presenterName" TEXT,
    "presenterTitle" TEXT,
    "deliveryStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RewardEntry_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RewardBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RewardEntry_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RewardCategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "RewardEntry_batchId_idx" ON "RewardEntry"("batchId")`,
  `CREATE INDEX IF NOT EXISTS "RewardEntry_categoryId_idx" ON "RewardEntry"("categoryId")`,
  `CREATE INDEX IF NOT EXISTS "RewardEntry_studentId_idx" ON "RewardEntry"("studentId")`,
  `CREATE INDEX IF NOT EXISTS "RewardEntry_batchId_categoryId_awardOrder_idx" ON "RewardEntry"("batchId", "categoryId", "awardOrder")`,

  `CREATE TABLE IF NOT EXISTS "RewardBatchSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batchId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT 1,
    "lockedById" TEXT NOT NULL,
    "lockedByName" TEXT NOT NULL,
    "lockedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "payloadJson" TEXT NOT NULL,
    CONSTRAINT "RewardBatchSnapshot_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RewardBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "RewardBatchSnapshot_batchId_version_key" ON "RewardBatchSnapshot"("batchId", "version")`,
  `CREATE INDEX IF NOT EXISTS "RewardBatchSnapshot_batchId_isActive_idx" ON "RewardBatchSnapshot"("batchId", "isActive")`,
]

export async function ensureRewardsSchema(): Promise<void> {
  if (rewardsSchemaInitialized) return
  if (rewardsSchemaInitPromise) return rewardsSchemaInitPromise

  rewardsSchemaInitPromise = (async () => {
    for (const stmt of REWARDS_DDL_STATEMENTS) {
      await prisma.$executeRawUnsafe(stmt)
    }
    rewardsSchemaInitialized = true
  })().catch((err) => {
    rewardsSchemaInitPromise = null
    throw err
  })

  return rewardsSchemaInitPromise
}
