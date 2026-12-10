import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    subject: { findMany: vi.fn() },
    class: { findMany: vi.fn() },
    teachingAssignment: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
    },
    ctqtTeachingAssignment: {
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    teacher: { findUnique: vi.fn() },
    $queryRawUnsafe: vi.fn(),
    $executeRawUnsafe: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import {
  resolveCtqtCodeFromSubject,
  resolveSubjectForCtqtCode,
  isValidCtqtSubjectForClass,
  choosePrimaryCtqtTeacher,
  computeCtqtSyncState,
  syncTeachingAssignmentsToCtqt,
} from "@/lib/ctqt/subjectMapping";

describe("CTQT subjectMapping pure helpers", () => {
  const sampleSubjects = [
    { id: "sub-esl", subjectCode: "ESL", subjectName: "ESL", category: "BILINGUAL" },
    { id: "sub-ta", subjectCode: "TA", subjectName: "Tiếng Anh", category: "MOET, KSDV" },
    { id: "sub-sci", subjectCode: "SCI", subjectName: "Science", category: "BILINGUAL" },
    { id: "sub-mat", subjectCode: "MAT", subjectName: "Mathematics", category: "BILINGUAL" },
    { id: "sub-glob", subjectCode: "INT-GLOBAL", subjectName: "Global Studies", category: "BILINGUAL" },
    { id: "sub-ae", subjectCode: "INT-AE", subjectName: "Academic English", category: "BILINGUAL" },
    { id: "sub-ielts", subjectCode: "IELTS", subjectName: "IELTS Preparation Skills", category: "BILINGUAL" },
    { id: "sub-ar", subjectCode: "INT-AR", subjectName: "A.R", category: "BILINGUAL" },
    { id: "sub-toa", subjectCode: "TOA", subjectName: "Toán học", category: "MOET" },
  ];

  it("maps all 7 BILINGUAL subjects to canonical CTQT codes and ignores MOET subjects", () => {
    expect(resolveCtqtCodeFromSubject(sampleSubjects[0])).toBe("ENG");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[2])).toBe("SCI");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[3])).toBe("MAT");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[4])).toBe("GLOBAL_STUDIES");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[5])).toBe("AE");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[6])).toBe("IELTS");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[7])).toBe("AR");
    expect(resolveCtqtCodeFromSubject(sampleSubjects[1])).toBeNull();
    expect(resolveCtqtCodeFromSubject(sampleSubjects[8])).toBeNull();
  });

  it("resolves CTQT codes back to BILINGUAL Subject rows", () => {
    expect(resolveSubjectForCtqtCode("ENG", sampleSubjects)?.id).toBe("sub-esl");
    expect(resolveSubjectForCtqtCode("GLOBAL_STUDIES", sampleSubjects)?.id).toBe("sub-glob");
    expect(resolveSubjectForCtqtCode("AE", sampleSubjects)?.id).toBe("sub-ae");
    expect(resolveSubjectForCtqtCode("AR", sampleSubjects)?.id).toBe("sub-ar");
    expect(resolveSubjectForCtqtCode("IELTS", sampleSubjects)?.id).toBe("sub-ielts");
    expect(resolveSubjectForCtqtCode("MAT", sampleSubjects)?.id).toBe("sub-mat");
    expect(resolveSubjectForCtqtCode("SCI", sampleSubjects)?.id).toBe("sub-sci");
  });

  it("validates CTQT subject applicability by class system and level", () => {
    const primaryInt = { className: "1.1INT_CS1", grade: "1", level: "Tiểu học", educationSystem: "Hội nhập" };
    const middleInt = { className: "6.1INT_CS1", grade: "6", level: "THCS", educationSystem: "Hội nhập" };
    const highInt = { className: "10INT_CS1", grade: "10", level: "THPT", educationSystem: "Hội nhập" };
    const regularClass = { className: "6.1_CS1", grade: "6", level: "THCS", educationSystem: "Chất lượng cao" };

    expect(isValidCtqtSubjectForClass("ENG", primaryInt)).toBe(true);
    expect(isValidCtqtSubjectForClass("GLOBAL_STUDIES", primaryInt)).toBe(false);
    expect(isValidCtqtSubjectForClass("GLOBAL_STUDIES", middleInt)).toBe(true);
    expect(isValidCtqtSubjectForClass("AE", highInt)).toBe(true);
    expect(isValidCtqtSubjectForClass("AR", highInt)).toBe(true);
    expect(isValidCtqtSubjectForClass("ENG", highInt)).toBe(false);
    expect(isValidCtqtSubjectForClass("ENG", regularClass)).toBe(false);
  });

  it("preserves existing primaryTeacherId if still assigned, else prefers GVNN", () => {
    const candidates = [
      { teacherId: "t-vn", teacherName: "Nguyễn A", teacherRole: "GVVN" as const },
      { teacherId: "t-nn", teacherName: "John Smith", teacherRole: "GVNN" as const },
    ];
    expect(choosePrimaryCtqtTeacher(candidates, "t-vn")?.teacherId).toBe("t-vn");
    expect(choosePrimaryCtqtTeacher(candidates, null)?.teacherId).toBe("t-nn");
    expect(choosePrimaryCtqtTeacher(candidates, "t-old")?.teacherId).toBe("t-nn");
  });

  it("computes accurate sync states", () => {
    expect(computeCtqtSyncState(null, [])).toBe("UNASSIGNED");
    expect(computeCtqtSyncState("t1", [])).toBe("ONLY_CTQT");
    expect(computeCtqtSyncState(null, [{ teacherId: "t1" }])).toBe("ONLY_TA");
    expect(computeCtqtSyncState("t1", [{ teacherId: "t1" }, { teacherId: "t2" }])).toBe("SYNCED");
    expect(computeCtqtSyncState("t3", [{ teacherId: "t1" }])).toBe("CONFLICT");
  });
});

