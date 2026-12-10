import { createHmac, timingSafeEqual } from "crypto"
import { prisma } from "@/lib/db"
import { getResolvedAuthContext } from "@/lib/security-guard"
import { getStudentSession } from "@/lib/student-session"

/**
 * Kiểm soát truy cập ảnh hồ sơ học sinh (/api/student-photos/[studentId]).
 *
 * Route /api/* nằm ngoài matcher của proxy.ts nên phải tự xác thực. Ảnh thẻ học sinh là
 * dữ liệu cá nhân của trẻ vị thành niên: chỉ phục vụ cho
 *   1. Nhân sự nhà trường đã đăng nhập (không phải tài khoản phụ huynh thuần);
 *   2. Phụ huynh có liên kết ACTIVE với học sinh (theo mã học sinh, xuyên năm học);
 *   3. Học sinh đang đăng nhập cổng /hocsinh, chỉ với ảnh của chính mình;
 *   4. Cổng thu nhận ảnh (không đăng nhập) qua token ký HMAC ngắn hạn, chỉ được cấp
 *      sau khi đã xác thực Mã HS + Ngày sinh (xem signStudentPhotoToken).
 */

const PHOTO_TOKEN_TTL_MS = 30 * 60 * 1000

function getSecret(): string {
  const secret =
    process.env.STUDENT_SESSION_SECRET || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) {
    throw new Error("Thiếu AUTH_SECRET/STUDENT_SESSION_SECRET để ký token ảnh học sinh.")
  }
  return secret
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(`student-photo:${payload}`).digest("base64url")
}

/** Cấp token xem ảnh cho một studentId, dạng `<exp>.<sig>`, dùng làm query `?pt=`. */
export function signStudentPhotoToken(studentId: string, ttlMs = PHOTO_TOKEN_TTL_MS): string {
  const exp = Date.now() + ttlMs
  return `${exp}.${sign(`${studentId}:${exp}`)}`
}

/** URL ảnh kèm token, dùng cho các luồng không có phiên đăng nhập (cổng thu nhận ảnh). */
export function buildSignedStudentPhotoUrl(studentId: string): string {
  return `/api/student-photos/${encodeURIComponent(studentId)}?pt=${encodeURIComponent(
    signStudentPhotoToken(studentId)
  )}&t=${Date.now()}`
}

function verifyStudentPhotoToken(token: string, studentIds: string[]): boolean {
  const [expStr, sig] = String(token || "").split(".")
  const exp = Number(expStr)
  if (!sig || !Number.isFinite(exp) || exp < Date.now()) return false
  const sigBuf = Buffer.from(sig)
  return studentIds.some((id) => {
    const expected = Buffer.from(sign(`${id}:${exp}`))
    return expected.length === sigBuf.length && timingSafeEqual(expected, sigBuf)
  })
}

export type StudentPhotoTarget = {
  /** Tất cả Student.id cùng mã học sinh (mọi năm học). */
  studentIds: string[]
  studentCode: string | null
}

export async function canAccessStudentPhoto(
  target: StudentPhotoTarget,
  photoToken?: string | null
): Promise<boolean> {
  if (target.studentIds.length === 0) return false

  if (photoToken && verifyStudentPhotoToken(photoToken, target.studentIds)) return true

  const ctx = await getResolvedAuthContext().catch(() => null)
  if (ctx) {
    if (!ctx.isParent) return true
    const link = await prisma.parentStudentLink.findFirst({
      where: {
        status: "ACTIVE",
        parent: { userId: ctx.userId },
        studentId: { in: target.studentIds },
      },
      select: { id: true },
    })
    if (link) return true
  }

  const studentSession = await getStudentSession().catch(() => null)
  if (studentSession) {
    if (target.studentIds.includes(studentSession.studentId)) return true
    if (target.studentCode && studentSession.studentCode === target.studentCode) return true
  }

  return false
}
