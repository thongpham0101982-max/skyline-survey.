import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import path from "path"
import fs from "fs"

export const dynamic = "force-dynamic"

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".csv",
])
const BLOCKED_MIME_PREFIXES = ["text/html", "image/svg+xml", "application/javascript", "text/javascript"]
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10MB

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Chưa xác thực" }, { status: 401 })
    }
    const role = String((session.user as any)?.role || "").toUpperCase()
    if (!role || role === "PARENT" || role === "STUDENT") {
      return NextResponse.json({ error: "Không có quyền tải tệp lên khu vực KT&ĐBCL" }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get("file") as File | null

    if (!file) {
      return NextResponse.json({ error: "Không tìm thấy tệp tải lên" }, { status: 400 })
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Dung lượng tệp không hợp lệ (tối đa 10MB)" }, { status: 400 })
    }

    const rawName = file.name || "attachment"
    const ext = path.extname(rawName).toLowerCase()
    const mime = String(file.type || "").toLowerCase()
    if (!ext || !ALLOWED_UPLOAD_EXTENSIONS.has(ext) || BLOCKED_MIME_PREFIXES.some((m) => mime.includes(m))) {
      return NextResponse.json(
        { error: "Định dạng tệp không được phép tải lên. Chỉ hỗ trợ PDF, Office, ảnh (PNG/JPG/WEBP), CSV/TXT." },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const uploadDir = path.join(process.cwd(), "public", "uploads", "ktdbcl")
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }

    const baseName = path.basename(rawName, path.extname(rawName)).replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1EA0-\u1EF9-]/g, "_")
    const uniqueFileName = `${Date.now()}_${baseName}${ext}`
    const filePath = path.join(uploadDir, uniqueFileName)

    fs.writeFileSync(filePath, buffer)

    const publicUrl = `/uploads/ktdbcl/${uniqueFileName}`

    return NextResponse.json({
      success: true,
      file: {
        name: rawName,
        url: publicUrl,
        size: file.size,
        type: file.type
      }
    })
  } catch (error: any) {
    console.error("[KTDBCL Connect Upload Error]:", error)
    return NextResponse.json({ error: "Lỗi tải tệp lên hệ thống" }, { status: 500 })
  }
}
