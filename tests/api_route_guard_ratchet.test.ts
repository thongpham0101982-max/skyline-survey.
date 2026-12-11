import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"

/**
 * /api bị loại khỏi matcher của src/proxy.ts, nên mỗi route phải tự xác thực.
 * Test này buộc mọi route.ts mới phải gọi một cơ chế bảo vệ đã biết,
 * hoặc được khai báo công khai có chủ đích trong PUBLIC_ROUTES (kèm lý do).
 */
const API_DIR = path.join(__dirname, "..", "src", "app", "api")

const GUARD_RE = new RegExp(
  [
    String.raw`\bauth\(`,
    String.raw`getServerSession\(`,
    String.raw`\brequire[A-Z]\w*\(`,
    String.raw`\bresolve\w*(Caller|Context|Actor|Session|Access)\w*\(`,
    String.raw`\bverify\w*Token\(`,
    String.raw`\bget\w*(Session|Caller|Actor)\w*\(`,
    String.raw`staffAuth`,
    String.raw`authenticateApi\w*\(`,
    String.raw`\bget\w*AuthContext\(`,
    String.raw`\bvalidateApiRequest\(`,
    String.raw`withApiAuth|withAuth\(`,
    String.raw`CRON_SECRET|x-api-key|authorization`,
    String.raw`hs_token|checkRateLimit\(`,
  ].join("|"),
  "i"
)

const PUBLIC_ROUTES: Record<string, string> = {
  "auth/[...nextauth]/route.ts": "NextAuth tự xử lý đăng nhập",
  "health/route.ts": "Kiểm tra sống cho giám sát, không trả dữ liệu",
  "admin/init-db-tables/route.ts": "Đã vô hiệu hóa, luôn trả 404",
  "ready/route.ts": "Kiểm tra sẵn sàng (kết nối CSDL), không trả dữ liệu",
  "parent/link-student/route.ts": "Đã tắt, luôn trả 403",
  "v1/handover/[token]/route.ts": "Bàn giao khóa API: token ngẫu nhiên + mật khẩu bàn giao, giới hạn số lần thử",
}

function listRoutes(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) listRoutes(p, out)
    else if (e.name === "route.ts" || e.name === "route.tsx") out.push(p)
  }
  return out
}

describe("API route guard ratchet", () => {
  it("mọi API route đều có cơ chế xác thực hoặc được khai báo công khai", () => {
    const unguarded = listRoutes(API_DIR)
      .map((f) => ({ rel: path.relative(API_DIR, f).replace(/\\/g, "/"), text: fs.readFileSync(f, "utf8") }))
      .filter(({ rel, text }) => !PUBLIC_ROUTES[rel] && !GUARD_RE.test(text))
      .map(({ rel }) => rel)
    expect(unguarded).toEqual([])
  })
})
