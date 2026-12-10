"use server"

import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { getAdminSession } from "@/lib/session"
import { logActivity } from "@/lib/audit"
import { revalidatePath } from "next/cache"
import { normalizeGenderValue, parseExcelDateToIso } from "@/lib/genderNormalizer"

export interface BulkDemographicsRowInput {
  rowNumber: number
  studentCode?: string | null
  vnEduCode?: string | null
  studentName?: string | null
  gender?: string | null
  dateOfBirth?: string | null
}

export interface BulkDemographicsPreviewItem {
  rowNumber: number
  inputCode: string
  matchedBy: "STUDENT_CODE" | "VNEDU_CODE" | "NOT_FOUND"
  studentId?: string
  studentCode?: string
  vnEduCode?: string | null
  studentName: string
  className?: string
  campusName?: string
  oldGender: string | null
  newGender: string | null
  genderChanged: boolean
  oldDob: string | null
  newDob: string | null
  dobChanged: boolean
  willUpdate: boolean
  reason?: string
}

export interface BulkDemographicsResult {
  success: boolean
  error?: string
  dryRun: boolean
  summary: {
    totalRows: number
    matchedCount: number
    willUpdateCount: number
    updatedCount: number
    unchangedCount: number
    notFoundCount: number
    genderChangesCount: number
    dobChangesCount: number
  }
  items: BulkDemographicsPreviewItem[]
}

function normalizeCodeKey(code?: string | null): string {
  return String(code || "").trim().toUpperCase()
}

function stripLeadingZeros(code: string): string {
  return code.replace(/^0+/, "")
}

function formatDateYmd(dt?: Date | string | null): string | null {
  if (!dt) return null
  const d = dt instanceof Date ? dt : new Date(dt)
  if (isNaN(d.getTime())) return null
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    return d.toISOString().split("T")[0]
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d)
}

/**
 * Xem trước (`dryRun: true`) hoặc cập nhật hàng loạt Giới tính / Ngày sinh cho học sinh
 * theo Mã HS hoặc Mã VNEdu (trong phạm vi 1 lớp nếu có `classId`, hoặc toàn trường theo `academicYearId`).
 */
