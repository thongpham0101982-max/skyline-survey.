import { describe, it, expect } from "vitest"
import {
  aggregateExamDashboard,
  buildExamDashboardCsv,
  buildExamDetailData,
  DashboardAchievementInput,
  DashboardExamInput,
  DashboardSupplementalRequestInput,
  resolveAwardTier,
  resolveScopeFromCodeOrName,
} from "../src/lib/ktdbcl/exam-dashboard-engine"

const LEVEL_LABELS: Record<string, string> = {
  "1": "Giải Nhất",
  "2": "Giải Nhì",
  "3": "Giải Ba",
  KHUYEN_KHICH: "Khuyến khích",
  VANG: "Huy chương Vàng",
  BAC: "Huy chương Bạc",
  DONG: "Huy chương Đồng",
  TOP_10: "Top 10",
}

const mkStudent = (id: string, name: string, campusId: string, campusName: string) => ({
  studentId: id,
  studentCode: `HS-${id}`,
  studentName: name,
  className: "5A1",
  grade: "5",
  campusId,
  campusName,
})

describe("Exam Dashboard Engine — KPI, Scoping, Teams, RBAC & CSV", () => {
  it("counts a single 3-student team award as exactly 1 award and 3 awarded students", () => {
    const exams: DashboardExamInput[] = [
      {
        id: "ex-team",
        code: "CT-26-0001",
        name: "Cuộc thi Robotics Đội tuyển",
        categoryId: "cat-stem",
        categoryName: "Công nghệ - Sáng tạo",
        academicYearId: "ay-2627",
        plan: "HE_THONG",
        grade: "ALL",
        startDate: null,
        endDate: null,
        round: { id: "r-tp", code: "CAP_THANH_PHO", name: "Vòng thi cấp Thành phố" },
        registeredCampusIds: ["cs1", "cs2"],
        registeredCount: 3,
      },
    ]

    const achievements: DashboardAchievementInput[] = [
      {
        id: "ach-team-1",
        name: "Đội Robotics A",
        type: "DONG_DOI",
        category: "GIAI_THUONG",
        level: "1",
        academicYearId: "ay-2627",
        examId: "ex-team",
        students: [
          mkStudent("s1", "Nguyễn An", "cs1", "Cơ sở 1"),
          mkStudent("s2", "Trần Bình", "cs1", "Cơ sở 1"),
          mkStudent("s3", "Lê Chi", "cs2", "Cơ sở 2"),
        ],
      },
    ]

    // System-wide: 1 award, 3 students, plus per-campus breakdown
    const allRes = aggregateExamDashboard({
      exams,
      achievements,
      campuses: [
        { id: "cs1", campusCode: "CS1", campusName: "Cơ sở 1" },
        { id: "cs2", campusCode: "CS2", campusName: "Cơ sở 2" },
        { id: "cs3", campusCode: "CS3", campusName: "Cơ sở 3" },
      ],
      levelLabelMap: LEVEL_LABELS,
      filters: { academicYearId: "ay-2627", campusId: "ALL" },
    })
    expect(allRes.kpis.totalExams).toBe(1)
    expect(allRes.kpis.totalAwards).toBe(1)
    expect(allRes.kpis.totalAwardedStudents).toBe(3)
    expect(allRes.kpis.examsWithAwards).toBe(1)

    // Per-campus stats: cross-campus team counts 1 award in CS1 (2 students), 1 award in CS2 (1 student), 0 in CS3
    const cs1Stat = allRes.campusStats.find((c) => c.campusId === "cs1")!
    const cs2Stat = allRes.campusStats.find((c) => c.campusId === "cs2")!
    const cs3Stat = allRes.campusStats.find((c) => c.campusId === "cs3")!
    expect(cs1Stat.awardCount).toBe(1)
    expect(cs1Stat.studentCount).toBe(2)
    expect(cs1Stat.tierCounts.NHAT).toBe(1)
    expect(cs2Stat.awardCount).toBe(1)
    expect(cs2Stat.studentCount).toBe(1)
    expect(cs3Stat.awardCount).toBe(0)

    // Cross-campus team: CS1 sees 1 award & 2 students; CS2 sees 1 award & 1 student
    const cs1Res = aggregateExamDashboard({
      exams,
      achievements,
      levelLabelMap: LEVEL_LABELS,
      filters: { academicYearId: "ay-2627", campusId: "cs1" },
    })
    expect(cs1Res.kpis.totalAwards).toBe(1)
    expect(cs1Res.kpis.totalAwardedStudents).toBe(2)

    const cs2Res = aggregateExamDashboard({
      exams,
      achievements,
      levelLabelMap: LEVEL_LABELS,
      filters: { academicYearId: "ay-2627", campusId: "cs2" },
    })
    expect(cs2Res.kpis.totalAwards).toBe(1)
    expect(cs2Res.kpis.totalAwardedStudents).toBe(1)
  })

  it("deduplicates multi-round exams and multi-award students in total KPIs while showing per-scope breakdown", () => {
    const roundTruong = { id: "r1", code: "CAP_TRUONG", name: "Vòng thi cấp Trường" }
    const roundTP = { id: "r2", code: "CAP_THANH_PHO", name: "Vòng thi cấp Thành phố" }

    const exams: DashboardExamInput[] = [
      {
        id: "ex-multi",
        code: "CT-26-0002",
        name: "Olympic Tiếng Anh IOE",
        categoryId: "cat-lang",
        categoryName: "Học thuật",
        academicYearId: "ay-2627",
        plan: "HE_THONG",
        grade: "TIEU_HOC",
        startDate: null,
        endDate: null,
        rounds: [roundTruong, roundTP],
        registeredCampusIds: ["cs1"],
      },
      {
        id: "ex-no-award",
        code: "CT-26-0003",
        name: "Kỳ thi Toán Tư duy Bebras",
        categoryId: "cat-lang",
        categoryName: "Học thuật",
        academicYearId: "ay-2627",
        plan: "SO",
        grade: "ALL",
        startDate: null,
        endDate: null,
        registeredCampusIds: ["cs1"],
      },
    ]

    const s1 = mkStudent("s1", "Phạm Minh", "cs1", "Cơ sở 1")
    const achievements: DashboardAchievementInput[] = [
      {
        id: "a1",
        name: "Giải Nhất vòng Trường",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "1",
        academicYearId: "ay-2627",
        examId: "ex-multi",
        round: roundTruong,
        students: [s1],
      },
      {
        id: "a2",
        name: "Giải Nhì vòng Thành phố",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "2",
        academicYearId: "ay-2627",
        examId: "ex-multi",
        round: roundTP,
        students: [s1],
      },
    ]

    const res = aggregateExamDashboard({
      exams,
      achievements,
      levelLabelMap: LEVEL_LABELS,
      filters: { academicYearId: "ay-2627" },
    })

    // Multi-round exam counted once in totalExams, s1 counted once in totalAwardedStudents
    expect(res.kpis.totalExams).toBe(2)
    expect(res.kpis.examsWithAwards).toBe(1)
    expect(res.kpis.totalAwards).toBe(2)
    expect(res.kpis.totalAwardedStudents).toBe(1)

    // Scope stats: TRUONG has 1 exam, THANH_PHO has 2 exams (ex-multi + ex-no-award via plan=SO)
    const truongStat = res.scopeStats.find((s) => s.key === "TRUONG")!
    const tpStat = res.scopeStats.find((s) => s.key === "THANH_PHO")!
    expect(truongStat.examCount).toBe(1)
    expect(truongStat.awardCount).toBe(1)
    expect(truongStat.studentCount).toBe(1)
    expect(tpStat.examCount).toBe(2)
    expect(tpStat.awardCount).toBe(1)
    expect(tpStat.studentCount).toBe(1)
  })

  it("handles official vs non-official results, supplemental deduplication, unclassified scopes, and unmapped award tiers", () => {
    const exams: DashboardExamInput[] = [
      {
        id: "ex-1",
        code: "CT-26-0010",
        name: "Giải Thể thao Học sinh",
        categoryId: "cat-sport",
        categoryName: "Nghệ thuật - Thể thao",
        academicYearId: "ay-2627",
        plan: "HE_THONG",
        grade: "ALL",
        startDate: null,
        endDate: null,
        isCompleted: true,
      },
      {
        id: "ex-unclassified",
        code: "CT-26-0011",
        name: "Sân chơi Tự do",
        categoryId: "cat-sport",
        categoryName: "Nghệ thuật - Thể thao",
        academicYearId: "ay-2627",
        plan: "TU_DANG_KY",
        grade: "ALL",
        startDate: null,
        endDate: null,
      },
      {
        id: "ex-intl",
        code: "CT-26-0012",
        name: "Toán học Quốc tế TIMO",
        categoryId: "cat-sport",
        categoryName: "Nghệ thuật - Thể thao",
        academicYearId: "ay-2627",
        plan: "HE_THONG",
        grade: "ALL",
        startDate: null,
        endDate: null,
        round: { id: "r-qt", code: "CAP_QUOC_TE", name: "Vòng thi Quốc tế" },
      },
    ]

    const s1 = mkStudent("s1", "Nguyễn Hoa", "cs1", "Cơ sở 1")
    const s2 = mkStudent("s2", "Võ Nam", "cs1", "Cơ sở 1")

    const achievements: DashboardAchievementInput[] = [
      // Official Gold medal -> must stay in KHAC (not converted to NHAT)
      {
        id: "ach-gold",
        name: "Bơi lội 50m",
        type: "CA_NHAN",
        category: "HUY_CHUONG",
        level: "VANG",
        academicYearId: "ay-2627",
        examId: "ex-1",
        status: "OFFICIAL",
        students: [s1],
      },
      // Missing level -> CHUA_PHAN_LOAI
      {
        id: "ach-missing-level",
        name: "Giải thiếu hạng",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "",
        academicYearId: "ay-2627",
        examId: "ex-1",
        status: "OFFICIAL",
        students: [s2],
      },
      // Revoked -> excluded
      {
        id: "ach-revoked",
        name: "Giải bị thu hồi",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "1",
        academicYearId: "ay-2627",
        examId: "ex-1",
        status: "REVOKED",
        students: [s1],
      },
      // Participation-only -> excluded
      {
        id: "ach-part",
        name: "Có tham dự",
        type: "CA_NHAN",
        category: "DU_THI",
        level: "",
        academicYearId: "ay-2627",
        examId: "ex-1",
        status: "OFFICIAL",
        students: [s2],
      },
    ]

    const supplementalRequests: DashboardSupplementalRequestInput[] = [
      // Already linked to ach-gold -> must NOT double count
      {
        id: "req-dup",
        examId: "ex-1",
        examName: "Giải Thể thao Học sinh",
        achievementId: "ach-gold",
        achievementName: "Bơi lội 50m",
        type: "CA_NHAN",
        category: "HUY_CHUONG",
        level: "VANG",
        academicYearId: "ay-2627",
        status: "APPROVED",
        student: s1,
      },
      // Approved supplemental not yet in direct list -> included
      {
        id: "req-approved",
        examId: "ex-1",
        examName: "Giải Thể thao Học sinh",
        achievementId: null,
        achievementName: "Cầu lông đơn nam",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "3",
        academicYearId: "ay-2627",
        status: "APPROVED",
        student: s2,
      },
      // Pending supplemental -> excluded
      {
        id: "req-pending",
        examId: "ex-1",
        examName: "Giải Thể thao Học sinh",
        achievementId: null,
        achievementName: "Chờ duyệt",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "1",
        academicYearId: "ay-2627",
        status: "PENDING",
        student: s2,
      },
    ]

    const res = aggregateExamDashboard({
      exams,
      achievements,
      supplementalRequests,
      levelLabelMap: LEVEL_LABELS,
      filters: { academicYearId: "ay-2627" },
    })

    // 3 exams total (including CAP_KHAC and CHUA_PHAN_LOAI)
    expect(res.kpis.totalExams).toBe(3)
    // 3 official awards: ach-gold (KHAC), ach-missing-level (CHUA_PHAN_LOAI), req-approved (BA)
    expect(res.kpis.totalAwards).toBe(3)
    expect(res.kpis.totalAwardedStudents).toBe(2)

    const khacTier = res.awardStructure.find((t) => t.key === "KHAC")!
    const nhatTier = res.awardStructure.find((t) => t.key === "NHAT")!
    const baTier = res.awardStructure.find((t) => t.key === "BA")!
    const unclassTier = res.awardStructure.find((t) => t.key === "CHUA_PHAN_LOAI")!

    expect(nhatTier.count).toBe(0)
    expect(khacTier.count).toBe(1)
    expect(khacTier.originalBreakdown[0].label).toBe("Huy chương Vàng")
    expect(baTier.count).toBe(1)
    expect(unclassTier.count).toBe(1)

    expect(res.otherScopeStats.length).toBe(1)
    expect(res.otherScopeStats[0].subScopeLabels).toContain("Vòng thi Quốc tế")
    expect(res.unclassifiedScopeStat?.examCount).toBe(1)
  })

  it("supports Vietnamese accented & unaccented table-only search, RBAC campus restriction, detail redaction, and multi-page CSV export", () => {
    const exams: DashboardExamInput[] = Array.from({ length: 25 }, (_, i) => ({
      id: `ex-${i + 1}`,
      code: `CT-26-${String(i + 1).padStart(4, "0")}`,
      name: i === 0 ? "Giải Thể thao Học sinh Sky-Line" : `Kỳ thi Học thuật số ${i + 1}`,
      categoryId: "cat-1",
      categoryName: "Học thuật",
      academicYearId: "ay-2627",
      plan: "HE_THONG",
      grade: "ALL",
      startDate: null,
      endDate: null,
    }))

    const achievements: DashboardAchievementInput[] = [
      {
        id: "ach-cs1",
        name: "Giải Nhất",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "1",
        academicYearId: "ay-2627",
        examId: "ex-1",
        students: [mkStudent("s1", "HS CS1", "cs1", "Cơ sở 1")],
      },
      {
        id: "ach-cs2",
        name: "Giải Nhì",
        type: "CA_NHAN",
        category: "GIAI_THUONG",
        level: "2",
        academicYearId: "ay-2627",
        examId: "ex-1",
        students: [mkStudent("s2", "HS CS2", "cs2", "Cơ sở 2")],
      },
    ]

    // Unaccented search filters table ONLY; KPI totalExams remains 25
    const searchRes = aggregateExamDashboard({
      exams,
      achievements,
      levelLabelMap: LEVEL_LABELS,
      filters: {
        academicYearId: "ay-2627",
        search: "the thao",
        page: 1,
        pageSize: 10,
      },
    })
    expect(searchRes.kpis.totalExams).toBe(25)
    expect(searchRes.table.total).toBe(1)
    expect(searchRes.table.rows[0].id).toBe("ex-1")

    // RBAC campus restriction: user restricted to cs1 requesting ALL still only sees cs1 awards
    const restrictedRes = aggregateExamDashboard({
      exams,
      achievements,
      levelLabelMap: LEVEL_LABELS,
      filters: {
        academicYearId: "ay-2627",
        allowedCampusIds: ["cs1"],
        campusId: "ALL",
        page: 1,
        pageSize: 10,
      },
    })
    expect(restrictedRes.kpis.totalAwards).toBe(1)
    expect(restrictedRes.kpis.totalAwardedStudents).toBe(1)
    // Pagination: page 1 has 10 rows, allMatchedRows has all 25 rows for CSV
    expect(restrictedRes.table.rows.length).toBe(10)
    expect(restrictedRes.table.allMatchedRows.length).toBe(25)

    // CSV includes UTF-8 BOM, metadata, and all 25 rows across pages
    const csv = buildExamDashboardCsv({
      rows: restrictedRes.table.allMatchedRows,
      academicYearName: "2026-2027",
      campusScopeLabel: "Cơ sở 1",
      scopeFilterLabel: "Tất cả cấp thi",
      categoryFilterLabel: "Tất cả danh mục",
    })
    expect(csv.startsWith("\uFEFF")).toBe(true)
    expect(csv).toContain("Năm học: 2026-2027")
    expect(csv).toContain("Phạm vi cơ sở: Cơ sở 1")
    expect(csv).toContain("CT-26-0025")

    // Detail view with canViewStudentList = false hides student names but preserves counts
    const detailRedacted = buildExamDetailData({
      exam: exams[0],
      achievements,
      levelLabelMap: LEVEL_LABELS,
      allowedCampusIds: ["cs1"],
      canViewStudentList: false,
    })
    expect(detailRedacted.summary.totalAwards).toBe(1)
    expect(detailRedacted.summary.totalAwardedStudents).toBe(1)
    expect(detailRedacted.awards[0].studentCount).toBe(1)
    expect(detailRedacted.awards[0].students).toEqual([])
  })

  it("maps standard scopes and award tiers accurately", () => {
    expect(resolveScopeFromCodeOrName("CAP_TRUONG_HT", "Vòng thi cấp Trường/Hệ thống").key).toBe("TRUONG")
    expect(resolveScopeFromCodeOrName("CAP_PHUONG", "Vòng thi cấp Phường").key).toBe("PHUONG_XA")
    expect(resolveScopeFromCodeOrName("SO", "Sở GD&ĐT").key).toBe("THANH_PHO")
    expect(resolveScopeFromCodeOrName("BO", "Bộ GD&ĐT").key).toBe("QUOC_GIA")
    expect(resolveScopeFromCodeOrName("CAP_QUOC_TE", "Vòng thi Quốc tế").key).toBe("CAP_KHAC")
    expect(resolveScopeFromCodeOrName(null, null).key).toBe("CHUA_PHAN_LOAI")

    expect(resolveAwardTier("1", LEVEL_LABELS).key).toBe("NHAT")
    expect(resolveAwardTier("2", LEVEL_LABELS).key).toBe("NHI")
    expect(resolveAwardTier("3", LEVEL_LABELS).key).toBe("BA")
    expect(resolveAwardTier("KHUYEN_KHICH", LEVEL_LABELS).key).toBe("KHUYEN_KHICH")
    expect(resolveAwardTier("VANG", LEVEL_LABELS).key).toBe("KHAC")
    expect(resolveAwardTier("", LEVEL_LABELS).key).toBe("CHUA_PHAN_LOAI")
  })
})
