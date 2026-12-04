import { describe, expect, it, vi, beforeEach } from "vitest"

interface MockEmailLog {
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
  sentAt: string
}

const mockEmailLogs: MockEmailLog[] = []
const mockSendEmail = vi.fn()

vi.mock("@/lib/db", () => ({
  prisma: {
    $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      if (sql.includes("INSERT OR IGNORE INTO \"DepartmentQualityEmailLog\"")) {
        const idempKey = String(args[1] || "")
        if (mockEmailLogs.some((l) => l.idempotencyKey === idempKey)) return 0
        mockEmailLogs.push({
          id: String(args[0] || ""),
          idempotencyKey: idempKey,
          academicYearId: String(args[2] || ""),
          academicYearName: args[3] ? String(args[3]) : null,
          evaluationPeriod: String(args[4] || ""),
          departmentId: String(args[5] || ""),
          departmentName: String(args[6] || ""),
          campusId: String(args[7] || "ALL"),
          campusName: args[8] ? String(args[8]) : null,
          level: String(args[9] || "ALL"),
          subjectId: String(args[10] || "ALL"),
          grade: String(args[11] || "ALL"),
          scopeSummary: args[12] ? String(args[12]) : null,
          senderUserId: String(args[13] || ""),
          senderName: args[14] ? String(args[14]) : null,
          senderEmail: args[15] ? String(args[15]) : null,
          recipientTeacherId: args[16] ? String(args[16]) : null,
          recipientName: args[17] ? String(args[17]) : null,
          recipientEmail: args[18] ? String(args[18]) : null,
          subjectLine: String(args[19] || ""),
          bodySummaryJson: args[20] ? String(args[20]) : null,
          reportLink: args[21] ? String(args[21]) : null,
          status: String(args[22] || ""),
          provider: args[23] ? String(args[23]) : null,
          messageId: args[24] ? String(args[24]) : null,
          errorMessage: args[25] ? String(args[25]) : null,
          retryOfId: args[26] ? String(args[26]) : null,
          sentAt: new Date().toISOString(),
        })
        return 1
      }
      return 0
    }),
    $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      if (sql.includes(`WHERE "idempotencyKey" = ?`)) {
        return mockEmailLogs.filter((l) => l.idempotencyKey === args[0])
      }
      if (sql.includes(`WHERE "id" = ?`)) {
        return mockEmailLogs.filter((l) => l.id === args[0])
      }
      return mockEmailLogs
    }),
    department: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id === "dept_toan") return { id: "dept_toan", code: "TO_TOAN", name: "Tổ Toán" }
        if (where.id === "dept_van") return { id: "dept_van", code: "TO_NGUVAN", name: "Tổ Ngữ Văn" }
        if (where.id === "dept_no_ttcm") return { id: "dept_no_ttcm", code: "TO_NEW", name: "Tổ Mới" }
        return null
      }),
    },
    campus: {
      findUnique: vi.fn(async () => null),
    },
    teacherDepartmentAssignment: {
      findMany: vi.fn(async ({ where }: { where: { departmentId: string } }) => {
        if (where.departmentId === "dept_toan") {
          return [
            {
              position: "TTCM",
              teacher: {
                id: "t_toan",
                teacherName: "Nguyễn Văn Toán",
                email: "toannv@skylineschool.edu.vn",
                campusId: "cs1",
                position: "TTCM",
                status: "ACTIVE",
                campus: { id: "cs1", campusCode: "CS1", campusName: "CS1" },
                user: { email: "toannv@skylineschool.edu.vn", status: "ACTIVE" },
              },
            },
          ]
        }
        if (where.departmentId === "dept_van") {
          return [
            {
              position: "TTCM",
              teacher: {
                id: "t_van",
                teacherName: "Trần Thị Văn",
                email: "vantt@skylineschool.edu.vn",
                campusId: "cs1",
                position: "TTCM",
                status: "ACTIVE",
                campus: { id: "cs1", campusCode: "CS1", campusName: "CS1" },
                user: { email: "vantt@skylineschool.edu.vn", status: "ACTIVE" },
              },
            },
          ]
        }
        return []
      }),
    },
  },
}))

vi.mock("@/lib/mail", () => ({
  SKYLINE_LOGO_URL: "https://ssm.skylineschool.edu.vn/logo.png",
  sendEmail: (...args: unknown[]) => mockSendEmail(...args),
}))

vi.mock("../service", () => ({
  generateDepartmentQualityReport: vi.fn(async (filters: { academicYearId?: string; departmentId?: string; campusId?: string }) => ({
    appliedFilters: {
      academicYearId: filters.academicYearId || "ay_2627",
      academicYearName: "2026-2027",
      departmentId: filters.departmentId,
      departmentName: filters.departmentId === "dept_toan" ? "Tổ Toán" : filters.departmentId === "dept_van" ? "Tổ Ngữ Văn" : "Tổ Mới",
      campusId: filters.campusId || "ALL",
      campusName: "Tất cả cơ sở",
      level: "ALL",
      subjectId: "ALL",
      grade: "ALL",
      evaluationPeriod: "GK1",
      evaluationPeriodLabel: "Giữa học kỳ I (GK1)",
      teacherId: "ALL",
      classId: "ALL",
    },
    groups: [
      {
        groupKey: "sub1::6",
        subjectName: "Toán học",
        gradeLabel: "Khối 6",
        hasBaselineMilestone: true,
        departmentTotal: {
          classCount: 3,
          metrics: {
            validCount: 100,
            teacherCount: 2,
            medianDisplay: "7,5",
            mode: { scores: [8], count: 20, display: "8 (20 HS)" },
            belowFiveCount: 5,
            belowFiveDisplay: "5%",
            sevenOrAboveDisplay: "70%",
            scoreTenCount: 10,
            improvedDisplay: "60% (60/100 HS)",
            pairedCount: 100,
            missingPairCount: 0,
            stdDevBaselineDisplay: "1,40",
            stdDevCurrentDisplay: "1,10",
            buckets: [],
          },
        },
        teacherRows: [],
      },
    ],
  })),
}))

