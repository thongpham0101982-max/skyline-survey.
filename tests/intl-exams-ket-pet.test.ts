import { describe, expect, it } from 'vitest';
import {
  auditCamMainResult,
  evaluateCamMainSuiteResult,
  formatCamCefrLabel,
  formatCamGradeShortLabel,
  hasSavedCertificateDocument,
  hasSavedStatementDocument,
} from '@/lib/intl-exams/ruleEngine';

describe('KET / PET scale validation & Needs Review audit', () => {
  it('validates KET 141 as Grade A · B1 and meets target (>=120)', () => {
    const audit = auditCamMainResult({
      examType: 'KET',
      overallScale: 141,
      sittingStatus: 'COMPLETED',
    });
    expect(audit.needsReview).toBe(false);
    expect(audit.isValidForTargetRate).toBe(true);
    expect(audit.expectedGradeCode).toBe('GRADE_A');
    expect(audit.expectedGradeLabel).toBe('Grade A');
    expect(audit.expectedCefr).toBe('B1');
    expect(audit.meetsTargetLevel).toBe(true);
    expect(formatCamGradeShortLabel(audit.expectedGradeCode)).toBe('Grade A');
    expect(formatCamCefrLabel(audit.expectedCefr)).toBe('B1');
  });

  it('flags KET 162 as Needs Review, suggests PET, and excludes from target rate', () => {
    const audit = auditCamMainResult({
      examType: 'KET',
      overallScale: 162,
      sittingStatus: 'COMPLETED',
    });
    expect(audit.needsReview).toBe(true);
    expect(audit.isValidForTargetRate).toBe(false);
    expect(audit.meetsTargetLevel).toBe(false);
    expect(audit.suggestedExamType).toBe('PET');
    expect(audit.reasons.some((r) => r.includes('162') && r.includes('82–150'))).toBe(true);

    const evalRes = evaluateCamMainSuiteResult({
      examType: 'KET',
      officialOverall: 162,
    });
    expect(evalRes).not.toBeNull();
    expect(evalRes?.camOverallScale).toBe(162); // keeps original score
    expect(evalRes?.needsReview).toBe(true);
    expect(evalRes?.camMeetsTargetLevel).toBe(false);
    expect(evalRes?.camExceedsLevel).toBe(false);
  });

  it('validates PET 162 as Grade A · B2 and meets target (>=140)', () => {
    const audit = auditCamMainResult({
      examType: 'PET',
      overallScale: 162,
      sittingStatus: 'COMPLETED',
    });
    expect(audit.needsReview).toBe(false);
    expect(audit.isValidForTargetRate).toBe(true);
    expect(audit.expectedGradeCode).toBe('GRADE_A');
    expect(audit.expectedCefr).toBe('B2');
    expect(audit.meetsTargetLevel).toBe(true);
  });

  it('enforces exact target thresholds: KET >= 120 and PET >= 140', () => {
    expect(
      auditCamMainResult({ examType: 'KET', overallScale: 120, sittingStatus: 'COMPLETED' })
        .meetsTargetLevel
    ).toBe(true);
    expect(
      auditCamMainResult({ examType: 'KET', overallScale: 119, sittingStatus: 'COMPLETED' })
        .meetsTargetLevel
    ).toBe(false);
    expect(
      auditCamMainResult({ examType: 'PET', overallScale: 140, sittingStatus: 'COMPLETED' })
        .meetsTargetLevel
    ).toBe(true);
    expect(
      auditCamMainResult({ examType: 'PET', overallScale: 139, sittingStatus: 'COMPLETED' })
        .meetsTargetLevel
    ).toBe(false);
  });

  it('flags mismatched Grade or CEFR against Overall Score', () => {
    const gradeMismatch = auditCamMainResult({
      examType: 'KET',
      overallScale: 125,
      sittingStatus: 'COMPLETED',
      rawStatement: 'Pass at Grade A',
    });
    expect(gradeMismatch.needsReview).toBe(true);
    expect(gradeMismatch.isValidForTargetRate).toBe(false);
    expect(gradeMismatch.reasons.some((r) => r.includes('lệch với điểm 125'))).toBe(true);

    const cefrMismatch = auditCamMainResult({
      examType: 'KET',
      overallScale: 125,
      sittingStatus: 'COMPLETED',
      rawStatement: 'B1',
    });
    expect(cefrMismatch.needsReview).toBe(true);
    expect(cefrMismatch.reasons.some((r) => r.includes('CEFR'))).toBe(true);
  });

  it('flags unspecified examType as Needs Review', () => {
    const missingExam = auditCamMainResult({
      examType: '',
      overallScale: 140,
      sittingStatus: 'COMPLETED',
    });
    expect(missingExam.needsReview).toBe(true);
    expect(missingExam.isValidForTargetRate).toBe(false);
  });

  it('distinguishes saved Statement of Results from saved Certificate', () => {
    const statementOnly = {
      certificateStatus: 'PENDING',
      certificateNumber: null,
      fileUrl: null,
      statementFileUrl: 'https://example.com/statement.pdf',
    };
    expect(hasSavedStatementDocument(statementOnly)).toBe(true);
    expect(hasSavedCertificateDocument(statementOnly, 'COMPLETED')).toBe(false);

    const certSaved = {
      certificateStatus: 'RECEIVED_AT_SCHOOL',
      certificateNumber: 'C123456',
      fileUrl: 'https://example.com/cert.pdf',
      statementFileUrl: null,
    };
    expect(hasSavedStatementDocument(certSaved)).toBe(false);
    expect(hasSavedCertificateDocument(certSaved, 'COMPLETED')).toBe(true);
    expect(hasSavedCertificateDocument(certSaved, 'ABSENT')).toBe(false);
  });
});