describe("syncTeachingAssignmentsToCtqt (mocked DB)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.subject.findMany.mockResolvedValue([
      { id: "sub-esl", subjectCode: "ESL", subjectName: "ESL", category: "BILINGUAL" },
      { id: "sub-sci", subjectCode: "SCI", subjectName: "Science", category: "BILINGUAL" },
    ]);
    mockPrisma.class.findMany.mockResolvedValue([
      { id: "cls-1", className: "6.1INT_CS1", grade: "6", level: "THCS", educationSystem: "Hội nhập" },
    ]);
    mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
  });

  it("creates missing CTQT records and skips conflicts when overwriteConflicts=false", async () => {
    mockPrisma.teachingAssignment.findMany.mockResolvedValue([
      { id: "ta-1", classId: "cls-1", subjectId: "sub-esl", semester: 1, teacherId: "t-new", teacher: { id: "t-new", teacherName: "John Smith", teacherCode: "GV01" } },
      { id: "ta-2", classId: "cls-1", subjectId: "sub-sci", semester: 1, teacherId: "t-sci", teacher: { id: "t-sci", teacherName: "Mary Jane", teacherCode: "GV02" } },
    ]);
    mockPrisma.ctqtTeachingAssignment.findMany.mockResolvedValue([
      {
        id: "ctqt-1",
        classId: "cls-1",
        subjectCode: "ENG",
        semester: 1,
        primaryTeacherId: "t-old",
        delegatedTeacherId: "t-ta",
        status: "SUBMITTED",
      },
    ]);

    const res = await syncTeachingAssignmentsToCtqt({
      academicYearId: "ay-1",
      semester: 1,
      overwriteConflicts: false,
    });

    expect(res.createdCount).toBe(1);
    expect(res.skippedConflictCount).toBe(1);
    expect(mockPrisma.ctqtTeachingAssignment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        classId: "cls-1",
        subjectCode: "SCI",
        primaryTeacherId: "t-sci",
        status: "DRAFT",
      }),
    });
    expect(mockPrisma.ctqtTeachingAssignment.update).not.toHaveBeenCalled();
  });

  it("updates only primaryTeacherId (preserving delegatedTeacherId & status) when overwriteConflicts=true", async () => {
    mockPrisma.teachingAssignment.findMany.mockResolvedValue([
      { id: "ta-1", classId: "cls-1", subjectId: "sub-esl", semester: 1, teacherId: "t-new", teacher: { id: "t-new", teacherName: "John Smith", teacherCode: "GV01" } },
    ]);
    mockPrisma.ctqtTeachingAssignment.findMany.mockResolvedValue([
      {
        id: "ctqt-1",
        classId: "cls-1",
        subjectCode: "ENG",
        semester: 1,
        primaryTeacherId: "t-old",
        delegatedTeacherId: "t-ta",
        status: "APPROVED",
      },
    ]);

    const res = await syncTeachingAssignmentsToCtqt({
      academicYearId: "ay-1",
      semester: 1,
      overwriteConflicts: true,
    });

    expect(res.updatedCount).toBe(1);
    expect(mockPrisma.ctqtTeachingAssignment.update).toHaveBeenCalledWith({
      where: { id: "ctqt-1" },
      data: { primaryTeacherId: "t-new" },
    });
  });
});
