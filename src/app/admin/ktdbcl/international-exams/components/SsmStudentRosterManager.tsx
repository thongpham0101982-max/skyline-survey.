'use client';
import { confirmDialog } from "@/lib/confirmDialog";
import { notify } from "@/lib/notify";

import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  Bell,
  ChevronLeft,
  ChevronRight,
  X,
  Save,
  Loader2,
  UserCheck,
  Award,
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { EXAM_TYPE_META } from '@/lib/intl-exams/ruleEngine';
import {
  updateSsmStudentForIntlWorkspaceAction,
  deleteSsmStudentOrResultsForIntlWorkspaceAction,
  bulkDeleteIntlExamStudentsOrResultsAction,
  deleteIntlExamResultAction,
} from '../actions';

interface Props {
  roster?: any[];
  students?: any[];
  totalCount?: number;
  ssmClasses: Array<{
    id: string;
    classCode: string;
    className: string;
    grade: string;
    campusId: string;
    campusCode: string;
    campusName: string;
    academicYearName: string;
    educationSystem: string;
    studentCount?: number;
  }>;
  onAddExamForStudent: (student?: any) => void;
  onViewExamResult?: (result: any) => void;
  onEditExamResult: (result: any) => void;
  onNotifyResults: (resultIds: string[]) => void;
  onRefresh: () => void;
}

