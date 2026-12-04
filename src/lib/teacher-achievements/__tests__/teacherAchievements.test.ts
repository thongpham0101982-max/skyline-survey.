import { describe, expect, it } from "vitest"
import JSZip from "jszip"
import * as XLSX from "xlsx"
import {
  buildBusinessDedupKey,
  buildNearDedupKey,
  formatIsoDateVi,
  isFormulaValue,
  normalizeViSearch,
  parseAchievementDate,
  safeExcelText,
} from "../utils"
import {
  canAccessTargetRecord,
  computeRecordActionPermissions,
} from "../permissions"
import {
  generateImportErrorFileBuffer,
  verifySafeXlsxBuffer,
} from "../excelService"
import {
  DEFAULT_TEACHER_COMPETENCIES,
  type ImportPreviewRow,
  type TeacherAchievementAccessScope,
} from "../types"

function makeScope(
  overrides: Partial<TeacherAchievementAccessScope>
): TeacherAchievementAccessScope {
  return {
    userId: "u1",
    userName: "Tester",
    userEmail: "tester@skyline.edu.vn",
    roleCode: "TEACHER",
    roleTier: "TEACHER",
    roleDisplayLabel: "Giáo viên",
    actorTeacherId: "t1",
    actorTeacherCode: "00123",
    canRead: true,
    canCreate: true,
    canEditOwnDraft: true,
    canReviewDepartment: false,
    canConfirm: false,
    canReturnToDraft: false,
    canImportExcel: true,
    canExportExcel: true,
    isCampusRestricted: true,
    allowedCampusIds: ["c1"],
    isDepartmentRestricted: false,
    allowedDepartmentIds: [],
    ...overrides,
  }
}

describe("Teacher Achievements — Core Utilities & Date Parsing", () => {
  it("normalizes Vietnamese search with and without diacritics", () => {
    expect(normalizeViSearch("Nguyễn   Đức   Hòa")).toBe("nguyen duc hoa")
    expect(normalizeViSearch("Chiến sĩ thi đua cơ sở")).toBe("chien si thi dua co so")
  })

  it("parses valid dd/mm/yyyy, yyyy-mm-dd and Excel serial dates, and rejects invalid calendar dates", () => {
    expect(parseAchievementDate("20/11/2026")).toEqual({ iso: "2026-11-20" })
    expect(parseAchievementDate("2026-05-15")).toEqual({ iso: "2026-05-15" })
    // 46346 is 2026-11-20 in Excel 1900 date system
    expect(parseAchievementDate(46346).iso).toMatch(/^2026-11-20$/)
    // Reject impossible calendar date
    const invalid = parseAchievementDate("31/02/2026")
    expect(invalid.iso).toBeNull()
    expect(invalid.error).toBeTruthy()
  })

  it("formats ISO dates to Vietnamese dd/mm/yyyy", () => {
    expect(formatIsoDateVi("2026-11-20")).toBe("20/11/2026")
    expect(formatIsoDateVi(null)).toBe("—")
  })

  it("detects Excel formulas and neutralizes formula injection on export", () => {
    expect(isFormulaValue({ f: "SUM(A1:A5)", v: 10 })).toBe(true)
    expect(isFormulaValue({ v: "=HYPERLINK(\"http://evil\")" })).toBe(true)
    expect(isFormulaValue({ v: "00123" })).toBe(false)

    expect(safeExcelText("=CMD()")).toBe("'=CMD()")
    expect(safeExcelText("+1+2")).toBe("'+1+2")
    expect(safeExcelText("00123")).toBe("00123")
  })

  it("provides the 6 agreed teacher competency groups", () => {
    expect(DEFAULT_TEACHER_COMPETENCIES).toHaveLength(6)
    const names = DEFAULT_TEACHER_COMPETENCIES.map((c) => c.name)
    expect(names).toContain("Thiết kế và tổ chức dạy học")
    expect(names).toContain("Đổi mới và ứng dụng AI, công nghệ")
    expect(names).toContain("Phát triển chuyên môn và hỗ trợ đồng nghiệp")
  })
})

