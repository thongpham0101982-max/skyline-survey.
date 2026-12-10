import { prisma } from "@/lib/db"

export const ALL_STANDARD_GRADES = [
  "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"
]

export function normalizeGradeToken(value?: string | null, className?: string | null): string {
  const raw = String(value || "").trim()
  const digits = raw.replace(/[^0-9]/g, "")
  if (digits) return String(Number(digits))
  if (className) {
    const m = String(className).trim().match(/^(\d+)/)
    if (m) return String(Number(m[1]))
  }
  return raw.toUpperCase()
}

export function normalizeDeployedGradesList(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const cleaned = Array.from(
    new Set(
      input
        .map(item => normalizeGradeToken(String(item || "")))
        .filter(Boolean)
    )
  )
  return cleaned.sort((a, b) => {
    const na = Number(a)
    const nb = Number(b)
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
    return a.localeCompare(b, "vi")
  })
}

export async function ensureAdvisoryDeploymentConfigTable() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AdvisoryDeploymentConfig" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "academicYearId" TEXT NOT NULL UNIQUE,
        "deployedGradesJson" TEXT NOT NULL DEFAULT '[]',
        "updatedBy" TEXT,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `)
  } catch (err) {
    console.error("[ensureAdvisoryDeploymentConfigTable] error:", err)
  }
}

export async function getAdvisoryDeploymentConfig(academicYearId: string): Promise<{
  academicYearId: string
  deployedGrades: string[]
  updatedBy: string | null
  updatedAt: string | null
}> {
  const key = (academicYearId || "DEFAULT").trim() || "DEFAULT"
  await ensureAdvisoryDeploymentConfigTable()

  const rows = (await prisma
    .$queryRawUnsafe<any[]>(
      `SELECT * FROM "AdvisoryDeploymentConfig" WHERE "academicYearId" = ? LIMIT 1`,
      key
    )
    .catch(() => [])) as any[]

  if (!rows.length) {
    return {
      academicYearId: key,
      deployedGrades: [],
      updatedBy: null,
      updatedAt: null
    }
  }

  let parsed: string[] = []
  try {
    parsed = normalizeDeployedGradesList(JSON.parse(rows[0].deployedGradesJson || "[]"))
  } catch {
    parsed = []
  }

  return {
    academicYearId: key,
    deployedGrades: parsed,
    updatedBy: rows[0].updatedBy || null,
    updatedAt: rows[0].updatedAt ? String(rows[0].updatedAt) : null
  }
}

export async function saveAdvisoryDeploymentConfig(
  academicYearId: string,
  deployedGrades: string[],
  updatedBy?: string
) {
  const key = (academicYearId || "DEFAULT").trim() || "DEFAULT"
  const normalized = normalizeDeployedGradesList(deployedGrades)
  const json = JSON.stringify(normalized)
  const nowIso = new Date().toISOString()

  await ensureAdvisoryDeploymentConfigTable()

  const existing = (await prisma
    .$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "AdvisoryDeploymentConfig" WHERE "academicYearId" = ? LIMIT 1`,
      key
    )
    .catch(() => [])) as any[]

  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE "AdvisoryDeploymentConfig"
       SET "deployedGradesJson" = ?, "updatedBy" = ?, "updatedAt" = ?
       WHERE "academicYearId" = ?`,
      json,
      updatedBy || null,
      nowIso,
      key
    )
  } else {
    const id = `adv_cfg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AdvisoryDeploymentConfig" ("id", "academicYearId", "deployedGradesJson", "updatedBy", "updatedAt")
       VALUES (?, ?, ?, ?, ?)`,
      id,
      key,
      json,
      updatedBy || null,
      nowIso
    )
  }

  return {
    academicYearId: key,
    deployedGrades: normalized,
    updatedBy: updatedBy || null,
    updatedAt: nowIso
  }
}
