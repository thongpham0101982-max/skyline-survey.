'use client';
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  FileSpreadsheet,
  Heart,
  Info,
  Layers,
  ListChecks,
  Lock,
  Megaphone,
  MessageSquareQuote,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Target,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { SkylineFlagMascot } from '@/components/reflection-pride/SkylineFlagMascot';
import { DateInput } from '@/components/ui/date-input';

type WorkspaceSection = 'CLASSES' | 'COMPARISON' | 'CRITERIA' | 'PERIODS';
type ClassStatusFilter = 'ALL' | 'TARGET_MET' | 'BELOW_TARGET' | 'NO_DATA';

interface CompactNpsStat {
  totalResponses: number;
  isAnonymityMet: boolean;
  npsScore: number | null;
}

interface CampusComparisonRow {
  campusId: string;
  campusName: string;
  classCount: number;
  totalStudents: number;
  submittedCount: number;
  completionRatePct: number;
  avgIp21Score16: number;
  ip21PassRatePct: number;
  ip21MeetsSchoolTarget: boolean;
  avgExtendedScore20: number;
  avgPrideQualityScore4: number;
  nps: CompactNpsStat;
}

interface GradeComparisonRow {
  gradeLevel: string;
  gradeLabel: string;
  educationStage: string;
  classCount: number;
  totalStudents: number;
  submittedCount: number;
  completionRatePct: number;
  avgIp21Score16: number;
  ip21PassRatePct: number;
  avgExtendedScore20: number;
  avgPrideQualityScore4: number;
  nps: CompactNpsStat;
}

interface SemesterComparisonItem {
  semester: string;
  label: string;
  totalStudents: number;
  submittedCount: number;
  completionRatePct: number;
  avgIp21Score16: number;
  ip21PassRatePct: number;
  nps: CompactNpsStat;
}

interface CriterionStat {
  code: string;
  shortName: string;
  statement: string;
  avgScore4: number;
  percentage: number;
  passRatePct: number;
  ratedCount: number;
  distribution: Record<number, number>;
}

interface QualityStat {
  code: string;
  name: string;
  englishName: string;
  includedInOfficialIp21: boolean;
  avgScore4: number;
  percentage: number;
  passRatePct: number;
  ratedCount: number;
  criteria: CriterionStat[];
}

interface NpsSummaryData {
  totalResponses: number;
  minAnonymityThreshold: number;
  isAnonymityMet: boolean;
  promotersCount: number | null;
  passivesCount: number | null;
  detractorsCount: number | null;
  promoterPct: number | null;
  passivePct: number | null;
  detractorPct: number | null;
  npsScore: number | null;
  averageScore10: number | null;
  scoreDistribution: Record<number, number> | null;
  topReasons: Array<{ code: string; label: string; count: number; pct: number }>;
  anonymizedComments: Array<{
    group: 'PROMOTER' | 'PASSIVE' | 'DETRACTOR';
    proudMoments?: string;
    improvementIdeas?: string;
  }>;
}

interface OverviewMetrics {
  totalStudents: number;
  submittedCount: number;
  draftCount: number;
  notStartedCount: number;
  completionRatePct: number;
  ip21PassedCount: number;
  ip21PassRatePct: number;
  ip21TargetRatePct: number;
  ip21PassThresholdPct: number;
  ip21MeetsSchoolTarget: boolean;
  avgIp21Score16: number;
  avgIp21Percentage: number;
  avgExtendedScore20: number;
  avgExtendedPercentage: number;
  avgPrideQualityScore4: number;
  levelCounts: Record<string, number>;
  qualitiesBreakdown: QualityStat[];
  npsSummary: NpsSummaryData;
  npsParticipationRateVsTotalPct: number;
  gvcnReviewedCount: number;
  cvhtLinkedCount: number;
}

interface ClassSummaryRow {
  classId: string;
  className: string;
  gradeLevel: string;
  campusId: string;
  campusCode: string;
  campusName: string;
  homeroomTeacherName: string;
  totalStudents: number;
  submittedCount: number;
  draftCount: number;
  notStartedCount: number;
  completionRatePct: number;
  avgIp21Score16: number;
  avgIp21Percentage: number;
  ip21PassedCount: number;
  ip21PassRatePct: number;
  ip21MeetsSchoolTarget: boolean;
  avgExtendedScore20: number;
  avgPrideQualityScore4: number;
  qualitiesAvg: Record<string, number>;
  nps: {
    totalResponses: number;
    isAnonymityMet: boolean;
    npsScore: number | null;
    promoterPct: number | null;
    passivePct: number | null;
    detractorPct: number | null;
    averageScore10: number | null;
  };
  gvcnReviewedCount: number;
  cvhtLinkedCount: number;
}

interface PeriodRecord {
  id: string;
  code: string;
  title: string;
  academicYearId: string;
  semester: string;
  criteriaVersion: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED' | string;
  startDate: string;
  endDate: string;
  extendedUntil?: string | null;
  publishedAt?: string | null;
  targetGrades: string[];
  targetCampuses: string[];
  targetClasses: string[];
  ip21TargetRatePct: number;
  ip21PassThresholdPct: number;
  minNpsAnonymityCount: number;
  allowPrideNps: boolean;
  description?: string | null;
  guidelineMascotMsg?: string | null;
  stats?: {
    submittedCount: number;
    draftCount: number;
    npsResponsesCount: number;
  };
}