describe("Teacher Achievements — Deduplication & Multi-Coach Rules", () => {
  it("enforces 1 link per teacher per student result while allowing multiple coaches for the same result", () => {
    const coach1 = buildBusinessDedupKey({
      groupType: "BOI_DUONG",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      sourceStudentAchievementId: "ach_999",
    })
    const coach1Dup = buildBusinessDedupKey({
      groupType: "BOI_DUONG",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      sourceStudentAchievementId: "ach_999",
    })
    const coach2 = buildBusinessDedupKey({
      groupType: "BOI_DUONG",
      teacherId: "t_002",
      academicYearId: "ay_2627",
      sourceStudentAchievementId: "ach_999",
    })

    expect(coach1).toBe(coach1Dup)
    expect(coach1).not.toBe(coach2)
  })

  it("detects exact duplicates and near-duplicates (different decision numbers) for SO_NGANH", () => {
    const recA = buildBusinessDedupKey({
      groupType: "SO_NGANH",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      achievementType: "DANH_HIEU",
      title: "Chiến sĩ thi đua   cơ sở",
      recognizingUnit: "Sở GD&ĐT Đà Nẵng",
      recordedDate: "2026-05-20",
      decisionNumber: "045/QĐ-SGD",
    })
    const recADup = buildBusinessDedupKey({
      groupType: "SO_NGANH",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      achievementType: "DANH_HIEU",
      title: "Chien si thi dua co so",
      recognizingUnit: "Sở GD&ĐT Đà Nẵng",
      recordedDate: "2026-05-20",
      decisionNumber: "045/QĐ-SGD",
    })
    const recDiffQd = buildBusinessDedupKey({
      groupType: "SO_NGANH",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      achievementType: "DANH_HIEU",
      title: "Chiến sĩ thi đua cơ sở",
      recognizingUnit: "Sở GD&ĐT Đà Nẵng",
      recordedDate: "2026-05-20",
      decisionNumber: "099/QĐ-SGD",
    })

    expect(recA).toBe(recADup)
    expect(recA).not.toBe(recDiffQd)

    const nearA = buildNearDedupKey({
      groupType: "SO_NGANH",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      achievementType: "DANH_HIEU",
      title: "Chiến sĩ thi đua cơ sở",
      recognizingUnit: "Sở GD&ĐT Đà Nẵng",
      recordedDate: "2026-05-20",
    })
    const nearDiffQd = buildNearDedupKey({
      groupType: "SO_NGANH",
      teacherId: "t_001",
      academicYearId: "ay_2627",
      achievementType: "DANH_HIEU",
      title: "Chien si thi dua co so",
      recognizingUnit: "Sở GD&ĐT Đà Nẵng",
      recordedDate: "2026-05-20",
    })
    expect(nearA).toBe(nearDiffQd)
  })
})

describe("Teacher Achievements — Role-Based Access Control (4 Personas)", () => {
  it("restricts TEACHER to own records and prevents self-confirmation", () => {
    const teacherScope = makeScope({ roleTier: "TEACHER", actorTeacherId: "t1" })

    expect(canAccessTargetRecord(teacherScope, { teacherId: "t1", campusId: "c1" })).toBe(true)
    expect(canAccessTargetRecord(teacherScope, { teacherId: "t2", campusId: "c1" })).toBe(false)

    const ownDraft = computeRecordActionPermissions(teacherScope, {
      teacherId: "t1",
      campusId: "c1",
      status: "DRAFT",
    })
    expect(ownDraft.canEdit).toBe(true)
    expect(ownDraft.canSubmit).toBe(true)
    expect(ownDraft.canDelete).toBe(true)
    expect(ownDraft.canConfirm).toBe(false)

    const ownPending = computeRecordActionPermissions(teacherScope, {
      teacherId: "t1",
      campusId: "c1",
      status: "PENDING",
    })
    expect(ownPending.canEdit).toBe(false)
    expect(ownPending.canConfirm).toBe(false)
  })

  it("allows DEPARTMENT_HEAD (TTCM) to review and return within department, but not confirm", () => {
    const ttcmScope = makeScope({
      roleTier: "DEPARTMENT_HEAD",
      actorTeacherId: "t_head",
      allowedDepartmentIds: ["dept_math"],
      canReviewDepartment: true,
      canReturnToDraft: true,
      canConfirm: false,
    })

    expect(
      canAccessTargetRecord(ttcmScope, { teacherId: "t2", campusId: "c1", departmentId: "dept_math" })
    ).toBe(true)
    expect(
      canAccessTargetRecord(ttcmScope, { teacherId: "t3", campusId: "c1", departmentId: "dept_lit" })
    ).toBe(false)

    const deptPending = computeRecordActionPermissions(ttcmScope, {
      teacherId: "t2",
      campusId: "c1",
      departmentId: "dept_math",
      status: "PENDING",
    })
    expect(deptPending.canReturn).toBe(true)
    expect(deptPending.canConfirm).toBe(false)
  })

  it("allows CAMPUS_MANAGER (GDCS) to confirm within campus only", () => {
    const gdcsScope = makeScope({
      roleTier: "CAMPUS_MANAGER",
      actorTeacherId: null,
      allowedCampusIds: ["c1"],
      canConfirm: true,
      canReturnToDraft: true,
    })

    const inCampusPending = computeRecordActionPermissions(gdcsScope, {
      teacherId: "t2",
      campusId: "c1",
      status: "PENDING",
    })
    expect(inCampusPending.canConfirm).toBe(true)
    expect(inCampusPending.canReturn).toBe(true)

    const outCampusPending = computeRecordActionPermissions(gdcsScope, {
      teacherId: "t9",
      campusId: "c2",
      status: "PENDING",
    })
    expect(outCampusPending.canConfirm).toBe(false)
    expect(outCampusPending.canEdit).toBe(false)
  })

  it("grants SYSTEM_QA_EXEC (Ban KT&DBCL / Admin) full system confirmation rights", () => {
    const qaScope = makeScope({
      roleTier: "SYSTEM_QA_EXEC",
      actorTeacherId: null,
      isCampusRestricted: false,
      allowedCampusIds: [],
      canConfirm: true,
      canReturnToDraft: true,
    })

    const anyPending = computeRecordActionPermissions(qaScope, {
      teacherId: "t99",
      campusId: "c5",
      departmentId: "d8",
      status: "PENDING",
    })
    expect(anyPending.canConfirm).toBe(true)
    expect(anyPending.canReturn).toBe(true)
  })
})

