import crypto from "crypto"
import fs from "fs"
import path from "path"
import { prisma } from "@/lib/db"
import { SKYLINE_LOGO_URL, sendEmail } from "@/lib/mail"
import { ensureDepartmentQualitySchema } from "./schemaEnsure"
import { generateDepartmentQualityReport } from "./service"
import type {
  DepartmentQualityAccessScope,
  DepartmentQualityEmailLogRecord,
  DepartmentQualityFilterInput,
  EmailPreviewItem,
  ScoreBucketStat,
  TtcmRecipientInfo,
} from "./types"

export const SKYLINE_EMAIL_LOGO_CID = "skyline-logo@ssm"

function getPublicBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "").trim()
  if (raw && !/localhost|127\.0\.0\.1/i.test(raw)) {
    return raw.replace(/\/+$/, "")
  }
  return "https://ssm.skylineschool.edu.vn"
}

function formatLevelVi(level?: string | null): string | null {
  if (!level || level === "ALL") return null
  if (level === "TIEU_HOC") return "Tiểu học"
  if (level === "THCS") return "THCS"
  if (level === "THPT") return "THPT"
  return level
}

function getSkylineLogoAttachment(): {
  filename: string
  path: string
  cid: string
  contentDisposition: "inline"
} | null {
  try {
    const logoPath = path.join(process.cwd(), "public", "logo.png")
    if (fs.existsSync(logoPath)) {
      return {
        filename: "skyline-logo.png",
        path: logoPath,
        cid: SKYLINE_EMAIL_LOGO_CID,
        contentDisposition: "inline",
      }
    }
  } catch {
    // Ignore fs errors in edge/test environments
  }
  return null
}

function escapeHtml(raw?: string | null): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function buildReportDeepLink(params: {
  academicYearId: string
  departmentId: string
  campusId?: string
  level?: string
  subjectId?: string
  grade?: string
  evaluationPeriod: string
}): string {
  const qs = new URLSearchParams()
  if (params.academicYearId) qs.set("academicYearId", params.academicYearId)
  if (params.departmentId && params.departmentId !== "ALL") qs.set("departmentId", params.departmentId)
  if (params.campusId && params.campusId !== "ALL") qs.set("campusId", params.campusId)
  if (params.level && params.level !== "ALL") qs.set("level", params.level)
  if (params.subjectId && params.subjectId !== "ALL") qs.set("subjectId", params.subjectId)
  if (params.grade && params.grade !== "ALL") qs.set("grade", params.grade)
  if (params.evaluationPeriod) qs.set("evaluationPeriod", params.evaluationPeriod)
  return `${getPublicBaseUrl()}/admin/phan-tich-tong-hop/chat-luong-to-bo-mon?${qs.toString()}`
}

export function buildEmailSubjectLine(periodLabel: string, departmentName: string): string {
  return `[SSM] Báo cáo chất lượng kiểm tra ${periodLabel} – ${departmentName}`
}

/**
 * Resolves TTCM recipients for a given department and optional campus scope.
 * Checks `TeacherDepartmentAssignment` (position TTCM/TPCM/TO_TRUONG) and `Teacher.position`.
 */
export async function resolveTtcmRecipientsForDepartment(
  departmentId: string,
  campusId?: string | null
): Promise<{
  department: { id: string; code: string; name: string } | null
  recipients: TtcmRecipientInfo[]
  missingRecipients: TtcmRecipientInfo[]
}> {
  const [dept, campusObj, assignments] = await Promise.all([
    prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, code: true, name: true },
    }),
    campusId && campusId !== "ALL"
      ? prisma.campus.findUnique({
          where: { id: campusId },
          select: { id: true, campusCode: true, campusName: true },
        })
      : Promise.resolve(null),
    prisma.teacherDepartmentAssignment.findMany({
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
            campus: { select: { id: true, campusCode: true, campusName: true } },
            user: { select: { email: true, status: true } },
          },
        },
      },
    }),
  ])

  if (!dept) {
    return { department: null, recipients: [], missingRecipients: [] }
  }

  const leaderAssignments = assignments.filter((a) => {
    if (!a.teacher || a.teacher.status !== "ACTIVE") return false
    const aPos = String(a.position || "").toUpperCase()
    const tPos = String(a.teacher.position || "").toUpperCase()
    return (
      aPos.includes("TTCM") ||
      aPos.includes("TO_TRUONG") ||
      tPos.includes("TTCM") ||
      aPos.includes("TPCM") ||
      aPos.includes("TBP") ||
      aPos.includes("QLCM")
    )
  })

  const exactTtcm = leaderAssignments.filter(
    (a) =>
      String(a.position || "").toUpperCase().includes("TTCM") ||
      String(a.position || "").toUpperCase().includes("TO_TRUONG")
  )
  const tpcmPool = leaderAssignments.filter((a) =>
    String(a.position || "").toUpperCase().includes("TPCM")
  )
  const tbpQlcmPool = leaderAssignments.filter((a) => {
    const p = String(a.position || "").toUpperCase()
    return p.includes("TBP") || p.includes("QLCM")
  })

  const pool =
    exactTtcm.length > 0
      ? exactTtcm
      : tpcmPool.length > 0
        ? tpcmPool
        : tbpQlcmPool.length > 0
          ? tbpQlcmPool
          : leaderAssignments

  const campusFiltered =
    campusId && campusId !== "ALL"
      ? pool.filter((a) => a.teacher.campusId === campusId)
      : pool
  const effectivePool = campusFiltered.length > 0 ? campusFiltered : pool

  const campusLabel = campusObj ? campusObj.campusName : "Toàn hệ thống"

  if (effectivePool.length === 0) {
    return {
      department: dept,
      recipients: [],
      missingRecipients: [
        {
          departmentId: dept.id,
          departmentCode: dept.code,
          departmentName: dept.name,
          campusId: campusId && campusId !== "ALL" ? campusId : null,
          campusName: campusLabel,
          teacherId: null,
          teacherName: null,
          email: null,
          position: null,
          missingReason: `Chưa phân công Tổ trưởng chuyên môn (TTCM) cho ${dept.name} (${campusLabel}).`,
        },
      ],
    }
  }

  const recipients: TtcmRecipientInfo[] = []
  const missingRecipients: TtcmRecipientInfo[] = []
  const seenTeacherIds = new Set<string>()

  for (const a of effectivePool) {
    const t = a.teacher
    if (seenTeacherIds.has(t.id)) continue
    seenTeacherIds.add(t.id)

    const resolvedEmail = (t.email || t.user?.email || "").trim()
    const isValidEmail = resolvedEmail.includes("@") && !resolvedEmail.includes(" ")

    if (isValidEmail) {
      recipients.push({
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        campusId: t.campusId,
        campusName: t.campus?.campusName || campusLabel,
        teacherId: t.id,
        teacherName: t.teacherName,
        email: resolvedEmail,
        position: a.position || t.position || "TTCM",
        missingReason: null,
      })
    } else {
      missingRecipients.push({
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        campusId: t.campusId,
        campusName: t.campus?.campusName || campusLabel,
        teacherId: t.id,
        teacherName: t.teacherName,
        email: null,
        position: a.position || t.position || "TTCM",
        missingReason: `TTCM ${t.teacherName} (${dept.name}) chưa có địa chỉ email công vụ hợp lệ trong hồ sơ SSM.`,
      })
    }
  }

  return { department: dept, recipients, missingRecipients }
}

