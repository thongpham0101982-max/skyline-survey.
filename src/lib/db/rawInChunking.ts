/**
 * Tự chia lô cho truy vấn raw có danh sách `IN (?, ?, ...)` quá dài.
 *
 * SQLite/libsql giới hạn số tham số mỗi câu lệnh; khi vượt, truy vấn thất bại
 * (ví dụ Báo cáo tuần mất trạng thái xác nhận). Thay vì sửa từng nơi gọi,
 * client Prisma gọi `planRawInChunks` và chạy từng lô rồi gộp kết quả.
 *
 * Chỉ chia lô khi việc gộp kết quả giữ đúng ngữ nghĩa:
 *  - SELECT không có LIMIT/OFFSET, GROUP BY, HAVING, DISTINCT, UNION, hàm tổng hợp;
 *  - UPDATE / DELETE (cộng số dòng bị ảnh hưởng);
 *  - không chia `NOT IN` (hợp các lô sẽ sai nghĩa).
 * ORDER BY đơn giản được sắp xếp lại sau khi gộp; có OR thì loại bản ghi trùng.
 */

export const RAW_IN_CHUNK_SIZE = 400

export interface RawInChunkPlan {
  kind: "select" | "execute"
  statements: { sql: string; params: unknown[] }[]
  orderBy: { key: string; desc: boolean }[] | null
  dedupe: boolean
}

const IN_GROUP_RE = /(\bNOT\s+)?\bIN\s*\(\s*\?(?:\s*,\s*\?)*\s*\)/gi

/** Thay nội dung chuỗi '...' bằng khoảng trắng cùng độ dài để đếm `?` không bị nhầm. */
function maskStringLiterals(sql: string): string {
  return sql.replace(/'(?:[^']|'')*'/g, (m) => " ".repeat(m.length))
}

function parseOrderBy(masked: string, sql: string): { key: string; desc: boolean }[] | null {
  const m = /\bORDER\s+BY\s+([\s\S]+?)\s*;?\s*$/i.exec(masked)
  if (!m) return null
  const clause = sql.slice(m.index + m[0].indexOf(m[1]), m.index + m[0].indexOf(m[1]) + m[1].length)
  const terms = clause.split(",").map((t) => t.trim())
  const out: { key: string; desc: boolean }[] = []
  for (const t of terms) {
    const tm = /^(?:[A-Za-z_][\w]*\.)?"?([A-Za-z_][\w]*)"?(?:\s+(ASC|DESC))?$/i.exec(t)
    if (!tm) return null
    out.push({ key: tm[1], desc: (tm[2] || "").toUpperCase() === "DESC" })
  }
  return out
}

export function planRawInChunks(
  sql: unknown,
  params: unknown[],
  chunkSize = RAW_IN_CHUNK_SIZE
): RawInChunkPlan | null {
  if (typeof sql !== "string" || params.length <= chunkSize) return null

  const masked = maskStringLiterals(sql)
  const head = masked.trimStart().slice(0, 10).toUpperCase()
  const kind = head.startsWith("SELECT") ? "select" : head.startsWith("UPDATE") || head.startsWith("DELETE") ? "execute" : null
  if (!kind) return null

  if (kind === "select") {
    if (/\b(LIMIT|OFFSET|GROUP\s+BY|HAVING|DISTINCT|UNION|INTERSECT|EXCEPT)\b/i.test(masked)) return null
    if (/\b(COUNT|SUM|AVG|MIN|MAX|GROUP_CONCAT|TOTAL)\s*\(/i.test(masked)) return null
  }

  // Tìm nhóm IN dài nhất; chỉ chia khi đúng một nhóm vượt ngưỡng.
  const groups: { start: number; end: number; size: number; negated: boolean }[] = []
  IN_GROUP_RE.lastIndex = 0
  let gm: RegExpExecArray | null
  while ((gm = IN_GROUP_RE.exec(masked))) {
    groups.push({
      start: gm.index,
      end: gm.index + gm[0].length,
      size: (gm[0].match(/\?/g) || []).length,
      negated: Boolean(gm[1]),
    })
  }
  const big = groups.filter((g) => g.size > chunkSize)
  if (big.length !== 1) return null
  const target = big[0]
  if (target.negated) return null

  // Vị trí tham số đầu tiên của nhóm = số `?` đứng trước nhóm.
  const totalMarks = (masked.match(/\?/g) || []).length
  if (totalMarks !== params.length) return null
  const firstIdx = (masked.slice(0, target.start).match(/\?/g) || []).length
  const before = params.slice(0, firstIdx)
  const values = params.slice(firstIdx, firstIdx + target.size)
  const after = params.slice(firstIdx + target.size)

  const prefixSql = sql.slice(0, target.start)
  const suffixSql = sql.slice(target.end)
  const statements: { sql: string; params: unknown[] }[] = []
  for (let i = 0; i < values.length; i += chunkSize) {
    const chunk = values.slice(i, i + chunkSize)
    statements.push({
      sql: `${prefixSql}IN (${chunk.map(() => "?").join(",")})${suffixSql}`,
      params: [...before, ...chunk, ...after],
    })
  }

  return {
    kind,
    statements,
    orderBy: kind === "select" ? parseOrderBy(masked, sql) : null,
    dedupe: kind === "select" && /\bOR\b/i.test(masked),
  }
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return -1
  if (b === null || b === undefined) return 1
  const an = typeof a === "bigint" ? Number(a) : a
  const bn = typeof b === "bigint" ? Number(b) : b
  if (an instanceof Date && bn instanceof Date) return an.getTime() - bn.getTime()
  if (typeof an === "number" && typeof bn === "number") return an - bn
  return String(an).localeCompare(String(bn))
}

/** Gộp kết quả các lô theo kế hoạch. */
export function mergeRawInChunkResults(plan: RawInChunkPlan, results: unknown[]): unknown {
  if (plan.kind === "execute") {
    return results.reduce<number>((sum, r) => sum + (typeof r === "number" ? r : Number(r) || 0), 0)
  }
  let rows = results.flatMap((r) => (Array.isArray(r) ? r : []))
  if (plan.dedupe) {
    const seen = new Set<string>()
    rows = rows.filter((row) => {
      const key = JSON.stringify(row, (_k, v) => (typeof v === "bigint" ? v.toString() : v))
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }
  if (plan.orderBy && plan.orderBy.length) {
    const terms = plan.orderBy
    rows = [...rows].sort((x, y) => {
      for (const t of terms) {
        const c = compareValues((x as Record<string, unknown>)?.[t.key], (y as Record<string, unknown>)?.[t.key])
        if (c !== 0) return t.desc ? -c : c
      }
      return 0
    })
  }
  return rows
}