import { dispatchTtcmReportEmails, retryFailedTtcmEmail } from "../emailService"
import type { DepartmentQualityAccessScope } from "../types"

const ktdbclScope: DepartmentQualityAccessScope = {
  userId: "u_qa",
  userEmail: "ktdbcl@skylineschool.edu.vn",
  userName: "Chuyên viên KT&ĐBCL",
  roleCode: "KT_DBCL",
  roleTier: "SYSTEM_QA_EXEC",
  roleDisplayLabel: "Ban KT&ĐBCL",
  canViewReport: true,
  canViewDepartmentSummary: true,
  canDrilldownAllTeachers: true,
  canSendEmail: true,
  isDepartmentRestricted: false,
  allowedDepartmentIds: [],
  isCampusRestricted: false,
  allowedCampusIds: [],
  isSubjectRestricted: false,
  allowedSubjectIds: [],
  isClassRestricted: false,
  allowedClassIds: [],
  teacherId: null,
}

describe("TTCM Email Dispatch, Missing Recipient, Retry & Idempotency", () => {
  beforeEach(() => {
    mockEmailLogs.length = 0
    mockSendEmail.mockReset()
  })

  it("handles multi-department dispatch, missing TTCM, duplicate confirm click, and retry of failed send", async () => {
    // 1st dept succeeds, 2nd dept fails SMTP, 3rd dept has no TTCM
    mockSendEmail
      .mockResolvedValueOnce({ success: true, messageId: "msg-1", provider: "MOCK_SANDBOX" })
      .mockResolvedValueOnce({ success: false, error: "SMTP timeout" })

    const firstDispatch = await dispatchTtcmReportEmails({
      departmentIds: ["dept_toan", "dept_van", "dept_no_ttcm"],
      generalFilters: { academicYearId: "ay_2627", evaluationPeriod: "GK1" },
      scope: ktdbclScope,
      clientRequestId: "req_double_click_1",
    })

    expect(firstDispatch.results).toHaveLength(3)
    expect(firstDispatch.results.find((r) => r.departmentId === "dept_toan")?.status).toBe("SENT")
    expect(firstDispatch.results.find((r) => r.departmentId === "dept_van")?.status).toBe("FAILED")
    expect(firstDispatch.results.find((r) => r.departmentId === "dept_no_ttcm")?.status).toBe("MISSING_RECIPIENT")
    expect(mockSendEmail).toHaveBeenCalledTimes(2)

    // Repeat confirm click with same clientRequestId -> MUST NOT call sendEmail again!
    const dupDispatch = await dispatchTtcmReportEmails({
      departmentIds: ["dept_toan", "dept_van"],
      generalFilters: { academicYearId: "ay_2627", evaluationPeriod: "GK1" },
      scope: ktdbclScope,
      clientRequestId: "req_double_click_1",
    })
    expect(mockSendEmail).toHaveBeenCalledTimes(2)
    expect(dupDispatch.results.every((r) => r.deduplicated === true)).toBe(true)

    // Retry the failed log for dept_van
    const failedLog = firstDispatch.results.find((r) => r.status === "FAILED")!
    mockSendEmail.mockResolvedValueOnce({ success: true, messageId: "msg-retry-1", provider: "MOCK_SANDBOX" })

    const retryRes = await retryFailedTtcmEmail({
      logId: failedLog.logId,
      scope: ktdbclScope,
      clientRequestId: "retry_1",
    })
    expect(retryRes.success).toBe(true)
    expect(retryRes.status).toBe("SENT")
    expect(mockSendEmail).toHaveBeenCalledTimes(3)

    // Department without TTCM can send to manually added extra emails
    mockSendEmail.mockResolvedValueOnce({ success: true, messageId: "msg-extra-1", provider: "MOCK_SANDBOX" })
    const extraRes = await dispatchTtcmReportEmails({
      departmentIds: ["dept_no_ttcm"],
      generalFilters: { academicYearId: "ay_2627", evaluationPeriod: "GK1" },
      scope: ktdbclScope,
      clientRequestId: "req_extra_email_1",
      extraEmailsByDepartment: {
        dept_no_ttcm: ["bo-sung@skylineschool.edu.vn"],
      },
    })
    expect(extraRes.results).toHaveLength(1)
    expect(extraRes.results[0].status).toBe("SENT")
    expect(extraRes.results[0].recipientEmail).toBe("bo-sung@skylineschool.edu.vn")
  })
})