/**
 * Builds email previews for 1 or more departments using ONLY the general filters
 * (detail Teacher/Class filters are explicitly ignored so default send scope is Toàn tổ).
 */
export async function buildTtcmEmailPreviews(params: {
  departmentIds: string[]
  generalFilters: Omit<DepartmentQualityFilterInput, "teacherId" | "classId" | "departmentId">
  scope: DepartmentQualityAccessScope
}): Promise<EmailPreviewItem[]> {
  const { departmentIds, generalFilters, scope } = params
  const uniqueDeptIds = Array.from(new Set(departmentIds.filter((id) => id && id !== "ALL")))
  const previews: EmailPreviewItem[] = []

  for (const deptId of uniqueDeptIds) {
    const [report, recipientData] = await Promise.all([
      generateDepartmentQualityReport(
        {
          ...generalFilters,
          departmentId: deptId,
          teacherId: "ALL",
          classId: "ALL",
        },
        scope
      ),
      resolveTtcmRecipientsForDepartment(deptId, generalFilters.campusId),
    ])

    const deptName = recipientData.department?.name || report.appliedFilters.departmentName
    const periodLabel = report.appliedFilters.evaluationPeriodLabel
    const subjectLine = buildEmailSubjectLine(periodLabel, deptName)
    const reportLink = buildReportDeepLink({
      academicYearId: report.appliedFilters.academicYearId,
      departmentId: deptId,
      campusId: report.appliedFilters.campusId,
      level: report.appliedFilters.level,
      subjectId: report.appliedFilters.subjectId,
      grade: report.appliedFilters.grade,
      evaluationPeriod: report.appliedFilters.evaluationPeriod,
    })

    const levelVi = formatLevelVi(report.appliedFilters.level)
    const scopeParts = [
      `Cơ sở: ${report.appliedFilters.campusName}`,
      levelVi ? `Bậc: ${levelVi}` : null,
      report.appliedFilters.grade !== "ALL" ? `Khối ${report.appliedFilters.grade}` : null,
    ].filter(Boolean)

    previews.push({
      departmentId: deptId,
      departmentName: deptName,
      campusScopeLabel: report.appliedFilters.campusName,
      recipients: recipientData.recipients,
      missingRecipients: recipientData.missingRecipients,
      subjectLine,
      reportLink,
      academicYearName: report.appliedFilters.academicYearName,
      evaluationPeriod: report.appliedFilters.evaluationPeriod,
      evaluationPeriodLabel: periodLabel,
      scopeSummary: scopeParts.join(" · "),
      groups: report.groups.map((g) => {
        const m = g.departmentTotal.metrics
        return {
          groupKey: g.groupKey,
          subjectName: g.subjectName,
          gradeLabel: g.gradeLabel,
          validCount: m.validCount,
          classCount: g.departmentTotal.classCount,
          teacherCount: m.teacherCount,
          medianDisplay: m.medianDisplay,
          modeDisplay: m.mode ? m.mode.display : "—",
          belowFiveCount: m.belowFiveCount,
          belowFiveDisplay: m.belowFiveDisplay,
          sevenOrAboveDisplay: m.sevenOrAboveDisplay,
          scoreTenCount: m.scoreTenCount,
          improvedDisplay: m.improvedDisplay,
          pairedCount: m.pairedCount,
          missingPairCount: m.missingPairCount,
          stdDevBaselineDisplay: m.stdDevBaselineDisplay,
          stdDevCurrentDisplay: m.stdDevCurrentDisplay,
          hasBaselineMilestone: g.hasBaselineMilestone,
          buckets: m.buckets || [],
          teacherRows: (g.teacherRows || []).map((t) => ({
            teacherId: t.teacherId,
            teacherName: t.teacherName,
            isUnassigned: t.isUnassigned,
            campusNames: t.campusNames || [],
            classNames: t.classNames || [],
            classCount: t.classCount,
            validCount: t.metrics.validCount,
            medianDisplay: t.metrics.medianDisplay,
            belowFiveCount: t.metrics.belowFiveCount,
            belowFiveDisplay: t.metrics.belowFiveDisplay,
            sevenOrAboveDisplay: t.metrics.sevenOrAboveDisplay,
            scoreTenCount: t.metrics.scoreTenCount,
            pairedCount: t.metrics.pairedCount,
            missingPairCount: t.metrics.missingPairCount,
            improvedDisplay: t.metrics.improvedDisplay,
            stdDevBaselineDisplay: t.metrics.stdDevBaselineDisplay,
            stdDevCurrentDisplay: t.metrics.stdDevCurrentDisplay,
          })),
        }
      }),
    })
  }

  return previews
}

function getBucketBarColor(bucket: ScoreBucketStat): string {
  if (bucket.isBelowFive) return "#E11D48"
  if (bucket.id === "EXACT_10") return "#059669"
  if (bucket.isSevenOrAbove) return "#00A19A"
  return "#003B3A"
}

