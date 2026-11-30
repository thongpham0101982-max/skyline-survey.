import { describe, expect, it } from "vitest"
import {
  buildDirectorMatrixBriefing,
  renderDirectorMatrixBriefingEmailHtml,
} from "../directorMatrixBriefingEngine"
import { computePositionProgressMatrix } from "../positionProgressMatrix"
import { KTDBCL_POSITION_CATALOG } from "../positionRaciParser"
import type { PositionTaskTemplateRecord } from "../positionRaciSchema"
import type { QaSourceModuleStatus } from "../sourceSyncService"

function makeTpl(itemCode: string, rPos: string, frequency = "Hàng tuần"): PositionTaskTemplateRecord {
  return {
    id: `tpl_${itemCode}`,
    unitScope: "BAN_KT_DBCL",
    itemCode,
    stt: 1,
    functionGroup: "Nhóm chức năng",
    mainTask: "Nhiệm vụ chính",
    detailTask: `${itemCode}. Chi tiết`,
    title: `Nhiệm vụ ${itemCode}`,
    frequency,
    reportCadences: ["WEEKLY"],
    deliverables: "Báo cáo tuần",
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

describe("directorMatrixBriefingEngine", () => {
  it("generates group summaries, SSM-backed proactive guidance, and NOT_STARTED warnings", () => {
    const templates = [
      makeTpl("3.1.1", "VT281", "Hàng tuần"),
      makeTpl("3.1.2", "VT281", "Hàng tháng"),
      makeTpl("4.1.1", "VT250", "Theo kỳ"),
    ]
    const staffMappings = [
      { positionCode: "VT281", userId: "u1", fullName: "Nguyễn ĐBCL", email: null, isPrimary: true },
      { positionCode: "VT250", userId: "u2", fullName: "Trần Khảo Thí", email: null, isPrimary: true },
    ]
    const matrix = computePositionProgressMatrix({
      scopeType: "WEEKLY",
      weekNumber: 5,
      month: 11,
      year: 2026,
      isFullDepartmentView: true,
      visibleUserIds: ["u1", "u2"],
      positions: KTDBCL_POSITION_CATALOG,
      staffMappings,
      templates,
      reportItems: [
        {
          id: "r1",
          weekNumber: 5,
          month: 11,
          year: 2026,
          userId: "u2",
          userFullName: "Trần Khảo Thí",
          taskGroup: "Khảo thí Phổ thông",
          category: "RACI 4.1.1",
          mainTask: "[4.1.1] Nhiệm vụ 4.1.1",
          workContent: "[Task] Chuẩn hóa đề\nĐã xong",
          expectedCompletion: "30/11/2026",
          progress: "COMPLETED",
          isOverdue: false,
          meta: { confirmStatus: "MANAGER_CONFIRMED", linkedWorkTaskId: null },
        },
      ],
      workTasks: [],
    })

    const ssmModules: QaSourceModuleStatus[] = [
      {
        code: "EXAMS" as any,
        moduleCode: "EXAMS" as any,
        name: "Kỳ thi & Kiểm tra",
        moduleName: "Kỳ thi & Kiểm tra",
        status: "CONNECTED",
        statusLabel: "Đang kết nối",
        recordCount: 4,
        totalRecords: 4,
        syncedTaskCount: 1,
        moduleUrl: "/admin/ktdbcl/exams",
        routeUrl: "/admin/ktdbcl/exams",
        description: "",
        candidateItems: [],
        recentItems: [],
      },
      {
        code: "OBSERVATION" as any,
        moduleCode: "OBSERVATION" as any,
        name: "Dự giờ chuyên môn",
        moduleName: "Dự giờ chuyên môn",
        status: "CONNECTED",
        statusLabel: "Đang kết nối",
        recordCount: 12,
        totalRecords: 12,
        syncedTaskCount: 0,
        moduleUrl: "/admin/du-gio",
        routeUrl: "/admin/du-gio",
        description: "",
        candidateItems: [],
        recentItems: [],
      },
    ]

    const briefing = buildDirectorMatrixBriefing({ matrix, ssmModules })

    expect(briefing.totalNotStartedCells).toBe(2)
    expect(briefing.notStartedWarnings.length).toBe(1)
    expect(briefing.notStartedWarnings[0].positionCode).toBe("VT281")
    expect(briefing.notStartedWarnings[0].severity).toBe("HIGH")

    const html = renderDirectorMatrixBriefingEmailHtml(briefing)
    expect(html).toContain("Cảnh báo (Warning)")
    expect(html).toContain("VT281")
    expect(html).toContain("Dự giờ chuyên môn")
  })
})
