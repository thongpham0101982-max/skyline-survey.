import type {
  PositionMatrixCell,
  PositionProgressMatrixSummary,
} from "./positionProgressMatrix"
import type { QaSourceModuleStatus } from "./sourceSyncService"

export interface SsmSignalHighlight {
  moduleCode: string
  moduleName: string
  recordCount: number
  statusLabel: string
  summaryText: string
  routeUrl: string
}

export interface DirectorWorkGroupBrief {
  groupName: string
  positionCodes: string[]
  assignedStaffNames: string[]
  counts: {
    total: number
    completed: number
    inProgress: number
    started: number
    notStarted: number
    overdue: number
    totalReportsCount: number
    completionRate: number
  }
  ssmSignals: SsmSignalHighlight[]
  proactiveGuidance: string
  notStartedSampleCodes: string[]
  overdueSampleCodes: string[]
}

export interface MatrixNotStartedWarningItem {
  positionCode: string
  positionName: string
  taskGroupName: string
  assignedStaff: Array<{
    userId: string
    fullName: string
  }>
  totalTemplates: number
  notStartedCount: number
  notStartedRate: number
  severity: "HIGH" | "MEDIUM" | "LOW"
  priorityItems: Array<{
    itemCode: string
    title: string
    frequency: string
    deliverables: string
  }>
  suggestedAction: string
}

