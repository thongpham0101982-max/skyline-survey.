-- Add completion tracking fields to Exam table
ALTER TABLE "Exam" ADD COLUMN "isCompleted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "completedAt" DATETIME;
ALTER TABLE "Exam" ADD COLUMN "completedBy" TEXT;
