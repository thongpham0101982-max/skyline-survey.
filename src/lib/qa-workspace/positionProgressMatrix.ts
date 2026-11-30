import type {
  PositionStaffMapping,
  PositionTaskTemplateRecord,
} from "./positionRaciSchema"
import type { KtdbclPositionDef } from "./positionRaciParser"

export type MatrixCellStatus =
  | "COMPLETED"
  | "NOT_STARTED"
  | "STARTED"
  | "IN_PROGRESS"
  | "OVERDUE"

export interface MatrixLinkedReportItem {
  id: string
  weekNumber: number
  month: number
  year: number
  userId: string
  userFullName: string
  taskGroup: string
  mainTask: string
  taskTitle: string
  handlingDetail: string
  expectedCompletion: string | null
  progress: string
  confirmStatus: string
  isOverdue: boolean
}

export interface MatrixLinkedWorkTask {
  id: string
  title: string
  assigneeUserId: string | null
  assigneeName: string
  progress: string
  workflowStatus: string
  endDateLabel: string
  isOverdue: boolean
}

export interface PositionMatrixCell {
  templateId: string
  itemCode: string
  title: string
  functionGroup: string
  frequency: string
  deliverables: string
  kpiTarget: string
  positionCode: string
  status: MatrixCellStatus
  linkedReports: MatrixLinkedReportItem[]
  linkedTasks: MatrixLinkedWorkTask[]
}

export interface PositionMatrixStatusCounts {
  total: number
  completed: number
  notStarted: number
  started: number
  inProgress: number
  overdue: number
  reportedCells: number
  totalReportsCount: number
  completionRate: number
}

export interface PositionMatrixGroup {
  positionCode: string
  positionName: string
  shortCode: string
  taskGroupName: string
  description: string
  assignedStaff: Array<{
    userId: string
    fullName: string
    isPrimary: boolean
  }>
  counts: PositionMatrixStatusCounts
  cells: PositionMatrixCell[]
  /** Các báo cáo công việc thuộc nhân sự giữ vị trí này nhưng chưa gắn mã MTCV cụ thể */
  unmappedReports: MatrixLinkedReportItem[]
}

export interface PositionProgressMatrixSummary {
  scopeType: "WEEKLY" | "MONTHLY"
  weekNumber: number | null
  month: number
  year: number
  isFullDepartmentView: boolean
  overallCounts: PositionMatrixStatusCounts
  positions: PositionMatrixGroup[]
}

export interface MatrixReportInput {
  id: string
  weekNumber: number
  month: number
  year: number
  userId: string
  userFullName: string
  taskGroup: string
  category: string | null
  mainTask: string
  workContent: string
  expectedCompletion: string | null
  progress: string
  isOverdue: boolean
  meta: {
    confirmStatus: string
    linkedWorkTaskId: string | null
  }
}

export interface MatrixWorkTaskInput {
  id: string
  title: string
  assignedToUserId: string | null
  assigneeName: string
  collaboratorUserIds: string[]
  progress: string
  workflowStatus: string
  endDate: Date | string | null
  endDateLabel: string
  isOverdue: boolean
  templateItemCode: string | null
  positionCodes: string[]
}

function parseTaskContent(workContent: string): {
  taskTitle: string
  handlingDetail: string
} {
  const raw = String(workContent || "").trim()
  if (!raw) return { taskTitle: "", handlingDetail: "" }
  if (raw.startsWith("[Task] ")) {
    const nl = raw.indexOf("\n")
    if (nl === -1) return { taskTitle: raw.slice(7).trim(), handlingDetail: "" }
    return {
      taskTitle: raw.slice(7, nl).trim(),
      handlingDetail: raw.slice(nl + 1).trim(),
    }
  }
  return { taskTitle: raw, handlingDetail: "" }
}

/**
 * Trích mã mục phân cấp (VD: "3.1.1", "4.6.2") từ category hoặc mainTask của báo cáo tuần
 */
export function extractItemCodeFromText(
  category?: string | null,
  mainTask?: string | null
): string | null {
  const cat = String(category || "").trim()
  const catMatch = cat.match(/^RACI\s+(\d+(?:\.\d+)+)$/i)
  if (catMatch) return catMatch[1]

  const mt = String(mainTask || "").trim()
  const mtBracket = mt.match(/^\[(\d+(?:\.\d+)+)\]/)
  if (mtBracket) return mtBracket[1]

  const mtPrefix = mt.match(/^(\d+\.\d+\.\d+)\b/)
  if (mtPrefix) return mtPrefix[1]

  return null
}

/**
 * Xác định trạng thái 5 màu chuẩn theo yêu cầu Ban KT&ĐBCL:
 * - OVERDUE (Đỏ): Có ít nhất 1 báo cáo hoặc task quá hạn / yêu cầu giải trình
 * - COMPLETED (Xanh): Có báo cáo/task và tất cả đã hoàn thành
 * - IN_PROGRESS (Vàng đậm): Có báo cáo đang thực hiện (DOING) hoặc task IN_PROGRESS / PENDING_REVIEW
 * - STARTED (Vàng lợt): Đã bắt đầu (có task được giao/PENDING hoặc có báo cáo kế hoạch NOT_STARTED)
 * - NOT_STARTED (Trắng): Chưa có báo cáo và chưa có task nào
 */
