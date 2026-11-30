import { describe, it, expect } from "vitest"
import * as XLSX from "xlsx"
import {
  buildTeachingAssignmentsWorkbook,
  formatSemesterAssignmentsText,
  parseAssignmentCellText,
  parseTeachingAssignmentsWorkbook,
} from "../teachingAssignmentExcel"

describe("teachingAssignmentExcel", () => {
  it("parses multi-subject cells including subject names with commas and optional weekly periods", () => {
    const cell =
      "Lịch sử: 12INT_CS3, 12/1_CS1; Hoạt động trải nghiệm, hướng nghiệp: 10/2_CS1; ESL: 10/1_CS1 (4.5 tiết)"
    const { tokens, syntaxErrors } = parseAssignmentCellText(cell)
    expect(syntaxErrors).toHaveLength(0)
    expect(tokens).toEqual([
      { subjectRaw: "Lịch sử", classRaw: "12INT_CS3", weeklyPeriods: null },
      { subjectRaw: "Lịch sử", classRaw: "12/1_CS1", weeklyPeriods: null },
      {
        subjectRaw: "Hoạt động trải nghiệm, hướng nghiệp",
        classRaw: "10/2_CS1",
        weeklyPeriods: null,
      },
      { subjectRaw: "ESL", classRaw: "10/1_CS1", weeklyPeriods: 4.5 },
    ])
  })

  it("formats semester assignments matching the reference Excel template", () => {
    const text = formatSemesterAssignmentsText([
      { subjectName: "Ngữ văn", className: "10/1_CS1" },
      { subjectName: "Ngữ văn", className: "10 COMPASS_CS3" },
      { subjectName: "Toán học", className: "11/1_CS1", weeklyPeriods: 4 },
    ])
    expect(text).toBe("Ngữ văn: 10/1_CS1, 10 COMPASS_CS3; Toán học: 11/1_CS1 (4 tiết)")
  })

  it("round-trips export and import workbook accurately including Vietnamese i/y variations", () => {
    const teachers = [
      {
        id: "t1",
        teacherCode: "thpt.nguyenvananh",
        teacherName: "Nguyễn Thị Vân Anh",
        email: "thpt.nguyenvananh@skylineschool.edu.vn",
      },
      {
        id: "t2",
        teacherCode: "lethanhdanh",
        teacherName: "Lê Thành Danh",
        email: "lethanhdanh@skylineschool.edu.vn",
      },
    ]
    const subjects = [
      { id: "s1", subjectCode: "VAN", subjectName: "Ngữ văn" },
      { id: "s2", subjectCode: "TOAN", subjectName: "Toán học" },
      { id: "s3", subjectCode: "VL", subjectName: "Vật lí" },
      { id: "s4", subjectCode: "HDTN", subjectName: "Hoạt động trải nghiệm, hướng nghiệp" },
    ]
    const classes = [
      { id: "c1", classCode: "10/1_CS1", className: "10/1_CS1" },
      { id: "c2", classCode: "10COMPASS_CS3", className: "10 COMPASS_CS3" },
      { id: "c3", classCode: "11/1_CS1", className: "11/1_CS1" },
    ]

    const wb = buildTeachingAssignmentsWorkbook({
      academicYearName: "2026-2027",
      rows: [
        {
          teacherName: "Nguyễn Thị Vân Anh",
          loginName: "thpt.nguyenvananh",
          hk1Text: "Ngữ văn: 10/1_CS1, 10 COMPASS_CS3",
          hk2Text: "Ngữ văn: 10/1_CS1, 10 COMPASS_CS3",
        },
        {
          teacherName: "Lê Thành Danh",
          loginName: "lethanhdanh",
          hk1Text: "Toán học: 11/1_CS1; Vật lý: 10/1_CS1; Hoạt động trải nghiệm, hướng nghiệp: 11/1_CS1",
          hk2Text: "Toán học: 11/1_CS1",
        },
      ],
    })

    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer
    const parsed = parseTeachingAssignmentsWorkbook(out, { teachers, subjects, classes })

    expect(parsed.stats.errorCount).toBe(0)
    expect(parsed.stats.matchedTeachers).toBe(2)
    expect(parsed.stats.hk1Items).toBe(5)
    expect(parsed.stats.hk2Items).toBe(3)
    expect(parsed.affectedTeacherIds).toEqual(["t1", "t2"])
    // Verify "Vật lý" matched "Vật lí"
    expect(
      parsed.validItems.some(
        (i) => i.teacherId === "t2" && i.subjectId === "s3" && i.classId === "c1" && i.semester === 1
      )
    ).toBe(true)
  })

  it("reports clear diagnostics when teacher, subject, or class is unknown", () => {
    const wb = buildTeachingAssignmentsWorkbook({
      academicYearName: "2026-2027",
      rows: [
        {
          teacherName: "Giáo viên lạ",
          loginName: "unknown.user",
          hk1Text: "Toán học: 10/1_CS1",
          hk2Text: "",
        },
        {
          teacherName: "Lê Thành Danh",
          loginName: "lethanhdanh",
          hk1Text: "Môn Không Tồn Tại: 10/1_CS1; Toán học: 99/9_CS9",
          hk2Text: "",
        },
      ],
    })
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer
    const parsed = parseTeachingAssignmentsWorkbook(out, {
      teachers: [{ id: "t2", teacherCode: "lethanhdanh", teacherName: "Lê Thành Danh" }],
      subjects: [{ id: "s2", subjectCode: "TOAN", subjectName: "Toán học" }],
      classes: [{ id: "c1", classCode: "10/1_CS1", className: "10/1_CS1" }],
    })

    expect(parsed.stats.matchedTeachers).toBe(1)
    expect(parsed.stats.unmatchedTeachers).toBe(1)
    expect(parsed.stats.errorCount).toBe(3)
    expect(parsed.validItems).toHaveLength(0)
  })
})