export interface DirectorMatrixBriefing {
  scopeType: "WEEKLY" | "MONTHLY"
  weekNumber: number | null
  month: number
  year: number
  periodLabel: string
  overallCounts: PositionProgressMatrixSummary["overallCounts"]
  ssmModulesOverview: SsmSignalHighlight[]
  groupBriefs: DirectorWorkGroupBrief[]
  notStartedWarnings: MatrixNotStartedWarningItem[]
  totalNotStartedCells: number
  totalHighSeverityWarnings: number
  executiveProactiveActions: string[]
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function matchSignalsForGroup(
  groupName: string,
  positionCodes: string[],
  allSignals: SsmSignalHighlight[]
): SsmSignalHighlight[] {
  const norm = groupName.toLowerCase()
  const keywords = new Set<string>()

  if (
    norm.includes("khảo thí") ||
    positionCodes.some((c) => ["VT293", "VT250", "VT303", "VT251"].includes(c))
  ) {
    keywords.add("EXAM")
    keywords.add("INPUT")
    keywords.add("KHAO")
  }
  if (
    norm.includes("đbcl") ||
    norm.includes("giáo viên") ||
    positionCodes.some((c) => ["VT281", "VT295"].includes(c))
  ) {
    keywords.add("OBSERV")
    keywords.add("COMPETENCY")
    keywords.add("CAPA")
    keywords.add("IMPROVE")
  }
  if (
    norm.includes("học sinh") ||
    positionCodes.some((c) => ["VT282", "VT295"].includes(c))
  ) {
    keywords.add("SURVEY")
    keywords.add("COMPETENCY")
  }

  const matched = allSignals.filter((sig) => {
    const token = `${sig.moduleCode} ${sig.moduleName}`.toUpperCase()
    return Array.from(keywords).some((kw) => token.includes(kw))
  })
  return matched.length > 0 ? matched : allSignals.slice(0, 3)
}

function toSsmSignal(mod: QaSourceModuleStatus): SsmSignalHighlight {
  return {
    moduleCode: mod.moduleCode || mod.code,
    moduleName: mod.moduleName || mod.name,
    recordCount: mod.totalRecords ?? mod.recordCount ?? 0,
    statusLabel: mod.statusLabel || "Đang hoạt động",
    summaryText:
      (mod.totalRecords ?? mod.recordCount ?? 0) > 0
        ? `${mod.moduleName || mod.name}: ${mod.totalRecords ?? mod.recordCount} bản ghi/đợt đang vận hành trên SSM`
        : `${mod.moduleName || mod.name}: chưa phát sinh đợt mới`,
    routeUrl: mod.routeUrl || mod.moduleUrl || "/admin/tasks",
  }
}

function isRecurringUrgentCell(cell: PositionMatrixCell): boolean {
  const f = (cell.frequency || "").toLowerCase()
  return f.includes("tuần") || f.includes("tháng") || f.includes("định kỳ")
}

/**
 * Tổng hợp Báo cáo điều hành cho Giám đốc Ban (Tuần / Tháng) dựa trên:
 * 1. Báo cáo tuần của nhân sự
 * 2. Ma trận chức năng 07 vị trí (5 màu trạng thái)
 * 3. Dữ liệu thực tế từ các phân hệ liên quan trên SSM
 * Kèm chế độ Warning nhắc nhở các đầu việc theo Ma trận chức năng chưa bắt đầu.
 */
export function buildDirectorMatrixBriefing(params: {
  matrix: PositionProgressMatrixSummary
  ssmModules: QaSourceModuleStatus[]
}): DirectorMatrixBriefing {
  const { matrix, ssmModules } = params
  const periodLabel =
    matrix.scopeType === "WEEKLY" && matrix.weekNumber
      ? `Tuần ${matrix.weekNumber} • Tháng ${matrix.month}/${matrix.year}`
      : `Tổng hợp Tháng ${matrix.month}/${matrix.year}`

  const ssmModulesOverview = (ssmModules || []).map(toSsmSignal)
  const ssmByCode = new Map(ssmModulesOverview.map((s) => [s.moduleCode, s]))

  // 1. Group positions by taskGroupName for executive group-level reporting
  const groupBucketMap = new Map<
    string,
    {
      groupName: string
      positionCodes: string[]
      staffSet: Set<string>
      cells: PositionMatrixCell[]
    }
  >()

  for (const pos of matrix.positions) {
    const gName = pos.taskGroupName || pos.positionName
    if (!groupBucketMap.has(gName)) {
      groupBucketMap.set(gName, {
        groupName: gName,
        positionCodes: [],
        staffSet: new Set<string>(),
        cells: [],
      })
    }
    const bucket = groupBucketMap.get(gName)!
    bucket.positionCodes.push(pos.positionCode)
    pos.assignedStaff.forEach((s) => bucket.staffSet.add(s.fullName))
    bucket.cells.push(...pos.cells)
  }

  const groupBriefs: DirectorWorkGroupBrief[] = Array.from(groupBucketMap.values()).map(
    (bucket) => {
      const total = bucket.cells.length
      const completed = bucket.cells.filter((c) => c.status === "COMPLETED").length
      const inProgress = bucket.cells.filter((c) => c.status === "IN_PROGRESS").length
      const started = bucket.cells.filter((c) => c.status === "STARTED").length
      const notStartedCells = bucket.cells.filter((c) => c.status === "NOT_STARTED")
      const overdueCells = bucket.cells.filter((c) => c.status === "OVERDUE")
      const totalReportsCount = bucket.cells.reduce(
        (acc, c) => acc + c.linkedReports.length,
        0
      )
      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0

      const ssmSignals = matchSignalsForGroup(
        bucket.groupName,
        bucket.positionCodes,
        ssmModulesOverview
      )

      const activeSsmText = ssmSignals
        .filter((s) => s.recordCount > 0)
        .map((s) => `${s.moduleName} (${s.recordCount})`)
        .join(", ")

      const guidanceParts: string[] = []
      if (overdueCells.length > 0) {
        const codes = overdueCells
          .slice(0, 3)
          .map((c) => c.itemCode)
          .join(", ")
        guidanceParts.push(
          `Ưu tiên tháo gỡ ngay ${overdueCells.length} đầu việc trễ tiến độ (${codes}) và yêu cầu giải trình hạn hoàn thành bù.`
        )
      }
      if (notStartedCells.length > 0) {
        const urgentNotStarted = notStartedCells.filter(isRecurringUrgentCell)
        const sample = (urgentNotStarted.length > 0 ? urgentNotStarted : notStartedCells)
          .slice(0, 3)
          .map((c) => c.itemCode)
          .join(", ")
        guidanceParts.push(
          `Còn ${notStartedCells.length}/${total} đầu việc Ma trận chưa bắt đầu (nổi bật: ${sample}) — cần Trưởng nhóm kích hoạt và gắn vào báo cáo tuần.`
        )
      }
      if (activeSsmText) {
        guidanceParts.push(
          `Đối chiếu dữ liệu SSM đang phát sinh tại ${activeSsmText} để đồng bộ đầu việc thực thi và chốt minh chứng đầu ra.`
        )
      }
      if (guidanceParts.length === 0) {
        guidanceParts.push(
          `Nhóm đang duy trì tiến độ tốt (${completionRate}% hoàn thành, ${totalReportsCount} báo cáo gắn MTCV). Tiếp tục rà soát nghiệm thu đầu ra.`
        )
      }

      return {
        groupName: bucket.groupName,
        positionCodes: bucket.positionCodes,
        assignedStaffNames: Array.from(bucket.staffSet),
        counts: {
          total,
          completed,
          inProgress,
          started,
          notStarted: notStartedCells.length,
          overdue: overdueCells.length,
          totalReportsCount,
          completionRate,
        },
        ssmSignals,
        proactiveGuidance: guidanceParts.join(" "),
        notStartedSampleCodes: notStartedCells.slice(0, 5).map((c) => c.itemCode),
        overdueSampleCodes: overdueCells.slice(0, 5).map((c) => c.itemCode),
      }
    }
  )

  // 2. Build Warning list for NOT_STARTED Matrix items per Position
  const notStartedWarnings: MatrixNotStartedWarningItem[] = []
  for (const pos of matrix.positions) {
    const notStartedCells = pos.cells.filter((c) => c.status === "NOT_STARTED")
    if (notStartedCells.length === 0) continue

    const sortedNotStarted = [...notStartedCells].sort((a, b) => {
      const aUrg = isRecurringUrgentCell(a) ? 0 : 1
      const bUrg = isRecurringUrgentCell(b) ? 0 : 1
      if (aUrg !== bUrg) return aUrg - bUrg
      return a.itemCode.localeCompare(b.itemCode, "vi", { numeric: true })
    })

    const notStartedRate =
      pos.counts.total > 0
        ? Math.round((notStartedCells.length / pos.counts.total) * 100)
        : 0
    const hasRecurringUnstarted = sortedNotStarted.some(isRecurringUrgentCell)
    const severity: "HIGH" | "MEDIUM" | "LOW" =
      notStartedRate >= 60 || (hasRecurringUnstarted && notStartedCells.length >= 3)
        ? "HIGH"
        : notStartedRate >= 30 || notStartedCells.length >= 2
        ? "MEDIUM"
        : "LOW"

    const staffLabel =
      pos.assignedStaff.length > 0
        ? pos.assignedStaff.map((s) => s.fullName).join(", ")
        : "Chưa gán nhân sự"

    const suggestedAction =
      pos.assignedStaff.length === 0
        ? `Vị trí ${pos.positionCode} chưa gán nhân sự phụ trách — cần phân công nhân sự ngay để triển khai ${notStartedCells.length} đầu việc MTCV.`
        : `Nhắc ${staffLabel} rà soát ${notStartedCells.length} đầu việc chưa bắt đầu (ưu tiên mục ${sortedNotStarted
            .slice(0, 3)
            .map((c) => c.itemCode)
            .join(", ")}) và cập nhật trạng thái vào Báo cáo tuần.`

    notStartedWarnings.push({
      positionCode: pos.positionCode,
      positionName: pos.positionName,
      taskGroupName: pos.taskGroupName,
      assignedStaff: pos.assignedStaff.map((s) => ({
        userId: s.userId,
        fullName: s.fullName,
      })),
      totalTemplates: pos.counts.total,
      notStartedCount: notStartedCells.length,
      notStartedRate,
      severity,
      priorityItems: sortedNotStarted.slice(0, 6).map((c) => ({
        itemCode: c.itemCode,
        title: c.title,
        frequency: c.frequency,
        deliverables: c.deliverables,
      })),
      suggestedAction,
    })
  }

  notStartedWarnings.sort((a, b) => {
    const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 }
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity]
    return b.notStartedCount - a.notStartedCount
  })

  // 3. Executive proactive actions combining Weekly Reports + Matrix + SSM data
  const executiveProactiveActions: string[] = []
  const totalNotStartedCells = matrix.overallCounts.notStarted
  const totalHighSeverityWarnings = notStartedWarnings.filter(
    (w) => w.severity === "HIGH"
  ).length

  if (matrix.overallCounts.overdue > 0) {
    executiveProactiveActions.push(
      `Chỉ đạo xử lý dứt điểm ${matrix.overallCounts.overdue} đầu việc đang trễ tiến độ trên Ma trận vị trí và kiểm tra giải trình khắc phục.`
    )
  }
  if (totalNotStartedCells > 0) {
    executiveProactiveActions.push(
      `Kích hoạt cảnh báo nhắc việc đối với ${totalNotStartedCells} đầu việc Ma trận chức năng chưa bắt đầu tại ${notStartedWarnings.length} vị trí (${totalHighSeverityWarnings} vị trí mức cảnh báo cao).`
    )
  }
  const activeSsmModules = ssmModulesOverview.filter((s) => s.recordCount > 0)
  if (activeSsmModules.length > 0) {
    executiveProactiveActions.push(
      `Liên thông dữ liệu thực tế từ ${activeSsmModules.length} phân hệ SSM (${activeSsmModules
        .map((m) => `${m.moduleName}: ${m.recordCount}`)
        .join("; ")}) vào lịch giao việc tuần tới để không bỏ sót đầu việc vận hành.`
    )
  }
  if (executiveProactiveActions.length === 0) {
    executiveProactiveActions.push(
      "Toàn Ban đang bám sát Ma trận chức năng và kỷ luật báo cáo tuần; tiếp tục duy trì nghiệm thu định kỳ."
    )
  }

  return {
    scopeType: matrix.scopeType,
    weekNumber: matrix.weekNumber,
    month: matrix.month,
    year: matrix.year,
    periodLabel,
    overallCounts: matrix.overallCounts,
    ssmModulesOverview,
    groupBriefs,
    notStartedWarnings,
    totalNotStartedCells,
    totalHighSeverityWarnings,
    executiveProactiveActions,
  }
}