export async function bulkUpdateStudentDemographicsAction(params: {
  academicYearId?: string
  classId?: string
  rows: BulkDemographicsRowInput[]
  updateGender: boolean
  updateDob: boolean
  dryRun?: boolean
}): Promise<BulkDemographicsResult> {
  const emptySummary = {
    totalRows: params.rows?.length || 0,
    matchedCount: 0,
    willUpdateCount: 0,
    updatedCount: 0,
    unchangedCount: 0,
    notFoundCount: 0,
    genderChangesCount: 0,
    dobChangesCount: 0,
  }

  try {
    const adminSession = await getAdminSession()
    const nextAuthSession = await auth()
    const actorId = adminSession.userId || nextAuthSession?.user?.id
    const actorEmail = nextAuthSession?.user?.email || "ADMIN"
    if (!actorId) {
      return {
        success: false,
        error: "Unauthorized: Vui lòng đăng nhập lại.",
        dryRun: Boolean(params.dryRun),
        summary: emptySummary,
        items: [],
      }
    }

    if (!params.rows || params.rows.length === 0) {
      return {
        success: false,
        error: "Không có dữ liệu dòng hợp lệ từ file Excel.",
        dryRun: Boolean(params.dryRun),
        summary: emptySummary,
        items: [],
      }
    }

    if (!params.updateGender && !params.updateDob) {
      return {
        success: false,
        error: "Vui lòng chọn ít nhất một trường cần cập nhật (Giới tính hoặc Ngày sinh).",
        dryRun: Boolean(params.dryRun),
        summary: emptySummary,
        items: [],
      }
    }

    let resolvedYearId = params.academicYearId?.trim() || ""
    if (params.classId) {
      const cls = await prisma.class.findUnique({
        where: { id: params.classId },
        select: { id: true, academicYearId: true },
      })
      if (!cls) {
        return {
          success: false,
          error: "Không tìm thấy lớp học chỉ định.",
          dryRun: Boolean(params.dryRun),
          summary: emptySummary,
          items: [],
        }
      }
      resolvedYearId = cls.academicYearId
    }

    if (!resolvedYearId) {
      return {
        success: false,
        error: "Thiếu thông tin Năm học để đối chiếu danh sách học sinh.",
        dryRun: Boolean(params.dryRun),
        summary: emptySummary,
        items: [],
      }
    }

    // 1. Lấy danh sách học sinh trong phạm vi (lớp hoặc toàn trường năm học)
    const students = await prisma.student.findMany({
      where: {
        academicYearId: resolvedYearId,
        ...(params.classId ? { classId: params.classId } : {}),
      },
      include: {
        class: { select: { className: true } },
        campus: { select: { campusName: true } },
      },
    })

    // 2. Lấy bảng ánh xạ Mã VNEdu (ưu tiên năm học hiện tại, kế thừa năm khác)
    const codeMappings = await prisma.studentCodeMapping.findMany({
      orderBy: { updatedAt: "desc" },
    })

    const byStudentCode = new Map<string, (typeof students)[number]>()
    const byStudentCodeStripped = new Map<string, (typeof students)[number]>()
    const byVnEduCode = new Map<string, (typeof students)[number]>()
    const byVnEduCodeStripped = new Map<string, (typeof students)[number]>()

    for (const s of students) {
      const sCode = normalizeCodeKey(s.studentCode)
      if (sCode) {
        byStudentCode.set(sCode, s)
        const stripped = stripLeadingZeros(sCode)
        if (stripped && !byStudentCodeStripped.has(stripped)) {
          byStudentCodeStripped.set(stripped, s)
        }
      }
      const directVnEdu = normalizeCodeKey(s.vnEduCode)
      if (directVnEdu) {
        byVnEduCode.set(directVnEdu, s)
        const strippedV = stripLeadingZeros(directVnEdu)
        if (strippedV && !byVnEduCodeStripped.has(strippedV)) {
          byVnEduCodeStripped.set(strippedV, s)
        }
      }
    }

    // Ưu tiên mapping của năm học hiện tại trước
    const sortedMappings = [...codeMappings].sort((a, b) => {
      if (a.academicYearId === resolvedYearId && b.academicYearId !== resolvedYearId) return -1
      if (b.academicYearId === resolvedYearId && a.academicYearId !== resolvedYearId) return 1
      return 0
    })

    for (const m of sortedMappings) {
      const dbCode = normalizeCodeKey(m.databaseCode)
      const vnCode = normalizeCodeKey(m.markFileCode)
      if (!dbCode || !vnCode) continue
      const matchedStu =
        byStudentCode.get(dbCode) || byStudentCodeStripped.get(stripLeadingZeros(dbCode))
      if (matchedStu) {
        if (!byVnEduCode.has(vnCode)) {
          byVnEduCode.set(vnCode, matchedStu)
        }
        const strippedVn = stripLeadingZeros(vnCode)
        if (strippedVn && !byVnEduCodeStripped.has(strippedVn)) {
          byVnEduCodeStripped.set(strippedVn, matchedStu)
        }
      }
    }

    const items: BulkDemographicsPreviewItem[] = []
    const updatesToApply: Array<{
      studentId: string
      studentCode: string
      studentName: string
      gender?: string
      dateOfBirth?: Date
    }> = []
    const seenStudentIds = new Set<string>()

    let matchedCount = 0
    let willUpdateCount = 0
    let unchangedCount = 0
    let notFoundCount = 0
    let genderChangesCount = 0
    let dobChangesCount = 0

    for (const row of params.rows) {
      const rawSCode = normalizeCodeKey(row.studentCode)
      const rawVnCode = normalizeCodeKey(row.vnEduCode)
      const inputCode = rawSCode || rawVnCode || "—"

      let matchedStudent: (typeof students)[number] | undefined
      let matchedBy: "STUDENT_CODE" | "VNEDU_CODE" | "NOT_FOUND" = "NOT_FOUND"

      // Thử khớp Mã HS trực tiếp
      if (rawSCode) {
        matchedStudent =
          byStudentCode.get(rawSCode) || byStudentCodeStripped.get(stripLeadingZeros(rawSCode))
        if (matchedStudent) matchedBy = "STUDENT_CODE"
      }

      // Nếu chưa khớp, thử khớp cột Mã HS với Mã VNEdu (phòng trường hợp file VNEdu đặt mã VNEdu trong cột Mã HS)
      if (!matchedStudent && rawSCode) {
        matchedStudent =
          byVnEduCode.get(rawSCode) || byVnEduCodeStripped.get(stripLeadingZeros(rawSCode))
        if (matchedStudent) matchedBy = "VNEDU_CODE"
      }

      // Thử khớp cột Mã VNEdu riêng
      if (!matchedStudent && rawVnCode) {
        matchedStudent =
          byVnEduCode.get(rawVnCode) ||
          byVnEduCodeStripped.get(stripLeadingZeros(rawVnCode)) ||
          byStudentCode.get(rawVnCode) ||
          byStudentCodeStripped.get(stripLeadingZeros(rawVnCode))
        if (matchedStudent) matchedBy = "VNEDU_CODE"
      }

      if (!matchedStudent) {
        notFoundCount++
        items.push({
          rowNumber: row.rowNumber,
          inputCode,
          matchedBy: "NOT_FOUND",
          studentName: String(row.studentName || "—").trim() || "—",
          oldGender: null,
          newGender: normalizeGenderValue(row.gender),
          genderChanged: false,
          oldDob: null,
          newDob: formatDateYmd(parseExcelDateToIso(row.dateOfBirth)),
          dobChanged: false,
          willUpdate: false,
          reason: params.classId
            ? "Không tìm thấy Mã HS / Mã VNEdu trong lớp này"
            : "Không tìm thấy Mã HS / Mã VNEdu trong năm học này",
        })
        continue
      }

      if (seenStudentIds.has(matchedStudent.id)) {
        items.push({
          rowNumber: row.rowNumber,
          inputCode,
          matchedBy,
          studentId: matchedStudent.id,
          studentCode: matchedStudent.studentCode,
          vnEduCode: matchedStudent.vnEduCode,
          studentName: matchedStudent.studentName,
          className: matchedStudent.class?.className,
          campusName: matchedStudent.campus?.campusName,
          oldGender: matchedStudent.gender || null,
          newGender: matchedStudent.gender || null,
          genderChanged: false,
          oldDob: formatDateYmd(matchedStudent.dateOfBirth),
          newDob: formatDateYmd(matchedStudent.dateOfBirth),
          dobChanged: false,
          willUpdate: false,
          reason: "Trùng học sinh trong file Excel (đã xử lý ở dòng trước)",
        })
        continue
      }
      seenStudentIds.add(matchedStudent.id)
      matchedCount++

      const parsedGender = params.updateGender ? normalizeGenderValue(row.gender) : null
      const parsedDobIso = params.updateDob ? parseExcelDateToIso(row.dateOfBirth) : null
      const parsedDobYmd = parsedDobIso ? parsedDobIso.split("T")[0] : null

      const oldGender = matchedStudent.gender || null
      const oldDobYmd = formatDateYmd(matchedStudent.dateOfBirth)

      const genderChanged = Boolean(params.updateGender && parsedGender && parsedGender !== oldGender)
      const dobChanged = Boolean(params.updateDob && parsedDobYmd && parsedDobYmd !== oldDobYmd)
      const willUpdate = genderChanged || dobChanged

      if (willUpdate) {
        willUpdateCount++
        if (genderChanged) genderChangesCount++
        if (dobChanged) dobChangesCount++

        updatesToApply.push({
          studentId: matchedStudent.id,
          studentCode: matchedStudent.studentCode,
          studentName: matchedStudent.studentName,
          ...(genderChanged && parsedGender ? { gender: parsedGender } : {}),
          ...(dobChanged && parsedDobIso ? { dateOfBirth: new Date(parsedDobIso) } : {}),
        })
      } else {
        unchangedCount++
      }

      items.push({
        rowNumber: row.rowNumber,
        inputCode,
        matchedBy,
        studentId: matchedStudent.id,
        studentCode: matchedStudent.studentCode,
        vnEduCode: matchedStudent.vnEduCode,
        studentName: matchedStudent.studentName,
        className: matchedStudent.class?.className,
        campusName: matchedStudent.campus?.campusName,
        oldGender,
        newGender: genderChanged ? parsedGender : oldGender,
        genderChanged,
        oldDob: oldDobYmd,
        newDob: dobChanged ? parsedDobYmd : oldDobYmd,
        dobChanged,
        willUpdate,
        reason: willUpdate
          ? undefined
          : !parsedGender && !parsedDobYmd
            ? "File Excel không có giá trị Giới tính/Ngày sinh hợp lệ ở dòng này"
            : "Dữ liệu đã khớp, không cần thay đổi",
      })
    }

    let updatedCount = 0
    if (!params.dryRun && updatesToApply.length > 0) {
      // Cập nhật theo lô trong transaction để đảm bảo toàn vẹn dữ liệu
      const BATCH_SIZE = 100
      for (let i = 0; i < updatesToApply.length; i += BATCH_SIZE) {
        const batch = updatesToApply.slice(i, i + BATCH_SIZE)
        await prisma.$transaction(
          batch.map((u) =>
            prisma.student.update({
              where: { id: u.studentId },
              data: {
                ...(u.gender !== undefined ? { gender: u.gender } : {}),
                ...(u.dateOfBirth !== undefined ? { dateOfBirth: u.dateOfBirth } : {}),
              },
            })
          )
        )
        updatedCount += batch.length
      }

      await logActivity(
        actorId,
        actorEmail,
        "BULK_UPDATE_STUDENT_DEMOGRAPHICS",
        "Student",
        params.classId || resolvedYearId,
        null,
        {
          scope: params.classId ? "CLASS" : "SCHOOL",
          academicYearId: resolvedYearId,
          classId: params.classId || null,
          updatedCount,
          genderChangesCount,
          dobChangesCount,
          notFoundCount,
        }
      )

      revalidatePath("/admin/classes")
      if (params.classId) {
        revalidatePath(`/admin/classes/${params.classId}`)
      }
    }

    return {
      success: true,
      dryRun: Boolean(params.dryRun),
      summary: {
        totalRows: params.rows.length,
        matchedCount,
        willUpdateCount,
        updatedCount,
        unchangedCount,
        notFoundCount,
        genderChangesCount,
        dobChangesCount,
      },
      items,
    }
  } catch (e: any) {
    console.error("bulkUpdateStudentDemographicsAction error:", e)
    return {
      success: false,
      error: e?.message || "Lỗi hệ thống khi cập nhật thông tin học sinh.",
      dryRun: Boolean(params.dryRun),
      summary: emptySummary,
      items: [],
    }
  }
}
