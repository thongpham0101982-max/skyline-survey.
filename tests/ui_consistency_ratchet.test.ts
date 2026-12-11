import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"

const SRC = path.join(__dirname, "..", "src")
// File đang do người khác chỉnh sửa, chưa xử lý trong đợt này.
const EXCLUDED = new Set(["mam-non-client.tsx"])

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== "__tests__") walk(p, out)
    } else if (/\.(ts|tsx)$/.test(e.name) && !EXCLUDED.has(e.name)) out.push(p)
  }
  return out
}

function find(re: RegExp): string[] {
  const hits: string[] = []
  for (const f of walk(SRC)) {
    fs.readFileSync(f, "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!/^\s*(\/\/|\*)/.test(line) && re.test(line)) hits.push(`${path.relative(SRC, f)}:${i + 1}`)
      })
  }
  return hits
}

describe("Đồng nhất giao diện (ratchet)", () => {
  it("không dùng window.alert – dùng notify() từ @/lib/notify", () => {
    expect(find(/(?<![\w.$])(window\.)?alert\(/)).toEqual([])
  })

  it("không dùng window.confirm – dùng confirmDialog() từ @/lib/confirmDialog", () => {
    expect(find(/(?<![\w.$])(window\.)?confirm\(/)).toEqual([])
  })

  it("không dùng hiệu ứng hover phóng to / nhấc thẻ", () => {
    expect(find(/(group-)?hover:(scale-|-translate-y-)/)).toEqual([])
  })
})
