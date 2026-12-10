-- Non-destructive query performance indexes identified during SSM 2026-12-08 audit
-- Safe to run online with IF NOT EXISTS; zero schema/row mutations.
-- Rollback:
--   DROP INDEX IF EXISTS "SubjectGradeEntry_classId_academicYearId_idx";
--   DROP INDEX IF EXISTS "AuditLog_createdAt_idx";
--   DROP INDEX IF EXISTS "Student_academicYearId_campusId_studentName_idx";

-- Q2: Sổ điểm lớp–môn–kỳ (avoids scanning all SubjectGradeEntry rows for the entire academic year)
CREATE INDEX IF NOT EXISTS "SubjectGradeEntry_classId_academicYearId_idx"
  ON "SubjectGradeEntry" ("classId", "academicYearId");

-- Q5: AuditLog recent entries (eliminates full table SCAN + TEMP B-TREE FOR ORDER BY)
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx"
  ON "AuditLog" ("createdAt" DESC);

-- Q1: Student List filtered by academicYear + campus sorted by studentName (eliminates TEMP B-TREE)
CREATE INDEX IF NOT EXISTS "Student_academicYearId_campusId_studentName_idx"
  ON "Student" ("academicYearId", "campusId", "studentName");
