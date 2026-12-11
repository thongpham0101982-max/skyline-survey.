import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel"
import { DigitalSignatureProviderFactory } from "@/lib/digital-signature/provider-factory"
import type { DigitalSignatureProviderCode } from "@/lib/digital-signature/types"

const SRC = path.join(__dirname, "..", "src")
// File đang do người khác chỉnh sửa, chưa xử lý trong đợt này.
const EXCLUDED = ["mam-non-client.tsx"]

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(e.name) && !EXCLUDED.includes(e.name)) out.push(p)
  }
  return out
}

describe("P0 – Dữ liệu chính xác, không tự sinh", () => {
  it("nhãn năm học đổi từ tháng 8", () => {
    expect(currentSchoolYearLabel("-", new Date(2026, 6, 31))).toBe("2025-2026")
    expect(currentSchoolYearLabel("-", new Date(2026, 7, 1))).toBe("2026-2027")
    expect(currentSchoolYearLabel(" - ", new Date(2027, 0, 15))).toBe("2026 - 2027")
  })

  it("không có tên người, mã năm học hay năm học viết cứng làm giá trị mặc định", () => {
    const offenders: string[] = []
    const patterns = [
      /(\|\||\?\?)\s*["'](Đỗ Quang Trung|Trần Thị Thanh|Lê Trà My|Lê Thành Danh)["']/,
      /cmnseevbh0000wjbmoigji2zd/,
      /(\|\||\?\?)\s*["'`]20\d{2} ?- ?20\d{2}["'`]/,
    ]
    for (const f of walk(SRC)) {
      const text = fs.readFileSync(f, "utf8")
      for (const re of patterns) if (re.test(text)) offenders.push(`${path.relative(SRC, f)} ~ ${re.source}`)
    }
    expect(offenders).toEqual([])
  })

  it("chữ ký số không tự rơi về nhà cung cấp mô phỏng khi cấu hình sai", () => {
    expect(() => DigitalSignatureProviderFactory.getProvider("" as unknown as DigitalSignatureProviderCode)).toThrow()
    expect(() => DigitalSignatureProviderFactory.getProvider("UNKNOWN" as unknown as DigitalSignatureProviderCode)).toThrow()
    expect(DigitalSignatureProviderFactory.getProvider("MOCK_SANDBOX").providerCode).toBe("MOCK_SANDBOX")
  })

  it("mã bàn giao dùng nguồn ngẫu nhiên mật mã", () => {
    const text = fs.readFileSync(path.join(SRC, "lib", "api-handover.ts"), "utf8")
    expect(text).not.toMatch(/Math\.random/)
    const page = fs.readFileSync(path.join(SRC, "app", "admin", "api-integrations", "page.tsx"), "utf8")
    expect(page).not.toMatch(/Math\.random/)
  })
})
