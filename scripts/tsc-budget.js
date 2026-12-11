#!/usr/bin/env node
/**
 * Ngân sách lỗi TypeScript (ratchet) – lộ trình gỡ `typescript.ignoreBuildErrors`.
 *
 *   npm run typecheck:budget            -> thất bại nếu số lỗi vượt ngân sách
 *   npm run typecheck:budget -- --update -> hạ ngân sách xuống số lỗi hiện tại (chỉ được giảm)
 *
 * Mục tiêu: mỗi lần sửa module, số lỗi giảm dần về 0, rồi bật lại kiểm tra kiểu khi build.
 */
const { spawnSync } = require("child_process")
const fs = require("fs")
const path = require("path")

const root = path.join(__dirname, "..")
const budgetFile = path.join(root, ".tsc-budget.json")
const update = process.argv.includes("--update")

const res = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--noEmit", "-p", "tsconfig.json"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 256 * 1024 * 1024,
  shell: process.platform === "win32",
})
const out = `${res.stdout || ""}${res.stderr || ""}`
const errors = out.split(/\r?\n/).filter((l) => /error TS\d+/.test(l))
const count = errors.length

const byFile = {}
for (const l of errors) {
  const f = l.split("(")[0]
  byFile[f] = (byFile[f] || 0) + 1
}
const top = Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 10)

const budget = fs.existsSync(budgetFile) ? JSON.parse(fs.readFileSync(budgetFile, "utf8")).maxErrors : Infinity
console.log(`Lỗi TypeScript hiện tại: ${count} (ngân sách: ${budget})`)
console.log("Nhiều lỗi nhất:")
for (const [f, n] of top) console.log(`  ${String(n).padStart(4)}  ${f}`)

if (count > budget) {
  console.error(`\n✗ Vượt ngân sách ${count - budget} lỗi. Hãy sửa lỗi kiểu mới phát sinh trước khi commit.`)
  process.exit(1)
}
if (update && count < budget) {
  fs.writeFileSync(budgetFile, JSON.stringify({ maxErrors: count, updatedAt: new Date().toISOString().slice(0, 10) }, null, 2) + "\n")
  console.log(`\n✓ Đã hạ ngân sách xuống ${count}.`)
} else if (!fs.existsSync(budgetFile)) {
  fs.writeFileSync(budgetFile, JSON.stringify({ maxErrors: count, updatedAt: new Date().toISOString().slice(0, 10) }, null, 2) + "\n")
  console.log(`\n✓ Đã tạo ngân sách ban đầu: ${count}.`)
} else {
  console.log("\n✓ Trong ngân sách.")
}
