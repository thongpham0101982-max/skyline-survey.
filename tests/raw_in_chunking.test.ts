import { describe, it, expect } from "vitest"
import { planRawInChunks, mergeRawInChunkResults } from "@/lib/db/rawInChunking"

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id${i}`)
const marks = (n: number) => Array.from({ length: n }, () => "?").join(",")

describe("planRawInChunks", () => {
  it("không chia khi số tham số nhỏ", () => {
    expect(planRawInChunks(`SELECT * FROM "T" WHERE "id" IN (${marks(3)})`, ids(3), 400)).toBeNull()
  })

  it("chia SELECT và giữ tham số trước/sau nhóm IN", () => {
    const sql = `SELECT * FROM "T" WHERE "y" = ? AND "id" IN (${marks(10)}) AND "t" = ?`
    const plan = planRawInChunks(sql, ["Y", ...ids(10), "T"], 4)!
    expect(plan.kind).toBe("select")
    expect(plan.statements).toHaveLength(3)
    expect(plan.statements[0].params).toEqual(["Y", "id0", "id1", "id2", "id3", "T"])
    expect(plan.statements[2].params).toEqual(["Y", "id8", "id9", "T"])
    expect(plan.statements[2].sql).toBe(`SELECT * FROM "T" WHERE "y" = ? AND "id" IN (?,?) AND "t" = ?`)
  })

  it("bỏ qua dấu ? nằm trong chuỗi khi đếm tham số", () => {
    const sql = `SELECT * FROM "T" WHERE "note" <> 'a?b' AND "id" IN (${marks(6)})`
    const plan = planRawInChunks(sql, ids(6), 4)!
    expect(plan.statements[0].params).toEqual(["id0", "id1", "id2", "id3"])
  })

  it("từ chối các trường hợp gộp sai nghĩa", () => {
    const n = 6
    const p = ids(n)
    expect(planRawInChunks(`SELECT * FROM "T" WHERE "id" NOT IN (${marks(n)})`, p, 4)).toBeNull()
    expect(planRawInChunks(`SELECT COUNT(*) FROM "T" WHERE "id" IN (${marks(n)})`, p, 4)).toBeNull()
    expect(planRawInChunks(`SELECT * FROM "T" WHERE "id" IN (${marks(n)}) LIMIT 5`, p, 4)).toBeNull()
    expect(planRawInChunks(`SELECT "a" FROM "T" WHERE "id" IN (${marks(n)}) GROUP BY "a"`, p, 4)).toBeNull()
    expect(planRawInChunks(`INSERT INTO "T" ("id") VALUES (${marks(n)})`, p, 4)).toBeNull()
  })

  it("UPDATE/DELETE cộng số dòng", () => {
    const plan = planRawInChunks(`DELETE FROM "T" WHERE "id" IN (${marks(6)})`, ids(6), 4)!
    expect(plan.kind).toBe("execute")
    expect(mergeRawInChunkResults(plan, [4, 2])).toBe(6)
  })

  it("sắp xếp lại theo ORDER BY sau khi gộp", () => {
    const plan = planRawInChunks(
      `SELECT * FROM "T" WHERE "id" IN (${marks(6)}) ORDER BY "createdAt" DESC, t."name"`,
      ids(6),
      4
    )!
    expect(plan.orderBy).toEqual([
      { key: "createdAt", desc: true },
      { key: "name", desc: false },
    ])
    const merged = mergeRawInChunkResults(plan, [
      [{ createdAt: 1, name: "b" }, { createdAt: 3, name: "a" }],
      [{ createdAt: 3, name: "c" }, { createdAt: 2, name: "z" }],
    ]) as { createdAt: number; name: string }[]
    expect(merged.map((r) => `${r.createdAt}${r.name}`)).toEqual(["3a", "3c", "2z", "1b"])
  })

  it("loại bản ghi trùng khi câu lệnh có OR", () => {
    const plan = planRawInChunks(`SELECT * FROM "T" WHERE "id" IN (${marks(6)}) OR "shared" = 1`, ids(6), 4)!
    expect(plan.dedupe).toBe(true)
    expect(mergeRawInChunkResults(plan, [[{ id: "s" }, { id: "a" }], [{ id: "s" }]])).toEqual([{ id: "s" }, { id: "a" }])
  })
})
