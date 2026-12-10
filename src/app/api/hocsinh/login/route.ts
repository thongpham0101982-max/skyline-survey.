// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { signStudentToken } from '@/lib/student-session'
import { getDefaultAcademicYear } from '@/lib/academicYear'
import { checkRateLimit, getClientIpFromRequest } from '@/lib/security-guard'
import {
  buildStudentCodeCandidates,
  selectBestStudentRecord,
  matchesDateOfBirthPassword,
} from '@/lib/student-login-helpers'
import bcrypt from 'bcryptjs'

export async function POST(req: NextRequest) {
  try {
    const { studentCode, password } = await req.json()
    const code = String(studentCode || '').trim()
    const rawPassword = String(password || '').trim()

    if (!code) {
      return NextResponse.json({ error: 'Vui lòng nhập Mã học sinh.' }, { status: 400 })
    }
    if (!rawPassword) {
      return NextResponse.json(
        { error: 'Vui lòng nhập mật khẩu (mặc định là mã học sinh nếu chưa đổi mật khẩu).' },
        { status: 400 }
      )
    }

    const clientIp = getClientIpFromRequest(req)
    const rate = checkRateLimit(`hs-login:${clientIp}:${code.toLowerCase()}`, 10, 15 * 60 * 1000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' },
        { status: 429 }
      )
    }

    const defaultYear = await getDefaultAcademicYear(prisma).catch(() => null)
    const codeCandidates = buildStudentCodeCandidates(code)

    const candidates = await prisma.student
      .findMany({
        where: {
          OR: [
            { studentCode: { in: codeCandidates } },
            { vnEduCode: { in: codeCandidates } },
          ],
        },
        select: {
          id: true,
          studentCode: true,
          vnEduCode: true,
          studentName: true,
          classId: true,
          campusId: true,
          academicYearId: true,
          status: true,
          dateOfBirth: true,
          academicYear: { select: { id: true, startDate: true, status: true } },
          class: { select: { className: true, grade: true } },
          campus: { select: { campusName: true } },
        },
      })
      .catch(() => [])

    const student = selectBestStudentRecord(candidates, defaultYear?.id)

    if (!student) {
      return NextResponse.json({ error: 'Mã học sinh không tồn tại trong hệ thống.' }, { status: 401 })
    }

    if (student.status && student.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Tài khoản học sinh đã bị khóa hoặc ngừng hoạt động.' }, { status: 403 })
    }

    // Xác thực mật khẩu:
    // - Nếu học sinh đã có tài khoản User riêng (đã đổi mật khẩu) -> bắt buộc khớp passwordHash.
    // - Nếu chưa đổi mật khẩu -> chấp nhận mặc định là Mã học sinh (hoặc ngày sinh DDMMYYYY).
    let isValidPassword = false
    const canonicalCodes = Array.from(
      new Set([
        ...codeCandidates,
        student.studentCode,
        student.studentCode.toUpperCase(),
        student.studentCode.toLowerCase(),
      ])
    )
    const userAccount = await prisma.user.findFirst({
      where: {
        email: { in: canonicalCodes },
      },
    })

    if (userAccount && userAccount.passwordHash) {
      if (userAccount.status && userAccount.status !== 'ACTIVE') {
        return NextResponse.json({ error: 'Tài khoản học sinh đã bị khóa hoặc ngừng hoạt động.' }, { status: 403 })
      }
      isValidPassword = await bcrypt.compare(rawPassword, userAccount.passwordHash)
    } else {
      const pwLower = rawPassword.toLowerCase()
      const matchesStudentCode =
        pwLower === student.studentCode.toLowerCase() ||
        pwLower === code.toLowerCase() ||
        (Boolean(student.vnEduCode) && pwLower === String(student.vnEduCode).trim().toLowerCase())

      if (matchesStudentCode || matchesDateOfBirthPassword(rawPassword, student.dateOfBirth)) {
        isValidPassword = true
      }
    }

    if (!isValidPassword) {
      return NextResponse.json(
        {
          error:
            'Mật khẩu không chính xác. Mật khẩu mặc định là mã học sinh (hoặc ngày sinh DDMMYYYY) nếu chưa đổi mật khẩu.',
        },
        { status: 401 }
      )
    }

    const token = signStudentToken({
      studentId: student.id,
      studentCode: student.studentCode,
      studentName: student.studentName,
      classId: student.classId,
      className: student.class?.className || '',
      campusId: student.campusId,
      campusName: student.campus?.campusName || '',
      academicYearId: student.academicYearId,
      exp: Date.now() + 2 * 24 * 60 * 60 * 1000,
    })

    const studentPayload = {
      id: student.id,
      studentCode: student.studentCode,
      studentName: student.studentName,
      classId: student.classId,
      className: student.class?.className || '',
      grade: student.class?.grade || '',
      campusId: student.campusId,
      campusName: student.campus?.campusName || '',
    }

    const res = NextResponse.json({
      ok: true,
      studentName: student.studentName,
      student: studentPayload,
    })

    res.cookies.set('hs_token', token, {
      path: '/',
      maxAge: 2 * 24 * 60 * 60,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    })
    return res
  } catch (e: any) {
    console.error('[STUDENT LOGIN ERROR]', e)
    return NextResponse.json(
      { error: 'Không thể xác thực học sinh vào lúc này. Vui lòng thử lại sau.' },
      { status: 500 }
    )
  }
}
