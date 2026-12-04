import { describe, expect, it } from "vitest"
import {
  aggregateQualityMetrics,
  buildStudentScoreRecord,
  buildSubjectGradeGroupReports,
  classifyScoreBucket,
  computePopulationStdDev,
  resolveEffectiveTeacherForClassSubject,
  resolveOfficialScoreFromEntries,
  UNASSIGNED_TEACHER_ID,
  UNASSIGNED_TEACHER_NAME,
} from "../calculations"
import { assertDepartmentQualityScopeAccess } from "../scope"
import {
  buildEmailSubjectLine,
  buildReportDeepLink,
  renderTtcmReportEmail,
} from "../emailService"
import type {
  DepartmentQualityAccessScope,
  EmailPreviewItem,
  StudentScoreRecord,
} from "../types"

function makeRec(overrides: Partial<StudentScoreRecord> & { studentId: string; currentScore: number }): StudentScoreRecord {
  return buildStudentScoreRecord({
    studentId: overrides.studentId,
    studentCode: overrides.studentCode || `HS_${overrides.studentId}`,
    studentName: overrides.studentName || `Học sinh ${overrides.studentId}`,
    classId: overrides.classId || "cls_6A1",
    className: overrides.className || "6/1",
    campusId: overrides.campusId || "cs1",
    campusCode: overrides.campusCode || "CS1",
    campusName: overrides.campusName || "CS1",
    level: overrides.level || "THCS",
    gradeNumber: overrides.gradeNumber ?? 6,
    gradeLabel: overrides.gradeLabel || "Khối 6",
    subjectId: overrides.subjectId || "sub_toan",
    subjectCode: overrides.subjectCode || "TOA",
    subjectName: overrides.subjectName || "Toán học",
    departmentId: overrides.departmentId || "dept_toan",
    departmentName: overrides.departmentName || "Tổ Toán",
    teacherId: overrides.teacherId || "gv_1",
    teacherCode: overrides.teacherCode || "GV01",
    teacherName: overrides.teacherName || "Nguyễn Văn A",
    currentScore: overrides.currentScore,
    baselineScore: overrides.baselineScore !== undefined ? overrides.baselineScore : null,
  })
}