export function deriveMatrixCellStatus(
  reports: MatrixLinkedReportItem[],
  tasks: MatrixLinkedWorkTask[]
): MatrixCellStatus {
  if (reports.length === 0 && tasks.length === 0) {
    return "NOT_STARTED"
  }

  const anyOverdue =
    reports.some(
      (r) =>
        r.progress === "OVERDUE" ||
        r.isOverdue ||
        r.confirmStatus === "OVERDUE_EXPLANATION_REQUIRED"
    ) ||
    tasks.some((t) => t.isOverdue || t.progress === "OVERDUE")

  if (anyOverdue) {
    return "OVERDUE"
  }

  const allReportsDone =
    reports.length === 0 || reports.every((r) => r.progress === "COMPLETED")
  const allTasksDone =
    tasks.length === 0 ||
    tasks.every(
      (t) => t.progress === "COMPLETED" || t.workflowStatus === "COMPLETED"
    )

  if (allReportsDone && allTasksDone) {
    return "COMPLETED"
  }

  const anyDoing =
    reports.some((r) => r.progress === "DOING") ||
    tasks.some(
      (t) =>
        t.progress === "IN_PROGRESS" ||
        t.workflowStatus === "IN_PROGRESS" ||
        t.workflowStatus === "PENDING_REVIEW" ||
        t.workflowStatus === "NEEDS_REVISION"
    )

  if (anyDoing) {
    return "IN_PROGRESS"
  }

  // Có báo cáo đã hoàn thành một phần + phần khác chưa xong => Đang thực hiện
  const anyCompleted =
    reports.some((r) => r.progress === "COMPLETED") ||
    tasks.some(
      (t) => t.progress === "COMPLETED" || t.workflowStatus === "COMPLETED"
    )
  if (anyCompleted) {
    return "IN_PROGRESS"
  }

  // Đã bắt đầu: có báo cáo trạng thái STARTED hoặc có task QA đã được giao
  const anyStarted =
    reports.some((r) => r.progress === "STARTED") || tasks.length > 0
  if (anyStarted) {
    return "STARTED"
  }

  return "NOT_STARTED"
}

function summarizeCounts(cells: PositionMatrixCell[]): PositionMatrixStatusCounts {
  const total = cells.length
  let completed = 0
  let notStarted = 0
  let started = 0
  let inProgress = 0
  let overdue = 0
  let reportedCells = 0
  let totalReportsCount = 0

  for (const c of cells) {
    if (c.status === "COMPLETED") completed++
    else if (c.status === "NOT_STARTED") notStarted++
    else if (c.status === "STARTED") started++
    else if (c.status === "IN_PROGRESS") inProgress++
    else if (c.status === "OVERDUE") overdue++

    if (c.linkedReports.length > 0) reportedCells++
    totalReportsCount += c.linkedReports.length
  }

  return {
    total,
    completed,
    notStarted,
    started,
    inProgress,
    overdue,
    reportedCells,
    totalReportsCount,
    completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
  }
}