export default function SsmStudentRosterManager({
  roster,
  students,
  ssmClasses = [],
  onAddExamForStudent,
  onViewExamResult,
  onEditExamResult,
  onNotifyResults,
  onRefresh,
}: Props) {
  // Strictly display ONLY students who have entered international exam results
  const studentsWithResults = useMemo(() => {
    const raw = roster && roster.length > 0 ? roster : students || [];
    return raw.filter((s) => Array.isArray(s.examResults) && s.examResults.length > 0);
  }, [roster, students]);

  const totalResultsCount = useMemo(
    () =>
      studentsWithResults.reduce(
        (sum, s) => sum + (Array.isArray(s.examResults) ? s.examResults.length : 0),
        0
      ),
    [studentsWithResults]
  );

  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [examTypeFilter, setExamTypeFilter] = useState<string>('ALL');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [expandedStudentIds, setExpandedStudentIds] = useState<Record<string, boolean>>({});

  // Edit Student Info Modal state
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editClassId, setEditClassId] = useState('');
  const [savingStudent, setSavingStudent] = useState(false);

  const availableExamTypes = useMemo(() => {
    const set = new Set<string>();
    for (const st of studentsWithResults) {
      for (const er of st.examResults || []) {
        if (er.examType) set.add(er.examType);
      }
    }
    return Array.from(set);
  }, [studentsWithResults]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentsWithResults.filter((st) => {
      if (examTypeFilter !== 'ALL') {
        const hasType = (st.examResults || []).some((er: any) => er.examType === examTypeFilter);
        if (!hasType) return false;
      }
      if (!q) return true;
      const certMatch = (st.examResults || []).some(
        (er: any) =>
          String(er.summaryScoreLabel || '').toLowerCase().includes(q) ||
          String(er.certificate?.certificateNumber || '').toLowerCase().includes(q)
      );
      return (
        String(st.studentName || '').toLowerCase().includes(q) ||
        String(st.studentCode || '').toLowerCase().includes(q) ||
        String(st.className || '').toLowerCase().includes(q) ||
        String(st.campusCode || '').toLowerCase().includes(q) ||
        certMatch
      );
    });
  }, [studentsWithResults, searchQuery, examTypeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, safePage, pageSize]);

  const allOnPageSelected =
    pageItems.length > 0 && pageItems.every((s) => selectedStudentIds.includes(s.id));

  const handleToggleSelectPage = () => {
    if (allOnPageSelected) {
      const pageIds = new Set(pageItems.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const next = new Set(selectedStudentIds);
      for (const s of pageItems) next.add(s.id);
      setSelectedStudentIds(Array.from(next));
    }
  };

  const handleToggleOne = (studentId: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const openEditStudentModal = (student: any) => {
    setEditingStudent(student);
    setEditCode(student.studentCode || '');
    setEditName(student.studentName || '');
    setEditClassId(student.classId || '');
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    if (!editName.trim() || !editCode.trim()) {
      notify('Vui lòng nhập đầy đủ Họ và tên học sinh và Mã HS.');
      return;
    }
    setSavingStudent(true);
    try {
      await updateSsmStudentForIntlWorkspaceAction({
        studentId: editingStudent.id,
        studentCode: editCode,
        studentName: editName,
        classId: editClassId || undefined,
      });
      setEditingStudent(null);
      onRefresh();
    } catch (err: any) {
      notify(err?.message || 'Không thể cập nhật thông tin học sinh.');
    } finally {
      setSavingStudent(false);
    }
  };

  const handleDeleteStudentResults = async (student: any) => {
    const count = Array.isArray(student.examResults) ? student.examResults.length : 0;
    const confirmed = (await confirmDialog(`Xóa ${count} kết quả khảo thí quốc tế của học sinh "${student.studentName}" (${student.studentCode})?`));
    if (!confirmed) return;
    setBusyId(student.id);
    try {
      await deleteSsmStudentOrResultsForIntlWorkspaceAction({
        studentId: student.id,
        mode: 'RESULTS_ONLY',
      });
      setSelectedStudentIds((prev) => prev.filter((id) => id !== student.id));
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSingleExamResult = async (
    resultId: string,
    studentName: string,
    examType: string
  ) => {
    if (
      !(await confirmDialog(`Bạn có chắc chắn muốn xóa kết quả bài thi ${examType} của học sinh "${studentName}"?`))
    ) {
      return;
    }
    setBusyId(resultId);
    try {
      await deleteIntlExamResultAction(resultId);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDeleteResults = async () => {
    if (selectedStudentIds.length === 0) return;
    if (
      !(await confirmDialog(`Xóa toàn bộ kết quả khảo thí quốc tế của ${selectedStudentIds.length} học sinh đang chọn?`))
    )
      return;

    setBusyId('BULK');
    try {
      await bulkDeleteIntlExamStudentsOrResultsAction({
        studentIds: selectedStudentIds,
        mode: 'RESULTS_ONLY',
      });
      setSelectedStudentIds([]);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const selectedStudentsObjects = useMemo(
    () => studentsWithResults.filter((s) => selectedStudentIds.includes(s.id)),
    [studentsWithResults, selectedStudentIds]
  );

  const selectedResultIds = useMemo(
    () => selectedStudentsObjects.flatMap((s) => (s.examResults || []).map((r: any) => r.id)),
    [selectedStudentsObjects]
  );

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3">
      {/* Compact Header + Inline Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="border-l-4 border-[#003B3A] pl-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-[#003B3A]">
              Danh sách học sinh đã nhập kết quả khảo thí quốc tế
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold tabular-nums">
              {filteredStudents.length !== studentsWithResults.length
                ? `${filteredStudents.length}/${studentsWithResults.length} HS`
                : `${studentsWithResults.length} HS`}{' '}
              · {totalResultsCount} lượt thi
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Chỉ hiển thị học sinh đã có kết quả hoặc chứng chỉ quốc tế theo bộ lọc hiện tại
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm tên, mã HS, lớp..."
              className="pl-8 pr-2.5 py-1.5 w-44 sm:w-52 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85]"
            />
          </div>

          {availableExamTypes.length > 1 && (
            <select
              aria-label="Lọc theo kỳ thi"
              value={examTypeFilter}
              onChange={(e) => {
                setExamTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#008B85] cursor-pointer"
            >
              <option value="ALL">Tất cả kỳ thi</option>
              {availableExamTypes.map((t) => {
                const meta = EXAM_TYPE_META[t as keyof typeof EXAM_TYPE_META];
                return (
                  <option key={t} value={t}>
                    {meta?.shortLabel || t}
                  </option>
                );
              })}
            </select>
          )}

          <button
            type="button"
            onClick={() => onAddExamForStudent(undefined)}
            className="px-3 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#004f4d] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#5EEAD4]" />
            <span>Thêm kết quả</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            title={isCollapsed ? 'Mở rộng bảng danh sách' : 'Thu gọn bảng danh sách'}
          >
            {isCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Mở rộng</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Thu gọn</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>

      {/* Multi-Select Batch Action Toolbar */}
      {selectedStudentIds.length > 0 && (
        <div className="p-3 rounded-xl bg-[#F0FDFA] border border-teal-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#003B3A] tabular-nums">
            <UserCheck className="w-4 h-4 text-[#008B85]" />
            <span>
              Đã chọn {selectedStudentIds.length} học sinh ({selectedResultIds.length} kết quả)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedStudentsObjects.length === 1 && (
              <button
                type="button"
                onClick={() => onAddExamForStudent(selectedStudentsObjects[0])}
                className="px-3 py-1.5 rounded-lg bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm bài thi cho {selectedStudentsObjects[0].studentName}</span>
              </button>
            )}

            {selectedStudentsObjects.length === 1 && (
              <button
                type="button"
                onClick={() => openEditStudentModal(selectedStudentsObjects[0])}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                <span>Sửa thông tin HS</span>
              </button>
            )}

            {selectedResultIds.length > 0 && (
              <button
                type="button"
                onClick={() => onNotifyResults(selectedResultIds)}
                className="px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 tabular-nums"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Gửi thông báo GVCN • PH • HS ({selectedResultIds.length})</span>
              </button>
            )}

            <button
              type="button"
              disabled={busyId === 'BULK'}
              onClick={handleBulkDeleteResults}
              className="px-3 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 tabular-nums"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa kết quả đã chọn ({selectedResultIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedStudentIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:underline"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Sky-Line Academic Ledger Table (Compact, scrollable, sticky header) */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead className="bg-[#003B3A] border-b border-[#003B3A] text-left sticky top-0 z-10">
              <tr className="text-[11px] font-semibold whitespace-nowrap">
                <th className="py-2.5 px-2.5 w-8 text-white">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={handleToggleSelectPage}
                    className="rounded text-[#00A19A] cursor-pointer"
                    title="Chọn tất cả học sinh trên trang này"
                  />
                </th>
                <th className="py-2.5 px-2 w-10 text-teal-100">STT</th>
                <th className="py-2.5 px-3 text-white min-w-[180px]">Học sinh &amp; Mã HS</th>
                <th className="py-2.5 px-3 text-teal-100 min-w-[130px]">Lớp · Cơ sở</th>
                <th className="py-2.5 px-3 text-[#5EEAD4] min-w-[320px]">Kết quả &amp; Chứng chỉ đã nhập</th>
                <th className="py-2.5 px-3 text-white text-right w-[135px]">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                    <div className="max-w-md mx-auto space-y-1">
                      <div className="font-semibold text-slate-700">
                        Chưa có học sinh nào khớp với bộ lọc hiện tại
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Nhấn <strong>Thêm kết quả</strong> để ghi nhận điểm thi mới hoặc điều chỉnh từ khóa tìm kiếm.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pageItems.map((st, idx) => {
                  const stt = (safePage - 1) * pageSize + idx + 1;
                  const isSelected = selectedStudentIds.includes(st.id);
                  const allResults: any[] = st.examResults || [];
                  const isExpanded = Boolean(expandedStudentIds[st.id]);
                  const visibleResults = isExpanded ? allResults : allResults.slice(0, 1);
                  const hiddenCount = Math.max(0, allResults.length - visibleResults.length);

                  return (
                    <tr
                      key={st.id}
                      className={`transition-colors align-middle ${
                        isSelected
                          ? 'bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]'
                          : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-2 px-2.5 align-middle">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleOne(st.id)}
                          className="rounded text-[#00A19A] cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2 align-middle font-medium text-slate-500">
                        {stt}
                      </td>
                      <td
                        className="py-2 px-3 align-middle"
                        title={
                          st.dateOfBirth
                            ? `Ngày sinh: ${new Date(st.dateOfBirth).toLocaleDateString('vi-VN')}`
                            : undefined
                        }
                      >
                        <div className="font-bold text-slate-900 text-xs leading-tight">
                          {st.studentName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5 text-[#059669] shrink-0" />
                          <span>{st.studentCode}</span>
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle whitespace-nowrap">
                        <div className="font-semibold text-slate-800 leading-tight">
                          {st.className || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {st.campusCode || '-'} · K{st.grade || '-'} · {st.eduSystem || 'Hội nhập'}
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle">
                        <div className="space-y-1">
                          {visibleResults.map((er: any) => {
                            const typeMeta =
                              EXAM_TYPE_META[er.examType as keyof typeof EXAM_TYPE_META];
                            const skillBreakdown =
                              er.skillResults && er.skillResults.length > 0
                                ? er.skillResults
                                    .map((sk: any) => `${sk.componentCode}: ${sk.numericScore}`)
                                    .join(' · ')
                                : '';
                            const summaryAlreadyDetailed = String(er.summaryScoreLabel || '').includes('(');

                            return (
                              <div
                                key={er.id}
                                className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border transition ${
                                  er.needsReview
                                    ? 'bg-amber-50/70 border-amber-300'
                                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#008B85]/50'
                                }`}
                                title={
                                  er.needsReview && Array.isArray(er.reviewReasons) && er.reviewReasons.length > 0
                                    ? er.reviewReasons.join(' | ')
                                    : skillBreakdown
                                    ? `Bấm để xem chi tiết phiếu điểm (${skillBreakdown})`
                                    : 'Bấm để xem chi tiết kết quả, ngày thi và tệp đính kèm'
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onViewExamResult ? onViewExamResult(er) : onEditExamResult(er)
                                  }
                                  className="flex flex-wrap items-center gap-1.5 min-w-0 text-left cursor-pointer group flex-1"
                                >
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                                      typeMeta?.badgeColor ||
                                      'bg-white text-slate-800 border-slate-200'
                                    }`}
                                  >
                                    {typeMeta?.shortLabel || er.examType}
                                  </span>
                                  <span className="text-slate-300 font-bold">·</span>
                                  <span className="font-bold text-[#003B3A] group-hover:text-[#008B85] group-hover:underline text-xs tabular-nums truncate">
                                    {er.summaryScoreLabel}
                                  </span>
                                  {er.needsReview && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold shrink-0">
                                      <AlertTriangle className="w-2.5 h-2.5 text-[#D97706]" />
                                      <span>Cần đối chiếu</span>
                                    </span>
                                  )}
                                  {!er.needsReview &&
                                    er.examFamily !== 'CAMBRIDGE_MAIN' &&
                                    !summaryAlreadyDetailed &&
                                    skillBreakdown && (
                                      <span className="text-[11px] text-slate-500 tabular-nums hidden xl:inline">
                                        ({skillBreakdown})
                                      </span>
                                    )}
                                  {er.hasSavedStatement && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[10px] font-semibold shrink-0">
                                      <FileText className="w-2.5 h-2.5" />
                                      <span>Phiếu điểm</span>
                                    </span>
                                  )}
                                  {er.hasSavedCertificate && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#059669] border border-emerald-200 text-[10px] font-semibold tabular-nums shrink-0">
                                      <Award className="w-2.5 h-2.5" />
                                      <span>
                                        {er.certificate?.certificateNumber
                                          ? `CC: ${er.certificate.certificateNumber}`
                                          : 'Chứng chỉ'}
                                      </span>
                                    </span>
                                  )}
                                </button>

                                <div className="inline-flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onEditExamResult(er)}
                                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="Chỉnh sửa kết quả kỳ thi này"
                                  >
                                    <Edit3 className="w-2.5 h-2.5 text-[#008B85]" />
                                    <span>Sửa</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onNotifyResults([er.id])}
                                    className="p-1 rounded bg-white border border-amber-200 hover:bg-amber-50 text-[#D97706] cursor-pointer"
                                    title="Gửi thông báo kết quả này tới GVCN, Phụ huynh & Học sinh"
                                  >
                                    <Bell className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === er.id}
                                    onClick={() =>
                                      handleDeleteSingleExamResult(
                                        er.id,
                                        st.studentName,
                                        typeMeta?.shortLabel || er.examType
                                      )
                                    }
                                    className="p-1 rounded bg-white border border-rose-200 hover:bg-rose-50 text-[#E11D48] cursor-pointer"
                                    title="Xóa kết quả bài thi này"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {allResults.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentIds((prev) => ({
                                  ...prev,
                                  [st.id]: !prev[st.id],
                                }))
                              }
                              className="text-[11px] font-semibold text-[#00736E] hover:underline cursor-pointer"
                            >
                              {isExpanded
                                ? 'Thu gọn bớt lượt thi'
                                : `+${hiddenCount} lượt thi khác (bấm để xem)`}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onAddExamForStudent(st)}
                            className="px-2 py-1 rounded-lg bg-[#008B85] hover:bg-[#00736E] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                            title="Thêm bài thi / chứng chỉ quốc tế khác cho học sinh này"
                          >
                            <Plus className="w-3 h-3" />
                            <span>KQ</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditStudentModal(st)}
                            className="px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                            title="Cập nhật hồ sơ học sinh"
                          >
                            <Edit3 className="w-3 h-3 text-slate-600" />
                            <span>Hồ sơ</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyId === st.id}
                            onClick={() => handleDeleteStudentResults(st)}
                            className="p-1 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-[#E11D48] inline-flex items-center transition cursor-pointer"
                            title="Xóa kết quả thi của học sinh này"
                          >
                            <Trash2 className="w-3 h-3" />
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

      {/* Pagination Footer */}
      {filteredStudents.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5 text-xs text-slate-600 tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Hiển thị <strong>{pageItems.length}</strong> /{' '}
              <strong>{filteredStudents.length}</strong> HS
              {filteredStudents.length !== studentsWithResults.length
                ? ` (lọc từ ${studentsWithResults.length} HS)`
                : ''}
            </span>
            {filteredStudents.length > 10 && (
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-xs cursor-pointer"
              >
                <option value={10}>10 HS / trang</option>
                <option value={20}>20 HS / trang</option>
                <option value={50}>50 HS / trang</option>
              </select>
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-bold inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Trước</span>
              </button>
              <span className="px-3 py-1.5 font-extrabold text-slate-800">
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-bold inline-flex items-center gap-1"
              >
                <span>Sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* Edit Student Info Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#003B3A] text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold text-teal-200">
                  Cập nhật hồ sơ học sinh SSM
                </div>
                <h4 className="text-sm font-black mt-0.5">
                  {editingStudent.studentName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudentEdit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mã học sinh SSM *</label>
                <input
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Họ và tên học sinh *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Lớp & Cơ sở SSM ({editingStudent.academicYearName || ssmClasses[0]?.academicYearName || 'Năm học hiện tại'})
                </label>
                <select
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white"
                >
                  {ssmClasses
                    .filter(
                      (cl) =>
                        !editingStudent.academicYearName ||
                        cl.academicYearName === editingStudent.academicYearName
                    )
                    .map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        Lớp {cl.className} — {cl.campusCode} ({cl.academicYearName})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="px-4 py-2 rounded-xl bg-[#008B85] hover:bg-[#00736E] text-white font-black flex items-center gap-1.5"
                >
                  {savingStudent ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu thay đổi</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