describe("Department Quality Engine — Acceptance Criteria (Section 7)", () => {
  it("AC1: 4 students (periodic 5,6,7,8; KSĐN 4,6,8,blank) produce exact metrics and STDEV.P", () => {
    const records = [
      makeRec({ studentId: "s1", currentScore: 5, baselineScore: 4 }),
      makeRec({ studentId: "s2", currentScore: 6, baselineScore: 6 }),
      makeRec({ studentId: "s3", currentScore: 7, baselineScore: 8 }),
      makeRec({ studentId: "s4", currentScore: 8, baselineScore: null }),
    ]

    const metrics = aggregateQualityMetrics(records)

    expect(metrics.validCount).toBe(4)
    expect(metrics.belowFiveCount).toBe(0)
    expect(metrics.belowFiveDisplay).toBe("0%")
    expect(metrics.sevenOrAboveCount).toBe(2)
    expect(metrics.sevenOrAboveDisplay).toBe("50%")

    // Paired set = 3 students (s1, s2, s3)
    expect(metrics.pairedCount).toBe(3)
    expect(metrics.missingPairCount).toBe(1)
    expect(metrics.improvedCount).toBe(1)
    expect(metrics.improvedDisplay).toBe("33,3% (1/3 HS)")

    // Population StdDev (STDEV.P)
    expect(metrics.stdDevBaseline).toBe(1.63)
    expect(metrics.stdDevBaselineDisplay).toBe("1,63")
    expect(metrics.stdDevCurrent).toBe(0.82)
    expect(metrics.stdDevCurrentDisplay).toBe("0,82")

    // 4th student (score 8, no KSĐN) is still counted in periodic distribution
    const bucket8To10 = metrics.buckets.find((b) => b.id === "GE8_LT10")
    expect(bucket8To10?.count).toBe(1)
    expect(bucket8To10?.denominator).toBe(4)
  })

  it("AC2: Two teachers (2/3 and 1/7 improved) -> Toàn tổ is 30% (3/10 HS) and unchanged by detail filter", () => {
    const gv1Recs = [
      makeRec({ studentId: "a1", teacherId: "gv1", teacherName: "GV 1", classId: "c1", className: "6/1", currentScore: 8, baselineScore: 6 }), // improved
      makeRec({ studentId: "a2", teacherId: "gv1", teacherName: "GV 1", classId: "c1", className: "6/1", currentScore: 7, baselineScore: 5 }), // improved
      makeRec({ studentId: "a3", teacherId: "gv1", teacherName: "GV 1", classId: "c1", className: "6/1", currentScore: 6, baselineScore: 7 }), // decreased
    ]
    const gv2Recs = [
      makeRec({ studentId: "b1", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 9, baselineScore: 7 }), // improved
      makeRec({ studentId: "b2", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 6, baselineScore: 6 }),
      makeRec({ studentId: "b3", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 5, baselineScore: 6 }),
      makeRec({ studentId: "b4", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 7, baselineScore: 7 }),
      makeRec({ studentId: "b5", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 4, baselineScore: 5 }),
      makeRec({ studentId: "b6", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 8, baselineScore: 8 }),
      makeRec({ studentId: "b7", teacherId: "gv2", teacherName: "GV 2", classId: "c2", className: "6/2", currentScore: 6, baselineScore: 7 }),
    ]

    const allRecs = [...gv1Recs, ...gv2Recs]

    // Unfiltered detail
    const groupsAll = buildSubjectGradeGroupReports({
      generalScopeRecords: allRecs,
      canDrilldownAllTeachers: true,
      isTeacherScoped: false,
    })
    expect(groupsAll).toHaveLength(1)
    expect(groupsAll[0].departmentTotal.metrics.improvedDisplay).toBe("30% (3/10 HS)")

    // Filtered by detail teacherId = gv1 -> Toàn tổ MUST stay 30% (3/10 HS)
    const groupsFilteredByGv1 = buildSubjectGradeGroupReports({
      generalScopeRecords: allRecs,
      detailTeacherId: "gv1",
      canDrilldownAllTeachers: true,
      isTeacherScoped: false,
    })
    expect(groupsFilteredByGv1[0].departmentTotal.metrics.improvedDisplay).toBe("30% (3/10 HS)")
    expect(groupsFilteredByGv1[0].departmentTotal.metrics.validCount).toBe(10)
    expect(groupsFilteredByGv1[0].selectedComparison?.metrics.improvedDisplay).toBe("66,7% (2/3 HS)")
    expect(groupsFilteredByGv1[0].teacherRows).toHaveLength(1)
    expect(groupsFilteredByGv1[0].teacherRows[0].teacherId).toBe("gv1")
  })

  it("AC3a: Exact boundaries of all 8 score buckets + valid 0 + no baseline + 0 improved", () => {
    expect(classifyScoreBucket(0)).toBe("EXACT_0")
    expect(classifyScoreBucket(0.25)).toBe("GT0_LT2")
    expect(classifyScoreBucket(1.99)).toBe("GT0_LT2")
    expect(classifyScoreBucket(2)).toBe("GE2_LT4")
    expect(classifyScoreBucket(3.99)).toBe("GE2_LT4")
    expect(classifyScoreBucket(4)).toBe("GE4_LT5")
    expect(classifyScoreBucket(4.99)).toBe("GE4_LT5")
    expect(classifyScoreBucket(5)).toBe("GE5_LT7")
    expect(classifyScoreBucket(6.99)).toBe("GE5_LT7")
    expect(classifyScoreBucket(7)).toBe("GE7_LT8")
    expect(classifyScoreBucket(7.99)).toBe("GE7_LT8")
    expect(classifyScoreBucket(8)).toBe("GE8_LT10")
    expect(classifyScoreBucket(9.99)).toBe("GE8_LT10")
    expect(classifyScoreBucket(10)).toBe("EXACT_10")

    // Valid 0 counted, missing KSĐN returns "—" for paired stats
    const zeroOnly = aggregateQualityMetrics([
      makeRec({ studentId: "z1", currentScore: 0, baselineScore: null }),
    ])
    expect(zeroOnly.validCount).toBe(1)
    expect(zeroOnly.belowFiveCount).toBe(1)
    expect(zeroOnly.belowFiveDisplay).toBe("100%")
    expect(zeroOnly.pairedCount).toBe(0)
    expect(zeroOnly.improvedDisplay).toBe("—")
    expect(zeroOnly.stdDevBaselineDisplay).toBe("—")
    expect(zeroOnly.stdDevCurrentDisplay).toBe("—")

    // Paired > 0 with 0 improved -> "0% (0/2 HS)"
    const noImprovement = aggregateQualityMetrics([
      makeRec({ studentId: "n1", currentScore: 6, baselineScore: 6 }),
      makeRec({ studentId: "n2", currentScore: 5, baselineScore: 7 }),
    ])
    expect(noImprovement.improvedDisplay).toBe("0% (0/2 HS)")
    expect(computePopulationStdDev([6, 6])).toBe(0)
  })

  it("AC3b: Official score resolution handles absent/blank/out-of-range, duplicates, and makeup priority", () => {
    // Absent / blank / out-of-range excluded
    const invalidRes = resolveOfficialScoreFromEntries({
      targetPeriod: "GK1",
      entries: [
        {
          studentId: "s1",
          subjectId: "sub1",
          classId: "c1",
          academicYearId: "ay1",
          evaluationPeriod: "GK1",
          componentScores: JSON.stringify({ gk: "V" }),
          remark: "Vắng thi",
        },
        {
          studentId: "s1",
          subjectId: "sub1",
          classId: "c1",
          academicYearId: "ay1",
          evaluationPeriod: "GK1",
          componentScores: JSON.stringify({ gk: "12" }),
        },
      ],
    })
    expect(invalidRes.isValid).toBe(false)
    expect(invalidRes.score).toBeNull()

    // Valid 0 score recognized
    const zeroRes = resolveOfficialScoreFromEntries({
      targetPeriod: "GK1",
      entries: [
        {
          studentId: "s1",
          subjectId: "sub1",
          classId: "c1",
          academicYearId: "ay1",
          evaluationPeriod: "GK1",
          componentScores: JSON.stringify({ gk: "0" }),
        },
      ],
    })
    expect(zeroRes.isValid).toBe(true)
    expect(zeroRes.score).toBe(0)

    // Duplicate entries: VNEDU beats INTERNAL, makeup beats regular
    const dupRes = resolveOfficialScoreFromEntries({
      targetPeriod: "GK1",
      entries: [
        {
          studentId: "s1",
          subjectId: "sub1",
          classId: "c1",
          academicYearId: "ay1",
          evaluationPeriod: "GK1",
          configType: "INTERNAL",
          sourceType: "MANUAL",
          componentScores: JSON.stringify({ gk: "6.5" }),
          updatedAt: new Date("2026-10-10"),
        },
        {
          studentId: "s1",
          subjectId: "sub1",
          classId: "c1",
          academicYearId: "ay1",
          evaluationPeriod: "GK1",
          configType: "VNEDU",
          sourceType: "VNEDU_IMPORT",
          componentScores: JSON.stringify({ gk: "7.5" }),
          updatedAt: new Date("2026-10-09"),
        },
      ],
    })
    expect(dupRes.score).toBe(7.5)
  })

  it("AC3c: Mid-year teacher change, co-teaching primary resolution, unassigned teacher, and multi-subject student", () => {
    const assignments = [
      {
        id: "ta1",
        teacherId: "gv_hk1",
        teacherCode: "GV1",
        teacherName: "GV Học kỳ 1",
        classId: "c1",
        subjectId: "sub_toan",
        semester: 1,
        isPrimaryTeacher: true,
        departmentIds: ["dept_toan"],
      },
      {
        id: "ta2",
        teacherId: "gv_hk2_sub",
        teacherCode: "GV2B",
        teacherName: "GV Đồng giảng",
        classId: "c1",
        subjectId: "sub_toan",
        semester: 2,
        isPrimaryTeacher: false,
        departmentIds: ["dept_toan"],
      },
      {
        id: "ta3",
        teacherId: "gv_hk2_main",
        teacherCode: "GV2A",
        teacherName: "GV Chính HK2",
        classId: "c1",
        subjectId: "sub_toan",
        semester: 2,
        isPrimaryTeacher: true,
        departmentIds: ["dept_toan"],
      },
    ]

    const sem1 = resolveEffectiveTeacherForClassSubject({
      assignments,
      classId: "c1",
      subjectId: "sub_toan",
      semester: 1,
    })
    expect(sem1.teacherId).toBe("gv_hk1")
    expect(sem1.isCoTeaching).toBe(false)

    const sem2 = resolveEffectiveTeacherForClassSubject({
      assignments,
      classId: "c1",
      subjectId: "sub_toan",
      semester: 2,
    })
    expect(sem2.teacherId).toBe("gv_hk2_main")
    expect(sem2.isCoTeaching).toBe(true)

    const unassigned = resolveEffectiveTeacherForClassSubject({
      assignments,
      classId: "c_other",
      subjectId: "sub_toan",
      semester: 1,
    })
    expect(unassigned.teacherId).toBe(UNASSIGNED_TEACHER_ID)
    expect(unassigned.teacherName).toBe(UNASSIGNED_TEACHER_NAME)

    // Same student in 2 subjects appears independently in 2 Subject-Grade groups
    const multiSub = buildSubjectGradeGroupReports({
      generalScopeRecords: [
        makeRec({ studentId: "st_same", subjectId: "sub_toan", subjectName: "Toán học", currentScore: 8 }),
        makeRec({ studentId: "st_same", subjectId: "sub_ly", subjectName: "Vật lí", currentScore: 9 }),
      ],
      canDrilldownAllTeachers: true,
      isTeacherScoped: false,
    })
    expect(multiSub).toHaveLength(2)
    expect(multiSub[0].departmentTotal.metrics.validCount).toBe(1)
    expect(multiSub[1].departmentTotal.metrics.validCount).toBe(1)
  })

  it("AC4: Server-side RBAC enforces TTCM, Teacher, and out-of-scope blocking", () => {
    const ttcmScope: DepartmentQualityAccessScope = {
      userId: "u_ttcm",
      userEmail: "ttcm@skylineschool.edu.vn",
      userName: "TTCM Toán",
      roleCode: "TTCM",
      roleTier: "DEPARTMENT_HEAD",
      roleDisplayLabel: "Tổ trưởng Chuyên môn (TTCM)",
      canViewReport: true,
      canViewDepartmentSummary: true,
      canDrilldownAllTeachers: true,
      canSendEmail: false,
      isDepartmentRestricted: true,
      allowedDepartmentIds: ["dept_toan"],
      isCampusRestricted: false,
      allowedCampusIds: [],
      isSubjectRestricted: false,
      allowedSubjectIds: [],
      isClassRestricted: false,
      allowedClassIds: [],
      teacherId: "t_ttcm",
    }

    expect(
      assertDepartmentQualityScopeAccess({ departmentId: "dept_toan" }, ttcmScope).forbidden
    ).toBe(false)
    expect(
      assertDepartmentQualityScopeAccess({ departmentId: "dept_van" }, ttcmScope).forbidden
    ).toBe(true)

    const teacherScope: DepartmentQualityAccessScope = {
      ...ttcmScope,
      roleCode: "TEACHER",
      roleTier: "TEACHER_SCOPED",
      canDrilldownAllTeachers: false,
      isClassRestricted: true,
      allowedClassIds: ["cls_1"],
      teacherId: "gv_self",
    }

    expect(
      assertDepartmentQualityScopeAccess({ departmentId: "dept_toan", teacherId: "gv_self" }, teacherScope).forbidden
    ).toBe(false)
    expect(
      assertDepartmentQualityScopeAccess({ departmentId: "dept_toan", teacherId: "gv_other" }, teacherScope).forbidden
    ).toBe(true)
    expect(
      assertDepartmentQualityScopeAccess({ departmentId: "dept_toan", classId: "cls_other" }, teacherScope).forbidden
    ).toBe(true)
  })

  it("AC5: Email subject, deep link, and body follow exact format and exclude Average Score", () => {
    const subject = buildEmailSubjectLine("Giữa học kỳ I (GK1)", "Tổ Toán")
    expect(subject).toBe("[SSM] Báo cáo chất lượng kiểm tra Giữa học kỳ I (GK1) – Tổ Toán")

    const link = buildReportDeepLink({
      academicYearId: "ay_2627",
      departmentId: "dept_toan",
      campusId: "cs1",
      evaluationPeriod: "GK1",
    })
    expect(link).toContain("/admin/phan-tich-tong-hop/chat-luong-to-bo-mon?")
    expect(link).toContain("departmentId=dept_toan")
    expect(link).toContain("evaluationPeriod=GK1")

    const preview: EmailPreviewItem = {
      departmentId: "dept_toan",
      departmentName: "Tổ Toán",
      campusScopeLabel: "CS1",
      recipients: [],
      missingRecipients: [],
      subjectLine: subject,
      reportLink: link,
      academicYearName: "2026-2027",
      evaluationPeriod: "GK1",
      evaluationPeriodLabel: "Giữa học kỳ I (GK1)",
      scopeSummary: "Cơ sở: CS1",
      groups: [
        {
          groupKey: "sub_toan::6",
          subjectName: "Toán học",
          gradeLabel: "Khối 6",
          validCount: 160,
          classCount: 5,
          teacherCount: 2,
          medianDisplay: "7,5",
          modeDisplay: "8 (32 HS)",
          belowFiveCount: 8,
          belowFiveDisplay: "5%",
          sevenOrAboveDisplay: "72,5%",
          scoreTenCount: 12,
          improvedDisplay: "62,5% (100/160 HS)",
          pairedCount: 160,
          missingPairCount: 0,
          stdDevBaselineDisplay: "1,45",
          stdDevCurrentDisplay: "1,12",
          hasBaselineMilestone: true,
          buckets: [
            {
              id: "EXACT_10",
              label: "10",
              shortLabel: "10",
              count: 12,
              denominator: 160,
              percent: 7.5,
              percentDisplay: "7,5%",
              isBelowFive: false,
              isSevenOrAbove: true,
            },
          ],
          teacherRows: [
            {
              teacherId: "gv1",
              teacherName: "Nguyễn Văn A",
              isUnassigned: false,
              campusNames: ["CS1"],
              classNames: ["6/1", "6/2"],
              classCount: 2,
              validCount: 60,
              medianDisplay: "8",
              belowFiveCount: 2,
              belowFiveDisplay: "3,3%",
              sevenOrAboveDisplay: "80%",
              scoreTenCount: 6,
              pairedCount: 60,
              missingPairCount: 0,
              improvedDisplay: "70% (42/60 HS)",
              stdDevBaselineDisplay: "1,30",
              stdDevCurrentDisplay: "1,05",
            },
          ],
        },
      ],
    }

    const { html, text } = renderTtcmReportEmail(preview, "Nguyễn Văn B", { useCidLogo: true })
    expect(html).toContain("cid:skyline-logo@ssm")
    expect(html).toContain("Phổ điểm kiểm tra định kỳ · Toán học – Khối 6")
    expect(html).toContain("Bảng chất lượng theo giáo viên chi tiết")
    expect(html).toContain("Nguyễn Văn A")
    expect(html).toContain("Mở báo cáo trên SSM")
    expect(html).toContain("Ban Khảo thí &amp; Đảm bảo chất lượng")
    expect(html).toContain("62,5% (100/160 HS)")
    expect(html).toContain("1,45")
    expect(html).toContain("1,12")
    expect(text).toContain("Ban Khảo thí & Đảm bảo chất lượng")

    // Strictly NO average score or average score delta
    expect(html.toLowerCase()).not.toContain("điểm trung bình")
    expect(html.toLowerCase()).not.toContain("chênh lệch điểm trung bình")
    expect(text.toLowerCase()).not.toContain("điểm trung bình")
  })
})