/**
 * Render khối HTML chuẩn Sky-Line Academic Ledger nhúng trực tiếp vào Email Báo cáo Giám đốc Ban (Tuần / Tháng)
 */
export function renderDirectorMatrixBriefingEmailHtml(
  briefing: DirectorMatrixBriefing
): string {
  const groupMatrixRows = briefing.groupBriefs
    .map(
      (g) => `
      <tr>
        <td style="padding: 8px 10px; border-bottom: 1px solid #E2E8F0; font-size: 12px; font-weight: 700; color: #003B3A;">
          ${escapeHtml(g.groupName)}
          <div style="font-size: 11px; font-weight: 400; color: #64748B;">${escapeHtml(
            g.positionCodes.join(", ")
          )}${g.assignedStaffNames.length > 0 ? ` • ${escapeHtml(g.assignedStaffNames.join(", "))}` : ""}</div>
        </td>
        <td style="padding: 8px 8px; border-bottom: 1px solid #E2E8F0; font-size: 11px; text-align: center; white-space: nowrap;">
          <span style="color:#059669;font-weight:700;">HT: ${g.counts.completed}</span> ·
          <span style="color:#B45309;font-weight:700;">Đang TH: ${g.counts.inProgress}</span> ·
          <span style="color:#D97706;">Bắt đầu: ${g.counts.started}</span> ·
          <span style="color:#64748B;">Chưa TH: ${g.counts.notStarted}</span> ·
          <span style="color:${g.counts.overdue > 0 ? "#E11D48" : "#64748B"};font-weight:700;">Trễ: ${g.counts.overdue}</span>
        </td>
        <td style="padding: 8px 10px; border-bottom: 1px solid #E2E8F0; font-size: 12px; color: #334155; line-height: 1.45;">
          ${escapeHtml(g.proactiveGuidance)}
        </td>
      </tr>`
    )
    .join("")

  const warningRows = briefing.notStartedWarnings
    .slice(0, 7)
    .map(
      (w) => `
      <tr>
        <td style="padding: 7px 10px; border-bottom: 1px solid #FDE68A; font-size: 12px; font-weight: 700; color: #92400E;">
          ${escapeHtml(w.positionCode)} — ${escapeHtml(w.positionName)}
          <div style="font-size: 11px; font-weight: 400; color: #78350F;">${escapeHtml(
            w.assignedStaff.map((s) => s.fullName).join(", ") || "Chưa gán nhân sự"
          )}</div>
        </td>
        <td style="padding: 7px 10px; border-bottom: 1px solid #FDE68A; font-size: 12px; text-align: center; font-weight: 700; color: ${
          w.severity === "HIGH" ? "#E11D48" : "#D97706"
        };">
          ${w.notStartedCount}/${w.totalTemplates} (${w.notStartedRate}%)
        </td>
        <td style="padding: 7px 10px; border-bottom: 1px solid #FDE68A; font-size: 11px; color: #451A03;">
          ${escapeHtml(
            w.priorityItems
              .slice(0, 4)
              .map((it) => `[${it.itemCode}] ${it.title}`)
              .join("; ")
          )}
        </td>
      </tr>`
    )
    .join("")

  const ssmSignalsText = briefing.ssmModulesOverview
    .map((m) => `<strong>${escapeHtml(m.moduleName)}</strong>: ${m.recordCount}`)
    .join(" &nbsp;|&nbsp; ")

  return `
    <div style="margin-top: 20px;">
      <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 800; color: #003B3A;">
        Tổng hợp theo Ma trận chức năng từng Nhóm công việc &amp; Hướng xử lý từ dữ liệu SSM
      </p>
      <div style="padding: 10px 12px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; margin-bottom: 10px; font-size: 11px; color: #334155;">
        <strong style="color:#00736E;">Dữ liệu SSM liên quan đang ghi nhận:</strong> ${ssmSignalsText || "Đang đồng bộ"}
      </div>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #E2E8F0; border-radius: 8px; overflow: hidden; margin-bottom: 16px;">
        <thead>
          <tr style="background-color: #003B3A;">
            <th style="padding: 8px 10px; font-size: 11px; color: #FFFFFF; text-align: left;">Nhóm công việc &amp; Vị trí</th>
            <th style="padding: 8px 8px; font-size: 11px; color: #5EEAD4; text-align: center;">Tiến độ Ma trận (5 trạng thái)</th>
            <th style="padding: 8px 10px; font-size: 11px; color: #CCFBF1; text-align: left;">Hướng xử lý chủ động (từ Báo cáo tuần &amp; SSM)</th>
          </tr>
        </thead>
        <tbody>${groupMatrixRows}</tbody>
      </table>

      ${
        briefing.notStartedWarnings.length > 0
          ? `
      <div style="padding: 12px 14px; background-color: #FFFBEB; border: 1px solid #FCD34D; border-left: 4px solid #D97706; border-radius: 8px; margin-bottom: 16px;">
        <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 800; color: #92400E;">
          Cảnh báo (Warning): ${briefing.totalNotStartedCells} đầu việc theo Ma trận chức năng chưa bắt đầu (${briefing.notStartedWarnings.length} vị trí)
        </p>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background-color: #FEF3C7;">
              <th style="padding: 6px 10px; font-size: 11px; color: #78350F; text-align: left;">Vị trí &amp; Phụ trách</th>
              <th style="padding: 6px 10px; font-size: 11px; color: #78350F; text-align: center;">Chưa bắt đầu</th>
              <th style="padding: 6px 10px; font-size: 11px; color: #78350F; text-align: left;">Đầu việc ưu tiên cần kích hoạt</th>
            </tr>
          </thead>
          <tbody>${warningRows}</tbody>
        </table>
      </div>`
          : ""
      }
    </div>
  `
}