/**
 * Renders an Outlook/Gmail-safe HTML table-based vertical bar chart for the 8 score buckets.
 */
function renderDistributionChartHtml(buckets: ScoreBucketStat[]): string {
  if (!buckets || buckets.length === 0) return ""
  const maxPercent = Math.max(...buckets.map((b) => b.percent ?? 0), 10)
  const chartMaxPx = 110

  const barCells = buckets
    .map((b) => {
      const pct = b.percent ?? 0
      const heightPx = pct > 0 ? Math.max(6, Math.round((pct / maxPercent) * chartMaxPx)) : 2
      const barColor = pct > 0 ? getBucketBarColor(b) : "#E2E8F0"
      return `
        <td style="width: 12.5%; vertical-align: bottom; text-align: center; padding: 0 4px;">
          <div style="font-size: 11px; font-weight: 700; color: #0F172A; margin-bottom: 4px; font-variant-numeric: tabular-nums;">
            ${escapeHtml(b.percentDisplay)}
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td align="center" valign="bottom">
                <div style="width: 34px; height: ${heightPx}px; background-color: ${barColor}; border-radius: 5px 5px 0 0; margin: 0 auto; font-size: 1px; line-height: 1px;">&nbsp;</div>
              </td>
            </tr>
          </table>
        </td>
      `
    })
    .join("")

  const labelCells = buckets
    .map(
      (b) => `
        <td style="width: 12.5%; text-align: center; padding: 6px 2px 2px 2px; border-top: 1px solid #CBD5E1; vertical-align: top;">
          <div style="font-size: 11px; font-weight: 600; color: #334155;">${escapeHtml(b.shortLabel)}</div>
          <div style="font-size: 10px; color: #64748B; margin-top: 2px; font-variant-numeric: tabular-nums;">${b.count}/${b.denominator} HS</div>
        </td>
      `
    )
    .join("")

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; margin-bottom: 14px;">
      <tr>
        <td style="padding: 14px 12px 10px 12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr style="height: ${chartMaxPx + 24}px;">
              ${barCells}
            </tr>
            <tr>
              ${labelCells}
            </tr>
          </table>
          <div style="margin-top: 8px; font-size: 11px; color: #64748B; text-align: right;">
            <span style="display:inline-block; width:9px; height:9px; background:#E11D48; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Dưới 5 &nbsp;&nbsp;
            <span style="display:inline-block; width:9px; height:9px; background:#003B3A; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>[5; 7) &nbsp;&nbsp;
            <span style="display:inline-block; width:9px; height:9px; background:#00A19A; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>[7; 10) &nbsp;&nbsp;
            <span style="display:inline-block; width:9px; height:9px; background:#059669; border-radius:2px; vertical-align:middle; margin-right:4px;"></span>Điểm 10
          </div>
        </td>
      </tr>
    </table>
  `
}

/**
 * Renders HTML & text email body for TTCM.
 * Includes Sky-Line logo (CID inline attachment for Outlook), Academic Ledger styling,
 * 8-bucket score distribution chart per Môn – Khối, and detailed Teacher Quality table.
 * Strictly excludes Average Score and Average Score Delta per specification.
 */
export function renderTtcmReportEmail(
  preview: EmailPreviewItem,
  recipientName: string,
  options?: { useCidLogo?: boolean }
): { html: string; text: string } {
  const logoSrc = options?.useCidLogo ? `cid:${SKYLINE_EMAIL_LOGO_CID}` : SKYLINE_LOGO_URL

  const summaryRowsHtml =
    preview.groups.length > 0
      ? preview.groups
          .map(
            (g) => `
          <tr>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; font-weight: 600; color: #0F172A;">
              ${escapeHtml(g.subjectName)} – ${escapeHtml(g.gradeLabel)}
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; font-variant-numeric: tabular-nums;">
              ${g.validCount} HS
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #BE123C; font-weight: 600; font-variant-numeric: tabular-nums;">
              ${escapeHtml(g.belowFiveDisplay)}
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #047857; font-weight: 600; font-variant-numeric: tabular-nums;">
              ${escapeHtml(g.sevenOrAboveDisplay)}
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600; color: #00736E; font-variant-numeric: tabular-nums;">
              ${escapeHtml(g.improvedDisplay)}
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; font-variant-numeric: tabular-nums;">
              ${escapeHtml(g.stdDevBaselineDisplay)}${g.pairedCount > 0 ? ` <span style="color:#64748B;font-size:10px;">(${g.pairedCount} cặp)</span>` : ""}
            </td>
            <td style="padding: 9px 10px; border-bottom: 1px solid #E2E8F0; text-align: right; font-variant-numeric: tabular-nums;">
              ${escapeHtml(g.stdDevCurrentDisplay)}${g.pairedCount > 0 ? ` <span style="color:#64748B;font-size:10px;">(${g.pairedCount} cặp)</span>` : ""}
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="7" style="padding: 16px; text-align: center; color: #64748B;">Chưa có dữ liệu điểm hợp lệ trong phạm vi này.</td></tr>`

  const detailedGroupSectionsHtml = preview.groups
    .map((g) => {
      const chartHtml = renderDistributionChartHtml(g.buckets)
      const teacherRowsHtml = (g.teacherRows || [])
        .map((t) => {
          const subMeta = [
            t.campusNames.join(", "),
            t.classNames.slice(0, 4).join(", ") +
              (t.classNames.length > 4 ? ` (+${t.classNames.length - 4})` : ""),
          ]
            .filter(Boolean)
            .join(" · ")

          return `
            <tr>
              <td style="padding: 8px 8px; border-bottom: 1px solid #E2E8F0; color: ${t.isUnassigned ? "#D97706" : "#0F172A"}; font-weight: 600;">
                ${escapeHtml(t.teacherName)}
                ${subMeta ? `<div style="font-size: 10px; font-weight: 400; color: #64748B; margin-top: 2px;">${escapeHtml(subMeta)}</div>` : ""}
              </td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">${t.classCount}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600; color: #0F172A;">${t.validCount}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">${escapeHtml(t.medianDisplay)}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: ${t.belowFiveCount > 0 ? "#BE123C" : "#475569"}; font-weight: ${t.belowFiveCount > 0 ? "600" : "400"};">
                ${escapeHtml(t.belowFiveDisplay)}
              </td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #047857; font-weight: 600;">${escapeHtml(t.sevenOrAboveDisplay)}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">${t.scoreTenCount}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">
                ${t.pairedCount}${t.missingPairCount > 0 ? `<div style="font-size:10px;color:#94A3B8;">thiếu ${t.missingPairCount}</div>` : ""}
              </td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #00736E; font-weight: 600;">${escapeHtml(t.improvedDisplay)}</td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">
                ${escapeHtml(t.stdDevBaselineDisplay)}${t.pairedCount > 0 ? `<div style="font-size:10px;color:#94A3B8;">N=${t.pairedCount}</div>` : ""}
              </td>
              <td style="padding: 8px 6px; border-bottom: 1px solid #E2E8F0; text-align: right; color: #334155;">
                ${escapeHtml(t.stdDevCurrentDisplay)}${t.pairedCount > 0 ? `<div style="font-size:10px;color:#94A3B8;">N=${t.pairedCount}</div>` : ""}
              </td>
            </tr>
          `
        })
        .join("")

      return `
        <div style="margin-top: 24px; padding-top: 20px; border-top: 2px solid #E2E8F0;">
          <div style="border-left: 4px solid #003B3A; padding-left: 12px; margin-bottom: 12px;">
            <div style="font-size: 15px; font-weight: 700; color: #003B3A;">
              Phổ điểm kiểm tra định kỳ · ${escapeHtml(g.subjectName)} – ${escapeHtml(g.gradeLabel)}
            </div>
            <div style="font-size: 12px; color: #64748B; margin-top: 2px;">
              Kỳ ${escapeHtml(preview.evaluationPeriodLabel)} · Toàn tổ: ${g.validCount} HS (${g.teacherCount} GV · ${g.classCount} lớp)
            </div>
          </div>

          <!-- 4 Highlight Metric Boxes -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 12px;">
            <tr>
              <td style="width: 25%; padding-right: 6px; vertical-align: top;">
                <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px;">
                  <div style="font-size: 11px; color: #64748B;">Điểm phổ biến nhất</div>
                  <div style="font-size: 13px; font-weight: 700; color: #003B3A; margin-top: 2px;">${escapeHtml(g.modeDisplay)}</div>
                </div>
              </td>
              <td style="width: 25%; padding: 0 3px; vertical-align: top;">
                <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px;">
                  <div style="font-size: 11px; color: #64748B;">Trung vị (Toàn tổ)</div>
                  <div style="font-size: 13px; font-weight: 700; color: #003B3A; margin-top: 2px;">${escapeHtml(g.medianDisplay)}</div>
                </div>
              </td>
              <td style="width: 25%; padding: 0 3px; vertical-align: top;">
                <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px;">
                  <div style="font-size: 11px; color: #64748B;">Số HS đạt điểm 10</div>
                  <div style="font-size: 13px; font-weight: 700; color: #059669; margin-top: 2px;">${g.scoreTenCount} / ${g.validCount} HS</div>
                </div>
              </td>
              <td style="width: 25%; padding-left: 6px; vertical-align: top;">
                <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px;">
                  <div style="font-size: 11px; color: #64748B;">Độ bao phủ KSĐN</div>
                  <div style="font-size: 13px; font-weight: 700; color: #0F172A; margin-top: 2px;">${g.pairedCount} đủ cặp · ${g.missingPairCount} thiếu</div>
                </div>
              </td>
            </tr>
          </table>

          ${chartHtml}

          <!-- Detailed Teacher Quality Table -->
          <div style="font-size: 13px; font-weight: 700; color: #003B3A; margin: 14px 0 8px 0;">
            Bảng chất lượng theo giáo viên chi tiết · ${escapeHtml(g.subjectName)} – ${escapeHtml(g.gradeLabel)}
          </div>
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-size: 11px; border: 1px solid #E2E8F0; font-variant-numeric: tabular-nums;">
            <thead>
              <tr style="background: #003B3A; color: #FFFFFF;">
                <th style="padding: 8px 8px; text-align: left; font-weight: 600;">Giáo viên</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">Số lớp</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">HS có điểm</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">Trung vị</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">% dưới 5</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">% từ 7 trở lên</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">HS đạt 10</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">HS đủ cặp</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #5EEAD4;">% HS tiến bộ</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">ĐLC KSĐN</th>
                <th style="padding: 8px 6px; text-align: right; font-weight: 600; color: #CCFBF1;">ĐLC định kỳ</th>
              </tr>
            </thead>
            <tbody>
              <!-- Pinned Toàn tổ row -->
              <tr style="background: #F0FDFA; font-weight: 700;">
                <td style="padding: 8px 8px; border-bottom: 1px solid #CBD5E1; color: #003B3A;">
                  Toàn tổ
                  <div style="font-size: 10px; font-weight: 400; color: #64748B;">Mốc chuẩn bộ lọc chung (${g.teacherCount} GV)</div>
                </td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">${g.classCount}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">${g.validCount}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">${escapeHtml(g.medianDisplay)}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #BE123C;">${escapeHtml(g.belowFiveDisplay)}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #047857;">${escapeHtml(g.sevenOrAboveDisplay)}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">${g.scoreTenCount}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">
                  ${g.pairedCount}${g.missingPairCount > 0 ? `<div style="font-size:10px;font-weight:400;color:#64748B;">thiếu ${g.missingPairCount}</div>` : ""}
                </td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #00736E;">${escapeHtml(g.improvedDisplay)}</td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">
                  ${escapeHtml(g.stdDevBaselineDisplay)}${g.pairedCount > 0 ? `<div style="font-size:10px;font-weight:400;color:#64748B;">N=${g.pairedCount}</div>` : ""}
                </td>
                <td style="padding: 8px 6px; border-bottom: 1px solid #CBD5E1; text-align: right; color: #003B3A;">
                  ${escapeHtml(g.stdDevCurrentDisplay)}${g.pairedCount > 0 ? `<div style="font-size:10px;font-weight:400;color:#64748B;">N=${g.pairedCount}</div>` : ""}
                </td>
              </tr>
              ${teacherRowsHtml}
            </tbody>
          </table>
        </div>
      `
    })
    .join("")

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8" /></head>
<body style="margin:0; padding:0; background:#F1F5F9; font-family: 'Segoe UI', Arial, Helvetica, sans-serif; color:#1E293B;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1F5F9; padding: 20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 920px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 14px; overflow: hidden;">
          <!-- Brand Header with Sky-Line Logo -->
          <tr>
            <td style="background: #003B3A; border-bottom: 4px solid #00A19A; padding: 20px 26px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: middle; width: 120px; padding-right: 16px;">
                    <div style="background: #FFFFFF; border-radius: 10px; padding: 6px 10px; display: inline-block;">
                      <img src="${logoSrc}" alt="Sky-Line" height="32" style="height: 32px; width: auto; display: block; border: 0;" />
                    </div>
                  </td>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 11px; font-weight: 600; color: #5EEAD4; letter-spacing: 0.4px;">
                      HỆ THỐNG GIÁO DỤC SKY-LINE · SSM
                    </div>
                    <h1 style="margin: 4px 0 0 0; font-size: 18px; font-weight: 700; color: #FFFFFF; line-height: 1.3;">
                      Báo cáo chất lượng kiểm tra ${escapeHtml(preview.evaluationPeriodLabel)} – ${escapeHtml(preview.departmentName)}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding: 24px 26px;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #0F172A;">
                Kính gửi Thầy/Cô <strong>${escapeHtml(recipientName)}</strong> – Tổ trưởng chuyên môn <strong>${escapeHtml(preview.departmentName)}</strong>,
              </p>
              <p style="margin: 0 0 16px 0; font-size: 13.5px; color: #334155; line-height: 1.55;">
                Ban Khảo thí &amp; Đảm bảo chất lượng trân trọng gửi báo cáo tổng hợp chất lượng điểm kiểm tra định kỳ kèm phổ điểm và chi tiết theo giáo viên thuộc phạm vi tổ bộ môn phụ trách:
              </p>

              <!-- Metadata Ledger Strip -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #F8FAFC; border-left: 4px solid #003B3A; border-top: 1px solid #E2E8F0; border-right: 1px solid #E2E8F0; border-bottom: 1px solid #E2E8F0; border-radius: 6px; margin-bottom: 20px;">
                <tr>
                  <td style="padding: 12px 16px; font-size: 13px; color: #334155; line-height: 1.6;">
                    <div><strong>Năm học:</strong> ${escapeHtml(preview.academicYearName)}</div>
                    <div><strong>Kỳ kiểm tra:</strong> ${escapeHtml(preview.evaluationPeriodLabel)}</div>
                    <div><strong>Phạm vi báo cáo:</strong> ${escapeHtml(preview.departmentName)} · ${escapeHtml(preview.scopeSummary)}</div>
                  </td>
                </tr>
              </table>

              <!-- Summary Table across Môn - Khối -->
              <div style="font-size: 13px; font-weight: 700; color: #003B3A; margin-bottom: 8px;">
                Tổng hợp toàn tổ theo nhóm Môn – Khối
              </div>
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-size: 12px; border: 1px solid #E2E8F0; font-variant-numeric: tabular-nums;">
                <thead>
                  <tr style="background: #003B3A; color: #FFFFFF;">
                    <th style="padding: 9px 10px; text-align: left; font-weight: 600;">Môn – Khối</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #CCFBF1;">HS có điểm</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #CCFBF1;">% dưới 5</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #CCFBF1;">% từ 7 trở lên</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #5EEAD4;">% HS tiến bộ so với KSĐN</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #CCFBF1;">Độ lệch chuẩn KSĐN</th>
                    <th style="padding: 9px 10px; text-align: right; font-weight: 600; color: #CCFBF1;">Độ lệch chuẩn KT định kỳ</th>
                  </tr>
                </thead>
                <tbody>
                  ${summaryRowsHtml}
                </tbody>
              </table>

              <!-- Detailed Distribution Chart + Teacher Table per Môn - Khối -->
              ${detailedGroupSectionsHtml}

              <!-- CTA Button -->
              <div style="text-align: center; margin: 28px 0 20px 0;">
                <a href="${escapeHtml(preview.reportLink)}" style="display: inline-block; background: #003B3A; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 28px; border-radius: 10px; border-bottom: 2px solid #00A19A;">
                  Mở báo cáo trên SSM
                </a>
              </div>

              <p style="margin: 0 0 18px 0; font-size: 12px; color: #64748B; text-align: center;">
                Bấm nút trên để mở báo cáo trực tuyến trên SSM, đối chiếu tương tác theo Cơ sở → Lớp → Học sinh theo phân quyền được cấp.
              </p>

              <!-- Signature -->
              <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #E2E8F0; font-size: 13px; color: #334155;">
                Trân trọng,<br />
                <strong style="color: #003B3A;">Ban Khảo thí &amp; Đảm bảo chất lượng</strong>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim()

  const textLines = [
    `Kính gửi Thầy/Cô ${recipientName} – TTCM ${preview.departmentName},`,
    `Năm học: ${preview.academicYearName} | Kỳ kiểm tra: ${preview.evaluationPeriodLabel}`,
    `Phạm vi: ${preview.departmentName} · ${preview.scopeSummary}`,
    "",
    ...preview.groups.flatMap((g) => [
      `=== ${g.subjectName} – ${g.gradeLabel} ===`,
      `Toàn tổ: ${g.validCount} HS | Trung vị: ${g.medianDisplay} | Điểm phổ biến nhất: ${g.modeDisplay} | Dưới 5: ${g.belowFiveDisplay} | >=7: ${g.sevenOrAboveDisplay} | Tiến bộ: ${g.improvedDisplay} | ĐLC KSĐN: ${g.stdDevBaselineDisplay} (${g.pairedCount} cặp) | ĐLC KT định kỳ: ${g.stdDevCurrentDisplay} (${g.pairedCount} cặp)`,
      ...(g.buckets || []).map((b) => `  Phổ điểm ${b.label}: ${b.percentDisplay} (${b.count}/${b.denominator} HS)`),
      ...(g.teacherRows || []).map(
        (t) =>
          `  - GV ${t.teacherName} (${t.classCount} lớp, ${t.validCount} HS): Trung vị ${t.medianDisplay} | Dưới 5: ${t.belowFiveDisplay} | >=7: ${t.sevenOrAboveDisplay} | Tiến bộ: ${t.improvedDisplay} | ĐLC KSĐN: ${t.stdDevBaselineDisplay} | ĐLC định kỳ: ${t.stdDevCurrentDisplay}`
      ),
      "",
    ]),
    `Mở báo cáo trên SSM: ${preview.reportLink}`,
    "",
    "Trân trọng,",
    "Ban Khảo thí & Đảm bảo chất lượng",
  ]

  return { html, text: textLines.join("\n") }
}

function parseAndValidateEmailList(rawEmails?: string[] | null): string[] {
  if (!Array.isArray(rawEmails)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of rawEmails) {
    const parts = String(item || "").split(/[,;\s\r\n]+/)
    for (const p of parts) {
      const cleaned = p.trim()
      if (!cleaned) continue
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
        const lower = cleaned.toLowerCase()
        if (!seen.has(lower)) {
          seen.add(lower)
          out.push(cleaned)
        }
      }
    }
  }
  return out
}

/**
 * Dispatches TTCM report emails with server-side idempotency guard and full audit logging.
 */
export async function dispatchTtcmReportEmails(params: {
  departmentIds: string[]
  generalFilters: Omit<DepartmentQualityFilterInput, "teacherId" | "classId" | "departmentId">
  scope: DepartmentQualityAccessScope
  clientRequestId?: string
  extraEmailsByDepartment?: Record<string, string[]>
  globalExtraEmails?: string[]
}): Promise<{
  results: Array<{
    logId: string
    departmentId: string
    departmentName: string
    recipientName: string | null
    recipientEmail: string | null
    status: "SENT" | "FAILED" | "SKIPPED" | "MISSING_RECIPIENT"
    deduplicated?: boolean
    errorMessage?: string | null
  }>
}> {
  await ensureDepartmentQualitySchema()
  const {
    departmentIds,
    generalFilters,
    scope,
    clientRequestId,
    extraEmailsByDepartment = {},
    globalExtraEmails = [],
  } = params

  const previews = await buildTtcmEmailPreviews({
    departmentIds,
    generalFilters,
    scope,
  })

  const results: Array<{
    logId: string
    departmentId: string
    departmentName: string
    recipientName: string | null
    recipientEmail: string | null
    status: "SENT" | "FAILED" | "SKIPPED" | "MISSING_RECIPIENT"
    deduplicated?: boolean
    errorMessage?: string | null
  }> = []

  const windowBucket = Math.floor(Date.now() / 120_000)
  const logoAttachment = getSkylineLogoAttachment()
  const validGlobalExtras = parseAndValidateEmailList(globalExtraEmails)

  for (const preview of previews) {
    const deptExtras = parseAndValidateEmailList([
      ...(extraEmailsByDepartment[preview.departmentId] || []),
      ...validGlobalExtras,
    ])

    // Merge automatic TTCM recipients + manually added extra emails (deduplicated by email lowercase)
    const combinedRecipients: Array<{
      teacherId: string | null
      teacherName: string
      email: string
    }> = []
    const seenEmails = new Set<string>()

    for (const rec of preview.recipients) {
      if (!rec.email) continue
      const lower = rec.email.toLowerCase()
      if (!seenEmails.has(lower)) {
        seenEmails.add(lower)
        combinedRecipients.push({
          teacherId: rec.teacherId,
          teacherName: rec.teacherName || "Tổ trưởng chuyên môn",
          email: rec.email,
        })
      }
    }

    for (const extraEmail of deptExtras) {
      const lower = extraEmail.toLowerCase()
      if (!seenEmails.has(lower)) {
        seenEmails.add(lower)
        combinedRecipients.push({
          teacherId: null,
          teacherName: `Người nhận bổ sung (${preview.departmentName})`,
          email: extraEmail,
        })
      }
    }

    // Only log MISSING_RECIPIENT if there are NO valid recipients (neither auto TTCM nor manually added email)
    if (combinedRecipients.length === 0) {
      for (const missing of preview.missingRecipients) {
        const logId = `dqm_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`
        const idempKey = crypto
          .createHash("sha256")
          .update(
            `missing|${clientRequestId || windowBucket}|${preview.departmentId}|${preview.evaluationPeriod}|${missing.teacherId || "NONE"}`
          )
          .digest("hex")
          .slice(0, 32)

        await insertEmailLogIfNotExists({
          id: logId,
          idempotencyKey: idempKey,
          academicYearId: generalFilters.academicYearId || "",
          academicYearName: preview.academicYearName,
          evaluationPeriod: preview.evaluationPeriod,
          departmentId: preview.departmentId,
          departmentName: preview.departmentName,
          campusId: generalFilters.campusId || "ALL",
          campusName: preview.campusScopeLabel,
          level: generalFilters.level || "ALL",
          subjectId: generalFilters.subjectId || "ALL",
          grade: generalFilters.grade || "ALL",
          scopeSummary: preview.scopeSummary,
          senderUserId: scope.userId,
          senderName: scope.userName,
          senderEmail: scope.userEmail,
          recipientTeacherId: missing.teacherId,
          recipientName: missing.teacherName,
          recipientEmail: null,
          subjectLine: preview.subjectLine,
          bodySummaryJson: JSON.stringify(preview),
          reportLink: preview.reportLink,
          status: "MISSING_RECIPIENT",
          provider: null,
          messageId: null,
          errorMessage: missing.missingReason,
          retryOfId: null,
        })

        results.push({
          logId,
          departmentId: preview.departmentId,
          departmentName: preview.departmentName,
          recipientName: missing.teacherName,
          recipientEmail: null,
          status: "MISSING_RECIPIENT",
          errorMessage: missing.missingReason,
        })
      }
    }

    for (const rec of combinedRecipients) {
      if (!rec.email) continue

      const idempKey = crypto
        .createHash("sha256")
        .update(
          `send|${clientRequestId || windowBucket}|${scope.userId}|${preview.departmentId}|${preview.evaluationPeriod}|${generalFilters.campusId || "ALL"}|${rec.email.toLowerCase()}`
        )
        .digest("hex")
        .slice(0, 32)

      const existing = (await prisma.$queryRawUnsafe(
        `SELECT "id", "status", "errorMessage" FROM "DepartmentQualityEmailLog" WHERE "idempotencyKey" = ? LIMIT 1`,
        idempKey
      )) as Array<{ id: string; status: string; errorMessage: string | null }>

      if (existing && existing.length > 0) {
        results.push({
          logId: existing[0].id,
          departmentId: preview.departmentId,
          departmentName: preview.departmentName,
          recipientName: rec.teacherName,
          recipientEmail: rec.email,
          status: existing[0].status as "SENT" | "FAILED" | "SKIPPED" | "MISSING_RECIPIENT",
          deduplicated: true,
          errorMessage: existing[0].errorMessage,
        })
        continue
      }

      const { html, text } = renderTtcmReportEmail(
        preview,
        rec.teacherName || "Tổ trưởng chuyên môn",
        { useCidLogo: Boolean(logoAttachment) }
      )
      const sendRes = await sendEmail({
        to: rec.email,
        subject: preview.subjectLine,
        html,
        text,
        attachments: logoAttachment ? [logoAttachment] : undefined,
        skipDedup: false,
      })

      const status: "SENT" | "FAILED" | "SKIPPED" = sendRes.success
        ? "SENT"
        : sendRes.skipped
          ? "SKIPPED"
          : "FAILED"

      const logId = `dqm_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`
      await insertEmailLogIfNotExists({
        id: logId,
        idempotencyKey: idempKey,
        academicYearId: generalFilters.academicYearId || "",
        academicYearName: preview.academicYearName,
        evaluationPeriod: preview.evaluationPeriod,
        departmentId: preview.departmentId,
        departmentName: preview.departmentName,
        campusId: generalFilters.campusId || "ALL",
        campusName: preview.campusScopeLabel,
        level: generalFilters.level || "ALL",
        subjectId: generalFilters.subjectId || "ALL",
        grade: generalFilters.grade || "ALL",
        scopeSummary: preview.scopeSummary,
        senderUserId: scope.userId,
        senderName: scope.userName,
        senderEmail: scope.userEmail,
        recipientTeacherId: rec.teacherId,
        recipientName: rec.teacherName,
        recipientEmail: rec.email,
        subjectLine: preview.subjectLine,
        bodySummaryJson: JSON.stringify(preview),
        reportLink: preview.reportLink,
        status,
        provider: sendRes.provider || null,
        messageId: sendRes.messageId || null,
        errorMessage: sendRes.success ? null : sendRes.error || sendRes.reason || "Gửi email thất bại",
        retryOfId: null,
      })

      results.push({
        logId,
        departmentId: preview.departmentId,
        departmentName: preview.departmentName,
        recipientName: rec.teacherName,
        recipientEmail: rec.email,
        status,
        errorMessage: sendRes.success ? null : sendRes.error || sendRes.reason || "Gửi email thất bại",
      })
    }
  }

  return { results }
}

/**
 * Retries a previously failed email log entry.
 */
export async function retryFailedTtcmEmail(params: {
  logId: string
  scope: DepartmentQualityAccessScope
  clientRequestId?: string
}): Promise<{
  success: boolean
  newLogId?: string
  status?: "SENT" | "FAILED" | "SKIPPED"
  errorMessage?: string | null
  deduplicated?: boolean
}> {
  await ensureDepartmentQualitySchema()
  const { logId, scope, clientRequestId } = params

  const rows = (await prisma.$queryRawUnsafe(
    `SELECT * FROM "DepartmentQualityEmailLog" WHERE "id" = ? LIMIT 1`,
    logId
  )) as DepartmentQualityEmailLogRecord[]

  if (!rows || rows.length === 0) {
    return { success: false, errorMessage: "Không tìm thấy bản ghi lịch sử gửi email." }
  }

  const orig = rows[0]
  if (orig.status !== "FAILED") {
    return { success: false, errorMessage: "Chỉ cho phép gửi lại các lượt gửi có trạng thái lỗi." }
  }
  if (!orig.recipientEmail) {
    return { success: false, errorMessage: "Bản ghi không có địa chỉ email người nhận hợp lệ." }
  }

  const windowBucket = Math.floor(Date.now() / 60_000)
  const idempKey = crypto
    .createHash("sha256")
    .update(`retry|${clientRequestId || windowBucket}|${orig.id}|${scope.userId}`)
    .digest("hex")
    .slice(0, 32)

  const existing = (await prisma.$queryRawUnsafe(
    `SELECT "id", "status", "errorMessage" FROM "DepartmentQualityEmailLog" WHERE "idempotencyKey" = ? LIMIT 1`,
    idempKey
  )) as Array<{ id: string; status: string; errorMessage: string | null }>

  if (existing && existing.length > 0) {
    return {
      success: existing[0].status === "SENT",
      newLogId: existing[0].id,
      status: existing[0].status as "SENT" | "FAILED" | "SKIPPED",
      deduplicated: true,
      errorMessage: existing[0].errorMessage,
    }
  }

  let preview: EmailPreviewItem | null = null
  try {
    preview = orig.bodySummaryJson ? JSON.parse(orig.bodySummaryJson) : null
  } catch {
    preview = null
  }

  if (!preview) {
    const built = await buildTtcmEmailPreviews({
      departmentIds: [orig.departmentId],
      generalFilters: {
        academicYearId: orig.academicYearId,
        campusId: orig.campusId,
        level: orig.level,
        subjectId: orig.subjectId,
        grade: orig.grade,
        evaluationPeriod: orig.evaluationPeriod,
      },
      scope,
    })
    preview = built[0] || null
  }

  if (!preview) {
    return { success: false, errorMessage: "Không thể dựng lại nội dung báo cáo để gửi lại." }
  }

  const logoAttachment = getSkylineLogoAttachment()
  const { html, text } = renderTtcmReportEmail(
    preview,
    orig.recipientName || "Tổ trưởng chuyên môn",
    { useCidLogo: Boolean(logoAttachment) }
  )

  const sendRes = await sendEmail({
    to: orig.recipientEmail,
    subject: orig.subjectLine,
    html,
    text,
    attachments: logoAttachment ? [logoAttachment] : undefined,
    skipDedup: true,
  })

  const status: "SENT" | "FAILED" | "SKIPPED" = sendRes.success
    ? "SENT"
    : sendRes.skipped
      ? "SKIPPED"
      : "FAILED"

  const newLogId = `dqm_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`
  await insertEmailLogIfNotExists({
    id: newLogId,
    idempotencyKey: idempKey,
    academicYearId: orig.academicYearId,
    academicYearName: orig.academicYearName,
    evaluationPeriod: orig.evaluationPeriod,
    departmentId: orig.departmentId,
    departmentName: orig.departmentName,
    campusId: orig.campusId,
    campusName: orig.campusName,
    level: orig.level,
    subjectId: orig.subjectId,
    grade: orig.grade,
    scopeSummary: orig.scopeSummary,
    senderUserId: scope.userId,
    senderName: scope.userName,
    senderEmail: scope.userEmail,
    recipientTeacherId: orig.recipientTeacherId,
    recipientName: orig.recipientName,
    recipientEmail: orig.recipientEmail,
    subjectLine: orig.subjectLine,
    bodySummaryJson: orig.bodySummaryJson,
    reportLink: orig.reportLink,
    status,
    provider: sendRes.provider || null,
    messageId: sendRes.messageId || null,
    errorMessage: sendRes.success ? null : sendRes.error || sendRes.reason || "Gửi lại email thất bại",
    retryOfId: orig.id,
  })

  return {
    success: sendRes.success,
    newLogId,
    status,
    errorMessage: sendRes.success ? null : sendRes.error || sendRes.reason || "Gửi lại email thất bại",
  }
}

export async function listTtcmEmailHistory(params: {
  academicYearId?: string
  departmentId?: string
  evaluationPeriod?: string
  scope: DepartmentQualityAccessScope
  limit?: number
}): Promise<DepartmentQualityEmailLogRecord[]> {
  await ensureDepartmentQualitySchema()
  const { academicYearId, departmentId, evaluationPeriod, scope, limit = 50 } = params

  const whereClauses: string[] = []
  const args: unknown[] = []

  if (academicYearId) {
    whereClauses.push(`"academicYearId" = ?`)
    args.push(academicYearId)
  }
  if (departmentId && departmentId !== "ALL") {
    whereClauses.push(`"departmentId" = ?`)
    args.push(departmentId)
  }
  if (evaluationPeriod && evaluationPeriod !== "ALL") {
    whereClauses.push(`"evaluationPeriod" = ?`)
    args.push(evaluationPeriod)
  }
  if (scope.isDepartmentRestricted && scope.allowedDepartmentIds.length > 0) {
    const placeholders = scope.allowedDepartmentIds.map(() => "?").join(",")
    whereClauses.push(`"departmentId" IN (${placeholders})`)
    args.push(...scope.allowedDepartmentIds)
  }
  if (scope.isCampusRestricted && scope.allowedCampusIds.length > 0) {
    const placeholders = scope.allowedCampusIds.map(() => "?").join(",")
    whereClauses.push(`("campusId" = 'ALL' OR "campusId" IN (${placeholders}))`)
    args.push(...scope.allowedCampusIds)
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : ""
  args.push(Math.min(Math.max(limit, 1), 200))

  const rows = (await prisma.$queryRawUnsafe(
    `SELECT * FROM "DepartmentQualityEmailLog" ${whereSql} ORDER BY "sentAt" DESC LIMIT ?`,
    ...args
  )) as DepartmentQualityEmailLogRecord[]

  return rows || []
}

async function insertEmailLogIfNotExists(data: {
  id: string
  idempotencyKey: string
  academicYearId: string
  academicYearName: string | null
  evaluationPeriod: string
  departmentId: string
  departmentName: string
  campusId: string
  campusName: string | null
  level: string
  subjectId: string
  grade: string
  scopeSummary: string | null
  senderUserId: string
  senderName: string | null
  senderEmail: string | null
  recipientTeacherId: string | null
  recipientName: string | null
  recipientEmail: string | null
  subjectLine: string
  bodySummaryJson: string | null
  reportLink: string | null
  status: string
  provider: string | null
  messageId: string | null
  errorMessage: string | null
  retryOfId: string | null
}): Promise<void> {
  await prisma.$executeRawUnsafe(
    `INSERT OR IGNORE INTO "DepartmentQualityEmailLog" (
      "id", "idempotencyKey", "academicYearId", "academicYearName", "evaluationPeriod",
      "departmentId", "departmentName", "campusId", "campusName", "level", "subjectId", "grade",
      "scopeSummary", "senderUserId", "senderName", "senderEmail",
      "recipientTeacherId", "recipientName", "recipientEmail",
      "subjectLine", "bodySummaryJson", "reportLink", "status",
      "provider", "messageId", "errorMessage", "retryOfId"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.id,
    data.idempotencyKey,
    data.academicYearId,
    data.academicYearName,
    data.evaluationPeriod,
    data.departmentId,
    data.departmentName,
    data.campusId,
    data.campusName,
    data.level,
    data.subjectId,
    data.grade,
    data.scopeSummary,
    data.senderUserId,
    data.senderName,
    data.senderEmail,
    data.recipientTeacherId,
    data.recipientName,
    data.recipientEmail,
    data.subjectLine,
    data.bodySummaryJson,
    data.reportLink,
    data.status,
    data.provider,
    data.messageId,
    data.errorMessage,
    data.retryOfId
  )
}
