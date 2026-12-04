import crypto from "crypto"
import { prisma } from "@/lib/db"
import { sendEmail, SKYLINE_LOGO_URL } from "@/lib/mail"
import { ensureTeacherAchievementSchema } from "./schemaEnsure"
import { syncAssignedStudentAchievements } from "./service"
import {
  GROUP_META,
  STATUS_META,
  type TeacherAchievementAccessScope,
  type TeacherAchievementGroup,
  type TeacherAchievementStatus,
} from "./types"
import { formatIsoDateVi } from "./utils"

function getPublicBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "").trim()
  if (raw && !/localhost|127\.0\.0\.1/i.test(raw)) {
    return raw.replace(/\/+$/, "")
  }
  return "https://ssm.skylineschool.edu.vn"
}

function escapeHtml(raw?: string | null): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export interface TtcmDepartmentPreviewItem {
  departmentId: string
  departmentCode: string
  departmentName: string
  recipients: Array<{
    teacherId: string
    teacherName: string
    email: string
    position: string
    campusName: string
  }>
  missingEmailLeaders: Array<{
    teacherId: string
    teacherName: string
    position: string
  }>
  totalTeachersInDept: number
  teachersWithAchievements: number
  teachersWithoutAchievements: Array<{
    teacherId: string
    teacherCode: string
    teacherName: string
    campusCode: string
  }>
  totalRecords: number
  confirmedCount: number
  pendingCount: number
  draftCount: number
  soNganhCount: number
  skyLineCount: number
  boiDuongCount: number
  sampleRecords: Array<{
    teacherName: string
    teacherCode: string
    groupLabel: string
    title: string
    recognizingUnit: string
    recordedDate: string
    statusLabel: string
  }>
  subject: string
  previewHtml: string
  deepLink: string
}

export interface TtcmEmailLogItem {
  id: string
  academicYearId: string
  academicYearName: string
  departmentId: string
  departmentName: string
  recipients: string[]
  ccEmails: string | null
  subject: string
  deadlineDate: string | null
  customNote: string | null
  totalTeachersInDept: number
  teachersWithAchievements: number
  totalRecords: number
  confirmedCount: number
  pendingCount: number
  draftCount: number
  status: string
  errorMessage: string | null
  sentByName: string
  sentAt: string
}

export function canSendTtcmNotification(scope: TeacherAchievementAccessScope): boolean {
  return scope.roleTier === "SYSTEM_QA_EXEC" || scope.roleTier === "CAMPUS_MANAGER"
}

function isStrictHeadTeacherPosition(pos?: string | null): boolean {
  const raw = String(pos || "").trim()
  if (!raw) return false
  const upper = raw.toUpperCase()
  const lower = raw.toLowerCase()
  // Exclude deputy heads (TPCM / Tổ phó)
  if (upper.includes("TPCM") || upper.includes("TO_PHO") || lower.includes("tổ phó")) {
    return false
  }
  return (
    upper === "TTCM" ||
    upper === "TO_TRUONG" ||
    upper.includes("TTCM") ||
    lower.includes("tổ trưởng")
  )
}