describe("Teacher Achievements — Excel Security & Error File Export", () => {
  it("accepts a valid .xlsx workbook and rejects .xlsm / macro-enabled archives", async () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Mã GV*"]]), "SO_NGANH")
    const validBuf = Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))

    const okRes = await verifySafeXlsxBuffer(validBuf, "valid.xlsx")
    expect(okRes.ok).toBe(true)

    // Reject .xlsm extension
    const xlsmRes = await verifySafeXlsxBuffer(validBuf, "macro.xlsm")
    expect(xlsmRes.ok).toBe(false)

    // Reject .xlsx containing xl/vbaProject.bin
    const zip = await JSZip.loadAsync(validBuf)
    zip.file("xl/vbaProject.bin", "fake-macro-binary")
    const macroBuf = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }))
    const macroRes = await verifySafeXlsxBuffer(macroBuf, "disguised.xlsx")
    expect(macroRes.ok).toBe(false)
    expect(macroRes.error).toContain("macro")

    // Reject non-ZIP bytes
    const fakeRes = await verifySafeXlsxBuffer(Buffer.from("not-a-zip-file"), "fake.xlsx")
    expect(fakeRes.ok).toBe(false)
  })

  it("generates an error .xlsx preserving leading zeros and original Excel row numbers", () => {
    const sampleRows: ImportPreviewRow[] = [
      {
        rowKey: "SO_NGANH_3",
        sheetName: "SO_NGANH",
        excelRowNumber: 3,
        status: "ERROR",
        hasWarning: false,
        rawValues: {
          teacherCode: "00125",
          academicYear: "2025-2026",
          campusCode: "01",
          departmentCode: "",
          achievementType: "INVALID_TYPE",
          title: "Danh hiệu mẫu",
          recognitionLevel: "Cấp Thành phố",
          organizingUnit: "Sở GD&ĐT",
          recognizingUnit: "UBND TP",
          recordedDate: "31/02/2026",
          decisionNumber: "0045/QĐ-SGD",
          primaryCompetencyCode: "NL_DAY_HOC",
          workAndResult: "Chi tiết phần việc",
        },
        mapped: {},
        issues: [
          {
            columnKey: "recordedDate",
            columnLabel: "Ngày công nhận*",
            value: "31/02/2026",
            message: 'Ngày "31/02/2026" không tồn tại trên lịch',
            suggestion: "Nhập ngày hợp lệ theo định dạng dd/mm/yyyy.",
            severity: "ERROR",
          },
        ],
      },
    ]

    const errBuf = generateImportErrorFileBuffer(sampleRows)
    const wb = XLSX.read(errBuf, { type: "buffer" })
    expect(wb.SheetNames).toContain("SO_NGANH")
    const ws = wb.Sheets["SO_NGANH"]
    const aoa = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 })
    expect(aoa.length).toBe(2)
    // Leading zeros preserved!
    expect(aoa[1][0]).toBe("00125")
    expect(aoa[1][10]).toBe("0045/QĐ-SGD")
    // Original Excel row number preserved!
    expect(aoa[1][13]).toBe("3")
  })
})