export default function AdminReflectionPrideClient() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('CLASSES');
  const [expandedQualityCodes, setExpandedQualityCodes] = useState<string[]>([]);
  const [showRulesPanel, setShowRulesPanel] = useState<boolean>(false);
  const [showCommentsModal, setShowCommentsModal] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Unified filters + Drill-down state (Toàn hệ thống -> Cơ sở -> Khối -> Lớp)
  const [academicYearId, setAcademicYearId] = useState<string>('');
  const [periodId, setPeriodId] = useState<string>('');
  const [semester, setSemester] = useState<string>('ALL');
  const [campusId, setCampusId] = useState<string>('ALL');
  const [gradeLevel, setGradeLevel] = useState<string>('ALL');
  const [classId, setClassId] = useState<string>('ALL');
  const [criteriaVersion] = useState<string>('ALL');

  // Search & quick status filter in Classes ledger
  const [classSearch, setClassSearch] = useState<string>('');
  const [classStatusFilter, setClassStatusFilter] = useState<ClassStatusFilter>('ALL');

  // Data payload from server
  const [data, setData] = useState<{
    filterOptions: {
      academicYears: Array<{ id: string; name: string; code: string; isCurrent: boolean }>;
      campuses: Array<{ id: string; code: string; name: string }>;
      grades: Array<{ value: string; label: string }>;
      classes: Array<{ id: string; name: string; grade: string; campusId: string; campusName: string }>;
      criteriaVersions: string[];
    };
    selectedPeriod: PeriodRecord | null;
    periods: PeriodRecord[];
    overview: OverviewMetrics;
    classSummaries: ClassSummaryRow[];
    comparisons: {
      byCampus: CampusComparisonRow[];
      byGrade: GradeComparisonRow[];
      bySemester: {
        hk1: SemesterComparisonItem;
        hk2: SemesterComparisonItem;
        deltaIp21Score16: number;
        deltaIp21PassRatePct: number;
        deltaNpsScore: number | null;
      };
    };
  } | null>(null);

  // Create / Extend Period Modal State
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [submittingPeriod, setSubmittingPeriod] = useState<boolean>(false);
  const [newPeriodForm, setNewPeriodForm] = useState({
    code: 'SKL-REF-2026-HK1',
    title: 'Kỳ Tự nhìn nhận 5 Phẩm chất & Khảo sát Tự hào Sky-Line HK1 (2026–2027)',
    semester: 'HK1',
    criteriaVersion: 'v1.0-2026',
    status: 'OPEN',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    targetGrades: ['4', '5', '6', '7', '8', '9', '10', '11', '12'],
    targetCampuses: [] as string[],
    ip21TargetRatePct: 90,
    ip21PassThresholdPct: 72,
    minNpsAnonymityCount: 5,
    allowPrideNps: true,
    description:
      'Đánh giá sự trưởng thành 5 phẩm chất học sinh Sky-Line Khối 4–12 phục vụ KPI IP2.1 và lắng nghe tiếng nói Tự hào Sky-Line (Pride NPS).',
    guidelineMascotMsg:
      'Chào các Sky-Liners Khối 4–12! Hãy cùng Linh vật Sky-Line cầm cờ nhìn lại hành trình rèn luyện 5 phẩm chất và chia sẻ niềm tự hào Sky-Line của bạn nhé!',
  });

  const [extendModalPeriod, setExtendModalPeriod] = useState<PeriodRecord | null>(null);
  const [extendDateValue, setExtendDateValue] = useState<string>('');
  const skipNextAutoFetchRef = useRef<boolean>(false);

  const safeParseJsonResponse = async (res: Response, fallbackMsg: string) => {
    const rawText = await res.text();
    if (!rawText) {
      if (!res.ok) {
        throw new Error(
          res.status === 504 || res.status === 502 || res.status === 503
            ? 'Máy chủ phản hồi chậm (Gateway Timeout). Vui lòng bấm Tải lại sau ít giây.'
            : `${fallbackMsg} (HTTP ${res.status})`
        );
      }
      return {};
    }
    try {
      const parsed = JSON.parse(rawText);
      if (!res.ok) {
        throw new Error(parsed?.error || `${fallbackMsg} (HTTP ${res.status})`);
      }
      return parsed;
    } catch (parseErr) {
      if (parseErr instanceof Error && !res.ok && parseErr.message !== rawText) {
        // Re-throw structured API error
        if (rawText.trim().startsWith('{')) throw parseErr;
      }
      if (res.status === 504 || res.status === 502 || res.status === 503 || /gateway timeout/i.test(rawText)) {
        throw new Error('Máy chủ phản hồi chậm (Gateway Timeout). Vui lòng bấm Tải lại sau ít giây.');
      }
      throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
    }
  };

  const buildSuggestedPeriodIdentity = useCallback(
    (preferredSemester?: string) => {
      const activeYearObj =
        data?.filterOptions?.academicYears?.find((y) => y.id === academicYearId) ||
        data?.filterOptions?.academicYears?.find((y) => y.isCurrent) ||
        data?.filterOptions?.academicYears?.[0];
      const yearLabel = activeYearObj?.name || currentSchoolYearLabel();
      const yearMatch = yearLabel.match(/(20\d{2})/);
      const startYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

      const existingCodes = new Set(
        (data?.periods || []).map((p) => String(p.code || '').trim().toUpperCase())
      );

      let chosenSemester = preferredSemester;
      if (!chosenSemester) {
        const hk1Base = `SKL-REF-${startYear}-HK1`;
        const hk2Base = `SKL-REF-${startYear}-HK2`;
        if (!existingCodes.has(hk1Base)) {
          chosenSemester = 'HK1';
        } else if (!existingCodes.has(hk2Base)) {
          chosenSemester = 'HK2';
        } else {
          chosenSemester = 'HK1';
        }
      }

      const baseCode = `SKL-REF-${startYear}-${chosenSemester}`;
      let code = baseCode;
      let wave = 1;
      while (existingCodes.has(code.toUpperCase())) {
        wave += 1;
        code = `${baseCode}-D${wave}`;
      }

      const displayYearLabel = yearLabel.replace('-', '–');
      const title =
        wave === 1
          ? `Kỳ Tự nhìn nhận 5 Phẩm chất & Khảo sát Tự hào Sky-Line ${chosenSemester} (${displayYearLabel})`
          : `Kỳ Tự nhìn nhận 5 Phẩm chất & Khảo sát Tự hào Sky-Line ${chosenSemester} - Đợt ${wave} (${displayYearLabel})`;

      return { semester: chosenSemester, code, title };
    },
    [data, academicYearId]
  );

  const openCreatePeriodModal = useCallback(() => {
    const suggested = buildSuggestedPeriodIdentity();
    setNewPeriodForm((prev) => ({
      ...prev,
      semester: suggested.semester,
      code: suggested.code,
      title: suggested.title,
    }));
    setShowCreateModal(true);
  }, [buildSuggestedPeriodIdentity]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4500);
  };

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (academicYearId) params.set('academicYearId', academicYearId);
      if (periodId) params.set('periodId', periodId);
      if (semester && semester !== 'ALL') params.set('semester', semester);
      if (campusId && campusId !== 'ALL') params.set('campusId', campusId);
      if (gradeLevel && gradeLevel !== 'ALL') params.set('gradeLevel', gradeLevel);
      if (classId && classId !== 'ALL') params.set('classId', classId);
      if (criteriaVersion && criteriaVersion !== 'ALL') params.set('criteriaVersion', criteriaVersion);

      const res = await fetch(`/api/reflection-pride/admin?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await safeParseJsonResponse(
        res,
        'Không thể tải dữ liệu KPI Phẩm chất & Pride NPS.'
      );
      setData(json);
      const needsPeriodSync = !periodId && Boolean(json.filters?.periodId);
      if (needsPeriodSync) {
        skipNextAutoFetchRef.current = true;
        setPeriodId(json.filters.periodId);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [academicYearId, periodId, semester, campusId, gradeLevel, classId, criteriaVersion]);

  useEffect(() => {
    if (skipNextAutoFetchRef.current) {
      skipNextAutoFetchRef.current = false;
      return;
    }
    fetchAdminData();
  }, [fetchAdminData]);

  // Danh sách lớp khả dụng theo Cơ sở + Khối đang chọn
  const availableClassesForDropdown = useMemo(() => {
    if (!data?.filterOptions?.classes) return [];
    return data.filterOptions.classes.filter((c) => {
      if (campusId !== 'ALL' && c.campusId !== campusId) return false;
      if (gradeLevel !== 'ALL' && c.grade !== gradeLevel) return false;
      return true;
    });
  }, [data, campusId, gradeLevel]);

  // Lọc bảng lớp theo từ khóa tìm kiếm & trạng thái đạt chuẩn
  const filteredClassRows = useMemo(() => {
    if (!data?.classSummaries) return [];
    const q = classSearch.trim().toLowerCase();
    return data.classSummaries.filter((r) => {
      if (classStatusFilter === 'TARGET_MET' && !r.ip21MeetsSchoolTarget) return false;
      if (classStatusFilter === 'BELOW_TARGET' && (r.ip21MeetsSchoolTarget || r.submittedCount === 0)) return false;
      if (classStatusFilter === 'NO_DATA' && r.submittedCount > 0) return false;
      if (!q) return true;
      return (
        r.className.toLowerCase().includes(q) ||
        r.campusName.toLowerCase().includes(q) ||
        r.homeroomTeacherName.toLowerCase().includes(q)
      );
    });
  }, [data, classSearch, classStatusFilter]);

  // Tổng số tiêu chí
  const allCriteriaRows = useMemo(() => {
    if (!data?.overview?.qualitiesBreakdown) return [];
    return data.overview.qualitiesBreakdown.flatMap((q) =>
      q.criteria.map((c) => ({
        ...c,
        qualityCode: q.code,
        qualityName: q.name,
        includedInOfficialIp21: q.includedInOfficialIp21,
      }))
    );
  }, [data]);

  const toggleQualityExpand = (code: string) => {
    setExpandedQualityCodes((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const toggleExpandAllQualities = () => {
    if (!data?.overview?.qualitiesBreakdown) return;
    const allCodes = data.overview.qualitiesBreakdown.map((q) => q.code);
    if (expandedQualityCodes.length === allCodes.length) {
      setExpandedQualityCodes([]);
    } else {
      setExpandedQualityCodes(allCodes);
    }
  };

  // Xử lý Drill-down nhanh
  const handleDrillDownCampus = (targetCampusId: string) => {
    setCampusId(targetCampusId);
    setGradeLevel('ALL');
    setClassId('ALL');
  };

  const handleDrillDownGrade = (targetGrade: string) => {
    setGradeLevel(targetGrade);
    setClassId('ALL');
  };

  const handleDrillDownClass = (targetClassId: string, targetCampusId?: string, targetGrade?: string) => {
    if (targetCampusId) setCampusId(targetCampusId);
    if (targetGrade) setGradeLevel(targetGrade);
    setClassId(targetClassId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetDrillDown = () => {
    setCampusId('ALL');
    setGradeLevel('ALL');
    setClassId('ALL');
    setSemester('ALL');
  };

  // Thao tác quản lý kỳ khảo sát
  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPeriod(true);
    try {
      const res = await fetch('/api/reflection-pride/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_PERIOD',
          ...newPeriodForm,
          academicYearId: academicYearId || currentSchoolYearLabel(),
        }),
      });
      const json = await safeParseJsonResponse(res, 'Không thể tạo kỳ khảo sát.');
      showToast('success', json.message || 'Đã tạo kỳ khảo sát mới thành công.');
      setShowCreateModal(false);
      setPeriodId(json.period.id);
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Đã xảy ra lỗi.');
    } finally {
      setSubmittingPeriod(false);
    }
  };

  const handleChangePeriodStatus = async (targetPeriodId: string, status: string) => {
    try {
      const res = await fetch('/api/reflection-pride/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CHANGE_STATUS',
          periodId: targetPeriodId,
          status,
        }),
      });
      const json = await safeParseJsonResponse(res, 'Không thể cập nhật trạng thái kỳ.');
      showToast('success', json.message);
      await fetchAdminData();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Đã xảy ra lỗi.');
    }
  };

  const handleExtendPeriodDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendModalPeriod || !extendDateValue) return;
    try {
      const res = await fetch('/api/reflection-pride/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EXTEND_DEADLINE',
          periodId: extendModalPeriod.id,
          extendedUntil: extendDateValue,
          reopenPeriod: true,
        }),
      });
      const json = await safeParseJsonResponse(res, 'Không thể gia hạn kỳ khảo sát.');
      showToast('success', json.message);
      setExtendModalPeriod(null);
      await fetchAdminData();
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Đã xảy ra lỗi.');
    }
  };

  // Xuất báo cáo Excel đa sheet
  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const ov = data.overview;
    const overviewRows = [
      {
        'Chỉ tiêu / Thống kê': 'Kỳ khảo sát đang chọn',
        'Giá trị': data.selectedPeriod?.title || 'Tất cả các kỳ trong năm học',
        'Ghi chú chuẩn Sky-Line': `Mã kỳ: ${data.selectedPeriod?.code || 'ALL'} | Phiên bản: ${data.selectedPeriod?.criteriaVersion || 'v1.0-2026'}`,
      },
      {
        'Chỉ tiêu / Thống kê': 'Tổng số học sinh thuộc phạm vi (Khối 4–12)',
        'Giá trị': ov.totalStudents,
        'Ghi chú chuẩn Sky-Line': 'Chỉ áp dụng cho học sinh từ Khối 4 đến Khối 12',
      },
      {
        'Chỉ tiêu / Thống kê': 'Số học sinh đã hoàn thành tự nhìn nhận',
        'Giá trị': `${ov.submittedCount} (${ov.completionRatePct}%)`,
        'Ghi chú chuẩn Sky-Line': `Đang lưu nháp: ${ov.draftCount} | Chưa thực hiện: ${ov.notStartedCount}`,
      },
      {
        'Chỉ tiêu / Thống kê': 'KPI IP2.1 Chính thức (4 phẩm chất, thang 16 điểm)',
        'Giá trị': `${ov.ip21PassRatePct}% đạt ngưỡng >= ${ov.ip21PassThresholdPct}%`,
        'Ghi chú chuẩn Sky-Line': `Chỉ tiêu trường: >= ${ov.ip21TargetRatePct}% | ĐTB hệ 16: ${ov.avgIp21Score16}/16.0`,
      },
      {
        'Chỉ tiêu / Thống kê': 'Chỉ số 5 Phẩm chất mở rộng (thang 20 điểm)',
        'Giá trị': `${ov.avgExtendedScore20}/20.0 (${ov.avgExtendedPercentage}%)`,
        'Ghi chú chuẩn Sky-Line': 'Báo cáo mở rộng 5 phẩm chất, KHÔNG thay đổi KPI IP2.1 chính thức',
      },
      {
        'Chỉ tiêu / Thống kê': 'Phẩm chất thứ 5: Tự hào Sky-Line (thang 4.0)',
        'Giá trị': `${ov.avgPrideQualityScore4}/4.0`,
        'Ghi chú chuẩn Sky-Line': 'Tổng hợp từ 2 tiêu chí TC5.1 và TC5.2',
      },
      {
        'Chỉ tiêu / Thống kê': 'Chỉ số Pride NPS độc lập (Ẩn danh)',
        'Giá trị': ov.npsSummary.isAnonymityMet ? `${ov.npsSummary.npsScore}` : 'Ẩn bảo mật (< 5 phản hồi)',
        'Ghi chú chuẩn Sky-Line': `Số phản hồi NPS: ${ov.npsSummary.totalResponses} | Tính từ dữ liệu gốc toàn phạm vi, không lấy TB cộng NPS lớp`,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(overviewRows), '1_TongQuan_KPI_IP21');

    const criteriaRows: Array<Record<string, string | number>> = [];
    for (const q of ov.qualitiesBreakdown) {
      for (const c of q.criteria) {
        criteriaRows.push({
          'Mã Phẩm chất': q.code,
          'Tên Phẩm chất': q.name,
          'Thuộc KPI IP2.1 Chính thức': q.includedInOfficialIp21 ? 'Có (IP2.1)' : 'Mở rộng (Tự hào SKL)',
          'ĐTB Phẩm chất (/4.0)': q.avgScore4,
          'Mã Tiêu chí': c.code,
          'Tên Tiêu chí': c.shortName,
          'Nội dung hành vi': c.statement,
          'ĐTB Tiêu chí (/4.0)': c.avgScore4,
          'Tỷ lệ Đạt Mức 3-4 (%)': c.passRatePct,
          'Mức 1': c.distribution[1] || 0,
          'Mức 2': c.distribution[2] || 0,
          'Mức 3': c.distribution[3] || 0,
          'Mức 4': c.distribution[4] || 0,
        });
      }
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(criteriaRows), '2_5PhamChat_14TieuChi');

    const classRows = data.classSummaries.map((c) => ({
      'Cơ sở': c.campusName,
      'Khối': `Khối ${c.gradeLevel}`,
      'Lớp': c.className,
      'GVCN': c.homeroomTeacherName,
      'Sĩ số': c.totalStudents,
      'Đã hoàn thành': c.submittedCount,
      'Tỷ lệ hoàn thành (%)': c.completionRatePct,
      'ĐTB IP2.1 (/16.0)': c.avgIp21Score16,
      'Số HS đạt IP2.1 (>=72%)': c.ip21PassedCount,
      'Tỷ lệ đạt IP2.1 (%)': c.ip21PassRatePct,
      'Đạt chỉ tiêu 90%': c.ip21MeetsSchoolTarget ? 'Đạt' : 'Chưa đạt',
      'ĐTB 5 Phẩm chất (/20.0)': c.avgExtendedScore20,
      'ĐTB Tự hào SKL (/4.0)': c.avgPrideQualityScore4,
      'Số phản hồi NPS': c.nps.totalResponses,
      'Pride NPS Lớp': c.nps.isAnonymityMet ? c.nps.npsScore : 'Bảo mật (<5)',
      'GVCN đã phản hồi': c.gvcnReviewedCount,
      'Đã gắn mục tiêu CVHT': c.cvhtLinkedCount,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classRows), '3_TongHopTatCaLop');

    const compRows = [
      ...data.comparisons.byCampus.map((cp) => ({
        'Nhóm so sánh': 'Theo Cơ sở',
        'Đơn vị': cp.campusName,
        'Số lớp': cp.classCount,
        'Tổng HS': cp.totalStudents,
        'Đã nộp': cp.submittedCount,
        'Tiến độ (%)': cp.completionRatePct,
        'ĐTB IP2.1 (/16)': cp.avgIp21Score16,
        'Tỷ lệ đạt IP2.1 (%)': cp.ip21PassRatePct,
        'ĐTB 5 Phẩm chất (/20)': cp.avgExtendedScore20,
        'Pride NPS': cp.nps.isAnonymityMet ? cp.nps.npsScore : 'Bảo mật (<5)',
      })),
      ...data.comparisons.byGrade.map((g) => ({
        'Nhóm so sánh': 'Theo Khối',
        'Đơn vị': g.gradeLabel,
        'Số lớp': g.classCount,
        'Tổng HS': g.totalStudents,
        'Đã nộp': g.submittedCount,
        'Tiến độ (%)': g.completionRatePct,
        'ĐTB IP2.1 (/16)': g.avgIp21Score16,
        'Tỷ lệ đạt IP2.1 (%)': g.ip21PassRatePct,
        'ĐTB 5 Phẩm chất (/20)': g.avgExtendedScore20,
        'Pride NPS': g.nps.isAnonymityMet ? g.nps.npsScore : 'Bảo mật (<5)',
      })),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(compRows), '4_SoSanh_CoSo_Khoi');

    XLSX.writeFile(
      wb,
      `SSM_KPI_IP21_PhamChat_PrideNPS_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  // Huy hiệu trạng thái kỳ khảo sát chuẩn tương phản cao trên nền sáng
  const renderPeriodStatusBadge = (status?: string) => {
    switch (status) {
      case 'OPEN':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Đang mở kỳ
          </span>
        );
      case 'PUBLISHED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#00736E]">
            <Megaphone className="h-3 w-3" />
            Đã công bố
          </span>
        );
      case 'CLOSED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
            <Lock className="h-3 w-3" />
            Đã đóng kỳ
          </span>
        );
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            <Clock className="h-3 w-3" />
            Bản nháp
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            Chưa khởi tạo kỳ
          </span>
        );
    }
  };

  const selectedCampusName =
    campusId === 'ALL'
      ? 'Toàn hệ thống'
      : data?.filterOptions.campuses.find((c) => c.id === campusId)?.name || 'Cơ sở đã chọn';

  const selectedClassName =
    classId === 'ALL'
      ? null
      : data?.filterOptions.classes.find((c) => c.id === classId)?.name || 'Lớp đã chọn';

  const hasActiveDrillDown =
    campusId !== 'ALL' || gradeLevel !== 'ALL' || classId !== 'ALL' || semester !== 'ALL';

  const formatDateVi = (val?: string | null) =>
    val ? new Date(val).toLocaleDateString('vi-VN') : '—';

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-12 text-slate-800 print:bg-white">
      {/* Toast thông báo */}
      {toastMsg && (
        <div
          className={`fixed right-5 top-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg transition-all ${
            toastMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-600 text-white'
              : 'border-rose-200 bg-rose-600 text-white'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMsg.text}</span>
        </div>
      )}

      <div className="mx-auto max-w-[1440px] space-y-4 px-4 pt-4 sm:px-6">
        {/* =====================================================================
            1. MASTHEAD HEADER — SKY-LINE ACADEMIC LEDGER
           ===================================================================== */}
        <header className="rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] bg-white px-5 py-4 shadow-xs print:border-0 print:shadow-none">
          <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-[#00736E]">KPIs Hệ thống</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <span>Phẩm chất học sinh (Khối 4–12)</span>
                {data?.selectedPeriod && (
                  <>
                    <span className="text-slate-300">·</span>
                    {renderPeriodStatusBadge(data.selectedPeriod.status)}
                  </>
                )}
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#003B3A]">
                Quản trị Phẩm chất Học sinh (IP2.1) &amp; Khảo sát Pride NPS
              </h1>
              {data?.selectedPeriod ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
                  <span className="font-semibold text-slate-800">{data.selectedPeriod.title}</span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Mã kỳ: <strong className="text-slate-700">{data.selectedPeriod.code}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Thời gian:{' '}
                    <strong className="text-slate-700">
                      {formatDateVi(data.selectedPeriod.startDate)} –{' '}
                      {formatDateVi(data.selectedPeriod.extendedUntil || data.selectedPeriod.endDate)}
                    </strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>Phiên bản {data.selectedPeriod.criteriaVersion}</span>
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Đo lường chính thức KPI IP2.1 (4 phẩm chất, thang 16 điểm, chỉ tiêu 90%, ngưỡng đạt 72%) và khảo sát ẩn danh Pride NPS.
                </p>
              )}
            </div>

            {/* Thanh hành động nhanh gọn */}
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={openCreatePeriodModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#003B3A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#005854]"
              >
                <Plus className="h-3.5 w-3.5 text-[#5EEAD4]" />
                Tạo kỳ khảo sát
              </button>

              {data?.selectedPeriod && (
                <button
                  type="button"
                  onClick={() => {
                    setExtendModalPeriod(data.selectedPeriod);
                    setExtendDateValue(
                      (data.selectedPeriod?.extendedUntil || data.selectedPeriod?.endDate || '').slice(0, 10)
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#00A19A] hover:text-[#00736E]"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  Gia hạn
                </button>
              )}

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={!data}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-emerald-800 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Xuất Excel
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5 text-slate-500" />
                In / PDF
              </button>

              <button
                type="button"
                onClick={() => setShowRulesPanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  showRulesPanel
                    ? 'border-[#00A19A] bg-[#F0FDFA] text-[#00736E]'
                    : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                }`}
                title="Xem nguyên tắc tính KPI IP2.1 & bảo mật ẩn danh Pride NPS"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#00A19A]" />
                Quy tắc KPI
              </button>

              <button
                type="button"
                onClick={fetchAdminData}
                className="inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-2 text-slate-600 transition hover:border-[#00A19A] hover:text-[#00736E]"
                title="Làm mới dữ liệu"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Khối giải thích Quy tắc KPI (ẩn mặc định để không gây nhiễu) */}
          {showRulesPanel && (
            <div className="mt-3 flex flex-col justify-between gap-3 rounded-xl border border-teal-200/80 bg-[#F0FDFA] px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-start">
              <div className="grid flex-1 grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00736E]" />
                  <span>
                    <strong>KPI IP2.1 chính thức:</strong> tính trên 4 phẩm chất cốt lõi (thang 16đ, ngưỡng đạt cá nhân ≥ 72% tương đương 11,52đ, chỉ tiêu trường ≥ 90%).
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00736E]" />
                  <span>
                    <strong>Phẩm chất thứ 5 (Tự hào Sky-Line):</strong> hiển thị trong chỉ số mở rộng thang 20đ, không làm thay đổi công thức KPI IP2.1.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00736E]" />
                  <span>
                    <strong>Pride NPS độc lập &amp; ẩn danh:</strong> tính trực tiếp từ toàn bộ phản hồi gốc theo phạm vi lọc (không lấy trung bình cộng NPS các lớp).
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00736E]" />
                  <span>
                    <strong>Ngưỡng ẩn danh:</strong> ẩn điểm NPS nếu phạm vi lọc có ít hơn 5 phản hồi; tuyệt đối không dùng NPS để xếp loại phẩm chất học sinh.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesPanel(false)}
                className="self-end rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 sm:self-start"
                aria-label="Đóng quy tắc KPI"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </header>

        {/* =====================================================================
            2. THANH BỘ LỌC DÙNG CHUNG & DRILL-DOWN GỌN TRÊN 1 HÀNG
           ===================================================================== */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-xs print:hidden">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Năm học</label>
              <select
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  setPeriodId('ALL');
                }}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                {data?.filterOptions.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.isCurrent ? '(Hiện tại)' : ''}
                  </option>
                ))}
                {!data?.filterOptions.academicYears?.length && (
                  <option value="2026-2027">Năm học 2026–2027</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kỳ khảo sát</label>
              <select
                value={periodId}
                onChange={(e) => setPeriodId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                <option value="ALL">Tất cả kỳ trong năm</option>
                {data?.periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.semester}] {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Học kỳ</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                <option value="ALL">Cả năm (HK1 &amp; HK2)</option>
                <option value="HK1">Học kỳ I (HK1)</option>
                <option value="HK2">Học kỳ II (HK2)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Cơ sở</label>
              <select
                value={campusId}
                onChange={(e) => {
                  setCampusId(e.target.value);
                  setClassId('ALL');
                }}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                <option value="ALL">Toàn hệ thống Sky-Line</option>
                {data?.filterOptions.campuses.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Khối (4–12)</label>
              <select
                value={gradeLevel}
                onChange={(e) => {
                  setGradeLevel(e.target.value);
                  setClassId('ALL');
                }}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                <option value="ALL">Tất cả Khối 4–12</option>
                {data?.filterOptions.grades.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Lớp học</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition focus:border-[#00A19A] focus:bg-white focus:outline-none"
              >
                <option value="ALL">Tất cả lớp ({availableClassesForDropdown.length})</option>
                {availableClassesForDropdown.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} {cls.campusName ? `– ${cls.campusName}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveDrillDown && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500">Phạm vi lọc:</span>
                <button
                  type="button"
                  onClick={handleResetDrillDown}
                  className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                >
                  Toàn hệ thống
                </button>
                {campusId !== 'ALL' && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => {
                        setGradeLevel('ALL');
                        setClassId('ALL');
                      }}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        gradeLevel === 'ALL' && classId === 'ALL'
                          ? 'bg-[#003B3A] text-white'
                          : 'bg-[#F0FDFA] text-[#00736E]'
                      }`}
                    >
                      {selectedCampusName}
                    </button>
                  </>
                )}
                {gradeLevel !== 'ALL' && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => setClassId('ALL')}
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        classId === 'ALL' ? 'bg-[#003B3A] text-white' : 'bg-[#F0FDFA] text-[#00736E]'
                      }`}
                    >
                      Khối {gradeLevel}
                    </button>
                  </>
                )}
                {selectedClassName && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    <span className="rounded-md bg-[#003B3A] px-2 py-0.5 font-semibold text-white">
                      Lớp {selectedClassName}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetDrillDown}
                className="inline-flex items-center gap-1 font-semibold text-[#00736E] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Đặt lại toàn hệ thống
              </button>
            </div>
          )}
        </section>

        {/* Lỗi tải dữ liệu */}
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <strong className="font-semibold">Không thể tải dữ liệu:</strong> {error}
          </div>
        )}

        {/* Chưa có kỳ khảo sát */}
        {!loading && data && data.periods.length === 0 && (
          <SkylineFlagMascot
            variant="empty"
            badgeText="Chưa khởi tạo kỳ khảo sát"
            title="Chưa có kỳ khảo sát Phẩm chất & Pride NPS nào"
            message="Khởi tạo kỳ khảo sát cho học sinh Khối 4–12. Chỉ học sinh thuộc kỳ ở trạng thái Đang mở mới nhìn thấy nhiệm vụ trên Cổng Học sinh."
            actionButton={
              <button
                type="button"
                onClick={openCreatePeriodModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#003B3A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#005854]"
              >
                <Plus className="h-4 w-4 text-[#5EEAD4]" />
                Khởi tạo kỳ khảo sát đầu tiên
              </button>
            }
          />
        )}

        {/* Loading skeleton */}
        {loading && !data ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white lg:col-span-7" />
              <div className="h-72 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white lg:col-span-5" />
            </div>
          </div>
        ) : data ? (
          <>
            {/* =====================================================================
                3. UNIFIED LEDGER STRIP — 4 CHỈ SỐ TRỌNG TÂM TRÊN 1 DẢI SỔ CÁI
               ===================================================================== */}
            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs tabular-nums">
              <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                {/* 1. KPI IP2.1 chính thức */}
                <div className="flex flex-col justify-between p-4 sm:border-b sm:border-r lg:border-b-0 lg:border-r-0 border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      KPI IP2.1 chính thức (4 phẩm chất)
                    </span>
                    <Target className="h-4 w-4 text-[#00736E]" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-[#003B3A]">
                      {data.overview.ip21PassRatePct}%
                    </span>
                    <span className="text-xs text-slate-500">
                      / chỉ tiêu {data.overview.ip21TargetRatePct}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        data.overview.ip21MeetsSchoolTarget ? 'bg-emerald-600' : 'bg-[#003B3A]'
                      }`}
                      style={{ width: `${Math.min(100, data.overview.ip21PassRatePct)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      ĐTB hệ 16: <strong className="text-slate-800">{data.overview.avgIp21Score16}/16.0</strong>
                    </span>
                    <span>
                      Ngưỡng đạt: <strong className="text-slate-800">≥ {data.overview.ip21PassThresholdPct}%</strong>
                    </span>
                  </div>
                </div>

                {/* 2. Tiến độ hoàn thành */}
                <div className="flex flex-col justify-between p-4 sm:border-b lg:border-b-0 border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Tiến độ học sinh (Khối 4–12)
                    </span>
                    <Users className="h-4 w-4 text-[#00A19A]" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-slate-900">
                      {data.overview.completionRatePct}%
                    </span>
                    <span className="text-xs text-slate-500">
                      ({data.overview.submittedCount}/{data.overview.totalStudents} HS)
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#00A19A] transition-all"
                      style={{ width: `${Math.min(100, data.overview.completionRatePct)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Lưu nháp: <strong className="text-slate-800">{data.overview.draftCount}</strong>
                    </span>
                    <span>
                      Chưa làm: <strong className="text-slate-800">{data.overview.notStartedCount}</strong>
                    </span>
                  </div>
                </div>

                {/* 3. Mở rộng 5 phẩm chất */}
                <div className="flex flex-col justify-between p-4 sm:border-r lg:border-r-0 border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Chỉ số 5 phẩm chất mở rộng
                    </span>
                    <Award className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-slate-900">
                      {data.overview.avgExtendedScore20}
                    </span>
                    <span className="text-xs text-slate-500">/ 20.0 điểm</span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${Math.min(100, data.overview.avgExtendedPercentage)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>PC5 Tự hào Sky-Line:</span>
                    <strong className="text-amber-700">{data.overview.avgPrideQualityScore4} / 4.0</strong>
                  </div>
                </div>

                {/* 4. Pride NPS độc lập & ẩn danh */}
                <div className="flex flex-col justify-between p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Pride NPS (Độc lập · Ẩn danh)
                    </span>
                    <Heart className="h-4 w-4 text-[#00736E]" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    {data.overview.npsSummary.isAnonymityMet ? (
                      <>
                        <span
                          className={`text-2xl font-extrabold ${
                            (data.overview.npsSummary.npsScore ?? 0) >= 50
                              ? 'text-emerald-600'
                              : (data.overview.npsSummary.npsScore ?? 0) >= 0
                              ? 'text-[#003B3A]'
                              : 'text-rose-600'
                          }`}
                        >
                          {(data.overview.npsSummary.npsScore ?? 0) > 0
                            ? `+${data.overview.npsSummary.npsScore}`
                            : data.overview.npsSummary.npsScore}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({data.overview.npsSummary.totalResponses} phản hồi · ĐTB {data.overview.npsSummary.averageScore10 ?? '—'}/10)
                        </span>
                      </>
                    ) : (
                      <span className="text-sm font-bold text-slate-600">
                        Ẩn bảo mật ({data.overview.npsSummary.totalResponses}/
                        {data.overview.npsSummary.minAnonymityThreshold} mẫu)
                      </span>
                    )}
                  </div>
                  {data.overview.npsSummary.isAnonymityMet ? (
                    <>
                      <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="bg-emerald-500"
                          style={{ width: `${data.overview.npsSummary.promoterPct || 0}%` }}
                        />
                        <div
                          className="bg-amber-400"
                          style={{ width: `${data.overview.npsSummary.passivePct || 0}%` }}
                        />
                        <div
                          className="bg-rose-500"
                          style={{ width: `${data.overview.npsSummary.detractorPct || 0}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] font-medium">
                        <span className="text-emerald-700">P: {data.overview.npsSummary.promoterPct}%</span>
                        <span className="text-amber-700">N: {data.overview.npsSummary.passivePct}%</span>
                        <span className="text-rose-700">D: {data.overview.npsSummary.detractorPct}%</span>
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Cần tối thiểu {data.overview.npsSummary.minAnonymityThreshold} phản hồi ẩn danh để hiển thị.
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* =====================================================================
                4. KHỐI PHÂN TÍCH TRỰC QUAN 2 CỘT (5 PHẨM CHẤT + TRƯỞNG THÀNH & PRIDE NPS)
               ===================================================================== */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* CỘT TRÁI (7/12): 5 Phẩm chất + Xổ chi tiết 14 tiêu chí ngay tại chỗ */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#003B3A]">
                      Phân tích 4 phẩm chất cốt lõi (IP2.1) &amp; Tự hào Sky-Line
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Thang 4.0/phẩm chất · Ngưỡng đạt ≥ 2.88 (72%) · Nhấn vào từng phẩm chất để xem tiêu chí
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleExpandAllQualities}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-[#00A19A] hover:text-[#00736E]"
                  >
                    {expandedQualityCodes.length === data.overview.qualitiesBreakdown.length ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Thu gọn tiêu chí
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Mở tất cả 14 tiêu chí
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 divide-y divide-[#F1F5F9] tabular-nums">
                  {data.overview.qualitiesBreakdown.map((q) => {
                    const isExpanded = expandedQualityCodes.includes(q.code);
                    return (
                      <div key={q.code} className="py-2.5 first:pt-1 last:pb-0">
                        <button
                          type="button"
                          onClick={() => toggleQualityExpand(q.code)}
                          className="group flex w-full flex-col gap-2 rounded-xl px-2 py-1.5 text-left transition hover:bg-[#F8FAFC]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`inline-flex h-6 min-w-[38px] items-center justify-center rounded-md px-1.5 text-[11px] font-bold ${
                                  q.includedInOfficialIp21
                                    ? 'bg-[#003B3A] text-white'
                                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                                }`}
                              >
                                {q.code}
                              </span>
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-900">{q.name}</span>
                                {!q.includedInOfficialIp21 && (
                                  <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                                    Mở rộng
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-slate-600">
                                ĐTB: <strong className="text-slate-900">{q.avgScore4}/4.0</strong>
                              </span>
                              <span className="min-w-[82px] text-right font-semibold text-[#00736E]">
                                Đạt {q.passRatePct}%
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 text-slate-400 group-hover:text-[#00736E]" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-[#00736E]" />
                              )}
                            </div>
                          </div>

                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${
                                q.includedInOfficialIp21 ? 'bg-[#00A19A]' : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.min(100, q.percentage)}%` }}
                            />
                          </div>
                        </button>

                        {/* Chi tiết tiêu chí xổ tại chỗ */}
                        {isExpanded && (
                          <div className="mt-2 ml-2 space-y-2 border-l-2 border-[#CCFBF1] pl-3">
                            {q.criteria.map((c) => {
                              const total = c.ratedCount || 1;
                              const p1 = Math.round(((c.distribution[1] || 0) / total) * 100);
                              const p2 = Math.round(((c.distribution[2] || 0) / total) * 100);
                              const p3 = Math.round(((c.distribution[3] || 0) / total) * 100);
                              const p4 = Math.round(((c.distribution[4] || 0) / total) * 100);
                              return (
                                <div
                                  key={c.code}
                                  className="rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <span className="font-bold text-[#00736E]">{c.code}</span>
                                      <span className="mx-1.5 text-slate-300">·</span>
                                      <span className="font-semibold text-slate-800">{c.shortName}</span>
                                      <p className="mt-0.5 text-[11px] text-slate-500">{c.statement}</p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-3 text-[11px]">
                                      <span className="rounded bg-white px-2 py-0.5 font-bold text-[#003B3A] border border-[#E2E8F0]">
                                        {c.avgScore4}/4.0
                                      </span>
                                      <span className="font-semibold text-emerald-700">
                                        M3–4: {c.passRatePct}%
                                      </span>
                                    </div>
                                  </div>
                                  <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                                    <div className="bg-rose-400" style={{ width: `${p1}%` }} title={`Mức 1: ${c.distribution[1] || 0}`} />
                                    <div className="bg-amber-400" style={{ width: `${p2}%` }} title={`Mức 2: ${c.distribution[2] || 0}`} />
                                    <div className="bg-[#00A19A]" style={{ width: `${p3}%` }} title={`Mức 3: ${c.distribution[3] || 0}`} />
                                    <div className="bg-emerald-600" style={{ width: `${p4}%` }} title={`Mức 4: ${c.distribution[4] || 0}`} />
                                  </div>
                                  <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                                    <span>M1: {c.distribution[1] || 0}</span>
                                    <span>M2: {c.distribution[2] || 0}</span>
                                    <span>M3: {c.distribution[3] || 0}</span>
                                    <span>M4: {c.distribution[4] || 0}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* CỘT PHẢI (5/12): Phân bố Trưởng thành IP2.1 + Phân tích Pride NPS */}
              <div className="flex flex-col gap-4 lg:col-span-5">
                {/* Phân bố mức độ trưởng thành */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs tabular-nums">
                  <div className="border-b border-[#F1F5F9] pb-2.5">
                    <h2 className="text-sm font-extrabold text-[#003B3A]">
                      Phân bố mức độ trưởng thành (IP2.1)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Xếp loại dựa hoàn toàn trên 4 phẩm chất cốt lõi (không dùng NPS)
                    </p>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    {[
                      { code: 'LAN_TOA', label: 'Mức 4 – Lan tỏa (≥ 85%)', bar: 'bg-emerald-600', text: 'text-emerald-700' },
                      { code: 'VUNG_VANG', label: 'Mức 3 – Vững vàng (72% – <85%)', bar: 'bg-[#00A19A]', text: 'text-[#00736E]' },
                      { code: 'DANG_REN_LUYEN', label: 'Mức 2 – Đang rèn luyện (50% – <72%)', bar: 'bg-amber-500', text: 'text-amber-700' },
                      { code: 'CAN_DONG_HANH', label: 'Mức 1 – Cần đồng hành (< 50%)', bar: 'bg-rose-500', text: 'text-rose-700' },
                    ].map((lv) => {
                      const count = data.overview.levelCounts[lv.code] || 0;
                      const pct =
                        data.overview.submittedCount > 0
                          ? Math.round((count / data.overview.submittedCount) * 100)
                          : 0;
                      return (
                        <div key={lv.code} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-semibold ${lv.text}`}>{lv.label}</span>
                            <span className="font-semibold text-slate-700">
                              {count} HS <span className="font-normal text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full rounded-full ${lv.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Phân tích Pride NPS & Yếu tố tự hào */}
                <div className="flex-1 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                    <div>
                      <h2 className="text-sm font-extrabold text-[#003B3A]">
                        Động lực Tự hào Sky-Line (Pride NPS)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        % Promoters (9–10) − % Detractors (0–6) · Bảo mật ẩn danh
                      </p>
                    </div>
                    {data.overview.npsSummary.isAnonymityMet &&
                      data.overview.npsSummary.anonymizedComments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowCommentsModal(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#00736E] hover:bg-teal-100/60"
                        >
                          <MessageSquareQuote className="h-3.5 w-3.5" />
                          Chia sẻ ({data.overview.npsSummary.anonymizedComments.length})
                        </button>
                      )}
                  </div>

                  {!data.overview.npsSummary.isAnonymityMet ? (
                    <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <p className="font-semibold">Chưa đủ mẫu để hiển thị thống kê ẩn danh</p>
                        <p className="mt-0.5 text-[11px] text-amber-800">
                          Hiện có <strong>{data.overview.npsSummary.totalResponses}</strong> /{' '}
                          <strong>{data.overview.npsSummary.minAnonymityThreshold}</strong> lượt phản hồi tối thiểu trong phạm vi đang chọn.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/50 py-2">
                          <div className="text-[11px] font-medium text-emerald-800">Promoters</div>
                          <div className="text-base font-extrabold text-emerald-700">
                            {data.overview.npsSummary.promoterPct}%
                          </div>
                          <div className="text-[10px] text-emerald-700/80">
                            {data.overview.npsSummary.promotersCount} HS
                          </div>
                        </div>
                        <div className="rounded-lg border border-amber-200/70 bg-amber-50/50 py-2">
                          <div className="text-[11px] font-medium text-amber-800">Passives</div>
                          <div className="text-base font-extrabold text-amber-700">
                            {data.overview.npsSummary.passivePct}%
                          </div>
                          <div className="text-[10px] text-amber-700/80">
                            {data.overview.npsSummary.passivesCount} HS
                          </div>
                        </div>
                        <div className="rounded-lg border border-rose-200/70 bg-rose-50/50 py-2">
                          <div className="text-[11px] font-medium text-rose-800">Detractors</div>
                          <div className="text-base font-extrabold text-rose-700">
                            {data.overview.npsSummary.detractorPct}%
                          </div>
                          <div className="text-[10px] text-rose-700/80">
                            {data.overview.npsSummary.detractorsCount} HS
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-semibold text-slate-600">
                          Yếu tố tạo niềm tự hào nổi bật
                        </div>
                        {data.overview.npsSummary.topReasons.slice(0, 5).map((r) => (
                          <div key={r.code} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="truncate pr-2 text-slate-700">{r.label}</span>
                              <span className="shrink-0 font-semibold text-[#003B3A]">
                                {r.count} ({r.pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#003B3A]"
                                style={{ width: `${Math.min(100, r.pct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                        {data.overview.npsSummary.topReasons.length === 0 && (
                          <p className="text-xs text-slate-400">Chưa có dữ liệu chọn yếu tố tự hào.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* =====================================================================
                5. SỔ CÁI ĐIỀU HÀNH HỢP NHẤT (LỚP · SO SÁNH · 14 TIÊU CHÍ · KỲ KHẢO SÁT)
               ===================================================================== */}
            <section className="space-y-3">
              {/* Segmented Control chuẩn Academic Ledger */}
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center print:hidden">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xs">
                  {[
                    {
                      id: 'CLASSES',
                      label: `Tổng hợp lớp (${data.classSummaries.length})`,
                      icon: Users,
                    },
                    {
                      id: 'COMPARISON',
                      label: 'So sánh Cơ sở, Khối & Học kỳ',
                      icon: Layers,
                    },
                    {
                      id: 'CRITERIA',
                      label: `Bảng 14 tiêu chí (${allCriteriaRows.length})`,
                      icon: ListChecks,
                    },
                    {
                      id: 'PERIODS',
                      label: `Quản lý kỳ khảo sát (${data.periods.length})`,
                      icon: Calendar,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeSection === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveSection(tab.id as WorkspaceSection)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#003B3A] text-white shadow-xs'
                            : 'text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A]'
                        }`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#5EEAD4]' : 'text-slate-400'}`} />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Bộ lọc nhanh riêng cho bảng lớp */}
                {activeSection === 'CLASSES' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-[11px]">
                      {[
                        { id: 'ALL' as ClassStatusFilter, label: 'Tất cả' },
                        { id: 'TARGET_MET' as ClassStatusFilter, label: 'Đạt ≥90%' },
                        { id: 'BELOW_TARGET' as ClassStatusFilter, label: 'Chưa đạt' },
                        { id: 'NO_DATA' as ClassStatusFilter, label: 'Chưa nộp' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setClassStatusFilter(f.id)}
                          className={`rounded-md px-2.5 py-1 font-semibold transition ${
                            classStatusFilter === f.id
                              ? 'bg-[#F0FDFA] text-[#00736E]'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-56">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={classSearch}
                        onChange={(e) => setClassSearch(e.target.value)}
                        placeholder="Tìm lớp, cơ sở, GVCN..."
                        className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* CHẾ ĐỘ 1: BẢNG TỔNG HỢP LỚP (CHUẨN SKY-LINE ACADEMIC LEDGER TABLE) */}
              {activeSection === 'CLASSES' && (
                <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-[#003B3A] bg-[#003B3A]">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="px-3 py-3 text-white">Lớp / Khối</th>
                          <th className="px-3 py-3 text-teal-100">Cơ sở</th>
                          <th className="px-3 py-3 text-teal-100">GVCN</th>
                          <th className="px-3 py-3 text-center text-teal-100">Tiến độ nộp</th>
                          <th className="px-3 py-3 text-center text-teal-100">ĐTB IP2.1 (/16)</th>
                          <th className="px-3 py-3 text-center text-[#5EEAD4]">Tỷ lệ đạt IP2.1</th>
                          <th className="px-3 py-3 text-center text-teal-100">5 phẩm chất (/20)</th>
                          <th className="px-3 py-3 text-center text-teal-100">Tự hào (/4)</th>
                          <th className="px-3 py-3 text-center text-[#5EEAD4]">Pride NPS</th>
                          <th className="px-3 py-3 text-center text-teal-100">Đồng hành GVCN</th>
                          <th className="px-3 py-3 text-right text-white">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white text-xs tabular-nums">
                        {filteredClassRows.map((row) => {
                          const isSelected = classId === row.classId;
                          return (
                            <tr
                              key={row.classId}
                              className={`align-middle transition-colors ${
                                isSelected
                                  ? 'bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]'
                                  : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <td className="px-3 py-3 align-middle">
                                <span className="font-bold text-[#003B3A]">{row.className}</span>
                                <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  K{row.gradeLevel}
                                </span>
                              </td>
                              <td className="px-3 py-3 align-middle text-slate-700">{row.campusName}</td>
                              <td className="px-3 py-3 align-middle text-slate-700">
                                {row.homeroomTeacherName}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <div className="font-semibold text-slate-800">
                                  {row.submittedCount}/{row.totalStudents}{' '}
                                  <span className="font-normal text-slate-500">({row.completionRatePct}%)</span>
                                </div>
                                <div className="mx-auto mt-1 h-1 w-16 overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full bg-[#00A19A]"
                                    style={{ width: `${Math.min(100, row.completionRatePct)}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-bold text-[#003B3A]">
                                {row.avgIp21Score16}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    row.ip21MeetsSchoolTarget
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : row.ip21PassRatePct >= 72
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.ip21PassRatePct}%
                                </span>
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-medium text-slate-800">
                                {row.avgExtendedScore20}
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-semibold text-amber-700">
                                {row.avgPrideQualityScore4}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                {row.nps.isAnonymityMet ? (
                                  <span className="font-bold text-[#00736E]">
                                    {(row.nps.npsScore ?? 0) > 0
                                      ? `+${row.nps.npsScore}`
                                      : row.nps.npsScore}{' '}
                                    <span className="text-[10px] font-normal text-slate-500">
                                      ({row.nps.totalResponses})
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    Ẩn ({row.nps.totalResponses}/5)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3 text-center align-middle text-slate-600">
                                {row.gvcnReviewedCount} NX · {row.cvhtLinkedCount} CVHT
                              </td>
                              <td className="px-3 py-3 text-right align-middle">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDrillDownClass(row.classId, row.campusId, row.gradeLevel)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#00736E] transition hover:bg-[#003B3A] hover:text-white hover:border-[#003B3A]"
                                >
                                  <Eye className="h-3 w-3" />
                                  Đi sâu
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredClassRows.length === 0 && (
                          <tr>
                            <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                              Không có lớp học nào khớp với bộ lọc hiện tại.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* CHẾ ĐỘ 2: SO SÁNH CƠ SỞ, KHỐI & HK1/HK2 */}
              {activeSection === 'COMPARISON' && (
                <div className="space-y-4">
                  {/* Đối sánh HK1 vs HK2 gọn thành 1 dải */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                      <h3 className="text-sm font-extrabold text-[#003B3A]">
                        Đối sánh tiến bộ Học kỳ I và Học kỳ II
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 font-semibold text-[#00736E]">
                          Δ Điểm IP2.1:{' '}
                          {data.comparisons.bySemester.deltaIp21Score16 >= 0 ? '+' : ''}
                          {data.comparisons.bySemester.deltaIp21Score16} đ
                        </span>
                        <span className="rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 font-semibold text-[#00736E]">
                          Δ Tỷ lệ đạt:{' '}
                          {data.comparisons.bySemester.deltaIp21PassRatePct >= 0 ? '+' : ''}
                          {data.comparisons.bySemester.deltaIp21PassRatePct}%
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {[data.comparisons.bySemester.hk1, data.comparisons.bySemester.hk2].map((sem) => (
                        <div
                          key={sem.semester}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-[#003B3A]">{sem.label}</div>
                            <div className="text-[11px] text-slate-500">
                              Đã nộp: {sem.submittedCount}/{sem.totalStudents} HS ({sem.completionRatePct}%)
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-right text-xs">
                            <div>
                              <div className="text-[10px] text-slate-500">ĐTB IP2.1</div>
                              <div className="font-extrabold text-[#003B3A]">{sem.avgIp21Score16}/16</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Đạt ≥72%</div>
                              <div className="font-extrabold text-emerald-700">{sem.ip21PassRatePct}%</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Pride NPS</div>
                              <div className="font-extrabold text-[#00736E]">
                                {sem.nps.isAnonymityMet ? sem.nps.npsScore : 'Ẩn (<5)'}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bảng so sánh theo Cơ sở */}
                  <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                    <div className="flex items-center gap-2 border-b border-[#F1F5F9] px-4 py-3">
                      <Building2 className="h-4 w-4 text-[#00736E]" />
                      <h3 className="text-sm font-extrabold text-[#003B3A]">
                        So sánh theo Cơ sở (Tính từ dữ liệu gốc)
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="border-b border-[#003B3A] bg-[#003B3A]">
                          <tr className="text-[11px] font-semibold whitespace-nowrap">
                            <th className="px-3 py-3 text-white">Cơ sở</th>
                            <th className="px-3 py-3 text-center text-teal-100">Số lớp</th>
                            <th className="px-3 py-3 text-center text-teal-100">Tiến độ hoàn thành</th>
                            <th className="px-3 py-3 text-center text-teal-100">ĐTB IP2.1 (/16)</th>
                            <th className="px-3 py-3 text-center text-[#5EEAD4]">Tỷ lệ đạt IP2.1</th>
                            <th className="px-3 py-3 text-center text-teal-100">5 phẩm chất (/20)</th>
                            <th className="px-3 py-3 text-center text-teal-100">Tự hào (/4)</th>
                            <th className="px-3 py-3 text-center text-[#5EEAD4]">Pride NPS</th>
                            <th className="px-3 py-3 text-right text-white">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] bg-white text-xs tabular-nums">
                          {data.comparisons.byCampus.map((cp) => (
                            <tr key={cp.campusId} className="align-middle transition-colors hover:bg-[#F8FAFC]">
                              <td className="px-3 py-3 align-middle font-bold text-[#003B3A]">
                                {cp.campusName}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">{cp.classCount}</td>
                              <td className="px-3 py-3 text-center align-middle">
                                {cp.submittedCount}/{cp.totalStudents} ({cp.completionRatePct}%)
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-bold text-slate-900">
                                {cp.avgIp21Score16}
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    cp.ip21MeetsSchoolTarget
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-[#F0FDFA] text-[#00736E]'
                                  }`}
                                >
                                  {cp.ip21PassRatePct}%
                                </span>
                              </td>
                              <td className="px-3 py-3 text-center align-middle">{cp.avgExtendedScore20}</td>
                              <td className="px-3 py-3 text-center align-middle font-semibold text-amber-700">
                                {cp.avgPrideQualityScore4}
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-bold text-[#00736E]">
                                {cp.nps.isAnonymityMet
                                  ? `${cp.nps.npsScore} (${cp.nps.totalResponses})`
                                  : `Ẩn (${cp.nps.totalResponses}/5)`}
                              </td>
                              <td className="px-3 py-3 text-right align-middle">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownCampus(cp.campusId)}
                                  className="rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#00736E] hover:bg-[#003B3A] hover:text-white hover:border-[#003B3A]"
                                >
                                  Lọc cơ sở
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bảng so sánh theo Khối 4–12 */}
                  <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                    <div className="flex items-center gap-2 border-b border-[#F1F5F9] px-4 py-3">
                      <Layers className="h-4 w-4 text-[#00736E]" />
                      <h3 className="text-sm font-extrabold text-[#003B3A]">
                        So sánh theo Khối lớp (Khối 4 – Khối 12)
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="border-b border-[#003B3A] bg-[#003B3A]">
                          <tr className="text-[11px] font-semibold whitespace-nowrap">
                            <th className="px-3 py-3 text-white">Khối</th>
                            <th className="px-3 py-3 text-teal-100">Cấp học</th>
                            <th className="px-3 py-3 text-center text-teal-100">Số lớp</th>
                            <th className="px-3 py-3 text-center text-teal-100">Tiến độ</th>
                            <th className="px-3 py-3 text-center text-teal-100">ĐTB IP2.1 (/16)</th>
                            <th className="px-3 py-3 text-center text-[#5EEAD4]">Tỷ lệ đạt IP2.1</th>
                            <th className="px-3 py-3 text-center text-teal-100">Tự hào (/4)</th>
                            <th className="px-3 py-3 text-center text-[#5EEAD4]">Pride NPS</th>
                            <th className="px-3 py-3 text-right text-white">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] bg-white text-xs tabular-nums">
                          {data.comparisons.byGrade.map((g) => (
                            <tr key={g.gradeLevel} className="align-middle transition-colors hover:bg-[#F8FAFC]">
                              <td className="px-3 py-3 align-middle font-bold text-[#003B3A]">
                                {g.gradeLabel}
                              </td>
                              <td className="px-3 py-3 align-middle text-slate-600">{g.educationStage}</td>
                              <td className="px-3 py-3 text-center align-middle">{g.classCount}</td>
                              <td className="px-3 py-3 text-center align-middle">
                                {g.submittedCount}/{g.totalStudents} ({g.completionRatePct}%)
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-bold text-slate-900">
                                {g.avgIp21Score16}
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-semibold text-emerald-700">
                                {g.ip21PassRatePct}%
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-semibold text-amber-700">
                                {g.avgPrideQualityScore4}
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-bold text-[#00736E]">
                                {g.nps.isAnonymityMet
                                  ? `${g.nps.npsScore} (${g.nps.totalResponses})`
                                  : `Ẩn (${g.nps.totalResponses}/5)`}
                              </td>
                              <td className="px-3 py-3 text-right align-middle">
                                <button
                                  type="button"
                                  onClick={() => handleDrillDownGrade(g.gradeLevel)}
                                  className="rounded-lg border border-teal-200 bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#00736E] hover:bg-[#003B3A] hover:text-white hover:border-[#003B3A]"
                                >
                                  Lọc khối
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* CHẾ ĐỘ 3: BẢNG TỔNG HỢP 14 TIÊU CHÍ */}
              {activeSection === 'CRITERIA' && (
                <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-[#003B3A] bg-[#003B3A]">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="px-3 py-3 text-white">Mã tiêu chí</th>
                          <th className="px-3 py-3 text-teal-100">Phẩm chất</th>
                          <th className="px-3 py-3 text-teal-100">Nội dung tiêu chí &amp; hành vi cốt lõi</th>
                          <th className="px-3 py-3 text-center text-teal-100">ĐTB (/4.0)</th>
                          <th className="px-3 py-3 text-center text-[#5EEAD4]">Đạt Mức 3–4</th>
                          <th className="px-3 py-3 text-teal-100">Phân bố Mức 1 – Mức 4</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white text-xs tabular-nums">
                        {allCriteriaRows.map((c) => {
                          const total = c.ratedCount || 1;
                          const p1 = Math.round(((c.distribution[1] || 0) / total) * 100);
                          const p2 = Math.round(((c.distribution[2] || 0) / total) * 100);
                          const p3 = Math.round(((c.distribution[3] || 0) / total) * 100);
                          const p4 = Math.round(((c.distribution[4] || 0) / total) * 100);
                          return (
                            <tr key={c.code} className="align-middle transition-colors hover:bg-[#F8FAFC]">
                              <td className="px-3 py-3 align-middle font-bold text-[#003B3A] whitespace-nowrap">
                                {c.code}
                              </td>
                              <td className="px-3 py-3 align-middle whitespace-nowrap">
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    c.includedInOfficialIp21
                                      ? 'bg-[#003B3A] text-white'
                                      : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {c.qualityCode}
                                </span>
                                <span className="ml-1.5 text-slate-700">{c.qualityName}</span>
                              </td>
                              <td className="px-3 py-3 align-middle">
                                <div className="font-semibold text-slate-900">{c.shortName}</div>
                                <div className="mt-0.5 text-[11px] text-slate-500">{c.statement}</div>
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                <span className="rounded-md bg-[#F0FDFA] px-2 py-0.5 font-bold text-[#003B3A]">
                                  {c.avgScore4}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-center align-middle font-semibold text-emerald-700">
                                {c.passRatePct}%
                              </td>
                              <td className="min-w-[200px] px-3 py-3 align-middle">
                                <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div className="bg-rose-400" style={{ width: `${p1}%` }} />
                                  <div className="bg-amber-400" style={{ width: `${p2}%` }} />
                                  <div className="bg-[#00A19A]" style={{ width: `${p3}%` }} />
                                  <div className="bg-emerald-600" style={{ width: `${p4}%` }} />
                                </div>
                                <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                                  <span>M1: {c.distribution[1] || 0}</span>
                                  <span>M2: {c.distribution[2] || 0}</span>
                                  <span>M3: {c.distribution[3] || 0}</span>
                                  <span>M4: {c.distribution[4] || 0}</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* CHẾ ĐỘ 4: QUẢN LÝ KỲ KHẢO SÁT */}
              {activeSection === 'PERIODS' && (
                <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-[#003B3A] bg-[#003B3A]">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="px-3 py-3 text-white">Mã &amp; Tên kỳ khảo sát</th>
                          <th className="px-3 py-3 text-teal-100">Học kỳ / Phạm vi</th>
                          <th className="px-3 py-3 text-teal-100">Thời gian mở kỳ</th>
                          <th className="px-3 py-3 text-center text-teal-100">Tiến độ &amp; NPS</th>
                          <th className="px-3 py-3 text-center text-[#5EEAD4]">Trạng thái</th>
                          <th className="px-3 py-3 text-right text-white">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white text-xs tabular-nums">
                        {data.periods.map((p) => {
                          const isSelected = data.selectedPeriod?.id === p.id;
                          return (
                            <tr
                              key={p.id}
                              className={`align-middle transition-colors ${
                                isSelected
                                  ? 'bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]'
                                  : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <td className="px-3 py-3 align-middle">
                                <button
                                  type="button"
                                  onClick={() => setPeriodId(p.id)}
                                  className="text-left group"
                                >
                                  <div className="font-bold text-[#003B3A] group-hover:underline">
                                    {p.title}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {p.code} · Phiên bản {p.criteriaVersion}
                                  </div>
                                </button>
                              </td>
                              <td className="px-3 py-3 align-middle text-slate-700">
                                <div className="font-semibold">{p.semester}</div>
                                <div className="text-[11px] text-slate-500">
                                  Khối {p.targetGrades.join(', ')}
                                </div>
                              </td>
                              <td className="px-3 py-3 align-middle text-slate-700 whitespace-nowrap">
                                {formatDateVi(p.startDate)} – {formatDateVi(p.extendedUntil || p.endDate)}
                              </td>
                              <td className="px-3 py-3 text-center align-middle text-slate-700">
                                <div>
                                  <strong>{p.stats?.submittedCount || 0}</strong> nộp ·{' '}
                                  {p.stats?.draftCount || 0} nháp
                                </div>
                                <div className="text-[11px] text-[#00736E]">
                                  NPS: {p.stats?.npsResponsesCount || 0} lượt
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center align-middle">
                                {renderPeriodStatusBadge(p.status)}
                              </td>
                              <td className="px-3 py-3 text-right align-middle">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                  {p.status !== 'OPEN' && (
                                    <button
                                      type="button"
                                      onClick={() => handleChangePeriodStatus(p.id, 'OPEN')}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                    >
                                      <Unlock className="h-3 w-3" />
                                      Mở kỳ
                                    </button>
                                  )}
                                  {p.status === 'OPEN' && (
                                    <button
                                      type="button"
                                      onClick={() => handleChangePeriodStatus(p.id, 'CLOSED')}
                                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                                    >
                                      <Lock className="h-3 w-3" />
                                      Đóng kỳ
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setExtendModalPeriod(p);
                                      setExtendDateValue(
                                        new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#00A19A] hover:text-[#00736E]"
                                  >
                                    <Clock className="h-3 w-3" />
                                    Gia hạn
                                  </button>
                                  {p.status !== 'PUBLISHED' && (
                                    <button
                                      type="button"
                                      onClick={() => handleChangePeriodStatus(p.id, 'PUBLISHED')}
                                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                    >
                                      <Megaphone className="h-3 w-3" />
                                      Công bố
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {data.periods.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">
                              Chưa có kỳ khảo sát nào. Nhấn &ldquo;Tạo kỳ khảo sát&rdquo; ở góc trên để khởi tạo.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>

      {/* =====================================================================
          MODAL: TIẾNG NÓI ẨN DANH TỪ HỌC SINH (PRIDE NPS COMMENTS)
         ===================================================================== */}
      {showCommentsModal && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#003B3A] px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">
                  Tiếng nói ẩn danh từ học sinh ({data.overview.npsSummary.anonymizedComments.length})
                </h3>
                <p className="text-[11px] text-teal-100">
                  Đã lược bỏ hoàn toàn định danh cá nhân · Phạm vi: {selectedCampusName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCommentsModal(false)}
                className="rounded-lg p-1 text-teal-100 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 overflow-y-auto p-5 md:grid-cols-2">
              {data.overview.npsSummary.anonymizedComments.map((c, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                >
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      c.group === 'PROMOTER'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.group === 'PASSIVE'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    Nhóm {c.group}
                  </span>
                  {c.proudMoments && (
                    <p className="mt-2 text-slate-800">
                      <strong className="text-[#00736E]">Điều tự hào:</strong> {c.proudMoments}
                    </p>
                  )}
                  {c.improvementIdeas && (
                    <p className="mt-1.5 text-slate-700">
                      <strong className="text-slate-800">Đề xuất cải thiện:</strong>{' '}
                      {c.improvementIdeas}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: TẠO KỲ KHẢO SÁT MỚI
         ===================================================================== */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#003B3A] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">
                Khởi tạo kỳ Tự nhìn nhận 5 Phẩm chất &amp; Pride NPS (Khối 4–12)
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-teal-100 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePeriod} className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Mã kỳ khảo sát *</label>
                  <input
                    type="text"
                    required
                    value={newPeriodForm.code}
                    onChange={(e) => setNewPeriodForm({ ...newPeriodForm, code: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-medium focus:border-[#00A19A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Học kỳ *</label>
                  <select
                    value={newPeriodForm.semester}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      const suggested = buildSuggestedPeriodIdentity(nextSem);
                      setNewPeriodForm({
                        ...newPeriodForm,
                        semester: nextSem,
                        code: suggested.code,
                        title: suggested.title,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-medium focus:border-[#00A19A] focus:outline-none"
                  >
                    <option value="HK1">Học kỳ I (HK1)</option>
                    <option value="HK2">Học kỳ II (HK2)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tên kỳ khảo sát *</label>
                <input
                  type="text"
                  required
                  value={newPeriodForm.title}
                  onChange={(e) => setNewPeriodForm({ ...newPeriodForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-medium focus:border-[#00A19A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Ngày bắt đầu</label>
                  <DateInput
                    value={newPeriodForm.startDate}
                    onChange={(e) => setNewPeriodForm({ ...newPeriodForm, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Ngày kết thúc</label>
                  <DateInput
                    value={newPeriodForm.endDate}
                    onChange={(e) => setNewPeriodForm({ ...newPeriodForm, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Trạng thái ban đầu</label>
                  <select
                    value={newPeriodForm.status}
                    onChange={(e) => setNewPeriodForm({ ...newPeriodForm, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-[#003B3A] focus:border-[#00A19A] focus:outline-none"
                  >
                    <option value="OPEN">Mở kỳ ngay (OPEN)</option>
                    <option value="DRAFT">Lưu bản nháp (DRAFT)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  Khối lớp áp dụng (Mặc định Khối 4–12)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['4', '5', '6', '7', '8', '9', '10', '11', '12'].map((g) => {
                    const checked = newPeriodForm.targetGrades.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          const next = checked
                            ? newPeriodForm.targetGrades.filter((x) => x !== g)
                            : [...newPeriodForm.targetGrades, g];
                          if (next.length > 0) {
                            setNewPeriodForm({ ...newPeriodForm, targetGrades: next });
                          }
                        }}
                        className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                          checked
                            ? 'bg-[#003B3A] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Khối {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Thông điệp hướng dẫn học sinh
                </label>
                <textarea
                  rows={2}
                  value={newPeriodForm.guidelineMascotMsg}
                  onChange={(e) =>
                    setNewPeriodForm({ ...newPeriodForm, guidelineMascotMsg: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 focus:border-[#00A19A] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingPeriod}
                  className="rounded-xl bg-[#003B3A] px-5 py-2 font-semibold text-white shadow-xs hover:bg-[#005854] disabled:opacity-50"
                >
                  {submittingPeriod ? 'Đang khởi tạo...' : 'Xác nhận tạo kỳ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: GIA HẠN KỲ KHẢO SÁT
         ===================================================================== */}
      {extendModalPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#003B3A] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">Gia hạn kỳ khảo sát</h3>
              <button
                type="button"
                onClick={() => setExtendModalPeriod(null)}
                className="rounded-lg p-1 text-teal-100 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleExtendPeriodDeadline} className="space-y-4 p-5 text-xs">
              <p className="font-medium text-slate-700">{extendModalPeriod.title}</p>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Ngày kết thúc mới *</label>
                <DateInput
                  required
                  value={extendDateValue}
                  onChange={(e) => setExtendDateValue(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-medium"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setExtendModalPeriod(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#003B3A] px-4 py-2 font-semibold text-white hover:bg-[#005854]"
                >
                  Lưu gia hạn &amp; Mở lại kỳ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