async function resolveStrictTtcmOnlyForDepartment(
  departmentId: string,
  campusId?: string | null
): Promise<{
  recipients: Array<{
    teacherId: string
    teacherName: string
    email: string
    position: string
    campusName: string
  }>
  missingEmailLeaders: Array<{
    teacherId: string
    teacherName: string
    position: string
  }>
}> {
  const [assignments, directTeachers] = await Promise.all([
    prisma.teacherDepartmentAssignment
      .findMany({
        where: { departmentId },
        include: {
          teacher: {
            select: {
              id: true,
              teacherName: true,
              email: true,
              campusId: true,
              position: true,
              status: true,
              campus: { select: { campusCode: true, campusName: true } },
              user: { select: { email: true, status: true } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.teacher
      .findMany({
        where: { departmentId, status: "ACTIVE" },
        select: {
          id: true,
          teacherName: true,
          email: true,
          campusId: true,
          position: true,
          status: true,
          campus: { select: { campusCode: true, campusName: true } },
          user: { select: { email: true, status: true } },
        },
      })
      .catch(() => []),
  ])

  const seenTeacherIds = new Set<string>()
  const recipients: Array<{
    teacherId: string
    teacherName: string
    email: string
    position: string
    campusName: string
  }> = []
  const missingEmailLeaders: Array<{
    teacherId: string
    teacherName: string
    position: string
  }> = []

  const consider = (
    t: {
      id: string
      teacherName: string
      email: string | null
      campusId: string
      position: string
      status: string
      campus?: { campusCode: string; campusName: string } | null
      user?: { email: string | null; status: string } | null
    },
    assignPosition?: string | null
  ) => {
    if (!t || t.status !== "ACTIVE") return
    if (seenTeacherIds.has(t.id)) return
    if (campusId && campusId !== "ALL" && t.campusId !== campusId) return
    const isHead =
      isStrictHeadTeacherPosition(assignPosition) || isStrictHeadTeacherPosition(t.position)
    if (!isHead) return

    seenTeacherIds.add(t.id)
    const email = (t.email || t.user?.email || "").trim()
    const posLabel = assignPosition || t.position || "TTCM"
    if (email && email.includes("@")) {
      recipients.push({
        teacherId: t.id,
        teacherName: t.teacherName,
        email,
        position: posLabel,
        campusName: t.campus?.campusCode || t.campus?.campusName || "",
      })
    } else {
      missingEmailLeaders.push({
        teacherId: t.id,
        teacherName: t.teacherName,
        position: posLabel,
      })
    }
  }

  for (const a of assignments) {
    if (a.teacher) consider(a.teacher, a.position)
  }
  for (const t of directTeachers) {
    consider(t, t.position)
  }

  return { recipients, missingEmailLeaders }
}

function renderTtcmEmailHtml(params: {
  academicYearName: string
  departmentName: string
  recipientNames: string
  totalTeachersInDept: number
  teachersWithAchievements: number
  teachersWithoutAchievements: Array<{
    teacherCode: string
    teacherName: string
    campusCode: string
  }>
  totalRecords: number
  confirmedCount: number
  pendingCount: number
  draftCount: number
  soNganhCount: number
  skyLineCount: number
  boiDuongCount: number
  records: Array<{
    teacherName: string
    teacherCode: string
    groupLabel: string
    title: string
    recognizingUnit: string
    recordedDate: string
    statusLabel: string
  }>
  deadlineDate?: string | null
  customNote?: string | null
  deepLink: string
  senderName: string
  senderRole: string
}): string {
  const missingCount = params.teachersWithoutAchievements.length
  const deadlineVi = params.deadlineDate ? formatIsoDateVi(params.deadlineDate) : null

  const recordsRowsHtml =
    params.records.length === 0
      ? `<tr><td colspan="5" style="padding:14px;text-align:center;color:#64748B;font-size:12px;">Chưa có bản ghi thành tích nào của giáo viên trong tổ ở năm học ${escapeHtml(
          params.academicYearName
        )}.</td></tr>`
      : params.records
          .slice(0, 30)
          .map(
            (r) => `
          <tr>
            <td style="padding:9px 10px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#0F172A;">
              <strong>${escapeHtml(r.teacherName)}</strong><br/>
              <span style="font-size:11px;color:#64748B;">${escapeHtml(r.teacherCode)}</span>
            </td>
            <td style="padding:9px 10px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#00736E;font-weight:600;">
              ${escapeHtml(r.groupLabel)}
            </td>
            <td style="padding:9px 10px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#0F172A;">
              ${escapeHtml(r.title)}
              ${
                r.recognizingUnit
                  ? `<div style="font-size:11px;color:#64748B;margin-top:2px;">${escapeHtml(r.recognizingUnit)}</div>`
                  : ""
              }
            </td>
            <td style="padding:9px 10px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#475569;white-space:nowrap;">
              ${escapeHtml(r.recordedDate)}
            </td>
            <td style="padding:9px 10px;border-bottom:1px solid #E2E8F0;font-size:11px;font-weight:600;white-space:nowrap;color:#003B3A;">
              ${escapeHtml(r.statusLabel)}
            </td>
          </tr>`
          )
          .join("")

  const missingListHtml =
    missingCount > 0
      ? `
      <div style="margin-top:18px;padding:14px 16px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;">
        <div style="font-size:13px;font-weight:700;color:#92400E;margin-bottom:6px;">
          Giáo viên trong tổ chưa có bản ghi thành tích (${missingCount} GV):
        </div>
        <div style="font-size:12px;color:#78350F;line-height:1.6;">
          ${params.teachersWithoutAchievements
            .slice(0, 40)
            .map(
              (t) =>
                `<span style="display:inline-block;margin:2px 6px 2px 0;padding:2px 8px;background:#FFFFFF;border:1px solid #FCD34D;border-radius:6px;">${escapeHtml(
                  t.teacherName
                )} (${escapeHtml(t.teacherCode)}${t.campusCode ? ` · ${escapeHtml(t.campusCode)}` : ""})</span>`
            )
            .join("")}
          ${missingCount > 40 ? `<div style="margin-top:4px;font-style:italic;">...và ${missingCount - 40} giáo viên khác.</div>` : ""}
        </div>
      </div>`
      : ""

  const customNoteHtml = params.customNote?.trim()
    ? `
      <div style="margin-top:16px;padding:12px 14px;background:#F0FDFA;border-left:4px solid #00A19A;border-radius:6px;font-size:13px;color:#003B3A;">
        <strong>Lưu ý từ ${escapeHtml(params.senderName)}:</strong><br/>
        <span style="white-space:pre-line;">${escapeHtml(params.customNote.trim())}</span>
      </div>`
    : ""

  return `
  <div style="font-family:'Segoe UI',Arial,sans-serif;background:#F8FAFC;padding:24px 12px;color:#1E293B;">
    <div style="max-width:740px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
      <!-- Header -->
      <div style="background:#003B3A;padding:20px 24px;color:#FFFFFF;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          <img src="${SKYLINE_LOGO_URL}" alt="Sky-Line" height="22" style="height:22px;width:auto;display:inline-block;vertical-align:middle;" />
          <span style="font-size:12px;color:#CCFBF1;font-weight:600;letter-spacing:0.3px;">HỆ THỐNG GIÁO DỤC SKY-LINE · SSM</span>
        </div>
        <h1 style="margin:0;font-size:18px;font-weight:700;color:#FFFFFF;">
          Thông tin Thành tích Giáo viên & Yêu cầu rà soát, bổ sung
        </h1>
        <p style="margin:6px 0 0;font-size:12.5px;color:#99F6E4;">
          Tổ chuyên môn: <strong>${escapeHtml(params.departmentName)}</strong> · Năm học ${escapeHtml(params.academicYearName)}
        </p>
      </div>

      <!-- Body -->
      <div style="padding:22px 24px;">
        <p style="margin:0 0 12px;font-size:13.5px;line-height:1.6;">
          Kính gửi Quý Thầy/Cô Tổ trưởng chuyên môn <strong>${escapeHtml(params.departmentName)}</strong>${
            params.recipientNames ? ` (${escapeHtml(params.recipientNames)})` : ""
          },
        </p>
        <p style="margin:0 0 16px;font-size:13.5px;line-height:1.6;">
          Hệ thống SSM xin gửi tổng hợp tình hình ghi nhận <strong>Kết quả, thành tích giáo viên</strong> của <strong>${escapeHtml(
            params.departmentName
          )}</strong> trong năm học <strong>${escapeHtml(
            params.academicYearName
          )}</strong> và kính đề nghị Thầy/Cô rà soát, nhắc giáo viên hoặc nhập bổ sung các thành tích còn thiếu (Thành tích Sở/ngành, Thành tích hệ thống Sky-Line, Kết quả bồi dưỡng học sinh) nếu có${
            deadlineVi ? ` trước ngày <strong>${escapeHtml(deadlineVi)}</strong>` : ""
          }.
        </p>

        <!-- Summary KPI Strip -->
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px 0;margin:0 -8px 18px;">
          <tr>
            <td style="width:25%;background:#F8FAFC;border:1px solid #E2E8F0;border-top:3px solid #003B3A;border-radius:10px;padding:10px 12px;">
              <div style="font-size:11px;color:#64748B;">GV đã có thành tích</div>
              <div style="font-size:18px;font-weight:700;color:#003B3A;margin-top:2px;">${params.teachersWithAchievements} / ${params.totalTeachersInDept}</div>
            </td>
            <td style="width:25%;background:#F0FDFA;border:1px solid #CCFBF1;border-top:3px solid #00A19A;border-radius:10px;padding:10px 12px;">
              <div style="font-size:11px;color:#00736E;">Tổng bản ghi</div>
              <div style="font-size:18px;font-weight:700;color:#003B3A;margin-top:2px;">${params.totalRecords}</div>
              <div style="font-size:10.5px;color:#00736E;">Sở: ${params.soNganhCount} · SKL: ${params.skyLineCount} · BD: ${params.boiDuongCount}</div>
            </td>
            <td style="width:25%;background:#ECFDF5;border:1px solid #A7F3D0;border-top:3px solid #059669;border-radius:10px;padding:10px 12px;">
              <div style="font-size:11px;color:#065F46;">Đã xác nhận</div>
              <div style="font-size:18px;font-weight:700;color:#059669;margin-top:2px;">${params.confirmedCount}</div>
            </td>
            <td style="width:25%;background:#FFFBEB;border:1px solid #FDE68A;border-top:3px solid #D97706;border-radius:10px;padding:10px 12px;">
              <div style="font-size:11px;color:#92400E;">Chờ xác nhận / Nháp</div>
              <div style="font-size:18px;font-weight:700;color:#B45309;margin-top:2px;">${params.pendingCount} / ${params.draftCount}</div>
            </td>
          </tr>
        </table>

        ${customNoteHtml}

        <!-- Recorded Achievements Table -->
        <div style="margin-top:18px;">
          <div style="font-size:13px;font-weight:700;color:#003B3A;margin-bottom:8px;">
            Danh sách thành tích đã ghi nhận trong tổ (${params.records.length} bản ghi):
          </div>
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
            <thead>
              <tr style="background:#003B3A;color:#FFFFFF;">
                <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:600;">Giáo viên</th>
                <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:600;color:#CCFBF1;">Nhóm</th>
                <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:600;">Thành tích</th>
                <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:600;color:#CCFBF1;">Ngày</th>
                <th style="padding:9px 10px;text-align:left;font-size:11px;font-weight:600;color:#5EEAD4;">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${recordsRowsHtml}
            </tbody>
          </table>
          ${
            params.records.length > 30
              ? `<p style="font-size:11px;color:#64748B;margin:6px 0 0;">Hiển thị 30/${params.records.length} bản ghi gần nhất. Vui lòng mở SSM để xem đầy đủ.</p>`
              : ""
          }
        </div>

        ${missingListHtml}

        <!-- CTA Button -->
        <div style="margin-top:22px;text-align:center;">
          <a href="${escapeHtml(params.deepLink)}" style="display:inline-block;background:#003B3A;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:11px 24px;border-radius:10px;">
            Mở SSM để rà soát & nhập bổ sung thành tích GV
          </a>
        </div>

        <p style="margin:20px 0 0;font-size:11.5px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:12px;">
          Email được gửi từ Hệ thống Quản trị Chất lượng Sky-Line (SSM) bởi <strong>${escapeHtml(
            params.senderName
          )}</strong> (${escapeHtml(params.senderRole)}).
        </p>
      </div>
    </div>
  </div>`
}

export async function buildTtcmAchievementEmailPreview(
  scope: TeacherAchievementAccessScope,
  params: {
    academicYearId: string
    campusId?: string | null
    departmentId?: string | null
    deadlineDate?: string | null
    customNote?: string | null
  }
): Promise<{
  academicYear: { id: string; name: string } | null
  departments: TtcmDepartmentPreviewItem[]
  logs: TtcmEmailLogItem[]
}> {
  await ensureTeacherAchievementSchema()
  await syncAssignedStudentAchievements(params.academicYearId).catch(() => 0)

  const ay = await prisma.academicYear.findUnique({
    where: { id: params.academicYearId },
    select: { id: true, name: true },
  })
  if (!ay) {
    return { academicYear: null, departments: [], logs: [] }
  }

  const deptWhere: any = { status: "ACTIVE" }
  if (params.departmentId && params.departmentId !== "ALL") {
    deptWhere.id = params.departmentId
  }

  const [departments, teachers, campuses] = await Promise.all([
    prisma.department.findMany({
      where: deptWhere,
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.teacher.findMany({
      where: {
        status: "ACTIVE",
        ...(scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0
          ? { campusId: { in: scope.allowedCampusIds } }
          : params.campusId && params.campusId !== "ALL"
            ? { campusId: params.campusId }
            : {}),
      },
      select: {
        id: true,
        teacherCode: true,
        teacherName: true,
        campusId: true,
        departmentId: true,
        departmentAssignments: { select: { departmentId: true } },
      },
    }),
    prisma.campus.findMany({ select: { id: true, campusCode: true } }),
  ])

  const campusCodeMap = new Map(campuses.map((c) => [c.id, c.campusCode]))

  const pAny = prisma as any
  const achConds = [`"academicYearId" = ?`]
  const achArgs: any[] = [ay.id]
  if (scope.roleTier === "CAMPUS_MANAGER" && scope.allowedCampusIds.length > 0) {
    const ph = scope.allowedCampusIds.map(() => "?").join(",")
    achConds.push(`"campusId" IN (${ph})`)
    achArgs.push(...scope.allowedCampusIds)
  } else if (params.campusId && params.campusId !== "ALL") {
    achConds.push(`"campusId" = ?`)
    achArgs.push(params.campusId)
  }

  const allAchRows: any[] = await pAny
    .$queryRawUnsafe(
      `SELECT * FROM "teacher_achievements" WHERE ${achConds.join(" AND ")} ORDER BY "recordedDate" DESC, "createdAt" DESC`,
      ...achArgs
    )
    .catch(() => [])

  const items: TtcmDepartmentPreviewItem[] = []

  for (const dept of departments) {
    const deptTeachers = teachers.filter(
      (t) =>
        t.departmentId === dept.id ||
        (t.departmentAssignments || []).some((da) => da.departmentId === dept.id)
    )
    if (deptTeachers.length === 0) continue

    const deptTeacherIdSet = new Set(deptTeachers.map((t) => t.id))
    const deptRecords = allAchRows.filter(
      (r) => r.departmentId === dept.id || deptTeacherIdSet.has(String(r.teacherId))
    )

    const teachersWithAchSet = new Set(deptRecords.map((r) => String(r.teacherId)))
    const teachersWithoutAchievements = deptTeachers
      .filter((t) => !teachersWithAchSet.has(t.id))
      .map((t) => ({
        teacherId: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusCode: campusCodeMap.get(t.campusId) || "",
      }))

    let confirmedCount = 0
    let pendingCount = 0
    let draftCount = 0
    let soNganhCount = 0
    let skyLineCount = 0
    let boiDuongCount = 0

    for (const r of deptRecords) {
      if (r.status === "CONFIRMED") confirmedCount++
      else if (r.status === "PENDING") pendingCount++
      else draftCount++

      if (r.groupType === "SO_NGANH") soNganhCount++
      else if (r.groupType === "SKY_LINE") skyLineCount++
      else if (r.groupType === "BOI_DUONG") boiDuongCount++
    }

    const recipientRes = await resolveStrictTtcmOnlyForDepartment(
      dept.id,
      params.campusId && params.campusId !== "ALL" ? params.campusId : null
    )

    // Only include departments that actually have at least 1 active Tổ trưởng (TTCM)
    if (recipientRes.recipients.length === 0 && recipientRes.missingEmailLeaders.length === 0) {
      continue
    }

    const recipients = recipientRes.recipients
    const missingEmailLeaders = recipientRes.missingEmailLeaders

    const sampleRecords = deptRecords.map((r) => ({
      teacherName: String(r.teacherNameSnapshot || ""),
      teacherCode: String(r.teacherCodeSnapshot || ""),
      groupLabel: GROUP_META[String(r.groupType) as TeacherAchievementGroup]?.shortLabel || String(r.groupType),
      title: String(r.title || ""),
      recognizingUnit: String(r.recognizingUnit || ""),
      recordedDate: formatIsoDateVi(r.recordedDate ? String(r.recordedDate) : null),
      statusLabel: STATUS_META[String(r.status) as TeacherAchievementStatus]?.label || String(r.status),
    }))

    const qs = new URLSearchParams({
      yearId: ay.id,
      departmentId: dept.id,
    })
    const deepLink = `${getPublicBaseUrl()}/admin/thanh-tich-giao-vien?${qs.toString()}`
    const subject = `[Sky-line SMS] Thông tin thành tích GV & Yêu cầu nhập bổ sung (${dept.name} · ${ay.name})`

    const previewHtml = renderTtcmEmailHtml({
      academicYearName: ay.name,
      departmentName: dept.name,
      recipientNames: recipients.map((r) => r.teacherName).join(", "),
      totalTeachersInDept: deptTeachers.length,
      teachersWithAchievements: teachersWithAchSet.size,
      teachersWithoutAchievements,
      totalRecords: deptRecords.length,
      confirmedCount,
      pendingCount,
      draftCount,
      soNganhCount,
      skyLineCount,
      boiDuongCount,
      records: sampleRecords,
      deadlineDate: params.deadlineDate,
      customNote: params.customNote,
      deepLink,
      senderName: scope.userName,
      senderRole: scope.roleDisplayLabel,
    })

    items.push({
      departmentId: dept.id,
      departmentCode: dept.code,
      departmentName: dept.name,
      recipients,
      missingEmailLeaders,
      totalTeachersInDept: deptTeachers.length,
      teachersWithAchievements: teachersWithAchSet.size,
      teachersWithoutAchievements,
      totalRecords: deptRecords.length,
      confirmedCount,
      pendingCount,
      draftCount,
      soNganhCount,
      skyLineCount,
      boiDuongCount,
      sampleRecords,
      subject,
      previewHtml,
      deepLink,
    })
  }

  const logs = await listTtcmAchievementEmailLogs(ay.id)
  return { academicYear: ay, departments: items, logs }
}

export async function listTtcmAchievementEmailLogs(
  academicYearId?: string
): Promise<TtcmEmailLogItem[]> {
  await ensureTeacherAchievementSchema()
  const pAny = prisma as any
  const sql = academicYearId
    ? `SELECT * FROM "teacher_achievement_email_logs" WHERE "academicYearId" = ? ORDER BY "sentAt" DESC LIMIT 50`
    : `SELECT * FROM "teacher_achievement_email_logs" ORDER BY "sentAt" DESC LIMIT 50`
  const rows: any[] = await pAny
    .$queryRawUnsafe(sql, ...(academicYearId ? [academicYearId] : []))
    .catch(() => [])

  return (rows || []).map((r) => {
    let recipients: string[] = []
    try {
      const parsed = JSON.parse(String(r.recipientsJson || "[]"))
      if (Array.isArray(parsed)) recipients = parsed.map(String)
    } catch {
      recipients = []
    }
    return {
      id: String(r.id),
      academicYearId: String(r.academicYearId),
      academicYearName: String(r.academicYearName),
      departmentId: String(r.departmentId),
      departmentName: String(r.departmentName),
      recipients,
      ccEmails: r.ccEmails ? String(r.ccEmails) : null,
      subject: String(r.subject),
      deadlineDate: r.deadlineDate ? String(r.deadlineDate) : null,
      customNote: r.customNote ? String(r.customNote) : null,
      totalTeachersInDept: Number(r.totalTeachersInDept || 0),
      teachersWithAchievements: Number(r.teachersWithAchievements || 0),
      totalRecords: Number(r.totalRecords || 0),
      confirmedCount: Number(r.confirmedCount || 0),
      pendingCount: Number(r.pendingCount || 0),
      draftCount: Number(r.draftCount || 0),
      status: String(r.status || "SENT"),
      errorMessage: r.errorMessage ? String(r.errorMessage) : null,
      sentByName: String(r.sentByName || ""),
      sentAt: String(r.sentAt || ""),
    }
  })
}

export async function sendTtcmAchievementEmails(
  scope: TeacherAchievementAccessScope,
  params: {
    academicYearId: string
    campusId?: string | null
    departmentIds: string[]
    deadlineDate?: string | null
    customNote?: string | null
    ccEmails?: string | null
    extraEmailsByDept?: Record<string, string>
    selectedEmailsByDept?: Record<string, string[]>
  }
): Promise<{
  sentCount: number
  failedCount: number
  skippedCount: number
  details: Array<{
    departmentId: string
    departmentName: string
    recipients: string[]
    status: "SENT" | "FAILED" | "SKIPPED"
    error?: string
  }>
}> {
  const previewData = await buildTtcmAchievementEmailPreview(scope, {
    academicYearId: params.academicYearId,
    campusId: params.campusId,
    deadlineDate: params.deadlineDate,
    customNote: params.customNote,
  })

  const targetSet = new Set(params.departmentIds || [])
  const targets = previewData.departments.filter((d) => targetSet.has(d.departmentId))
  const ccList = String(params.ccEmails || "")
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter((e) => e.includes("@"))

  const pAny = prisma as any
  let sentCount = 0
  let failedCount = 0
  let skippedCount = 0
  const details: Array<{
    departmentId: string
    departmentName: string
    recipients: string[]
    status: "SENT" | "FAILED" | "SKIPPED"
    error?: string
  }> = []

  for (const dept of targets) {
    const extraRaw = params.extraEmailsByDept?.[dept.departmentId] || ""
    const extraEmails = extraRaw
      .split(/[,;\s]+/)
      .map((e) => e.trim())
      .filter((e) => e.includes("@"))

    const explicitPicked = params.selectedEmailsByDept?.[dept.departmentId]
    const baseEmails =
      Array.isArray(explicitPicked) && explicitPicked.length > 0
        ? explicitPicked.filter((e) => e && e.includes("@"))
        : dept.recipients.map((r) => r.email).filter(Boolean)

    const toEmails = Array.from(new Set([...baseEmails, ...extraEmails]))

    if (toEmails.length === 0) {
      skippedCount++
      details.push({
        departmentId: dept.departmentId,
        departmentName: dept.departmentName,
        recipients: [],
        status: "SKIPPED",
        error: "Không tìm thấy địa chỉ email TTCM/TPCM của tổ này.",
      })
      continue
    }

    const sendRes = await sendEmail({
      to: toEmails,
      cc: ccList.length > 0 ? ccList : undefined,
      subject: dept.subject,
      html: dept.previewHtml,
      skipDedup: true,
    })

    const logId = `teml_${crypto.randomBytes(8).toString("hex")}`
    const nowIso = new Date().toISOString()
    const status = sendRes.success ? "SENT" : "FAILED"

    await pAny
      .$executeRawUnsafe(
        `INSERT INTO "teacher_achievement_email_logs" (
          "id", "academicYearId", "academicYearName", "departmentId", "departmentName", "campusId",
          "recipientsJson", "ccEmails", "subject", "deadlineDate", "customNote",
          "totalTeachersInDept", "teachersWithAchievements", "totalRecords",
          "confirmedCount", "pendingCount", "draftCount",
          "status", "errorMessage", "sentById", "sentByName", "sentAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        logId,
        params.academicYearId,
        previewData.academicYear?.name || "",
        dept.departmentId,
        dept.departmentName,
        params.campusId || null,
        JSON.stringify(toEmails),
        ccList.length > 0 ? ccList.join(", ") : null,
        dept.subject,
        params.deadlineDate || null,
        params.customNote || null,
        dept.totalTeachersInDept,
        dept.teachersWithAchievements,
        dept.totalRecords,
        dept.confirmedCount,
        dept.pendingCount,
        dept.draftCount,
        status,
        sendRes.success ? null : sendRes.error || "Gửi email thất bại",
        scope.userId,
        scope.userName,
        nowIso
      )
      .catch(() => {})

    if (sendRes.success) {
      sentCount++
      details.push({
        departmentId: dept.departmentId,
        departmentName: dept.departmentName,
        recipients: toEmails,
        status: "SENT",
      })
    } else {
      failedCount++
      details.push({
        departmentId: dept.departmentId,
        departmentName: dept.departmentName,
        recipients: toEmails,
        status: "FAILED",
        error: sendRes.error || "Lỗi SMTP khi gửi email.",
      })
    }
  }

  return { sentCount, failedCount, skippedCount, details }
}
