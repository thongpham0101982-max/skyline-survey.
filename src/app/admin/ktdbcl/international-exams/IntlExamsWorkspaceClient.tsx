'use client';
import { confirmDialog } from "@/lib/confirmDialog";

import React, { useEffect, useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import * as XLSX from 'xlsx';
import {
  Award,
  BarChart3,
  Download,
  FileSpreadsheet,
  Filter,
  Globe,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Edit3,
  CheckCircle2,
  Clock,
  ExternalLink,
  Users,
  Layers,
  BookOpen,
  FileText,
  Bell,
  RotateCcw,
  AlertTriangle,
  Target,
} from 'lucide-react';
import {
  EXAM_FAMILY_META,
  EXAM_TYPE_META,
  ExamFamilyCode,
  ExamTypeCode,
} from '@/lib/intl-exams/ruleEngine';
import {
  IntlExamFilterInput,
  deleteIntlExamResultAction,
  getIntlExamsWorkspaceData,
} from './actions';
import SpecializedDashboardsView from './components/SpecializedDashboardsView';
import SpecializedEntryModal from './components/SpecializedEntryModal';
import ImportAndReconcileView from './components/ImportAndReconcileView';
import IntlExamPdfReportModal from './components/IntlExamPdfReportModal';
import IntlExamNotificationModal from './components/IntlExamNotificationModal';
import SsmStudentRosterManager from './components/SsmStudentRosterManager';
import ResultDetailModal from './components/ResultDetailModal';

interface Props {
  initialData: Awaited<ReturnType<typeof getIntlExamsWorkspaceData>>;
}

function buildDefaultFilters(currentAcademicYear: string): IntlExamFilterInput {
  return {
    academicYear: currentAcademicYear || 'ALL',
    semester: 'ALL',
    examMonth: 'ALL',
    campusCode: 'ALL',
    grade: 'ALL',
    className: 'ALL',
    eduSystem: 'ALL',
    examFamily: 'ALL',
    examType: 'ALL',
    search: '',
    needsReviewOnly: false,
  };
}

export default function IntlExamsWorkspaceClient({ initialData }: Props) {
  const searchParams = useSearchParams();
  const [data, setData] = useState(initialData);
  const [isPending, startTransition] = useTransition();

  const currentAcademicYear =
    data.filterOptions?.currentAcademicYear ||
    initialData.filterOptions?.currentAcademicYear ||
    data.filterOptions?.academicYears?.[0] ||
    '';

  const defaultFilters = buildDefaultFilters(currentAcademicYear);

  const [mainTab, setMainTab] = useState<
    'DASHBOARDS' | 'RESULTS_LEDGER' | 'CERTIFICATES_VAULT' | 'IMPORT_RECONCILE'
  >('DASHBOARDS');

  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (
      tabParam === 'DASHBOARDS' ||
      tabParam === 'RESULTS_LEDGER' ||
      tabParam === 'CERTIFICATES_VAULT' ||
      tabParam === 'IMPORT_RECONCILE'
    ) {
      setMainTab(tabParam);
    }
  }, [searchParams]);

  const [filters, setFilters] = useState<IntlExamFilterInput>(() =>
    buildDefaultFilters(
      initialData.filterOptions?.currentAcademicYear ||
        initialData.filterOptions?.academicYears?.[0] ||
        ''
    )
  );

  // Entry modal, PDF Report modal & Notification Hub modal state
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyTargetIds, setNotifyTargetIds] = useState<string[] | undefined>(undefined);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [viewingRecord, setViewingRecord] = useState<any | null>(null);
  const [preselectedStudent, setPreselectedStudent] = useState<any | null>(null);
  const [defaultModalFamily, setDefaultModalFamily] = useState<ExamFamilyCode>('CAMBRIDGE_YLE');
  const [defaultModalExamType, setDefaultModalExamType] = useState<ExamTypeCode | undefined>(undefined);
  const [saveNotice, setSaveNotice] = useState<{
    message: string;
    hiddenByFilter: boolean;
    academicYearText?: string;
    examFamily?: ExamFamilyCode;
  } | null>(null);

  const refreshWorkspace = (nextFilters: IntlExamFilterInput = filters) => {
    startTransition(async () => {
      const fresh = await getIntlExamsWorkspaceData(nextFilters);
      setData(fresh);
    });
  };

  const handleFilterChange = (patch: Partial<IntlExamFilterInput>) => {
    const next = { ...filters, ...patch };
    if (patch.examFamily && patch.examFamily !== filters.examFamily && patch.examType === undefined) {
      next.examType = 'ALL';
    }
    if (patch.examType && patch.examType !== 'ALL' && patch.examFamily === undefined) {
      const meta = EXAM_TYPE_META[patch.examType as ExamTypeCode];
      if (meta && next.examFamily !== meta.family) {
        next.examFamily = meta.family;
      }
    }
    if (
      patch.academicYear !== undefined ||
      patch.campusCode !== undefined ||
      patch.grade !== undefined
    ) {
      const validClasses = (data.filterOptions?.ssmClasses || []).filter((cl) => {
        if (
          next.academicYear &&
          next.academicYear !== 'ALL' &&
          cl.academicYearName !== next.academicYear
        ) {
          return false;
        }
        if (next.campusCode && next.campusCode !== 'ALL' && cl.campusCode !== next.campusCode) {
          return false;
        }
        if (next.grade && next.grade !== 'ALL' && cl.grade !== next.grade) {
          return false;
        }
        return true;
      });
      if (
        next.className &&
        next.className !== 'ALL' &&
        !validClasses.some((cl) => cl.className === next.className)
      ) {
        next.className = 'ALL';
      }
    }
    setFilters(next);
    refreshWorkspace(next);
  };

  const hasActiveFilter =
    filters.academicYear !== defaultFilters.academicYear ||
    filters.semester !== 'ALL' ||
    filters.examMonth !== 'ALL' ||
    filters.campusCode !== 'ALL' ||
    filters.grade !== 'ALL' ||
    filters.className !== 'ALL' ||
    filters.eduSystem !== 'ALL' ||
    filters.examFamily !== 'ALL' ||
    filters.examType !== 'ALL' ||
    Boolean(filters.needsReviewOnly) ||
    Boolean(filters.search);

  const handleResetFilters = () => {
    setFilters(defaultFilters);
    refreshWorkspace(defaultFilters);
  };

  const handleDeleteResult = async (id: string, name: string) => {
    if (!(await confirmDialog(`Bạn có chắc chắn muốn xóa kết quả thi của học sinh "${name}"?`))) return;
    await deleteIntlExamResultAction(id);
    refreshWorkspace();
  };

  const handleExportExcel = () => {
    const exportRows = data.results.map((r, idx) => ({
      STT: idx + 1,
      'Năm học': r.academicYearText,
      'Nhóm kỳ thi': EXAM_FAMILY_META[r.examFamily]?.shortLabel || r.examFamily,
      'Bài thi': EXAM_TYPE_META[r.examType]?.shortLabel || r.examType,
      'Ngày thi': r.examDate ? new Date(r.examDate).toLocaleDateString('vi-VN') : '',
      'Mã HS SSM': r.studentCodeSnapshot || 'Chờ đối soát',
      'Họ và tên học sinh': r.studentNameSnapshot,
      'Cơ sở': r.campusCodeSnapshot || '',
      Khối: r.gradeSnapshot || '',
      Lớp: r.classNameSnapshot || '',
      'Hệ đào tạo': r.eduSystemSnapshot || '',
      'Trạng thái dự thi': r.sittingStatus,
      'Tóm tắt kết quả': `${EXAM_TYPE_META[r.examType]?.shortLabel || r.examType} · ${r.summaryScoreLabel}`,
      'Trạng thái đối chiếu': r.needsReview ? 'Cần đối chiếu' : 'Hợp lệ',
      'Lý do cần đối chiếu': Array.isArray(r.reviewReasons) ? r.reviewReasons.join(' | ') : '',
      'Chi tiết kỹ năng / môn học': (r.skillResults || [])
        .map(
          (s: any) =>
            `${s.componentCode}: ${s.numericScore ?? '-'}${
              s.officialBandCode ? ` (${s.officialBandCode})` : ''
            }`
        )
        .join(' | '),
      'Phiếu điểm (Statement)': r.hasSavedStatement ? 'Đã lưu' : 'Chưa lưu',
      'Chứng chỉ (Certificate)': r.hasSavedCertificate ? 'Đã lưu' : 'Chưa lưu',
      'Trạng thái chứng chỉ': r.certificate?.certificateStatus || '',
      'Số hiệu chứng chỉ': r.certificate?.certificateNumber || '',
      'Đã xác minh Mã HS': r.isStudentVerified ? 'Đã khớp SSM' : 'Lịch sử chờ đối soát',
    }));

    const examScopeTag =
      filters.examType && filters.examType !== 'ALL'
        ? filters.examType
        : filters.examFamily && filters.examFamily !== 'ALL'
        ? filters.examFamily
        : 'TatCa';

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'KetQuaKhaoThiQuocTe');
    XLSX.writeFile(
      wb,
      `SSM_KetQua_${examScopeTag}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const studentsWithResultsCount =
    data.ssmStudentRoster?.filter(
      (s: any) => Array.isArray(s.examResults) && s.examResults.length > 0
    ).length ?? data.denominators.uniqueStudentsCount;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-14">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* ===================================================================
            COMPACT SKY-LINE ACADEMIC LEDGER MASTHEAD + UNIFIED KPI STRIP
           =================================================================== */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-4 sm:p-5 shadow-xs space-y-4 no-print">
          {/* Top Row: Title & Primary Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-bold">
                  <Globe className="w-3.5 h-3.5 text-[#00A19A]" />
                  Khảo thí quốc tế & Chứng chỉ
                </span>
                <span className="text-xs text-slate-500">
                  Cambridge YLE • KET/PET • IELTS • Pearson Edexcel • Cambridge Checkpoint
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mt-1">
                Quản lý chứng chỉ Quốc tế
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNotifyTargetIds(
                    data.results.length > 0 ? data.results.map((r: any) => r.id) : undefined
                  );
                  setNotifyModalOpen(true);
                }}
                className="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Bell className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Thông báo (GVCN • PH • HS)</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                className="px-3 py-2 rounded-xl border border-[#003B3A] bg-[#003B3A] hover:bg-[#004f4d] text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <FileText className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Xuất PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition tabular-nums"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Xuất Excel ({data.results.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setPreselectedStudent(null);
                  setDefaultModalFamily(
                    filters.examFamily && filters.examFamily !== 'ALL'
                      ? (filters.examFamily as ExamFamilyCode)
                      : 'CAMBRIDGE_YLE'
                  );
                  setDefaultModalExamType(
                    filters.examType && filters.examType !== 'ALL'
                      ? (filters.examType as ExamTypeCode)
                      : undefined
                  );
                  setEntryModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-black shadow-2xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Nhập kết quả / chứng chỉ mới</span>
              </button>
            </div>
          </div>

          {/* Middle Row: Unified Ledger Strip (4 Compact KPIs) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] tabular-nums">
            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  1. Số học sinh có kết quả
                </div>
                <div className="text-xl font-black text-[#003B3A] mt-0.5">
                  {studentsWithResultsCount}{' '}
                  <span className="text-xs font-bold text-slate-500">học sinh</span>
                </div>
              </div>
              <div className="p-2 rounded-lg bg-[#F0FDFA] text-[#00736E]">
                <Users className="w-4 h-4" />
              </div>
            </div>

            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  2. Số lượt thi
                </div>
                <div className="text-xl font-black text-[#008B85] mt-0.5">
                  {data.denominators.completedSittingsCount}{' '}
                  <span className="text-xs font-bold text-slate-500">lượt</span>
                  {data.denominators.absentSittingsCount > 0 && (
                    <span className="text-[11px] font-bold text-[#D97706] ml-1.5">
                      (+{data.denominators.absentSittingsCount} vắng)
                    </span>
                  )}
                </div>
                {data.denominators.needsReviewInViewCount > 0 && (
                  <div className="text-[10px] font-semibold text-[#D97706] mt-0.5">
                    {data.denominators.needsReviewInViewCount} lượt cần đối chiếu
                  </div>
                )}
              </div>
              <div className="p-2 rounded-lg bg-[#F0FDFA] text-[#008B85]">
                <BarChart3 className="w-4 h-4" />
              </div>
            </div>

            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  3. Tỷ lệ đạt chuẩn mục tiêu
                </div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {data.denominators.validSittingsForTargetCount > 0
                    ? `${data.denominators.targetMetRate}%`
                    : '—'}
                  <span className="text-xs font-bold text-slate-500 ml-1.5">
                    ({data.denominators.targetMetCount}/{data.denominators.validSittingsForTargetCount} hợp lệ)
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {filters.examType === 'KET'
                    ? 'Chuẩn KET ≥ 120'
                    : filters.examType === 'PET'
                    ? 'Chuẩn PET ≥ 140'
                    : filters.examFamily === 'CAMBRIDGE_MAIN'
                    ? 'KET ≥ 120 · PET ≥ 140'
                    : 'Tính trên lượt kết quả hợp lệ'}
                  {data.denominators.needsReviewInViewCount > 0
                    ? ` · loại trừ ${data.denominators.needsReviewInViewCount} cần đối chiếu`
                    : ''}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-100 text-[#003B3A]">
                <Target className="w-4 h-4" />
              </div>
            </div>

            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  4. Số chứng chỉ đã lưu
                </div>
                <div className="text-xl font-black text-[#059669] mt-0.5">
                  {data.denominators.savedCertificatesCount}{' '}
                  <span className="text-xs font-bold text-slate-500">chứng chỉ</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {data.denominators.savedStatementsCount} phiếu điểm đã lưu
                </div>
              </div>
              <div className="p-2 rounded-lg bg-emerald-50 text-[#059669]">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Bottom Row: Workspace Sub-Tabs & Quick Exam Family Selector */}
          <div className="space-y-2 pt-1">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
              {/* 4 Workspace Sub-Tabs */}
              <div className="flex flex-wrap gap-1.5 bg-[#F8FAFC] p-1 rounded-xl border border-[#E2E8F0]">
                {[
                  {
                    id: 'DASHBOARDS',
                    label: `1. Danh sách HS & Phân tích (${studentsWithResultsCount} HS)`,
                    icon: BarChart3,
                  },
                  {
                    id: 'RESULTS_LEDGER',
                    label: `2. Sổ chi tiết lượt thi (${data.results.length})`,
                    icon: BookOpen,
                  },
                  {
                    id: 'CERTIFICATES_VAULT',
                    label: `3. Kho lưu trữ chứng chỉ (${data.denominators.savedCertificatesCount})`,
                    icon: Award,
                  },
                  {
                    id: 'IMPORT_RECONCILE',
                    label: '4. Import Excel & Quy chuẩn điểm',
                    icon: FileSpreadsheet,
                  },
                ].map((tab) => {
                  const isActive = mainTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMainTab(tab.id as any)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all tabular-nums ${
                        isActive
                          ? 'bg-[#003B3A] text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 ${isActive ? 'text-[#5EEAD4]' : 'text-slate-400'}`}
                      />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Exam Family Pills */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { code: 'ALL', label: 'Tất cả chuẩn' },
                    { code: 'CAMBRIDGE_YLE', label: 'Cambridge YLE' },
                    { code: 'CAMBRIDGE_MAIN', label: 'KET / PET' },
                    { code: 'IELTS', label: 'IELTS' },
                    { code: 'PEARSON_EDEXCEL', label: 'Pearson Edexcel' },
                    { code: 'CAMBRIDGE_CHECKPOINT', label: 'Checkpoint' },
                  ] as const
                ).map((fam) => {
                  const isSelected = (filters.examFamily || 'ALL') === fam.code;
                  return (
                    <button
                      key={fam.code}
                      type="button"
                      onClick={() => handleFilterChange({ examFamily: fam.code })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all border ${
                        isSelected
                          ? 'bg-[#008B85] text-white border-[#008B85] shadow-2xs'
                          : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {fam.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sub-pills ngay bên dưới khi chọn KET / PET hoặc Cambridge YLE + Bộ lọc Cần đối chiếu */}
            {(filters.examFamily === 'CAMBRIDGE_MAIN' ||
              filters.examFamily === 'CAMBRIDGE_YLE' ||
              data.denominators.needsReviewCount > 0 ||
              filters.needsReviewOnly) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#F1F5F9]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {filters.examFamily === 'CAMBRIDGE_MAIN' && (
                    <>
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">
                        Chọn bài thi KET/PET:
                      </span>
                      {(
                        [
                          { code: 'ALL', label: 'Tất cả KET/PET' },
                          { code: 'KET', label: 'KET (A2 Key)' },
                          { code: 'PET', label: 'PET (B1 Preliminary)' },
                        ] as const
                      ).map((opt) => {
                        const active = (filters.examType || 'ALL') === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => handleFilterChange({ examType: opt.code })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition ${
                              active
                                ? 'bg-[#003B3A] text-white border-[#003B3A] shadow-2xs'
                                : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-white hover:border-[#008B85]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </>
                  )}

                  {filters.examFamily === 'CAMBRIDGE_YLE' && (
                    <>
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">
                        Chọn cấp độ YLE:
                      </span>
                      {(
                        [
                          { code: 'ALL', label: 'Tất cả YLE' },
                          { code: 'STARTERS', label: 'Starters' },
                          { code: 'MOVERS', label: 'Movers' },
                          { code: 'FLYERS', label: 'Flyers' },
                        ] as const
                      ).map((opt) => {
                        const active = (filters.examType || 'ALL') === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => handleFilterChange({ examType: opt.code })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition ${
                              active
                                ? 'bg-[#003B3A] text-white border-[#003B3A] shadow-2xs'
                                : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-white hover:border-[#008B85]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>

                {/* Bộ lọc Cần đối chiếu */}
                <button
                  type="button"
                  onClick={() =>
                    handleFilterChange({ needsReviewOnly: !filters.needsReviewOnly })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold border transition tabular-nums ${
                    filters.needsReviewOnly
                      ? 'bg-[#D97706] text-white border-[#D97706] shadow-2xs'
                      : data.denominators.needsReviewCount > 0
                      ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                      : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50'
                  }`}
                  title="Lọc các bản ghi chưa rõ bài thi hoặc lệch thang điểm để đối chiếu phiếu gốc"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Cần đối chiếu ({data.denominators.needsReviewCount})</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================
            COMPACT MULTI-DIMENSIONAL FILTER BAR
           =================================================================== */}
        {saveNotice && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 shadow-2xs no-print ${
              saveNotice.hiddenByFilter
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  saveNotice.hiddenByFilter ? 'text-[#D97706]' : 'text-[#059669]'
                }`}
              />
              <span>{saveNotice.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {saveNotice.hiddenByFilter && (
                <button
                  type="button"
                  onClick={() => {
                    const next: IntlExamFilterInput = {
                      ...defaultFilters,
                      academicYear: saveNotice.academicYearText || defaultFilters.academicYear,
                      examFamily: 'ALL',
                    };
                    setFilters(next);
                    refreshWorkspace(next);
                    setSaveNotice(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#004f4d] text-white font-bold transition"
                >
                  Chuyển bộ lọc để xem ngay
                </button>
              )}
              <button
                type="button"
                onClick={() => setSaveNotice(null)}
                className="px-2 py-1 rounded-lg hover:bg-black/5 font-semibold"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 sm:p-4 shadow-xs space-y-2.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Filter className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Bộ lọc kết quả khảo thí (Năm học • Kỳ học • Tháng • Cơ sở • Khối • Lớp • Kỳ thi)</span>
            </div>
            <div className="flex items-center gap-2">
              {isPending && (
                <span className="text-xs font-bold text-[#008B85]">
                  Đang đồng bộ dữ liệu...
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  handleFilterChange({ needsReviewOnly: !filters.needsReviewOnly })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition tabular-nums ${
                  filters.needsReviewOnly
                    ? 'bg-[#D97706] text-white border-[#D97706]'
                    : data.denominators.needsReviewCount > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                    : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Cần đối chiếu ({data.denominators.needsReviewCount})</span>
              </button>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Đặt lại bộ lọc</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Năm học
              </label>
              <select
                value={filters.academicYear}
                onChange={(e) => handleFilterChange({ academicYear: e.target.value })}
                disabled={(data.filterOptions.academicYears || []).length <= 1}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC] disabled:text-slate-700 tabular-nums"
              >
                {data.filterOptions.academicYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Kỳ học
              </label>
              <select
                value={filters.semester || 'ALL'}
                onChange={(e) => handleFilterChange({ semester: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả kỳ học</option>
                <option value="HK1">Học kỳ I (T8–T12)</option>
                <option value="HK2">Học kỳ II (T1–T5)</option>
                <option value="SUMMER">Học kỳ Hè (T6–T7)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tháng thi
              </label>
              <select
                value={filters.examMonth || 'ALL'}
                onChange={(e) => handleFilterChange({ examMonth: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC] tabular-nums"
              >
                <option value="ALL">Tất cả tháng</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                  <option key={m} value={String(m)}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cơ sở
              </label>
              <select
                value={filters.campusCode}
                onChange={(e) => handleFilterChange({ campusCode: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả cơ sở</option>
                {data.filterOptions.campuses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Khối
              </label>
              <select
                value={filters.grade}
                onChange={(e) => handleFilterChange({ grade: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC] tabular-nums"
              >
                <option value="ALL">Tất cả khối</option>
                {data.filterOptions.grades.map((g) => (
                  <option key={g} value={g}>
                    Khối {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Lớp
              </label>
              <select
                value={filters.className}
                onChange={(e) => handleFilterChange({ className: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả lớp</option>
                {data.filterOptions.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    Lớp {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Hệ đào tạo
              </label>
              <select
                value={filters.eduSystem}
                onChange={(e) => handleFilterChange({ eduSystem: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả hệ học</option>
                {data.filterOptions.eduSystems.map((ed) => (
                  <option key={ed} value={ed}>
                    {ed}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nhóm kỳ thi
              </label>
              <select
                value={filters.examFamily}
                onChange={(e) => handleFilterChange({ examFamily: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả nhóm thi</option>
                {(Object.keys(EXAM_FAMILY_META) as ExamFamilyCode[]).map((f) => (
                  <option key={f} value={f}>
                    {EXAM_FAMILY_META[f].shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Bài thi cụ thể
              </label>
              <select
                value={filters.examType}
                onChange={(e) => handleFilterChange({ examType: e.target.value })}
                className="w-full px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-bold bg-[#F8FAFC]"
              >
                <option value="ALL">Tất cả bài thi</option>
                {Object.values(EXAM_TYPE_META)
                  .filter(
                    (t) =>
                      !filters.examFamily ||
                      filters.examFamily === 'ALL' ||
                      t.family === filters.examFamily
                  )
                  .map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.shortLabel}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tìm học sinh / Mã HS
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={filters.search || ''}
                  onChange={(e) => handleFilterChange({ search: e.target.value })}
                  placeholder="Tên HS, Mã SKL..."
                  className="w-full pl-2.5 pr-7 py-1.5 rounded-xl border border-[#E2E8F0] text-xs bg-[#F8FAFC]"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2" />
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================
            TAB 1: STUDENT RESULTS ROSTER + 5 SPECIALIZED DASHBOARDS
           =================================================================== */}
        {mainTab === 'DASHBOARDS' && (
          <div className="space-y-4">
            <SsmStudentRosterManager
              roster={data.ssmStudentRoster || []}
              ssmClasses={data.filterOptions?.ssmClasses || []}
              onAddExamForStudent={(student) => {
                setEditingRecord(null);
                setPreselectedStudent(student || null);
                setDefaultModalFamily(
                  filters.examFamily && filters.examFamily !== 'ALL'
                    ? (filters.examFamily as ExamFamilyCode)
                    : 'CAMBRIDGE_YLE'
                );
                setDefaultModalExamType(
                  filters.examType && filters.examType !== 'ALL'
                    ? (filters.examType as ExamTypeCode)
                    : undefined
                );
                setEntryModalOpen(true);
              }}
              onViewExamResult={(resultRecord) => {
                setViewingRecord(resultRecord);
              }}
              onEditExamResult={(resultRecord) => {
                setPreselectedStudent(null);
                setEditingRecord(resultRecord);
                setEntryModalOpen(true);
              }}
              onNotifyResults={(resultIds) => {
                setNotifyTargetIds(resultIds);
                setNotifyModalOpen(true);
              }}
              onRefresh={() => refreshWorkspace()}
            />

            <SpecializedDashboardsView
              activeFamilyFilter={filters.examFamily || 'ALL'}
              activeExamTypeFilter={filters.examType || 'ALL'}
              yleAnalytics={data.yleAnalytics}
              camMainAnalytics={data.camMainAnalytics}
              ieltsAnalytics={data.ieltsAnalytics}
              pearsonAnalytics={data.pearsonAnalytics}
              checkpointAnalytics={data.checkpointAnalytics}
              comparativeReports={data.comparativeReports}
              onUpdateTargetClick={() => setMainTab('IMPORT_RECONCILE')}
            />
          </div>
        )}

        {/* ===================================================================
            TAB 2: DETAILED RESULTS & SKILL/SUBJECT LEDGER
           =================================================================== */}
        {mainTab === 'RESULTS_LEDGER' && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Sổ quản lý kết quả tổng & Các thành phần kỹ năng / môn học ({data.results.length}{' '}
                  lượt thi)
                </h3>
                <p className="text-xs text-slate-500">
                  Hiển thị cấu trúc điểm chuyên biệt của từng bài thi (Khiên RW-L-S, Cambridge Scale
                  4 kỹ năng, Band IELTS, Điểm & Mức P1–P3 Pearson, Điểm & Band 0–50 Checkpoint).
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead className="bg-[#003B3A] border-b border-[#003B3A] text-left">
                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                    <th className="py-3 px-3 text-teal-100">Năm học</th>
                    <th className="py-3 px-3 text-white">Bài thi</th>
                    <th className="py-3 px-3 text-white">Học sinh & Liên thông SSM</th>
                    <th className="py-3 px-3 text-teal-100">Lớp / Cơ sở</th>
                    <th className="py-3 px-3 text-[#5EEAD4]">Kết quả tổng / Xếp loại</th>
                    <th className="py-3 px-3 text-teal-100">Chi tiết từng kỹ năng / môn học</th>
                    <th className="py-3 px-3 text-white text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                  {data.results.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 px-4 text-center text-slate-500">
                        Chưa có bản ghi kết quả thi nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    data.results.slice(0, 250).map((r) => {
                      const typeMeta = EXAM_TYPE_META[r.examType];
                      return (
                        <tr
                          key={r.id}
                          className="transition-colors align-middle hover:bg-[#F8FAFC]"
                        >
                          <td className="py-3 px-3 align-middle font-bold text-slate-700 whitespace-nowrap">
                            {r.academicYearText}
                          </td>
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                                typeMeta?.badgeColor ||
                                'bg-slate-100 text-slate-800 border-slate-200'
                              }`}
                            >
                              {typeMeta?.shortLabel || r.examType}
                            </span>
                          </td>
                          <td className="py-3 px-3 align-middle">
                            <div className="font-extrabold text-slate-900">
                              {r.studentNameSnapshot}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {r.isStudentVerified ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#059669] bg-emerald-50 px-1.5 py-0.5 rounded">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Mã HS: {r.studentCodeSnapshot}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D97706] bg-amber-50 px-1.5 py-0.5 rounded">
                                  <Clock className="w-3 h-3" />
                                  Lịch sử (Chờ đối soát)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <div className="font-bold text-slate-800">
                              Lớp {r.classNameSnapshot || '-'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.campusCodeSnapshot || '-'} • Khối {r.gradeSnapshot || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-middle">
                            {r.sittingStatus === 'ABSENT' ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-[#E11D48] font-bold text-[11px]">
                                Vắng thi (ABSENT)
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setViewingRecord(r)}
                                className="text-left group cursor-pointer"
                                title="Bấm để xem điểm thành phần, ngày thi và tệp đính kèm"
                              >
                                <div className="font-black text-[#003B3A] group-hover:text-[#008B85] group-hover:underline">
                                  {typeMeta?.shortLabel || r.examType} · {r.summaryScoreLabel}
                                </div>
                                {r.needsReview && (
                                  <div className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                    <AlertTriangle className="w-3 h-3 text-[#D97706]" />
                                    <span>
                                      {Array.isArray(r.reviewReasons) && r.reviewReasons[0]
                                        ? r.reviewReasons[0]
                                        : 'Cần đối chiếu phiếu gốc'}
                                    </span>
                                  </div>
                                )}
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3 align-middle">
                            {r.skillResults && r.skillResults.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {r.skillResults.map((sk: any) => (
                                  <span
                                    key={sk.id}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                      sk.isLowPerformance
                                        ? 'bg-rose-50 text-[#E11D48] border-rose-200'
                                        : sk.isHighOutstanding
                                        ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                        : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0]'
                                    }`}
                                  >
                                    <strong>{sk.componentCode}:</strong> {sk.numericScore}
                                    {sk.officialBandCode &&
                                    !String(sk.officialBandCode).includes('SHIELD') &&
                                    !String(sk.officialBandCode).includes('BAND_')
                                      ? ` (${sk.officialBandCode})`
                                      : ''}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] italic text-slate-400">
                                Bản ghi lịch sử chỉ có Overall
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifyTargetIds([r.id]);
                                  setNotifyModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg hover:bg-amber-50 text-[#D97706]"
                                title="Thông báo & Liên lạc tới GVCN, Phụ huynh và Học sinh"
                              >
                                <Bell className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRecord(r);
                                  setEntryModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                                title="Chỉnh sửa kết quả & chứng chỉ"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteResult(r.id, r.studentNameSnapshot)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-[#E11D48]"
                                title="Xóa bản ghi"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 3: CERTIFICATES VAULT
           =================================================================== */}
        {mainTab === 'CERTIFICATES_VAULT' && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Kho lưu trữ chứng chỉ & Bảng điểm chính thức (Statement of Results / TRF Vault)
                </h3>
                <p className="text-xs text-slate-500">
                  Theo dõi trạng thái nhận chứng chỉ tại trường, bàn giao cho học sinh/phụ huynh và
                  lưu trữ liên kết bản scan minh chứng.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead className="bg-[#003B3A] border-b border-[#003B3A] text-left">
                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                    <th className="py-3 px-3 text-teal-100">Năm học</th>
                    <th className="py-3 px-3 text-white">Bài thi</th>
                    <th className="py-3 px-3 text-white">Học sinh</th>
                    <th className="py-3 px-3 text-[#5EEAD4]">Kết quả đạt được</th>
                    <th className="py-3 px-3 text-teal-100">Số hiệu chứng chỉ / TRF</th>
                    <th className="py-3 px-3 text-[#5EEAD4]">Phiếu điểm (Statement)</th>
                    <th className="py-3 px-3 text-[#5EEAD4]">Chứng chỉ (Certificate)</th>
                    <th className="py-3 px-3 text-white text-right">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                  {data.results.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 px-4 text-center text-slate-500">
                        Chưa có hồ sơ chứng chỉ nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    data.results.slice(0, 200).map((r) => {
                      const typeMeta = EXAM_TYPE_META[r.examType];
                      return (
                        <tr
                          key={r.id}
                          className="transition-colors align-middle hover:bg-[#F8FAFC]"
                        >
                          <td className="py-3 px-3 align-middle font-bold text-slate-700">
                            {r.academicYearText}
                          </td>
                          <td className="py-3 px-3 align-middle font-bold whitespace-nowrap">
                            {typeMeta?.shortLabel || r.examType}
                          </td>
                          <td className="py-3 px-3 align-middle">
                            <div className="font-extrabold text-slate-900">
                              {r.studentNameSnapshot}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Lớp {r.classNameSnapshot || '-'} ({r.campusCodeSnapshot || '-'})
                            </div>
                          </td>
                          <td className="py-3 px-3 align-middle">
                            <button
                              type="button"
                              onClick={() => setViewingRecord(r)}
                              className="text-left font-bold text-[#003B3A] hover:text-[#008B85] hover:underline cursor-pointer"
                              title="Xem chi tiết phiếu điểm và chứng chỉ"
                            >
                              {typeMeta?.shortLabel || r.examType} · {r.summaryScoreLabel}
                            </button>
                          </td>
                          <td className="py-3 px-3 align-middle font-mono text-slate-700">
                            {r.certificate?.certificateNumber || 'Chưa cập nhật'}
                          </td>
                          <td className="py-3 px-3 align-middle">
                            {r.hasSavedStatement && r.certificate?.statementFileUrl ? (
                              <a
                                href={r.certificate.statementFileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-bold hover:bg-teal-100"
                              >
                                <span>Đã lưu · Xem</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-semibold">
                                Chưa lưu
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 align-middle">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {r.hasSavedCertificate ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#059669] border border-emerald-200 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Đã lưu</span>
                                </span>
                              ) : r.certificate?.certificateStatus === 'NOT_AWARDED' ? (
                                <span className="px-2 py-0.5 rounded-md bg-rose-50 text-[#E11D48] border border-rose-200 text-[11px] font-bold">
                                  Không cấp
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                                  Chưa lưu
                                </span>
                              )}
                              {r.certificate?.fileUrl && (
                                <a
                                  href={r.certificate.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[#008B85] text-[11px] font-bold hover:underline"
                                >
                                  <span>Xem scan</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-middle text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setPreselectedStudent(null);
                                setEditingRecord(r);
                                setEntryModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
                            >
                              Cập nhật
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 4: EXCEL IMPORT & STUDENT RECONCILIATION
           =================================================================== */}
        {mainTab === 'IMPORT_RECONCILE' && (
          <ImportAndReconcileView
            unverifiedResults={data.unverifiedResults}
            recentBatches={data.recentBatches}
            ruleSets={data.ruleSets}
            onRefresh={() => refreshWorkspace()}
          />
        )}
      </div>

      {/* Specialized Entry Modal */}
      <SpecializedEntryModal
        isOpen={entryModalOpen}
        onClose={() => {
          setEntryModalOpen(false);
          setPreselectedStudent(null);
        }}
        editingRecord={editingRecord}
        preselectedStudent={preselectedStudent}
        defaultExamFamily={defaultModalFamily}
        defaultExamType={defaultModalExamType}
        defaultAcademicYear={currentAcademicYear}
        ssmCampuses={data.filterOptions.ssmCampuses || []}
        ssmClasses={data.filterOptions.ssmClasses || []}
        onSaved={(meta) => {
          refreshWorkspace();
          if (meta) {
            const hiddenByYear =
              Boolean(filters.academicYear) &&
              filters.academicYear !== 'ALL' &&
              filters.academicYear !== meta.academicYearText;
            const hiddenByFamily =
              Boolean(filters.examFamily) &&
              filters.examFamily !== 'ALL' &&
              filters.examFamily !== meta.examFamily;
            const hiddenByType =
              Boolean(filters.examType) &&
              filters.examType !== 'ALL' &&
              filters.examType !== meta.examType;
            const hiddenByFilter = hiddenByYear || hiddenByFamily || hiddenByType;
            const examLabel = EXAM_TYPE_META[meta.examType]?.shortLabel || meta.examType;
            setSaveNotice({
              message: hiddenByFilter
                ? `Đã ${meta.isEdit ? 'cập nhật' : 'lưu'} kết quả ${examLabel} của ${meta.studentName} (${meta.academicYearText}). Lưu ý: bản ghi đang nằm ngoài bộ lọc hiện tại.`
                : `Đã ${meta.isEdit ? 'cập nhật' : 'lưu'} thành công kết quả ${examLabel} cho học sinh ${meta.studentName} (${meta.academicYearText}).`,
              hiddenByFilter,
              academicYearText: meta.academicYearText,
              examFamily: meta.examFamily,
            });
          }
        }}
      />

      {/* Result Detail Modal (Score breakdown, exam date, separated Statement & Certificate) */}
      <ResultDetailModal
        record={viewingRecord}
        onClose={() => setViewingRecord(null)}
        onEdit={(rec) => {
          setPreselectedStudent(null);
          setEditingRecord(rec);
          setEntryModalOpen(true);
        }}
      />

      {/* PDF Report Export Modal (Month / Semester / Academic Year) */}
      <IntlExamPdfReportModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        allResults={data.results || []}
        filterOptions={data.filterOptions}
        defaultAcademicYear={filters.academicYear}
        defaultSemester={filters.semester}
        defaultMonth={filters.examMonth}
        defaultCampus={filters.campusCode}
        defaultGrade={filters.grade}
        defaultClass={filters.className}
        defaultExamFamily={filters.examFamily}
        defaultExamType={filters.examType}
        defaultNeedsReviewOnly={filters.needsReviewOnly}
      />

      {/* 3-Channel Notification & Communication Hub Modal (GVCN • Parent • Student) */}
      <IntlExamNotificationModal
        isOpen={notifyModalOpen}
        onClose={() => setNotifyModalOpen(false)}
        targetResultIds={notifyTargetIds}
        onSent={() => refreshWorkspace()}
      />
    </div>
  );
}