export function computePositionProgressMatrix(params: {
  scopeType: "WEEKLY" | "MONTHLY"
  weekNumber: number | null
  month: number
  year: number
  isFullDepartmentView: boolean
  visibleUserIds: string[]
  positions: KtdbclPositionDef[]
  staffMappings: PositionStaffMapping[]
  templates: PositionTaskTemplateRecord[]
  reportItems: MatrixReportInput[]
  workTasks: MatrixWorkTaskInput[]
}): PositionProgressMatrixSummary {
  const visibleUserSet = new Set(params.visibleUserIds)

  // Filter positions: full department sees all 07 positions; leader/staff sees only positions held by visibleUserIds
  const relevantPositions = params.isFullDepartmentView
    ? params.positions
    : params.positions.filter((pos) =>
        params.staffMappings.some(
          (sm) =>
            sm.positionCode === pos.positionCode && visibleUserSet.has(sm.userId)
        )
      )

  // Map workTaskId -> templateItemCode so weekly reports linked via linkedWorkTaskId also inherit itemCode
  const taskItemCodeMap = new Map<string, string>()
  for (const wt of params.workTasks) {
    if (wt.templateItemCode) {
      taskItemCodeMap.set(wt.id, wt.templateItemCode)
    } else {
      const parsedCode = extractItemCodeFromText(null, wt.title)
      if (parsedCode) taskItemCodeMap.set(wt.id, parsedCode)
    }
  }

  const positionGroups: PositionMatrixGroup[] = relevantPositions.map((pos) => {
    const posStaff = params.staffMappings.filter(
      (sm) =>
        sm.positionCode === pos.positionCode &&
        (params.isFullDepartmentView || visibleUserSet.has(sm.userId))
    )
    const posStaffIdSet = new Set(posStaff.map((s) => s.userId))

    // Active R-role templates owned by this position
    const posTemplates = params.templates.filter(
      (tpl) => tpl.isActive && (tpl.rPositions || []).includes(pos.positionCode)
    )
    const posTemplateCodeSet = new Set(posTemplates.map((t) => t.itemCode))

    // Reports belonging to staff in this position
    const staffReports = params.reportItems.filter((ri) =>
      posStaffIdSet.has(ri.userId)
    )

    const mappedReportIds = new Set<string>()
    const cells: PositionMatrixCell[] = posTemplates.map((tpl) => {
      // Match report items for this template + position
      const matchedReports: MatrixLinkedReportItem[] = []
      for (const ri of staffReports) {
        const codeFromReport =
          extractItemCodeFromText(ri.category, ri.mainTask) ||
          (ri.meta.linkedWorkTaskId
            ? taskItemCodeMap.get(ri.meta.linkedWorkTaskId) || null
            : null)
        if (codeFromReport === tpl.itemCode) {
          mappedReportIds.add(ri.id)
          const parsed = parseTaskContent(ri.workContent)
          matchedReports.push({
            id: ri.id,
            weekNumber: ri.weekNumber,
            month: ri.month,
            year: ri.year,
            userId: ri.userId,
            userFullName: ri.userFullName,
            taskGroup: ri.taskGroup,
            mainTask: ri.mainTask,
            taskTitle: parsed.taskTitle,
            handlingDetail: parsed.handlingDetail,
            expectedCompletion: ri.expectedCompletion,
            progress: ri.progress,
            confirmStatus: ri.meta.confirmStatus,
            isOverdue: ri.isOverdue,
          })
        }
      }

      // Match QA Workspace tasks for this template + position
      const matchedTasks: MatrixLinkedWorkTask[] = []
      for (const wt of params.workTasks) {
        const wtCode =
          wt.templateItemCode || extractItemCodeFromText(null, wt.title)
        if (wtCode !== tpl.itemCode) continue

        const belongsToPos =
          wt.positionCodes.includes(pos.positionCode) ||
          (wt.assignedToUserId ? posStaffIdSet.has(wt.assignedToUserId) : false) ||
          wt.collaboratorUserIds.some((cid) => posStaffIdSet.has(cid))

        if (!belongsToPos && posStaffIdSet.size > 0) continue

        matchedTasks.push({
          id: wt.id,
          title: wt.title,
          assigneeUserId: wt.assignedToUserId,
          assigneeName: wt.assigneeName,
          progress: wt.progress,
          workflowStatus: wt.workflowStatus,
          endDateLabel: wt.endDateLabel,
          isOverdue: wt.isOverdue,
        })
      }

      const status = deriveMatrixCellStatus(matchedReports, matchedTasks)

      return {
        templateId: tpl.id,
        itemCode: tpl.itemCode,
        title: tpl.title,
        functionGroup: tpl.functionGroup,
        frequency: tpl.frequency,
        deliverables: tpl.deliverables,
        kpiTarget: tpl.kpiTarget,
        positionCode: pos.positionCode,
        status,
        linkedReports: matchedReports,
        linkedTasks: matchedTasks,
      }
    })

    // Unmapped reports by staff of this position (e.g. legacy reports before MTCV binding or ad-hoc tasks)
    const unmappedReports: MatrixLinkedReportItem[] = staffReports
      .filter((ri) => {
        if (mappedReportIds.has(ri.id)) return false
        const code = extractItemCodeFromText(ri.category, ri.mainTask)
        // If code belongs to another position this person holds, don't double-count as unmapped here
        if (code && !posTemplateCodeSet.has(code)) return false
        return true
      })
      .map((ri) => {
        const parsed = parseTaskContent(ri.workContent)
        return {
          id: ri.id,
          weekNumber: ri.weekNumber,
          month: ri.month,
          year: ri.year,
          userId: ri.userId,
          userFullName: ri.userFullName,
          taskGroup: ri.taskGroup,
          mainTask: ri.mainTask,
          taskTitle: parsed.taskTitle,
          handlingDetail: parsed.handlingDetail,
          expectedCompletion: ri.expectedCompletion,
          progress: ri.progress,
          confirmStatus: ri.meta.confirmStatus,
          isOverdue: ri.isOverdue,
        }
      })

    return {
      positionCode: pos.positionCode,
      positionName: pos.positionName,
      shortCode: pos.shortCode,
      taskGroupName: pos.taskGroupName,
      description: pos.description,
      assignedStaff: posStaff.map((s) => ({
        userId: s.userId,
        fullName: s.fullName,
        isPrimary: s.isPrimary,
      })),
      counts: summarizeCounts(cells),
      cells,
      unmappedReports,
    }
  })

  const allCells = positionGroups.flatMap((g) => g.cells)

  return {
    scopeType: params.scopeType,
    weekNumber: params.weekNumber,
    month: params.month,
    year: params.year,
    isFullDepartmentView: params.isFullDepartmentView,
    overallCounts: summarizeCounts(allCells),
    positions: positionGroups,
  }
}
