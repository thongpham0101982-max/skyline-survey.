import { describe, expect, it } from "vitest"
import {
  computePositionProgressMatrix,
  deriveMatrixCellStatus,
  extractItemCodeFromText,
  type MatrixLinkedReportItem,
  type MatrixLinkedWorkTask,
} from "../positionProgressMatrix"
import { KTDBCL_POSITION_CATALOG } from "../positionRaciParser"
import type { PositionTaskTemplateRecord } from "../positionRaciSchema"

function makeTpl(itemCode: string, rPos: string): PositionTaskTemplateRecord {
  return {
    id: `tpl_${itemCode}`,
    unitScope: "BAN_KT_DBCL",
    itemCode,
    stt: 1,
    functionGroup: "Nhóm chức năng test",
    mainTask: "Nhiệm vụ chính",
    detailTask: `${itemCode}. Chi tiết`,
    title: `Nhiệm vụ ${itemCode}`,
    frequency: "Hàng tháng",
    reportCadences: ["MONTHLY"],
    deliverables: "Báo cáo chuẩn",
    kpiTarget: "100% đúng hạn",
    completionCriteria: "Đạt chuẩn",
    accountablePositionCode: "VT123",
    adminNote: null,
    isActive: true,
    version: 1,
    updatedByName: null,
    updatedAt: null,
    raciLinks: [{ positionCode: rPos, raciRole: "R" }],
    rPositions: [rPos],
    cPositions: [],
    iPositions: [],
    recommendedScopeFields: ["ACADEMIC_YEAR"],
  }
}

describe("positionProgressMatrix", () => {
  it("extracts item codes from RACI category or bracketed mainTask", () => {
    expect(extractItemCodeFromText("RACI 3.1.1", "Test")).toBe("3.1.1")
    expect(extractItemCodeFromText(null, "[4.6.2] Khảo sát đầu vào")).toBe("4.6.2")
    expect(extractItemCodeFromText(null, "2.4.1. Xây dựng kế hoạch")).toBe("2.4.1")
    expect(extractItemCodeFromText("Khảo sát", "Công việc khác")).toBeNull()
  })

  it("derives all 5 color statuses accurately", () => {
    const baseReport: MatrixLinkedReportItem = {
      id: "r1",
      weekNumber: 4,
      month: 11,
      year: 2026,
      userId: "u1",
      userFullName: "Nguyễn A",
      taskGroup: "ĐBCL",
      mainTask: "[3.1.1] Test",
      taskTitle: "Task 1",
      handlingDetail: "Đã xử lý",
      expectedCompletion: "28/11/2026",
      progress: "COMPLETED",
      confirmStatus: "PENDING",
      isOverdue: false,
    }
    const baseTask: MatrixLinkedWorkTask = {
      id: "t1",
      title: "Task QA",
      assigneeUserId: "u1",
      assigneeName: "Nguyễn A",
      progress: "PENDING",
      workflowStatus: "ASSIGNED",
      endDateLabel: "30/11/2026",
      isOverdue: false,
    }

    // 1. Trắng — Chưa thực hiện
    expect(deriveMatrixCellStatus([], [])).toBe("NOT_STARTED")
    expect(
      deriveMatrixCellStatus([{ ...baseReport, progress: "NOT_STARTED" }], [])
    ).toBe("NOT_STARTED")
    // 2. Xanh — Đã hoàn thành
    expect(deriveMatrixCellStatus([baseReport], [])).toBe("COMPLETED")
    // 3. Vàng lợt — Đã bắt đầu (có task mới giao hoặc báo cáo STARTED)
    expect(deriveMatrixCellStatus([], [baseTask])).toBe("STARTED")
    expect(
      deriveMatrixCellStatus([{ ...baseReport, progress: "STARTED" }], [])
    ).toBe("STARTED")
    // 4. Vàng đậm — Đang thực hiện
    expect(
      deriveMatrixCellStatus([{ ...baseReport, progress: "DOING" }], [])
    ).toBe("IN_PROGRESS")
    // 5. Đỏ — Trễ tiến độ (ưu tiên cao nhất)
    expect(
      deriveMatrixCellStatus([{ ...baseReport, progress: "OVERDUE" }], [])
    ).toBe("OVERDUE")
    expect(
      deriveMatrixCellStatus(
        [{ ...baseReport, progress: "DOING", isOverdue: true }],
        []
      )
    ).toBe("OVERDUE")
    expect(
      deriveMatrixCellStatus(
        [baseReport],
        [{ ...baseTask, isOverdue: true }]
      )
    ).toBe("OVERDUE")
  })

  it("scopes matrix by account: full department vs individual position", () => {
    const templates = [
      makeTpl("2.4.1", "VT295"),
      makeTpl("3.1.1", "VT281"),
      makeTpl("3.1.2", "VT281"),
    ]
    const staffMappings = [
      { positionCode: "VT295", userId: "u_leader", fullName: "Trưởng nhóm", email: null, isPrimary: true },
      { positionCode: "VT281", userId: "u_staff", fullName: "Nhân viên ĐBCL", email: null, isPrimary: true },
    ]
    const reportItems = [
      {
        id: "ri_1",
        weekNumber: 4,
        month: 11,
        year: 2026,
        userId: "u_staff",
        userFullName: "Nhân viên ĐBCL",
        taskGroup: "ĐBCL",
        category: "RACI 3.1.1",
        mainTask: "[3.1.1] Nhiệm vụ 3.1.1",
        workContent: "[Task] Chạy đánh giá\nĐã xong 100%",
        expectedCompletion: "28/11/2026",
        progress: "COMPLETED",
        isOverdue: false,
        meta: { confirmStatus: "MANAGER_CONFIRMED", linkedWorkTaskId: null },
      },
    ]

    // Full Ban sees all 07 positions
    const fullBan = computePositionProgressMatrix({
      scopeType: "WEEKLY",
      weekNumber: 4,
      month: 11,
      year: 2026,
      isFullDepartmentView: true,
      visibleUserIds: ["u_leader", "u_staff"],
      positions: KTDBCL_POSITION_CATALOG,
      staffMappings,
      templates,
      reportItems,
      workTasks: [],
    })
    expect(fullBan.positions.length).toBe(7)
    expect(fullBan.overallCounts.completed).toBe(1)
    expect(fullBan.overallCounts.notStarted).toBe(2)

    // Individual staff sees ONLY their own position VT281
    const staffOnly = computePositionProgressMatrix({
      scopeType: "WEEKLY",
      weekNumber: 4,
      month: 11,
      year: 2026,
      isFullDepartmentView: false,
      visibleUserIds: ["u_staff"],
      positions: KTDBCL_POSITION_CATALOG,
      staffMappings,
      templates,
      reportItems,
      workTasks: [],
    })
    expect(staffOnly.positions.length).toBe(1)
    expect(staffOnly.positions[0].positionCode).toBe("VT281")
    expect(staffOnly.positions[0].cells[0].status).toBe("COMPLETED")
    expect(staffOnly.positions[0].cells[0].linkedReports.length).toBe(1)
    expect(staffOnly.positions[0].cells[1].status).toBe("NOT_STARTED")
  })
})
