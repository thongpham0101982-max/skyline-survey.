'use client';

import React from 'react';
import {
  X,
  Award,
  FileText,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Edit3,
  Clock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  EXAM_FAMILY_META,
  EXAM_TYPE_META,
  formatCamCefrLabel,
  formatCamGradeShortLabel,
  hasSavedCertificateDocument,
  hasSavedStatementDocument,
} from '@/lib/intl-exams/ruleEngine';

interface Props {
  record: any | null;
  onClose: () => void;
  onEdit: (record: any) => void;
}

const CERT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Đang chờ chứng chỉ gốc',
  RECEIVED_AT_SCHOOL: 'Đã về trường',
  ISSUED_TO_STUDENT: 'Đã bàn giao học sinh',
  DIGITAL_VERIFIED: 'Đã xác thực bản số',
  NOT_AWARDED: 'Không cấp chứng chỉ',
};

export default function ResultDetailModal({ record, onClose, onEdit }: Props) {
  if (!record) return null;

  const typeMeta = EXAM_TYPE_META[record.examType as keyof typeof EXAM_TYPE_META];
  const familyMeta = EXAM_FAMILY_META[record.examFamily as keyof typeof EXAM_FAMILY_META];
  const hasStatement =
    record.hasSavedStatement !== undefined
      ? Boolean(record.hasSavedStatement)
      : hasSavedStatementDocument(record.certificate);
  const hasCertificate =
    record.hasSavedCertificate !== undefined
      ? Boolean(record.hasSavedCertificate)
      : hasSavedCertificateDocument(record.certificate, record.sittingStatus);
  const needsReview = Boolean(record.needsReview);
  const reviewReasons: string[] = Array.isArray(record.reviewReasons) ? record.reviewReasons : [];

  const formattedExamDate = record.examDate
    ? new Date(record.examDate).toLocaleDateString('vi-VN')
    : record.examMonth
    ? `Tháng ${record.examMonth}/${record.academicYearText || ''}`
    : 'Chưa cập nhật ngày thi';

  const formattedIssueDate = record.certificate?.issueDate
    ? new Date(record.certificate.issueDate).toLocaleDateString('vi-VN')
    : 'Chưa cập nhật';

  const certStatusCode = record.certificate?.certificateStatus || 'PENDING';
  const certStatusLabel = CERT_STATUS_LABELS[certStatusCode] || certStatusCode;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden tabular-nums"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 bg-[#003B3A] text-white px-5 py-4 flex items-start justify-between gap-4 border-b border-[#002E2D]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#5EEAD4]">
              <span>{familyMeta?.shortLabel || record.examFamily}</span>
              <span>•</span>
              <span>Năm học {record.academicYearText}</span>
            </div>
            <h3 className="text-base font-extrabold text-white mt-0.5 truncate">
              {typeMeta?.shortLabel || record.examType} · {record.summaryScoreLabel}
            </h3>
            <div className="text-xs text-teal-100/90 mt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-white">
                <UserCheck className="w-3.5 h-3.5 text-[#5EEAD4]" />
                {record.studentNameSnapshot}
              </span>
              {record.studentCodeSnapshot && (
                <span className="font-mono text-teal-200">({record.studentCodeSnapshot})</span>
              )}
              <span>•</span>
              <span>
                Lớp {record.classNameSnapshot || '-'} · {record.campusCodeSnapshot || '-'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition shrink-0"
            title="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-5 space-y-4 text-xs">
          {/* Cảnh báo Cần đối chiếu */}
          {needsReview && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>Bản ghi Cần đối chiếu — Chưa tính vào tỷ lệ đạt chuẩn mục tiêu</span>
                </div>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-amber-900/90 font-medium">
                {reviewReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
              <div className="text-[11px] text-amber-800 pt-1 border-t border-amber-200/80">
                Dữ liệu gốc đang được giữ nguyên. Vui lòng kiểm tra phiếu điểm gốc của Cambridge rồi bấm{' '}
                <strong>Chỉnh sửa & đối chiếu</strong> để cập nhật bài thi hoặc điểm số chính xác.
              </div>
            </div>
          )}

          {/* Thông tin lượt thi & Ngày thi */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Bài thi cụ thể</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {typeMeta?.shortLabel || record.examType}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Ngày thi</div>
              <div className="font-bold text-slate-900 mt-0.5 inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#008B85]" />
                <span>{formattedExamDate}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-500">Trạng thái dự thi</div>
              <div className="font-bold mt-0.5">
                {record.sittingStatus === 'ABSENT' ? (
                  <span className="text-[#E11D48]">Vắng thi</span>
                ) : needsReview ? (
                  <span className="text-[#D97706]">Cần đối chiếu</span>
                ) : (
                  <span className="text-[#059669]">Kết quả hợp lệ</span>
                )}
              </div>
            </div>
            {record.examFamily === 'CAMBRIDGE_MAIN' && (
              <>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Overall Score</div>
                  <div className="font-black text-[#003B3A] text-sm mt-0.5">
                    {record.camOverallScale ?? '-'} điểm
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Grade / Xếp loại</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {formatCamGradeShortLabel(record.camOfficialGrade) || '-'}
                    {record.camOfficialStatement ? (
                      <span className="block text-[11px] font-normal text-slate-500">
                        Phiếu gốc: {record.camOfficialStatement}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">Trình độ CEFR</div>
                  <div className="font-black text-[#008B85] text-sm mt-0.5">
                    {formatCamCefrLabel(record.camCefrLevel) || '-'}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Điểm thành phần theo phiếu gốc */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-[#003B3A]">
                Điểm thành phần theo phiếu gốc
              </h4>
              {record.camCalculatedAverage !== null && record.camCalculatedAverage !== undefined && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Trung bình 4 kỹ năng: <strong>{record.camCalculatedAverage}</strong>
                </span>
              )}
            </div>

            {Array.isArray(record.skillResults) && record.skillResults.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {record.skillResults.map((sk: any) => (
                  <div
                    key={sk.id || sk.componentCode}
                    className={`rounded-xl border p-3 ${
                      sk.isLowPerformance
                        ? 'bg-rose-50/70 border-rose-200'
                        : sk.isHighOutstanding
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-slate-600 truncate">
                      {sk.componentName || sk.componentCode}
                    </div>
                    <div className="text-base font-black text-slate-900 mt-0.5">
                      {sk.numericScore ?? '-'}
                      {sk.maxNumericScore ? (
                        <span className="text-[11px] font-semibold text-slate-400">
                          {' '}
                          / {sk.maxNumericScore}
                        </span>
                      ) : null}
                    </div>
                    {sk.officialBandLabel && (
                      <div className="text-[11px] text-slate-500 mt-0.5">{sk.officialBandLabel}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-3.5 py-3 text-[11px] text-slate-500">
                Bản ghi chỉ lưu điểm tổng (Overall), chưa có điểm thành phần từng kỹ năng.
              </div>
            )}
          </div>

          {/* Tách riêng Phiếu điểm và Chứng chỉ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Phiếu điểm (Statement of Results / TRF) */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-extrabold text-[#003B3A]">
                  <FileText className="w-4 h-4 text-[#008B85]" />
                  <span>Phiếu điểm (Statement of Results)</span>
                </div>
                {hasStatement ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#059669] border border-emerald-200 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    Đã lưu
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                    <Clock className="w-3 h-3" />
                    Chưa lưu
                  </span>
                )}
              </div>

              <div className="text-[11px] text-slate-600 space-y-1">
                <div>
                  Số báo danh / Candidate:{' '}
                  <strong className="font-mono text-slate-800">
                    {record.certificate?.candidateNumber || 'Chưa cập nhật'}
                  </strong>
                </div>
                <div>
                  Mã trung tâm (Center):{' '}
                  <strong className="font-mono text-slate-800">
                    {record.certificate?.centerNumber || 'Chưa cập nhật'}
                  </strong>
                </div>
              </div>

              {hasStatement ? (
                <a
                  href={record.certificate.statementFileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-teal-100 text-[#00736E] border border-teal-200 font-bold transition"
                >
                  <span>Mở tệp Phiếu điểm</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="text-[11px] text-slate-400 italic">
                  Chưa đính kèm tệp Phiếu điểm gốc.
                </div>
              )}
            </div>

            {/* 2. Chứng chỉ (Certificate) */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-extrabold text-[#003B3A]">
                  <Award className="w-4 h-4 text-[#059669]" />
                  <span>Chứng chỉ (Certificate)</span>
                </div>
                {hasCertificate ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#059669] border border-emerald-200 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    Đã lưu
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                    <Clock className="w-3 h-3" />
                    Chưa lưu
                  </span>
                )}
              </div>

              <div className="text-[11px] text-slate-600 space-y-1">
                <div>
                  Trạng thái:{' '}
                  <strong className="text-slate-900">{certStatusLabel}</strong>
                </div>
                <div>
                  Số hiệu chứng chỉ:{' '}
                  <strong className="font-mono text-slate-800">
                    {record.certificate?.certificateNumber || 'Chưa cập nhật'}
                  </strong>
                </div>
                <div>
                  Ngày cấp: <strong className="text-slate-800">{formattedIssueDate}</strong>
                </div>
              </div>

              {record.certificate?.fileUrl ? (
                <a
                  href={record.certificate.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#059669] border border-emerald-200 font-bold transition"
                >
                  <span>Mở tệp Chứng chỉ</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="text-[11px] text-slate-400 italic">
                  Chưa đính kèm tệp bản scan Chứng chỉ.
                </div>
              )}
            </div>
          </div>

          {record.remarks && (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5">
              <div className="text-[11px] font-semibold text-slate-500 mb-1">
                Ghi chú chuyên môn / Đối soát
              </div>
              <div className="text-xs text-slate-800">{record.remarks}</div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-5 py-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(record);
            }}
            className="px-4 py-2 rounded-xl bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{needsReview ? 'Chỉnh sửa & đối chiếu' : 'Chỉnh sửa kết quả & tệp đính kèm'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
