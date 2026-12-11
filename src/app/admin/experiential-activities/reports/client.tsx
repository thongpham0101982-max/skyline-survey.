"use client";
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';
import { 
  BarChart3, Users, FileCheck, Layers, Calendar, 
  Building2, GraduationCap, Download, CheckCircle2, 
  Clock, AlertCircle, Sparkles, Filter, ChevronRight, Activity,
  Search, Eye, BookOpen, UserCheck, CheckCircle, AlertTriangle,
  RotateCcw, X, Printer, ChevronDown, FileSpreadsheet, ClipboardList, PauseCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { ExperientialTabs } from '@/components/ExperientialTabs';
import { SkylineBannerOverlay } from '@/components/ui/SkylineBannerOverlay';

const EVAL_COLORS = {
  COMPLETED: '#059669', // Emerald
  IN_PROGRESS: '#0284C7', // Sky blue
  NOT_STARTED: '#F59E0B', // Amber
  NOT_DEPLOYED: '#64748B' // Slate (GVCN báo chưa triển khai)
};

export function ExperientialReportsClient(props?: { academicYears?: any[]; activeYearId?: string; activeYearName?: string }) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);

  // Filters
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [campuses, setCampuses] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedCampusId, setSelectedCampusId] = useState('ALL');
  const [selectedLevel, setSelectedLevel] = useState('ALL');
  const [selectedGrade, setSelectedGrade] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedEvalStatus, setSelectedEvalStatus] = useState('ALL');
  const [selectedClassId, setSelectedClassId] = useState('ALL');

  // Search & Tab View State
  const [activeTab, setActiveTab] = useState<'SUMMARY_REPORT' | 'DEPLOYED_PLANS' | 'CLASS_SUMMARY' | 'ACTIVITY_DETAIL' | 'CAMPUS_TLHN'>('SUMMARY_REPORT');
  const [summaryScope, setSummaryScope] = useState<'SYSTEM_CAMPUS' | 'BY_CLASS'>('SYSTEM_CAMPUS');
  const [selectedCampusDrillCode, setSelectedCampusDrillCode] = useState<string>('ALL');
  const [classSearch, setClassSearch] = useState('');
  const [planSearch, setPlanSearch] = useState('');
  const [detailSearch, setDetailSearch] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showAtRiskDrawer, setShowAtRiskDrawer] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/academic-years').then(r => r.json()).catch(() => []),
      fetch('/api/campuses').then(r => r.json()).catch(() => [])
    ]).then(([years, camps]) => {
      if (Array.isArray(years) && years.length > 0) {
        setAcademicYears(years);
        const active = years.find((y: any) => y.status === 'ACTIVE' && !y.isOff) || years[0];
        setSelectedYearId(active?.id || '');
      }
      if (Array.isArray(camps)) setCampuses(camps);
    });
  }, []);

  const loadStats = useCallback(() => {
    if (!selectedYearId) return;
    setLoading(true);
    let url = `/api/admin/experiential-activities/stats?academicYearId=${selectedYearId}`;
    if (selectedCampusId !== 'ALL') url += `&campusId=${selectedCampusId}`;
    if (selectedLevel !== 'ALL') url += `&level=${encodeURIComponent(selectedLevel)}`;
    if (selectedGrade !== 'ALL') url += `&grade=${encodeURIComponent(selectedGrade)}`;
    if (selectedMonth !== 'ALL') url += `&month=${selectedMonth}`;
    if (selectedEvalStatus !== 'ALL') url += `&evalStatus=${selectedEvalStatus}`;
    if (selectedClassId !== 'ALL') url += `&classId=${encodeURIComponent(selectedClassId)}`;

    fetch(url)
      .then(r => r.json())
      .then(data => {
        setStats(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [selectedYearId, selectedCampusId, selectedLevel, selectedGrade, selectedMonth, selectedEvalStatus, selectedClassId]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Resolve Campus cleanly from campusId/campusCode/campusName OR fallback to CS1..CS5 suffix in className (e.g. 1.1_CS1, 1.1INT_CS3)
  const resolveCampusInfo = useCallback((row: any) => {
    const rawId = String(row?.campusId || '').trim();
    const rawCode = String(row?.campusCode || '').trim().toUpperCase();
    const rawName = String(row?.campusName || '').trim();

    let matchedCampus = campuses.find(
      (c: any) =>
        (rawId && c.id === rawId) ||
        (rawCode && String(c.campusCode || '').toUpperCase() === rawCode) ||
        (rawName && String(c.campusName || '').toLowerCase() === rawName.toLowerCase())
    );

    let inferredCode = rawCode;
    if (!inferredCode) {
      const clsStr = String(row?.className || '');
      const m = clsStr.match(/(?:^|[_\-\s])(CS[1-5])(?:\b|$)/i) || clsStr.match(/(CS[1-5])/i);
      if (m && m[1]) {
        inferredCode = m[1].toUpperCase();
      }
    }

    if (!matchedCampus && inferredCode) {
      matchedCampus = campuses.find(
        (c: any) =>
          String(c.campusCode || '').toUpperCase() === inferredCode ||
          String(c.campusName || '').toUpperCase().includes(inferredCode)
      );
    }

    const code = String(matchedCampus?.campusCode || inferredCode || '').toUpperCase();
    const name = matchedCampus?.campusName || rawName || (code ? `Cơ sở ${code}` : 'Khác');
    const id = matchedCampus?.id || rawId || code || 'OTHER';
    const sortKey = code || name;
    return { id, code, name, sortKey };
  }, [campuses]);

  // Filtered Class Summary (supports instant campus drilldown + search)
  const filteredClassSummary = useMemo(() => {
    let list: any[] = stats?.classSummary || [];
    if (selectedCampusDrillCode !== 'ALL') {
      list = list.filter((c) => {
        const info = resolveCampusInfo(c);
        return info.code === selectedCampusDrillCode || info.id === selectedCampusDrillCode;
      });
    }
    if (!classSearch.trim()) return list;
    const q = classSearch.toLowerCase().trim();
    return list.filter(c => {
      const info = resolveCampusInfo(c);
      return (
        c.className?.toLowerCase().includes(q) ||
        info.name?.toLowerCase().includes(q) ||
        info.code?.toLowerCase().includes(q) ||
        c.homeroomTeacherName?.toLowerCase().includes(q) ||
        c.subjectTeachersText?.toLowerCase().includes(q)
      );
    });
  }, [stats?.classSummary, classSearch, selectedCampusDrillCode, resolveCampusInfo]);

  // Group filtered classes by Campus (for 3-tier Report & Printable A4)
  const groupedClassesByCampus = useMemo(() => {
    const map = new Map<string, { campusKey: string; campusName: string; campusCode: string; sortKey: string; classes: any[]; totalAssigned: number; completedCount: number; meetingTargetCount: number }>();
    for (const cs of filteredClassSummary) {
      const cInfo = resolveCampusInfo(cs);
      const key = cInfo.code || cInfo.id;
      if (!map.has(key)) {
        map.set(key, {
          campusKey: key,
          campusName: cInfo.name,
          campusCode: cInfo.code,
          sortKey: cInfo.sortKey,
          classes: [],
          totalAssigned: 0,
          completedCount: 0,
          meetingTargetCount: 0,
        });
      }
      const grp = map.get(key)!;
      grp.classes.push(cs);
      grp.totalAssigned += Number(cs.totalAssigned || 0);
      grp.completedCount += Number(cs.completedCount || 0);
      if (cs.isTargetMet) grp.meetingTargetCount += 1;
    }

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        classes: [...g.classes].sort((a, b) => (a.className || '').localeCompare(b.className || '', 'vi', { numeric: true })),
        completionRate: g.totalAssigned > 0 ? Math.round((g.completedCount / g.totalAssigned) * 100) : 0,
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'vi', { numeric: true }));
  }, [filteredClassSummary, resolveCampusInfo]);

  // Aggregated Deployed Plans Summary (nắm rõ từng kế hoạch đã triển khai & tiến độ đánh giá trên các lớp)
  const deployedPlansSummary = useMemo(() => {
    const list: any[] = stats?.classProgress || [];
    const map = new Map<string, any>();
    for (const item of list) {
      const key = `${item.activityName || 'Chưa đặt tên'}__${item.month || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          activityName: item.activityName || 'Chưa đặt tên',
          month: item.month || 'Trong năm',
          monthNumber: item.monthNumber || 99,
          themeName: item.themeName || '',
          integratedSubjects: item.integratedSubjects || '',
          location: item.location || '',
          evalMode: item.evalMode || 'Bảng kiểm quan sát',
          totalClasses: 0,
          completedClasses: 0,
          inProgressClasses: 0,
          notStartedClasses: 0,
          notDeployedClasses: 0,
          totalStudents: 0,
          evaluatedStudents: 0,
          campuses: new Set<string>(),
        });
      }
      const row = map.get(key);
      row.totalClasses += 1;
      if (item.evalStatus === 'DA_DANH_GIA') row.completedClasses += 1;
      else if (item.evalStatus === 'CHUA_TRIEN_KHAI') row.notDeployedClasses += 1;
      else if (item.evalStatus === 'DANG_DANH_GIA') row.inProgressClasses += 1;
      else row.notStartedClasses += 1;
      row.totalStudents += Number(item.totalStudents || 0);
      row.evaluatedStudents += Number(item.evaluatedStudents || 0);
      if (item.campusCode || item.campusName) row.campuses.add(item.campusCode || item.campusName);
    }

    const schoolMonthRank = (m: number) => {
      const order = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7];
      const idx = order.indexOf(m);
      return idx === -1 ? 99 : idx;
    };

    let arr = Array.from(map.values()).map((r) => ({
      ...r,
      campusesList: Array.from(r.campuses),
      completionRate: r.totalClasses > 0 ? Math.round((r.completedClasses / r.totalClasses) * 100) : 0,
      studentEvalRate: r.totalStudents > 0 ? Math.round((r.evaluatedStudents / r.totalStudents) * 100) : 0,
    }));

    if (planSearch.trim()) {
      const q = planSearch.toLowerCase().trim();
      arr = arr.filter(
        (p) =>
          p.activityName.toLowerCase().includes(q) ||
          p.themeName.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          p.month.toLowerCase().includes(q)
      );
    }

    arr.sort((a, b) => schoolMonthRank(a.monthNumber) - schoolMonthRank(b.monthNumber) || b.totalClasses - a.totalClasses);
    return arr;
  }, [stats?.classProgress, planSearch]);

  // 3-Tier Summary Aggregation: Campus-level & System-level & Per-Class Deployed Plans
  const { campusSummaryReport, systemSummaryTotals, classPlansMap } = useMemo(() => {
    const classList: any[] = stats?.classSummary || [];
    const progressList: any[] = stats?.classProgress || [];

    const campusMap = new Map<string, any>();
    const plansByClass = new Map<string, any[]>();

    for (const cs of classList) {
      const cInfo = resolveCampusInfo(cs);
      const cKey = cInfo.code || cInfo.id;
      if (!campusMap.has(cKey)) {
        campusMap.set(cKey, {
          campusId: cInfo.id,
          campusCode: cInfo.code,
          campusName: cInfo.name,
          sortKey: cInfo.sortKey,
          totalClasses: 0,
          classesMeetingTarget: 0,
          totalAssigned: 0,
          completedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          notDeployedCount: 0,
          totalStudents: 0,
          evaluatedStudents: 0,
          planNames: new Set<string>(),
        });
      }
      const cRow = campusMap.get(cKey);
      cRow.totalClasses += 1;
      if (cs.isTargetMet) cRow.classesMeetingTarget += 1;
      cRow.totalAssigned += Number(cs.totalAssigned || 0);
      cRow.completedCount += Number(cs.completedCount || 0);
      cRow.inProgressCount += Number(cs.inProgressCount || 0);
      cRow.notStartedCount += Number(cs.notStartedCount || 0);
      cRow.notDeployedCount += Number(cs.notDeployedCount || 0);
    }

    const systemPlansSet = new Set<string>();
    for (const cp of progressList) {
      const cInfo = resolveCampusInfo(cp);
      const cKey = cInfo.code || cInfo.id;
      if (cp.activityName) systemPlansSet.add(cp.activityName);
      if (campusMap.has(cKey)) {
        const cRow = campusMap.get(cKey);
        if (cp.activityName) cRow.planNames.add(cp.activityName);
        cRow.totalStudents += Number(cp.totalStudents || 0);
        cRow.evaluatedStudents += Number(cp.evaluatedStudents || 0);
      }
      const clsKey = cp.className || cp.classId || '';
      if (clsKey) {
        if (!plansByClass.has(clsKey)) plansByClass.set(clsKey, []);
        plansByClass.get(clsKey)!.push({
          activityName: cp.activityName || 'Hoạt động',
          month: cp.month || '',
          evalStatus: cp.evalStatus,
          notDeployedReason: cp.notDeployedReason || '',
          progressPercent: Number(cp.progressPercent || 0),
          evaluatedStudents: Number(cp.evaluatedStudents || 0),
          totalStudents: Number(cp.totalStudents || 0),
        });
      }
    }

    const campusRows = Array.from(campusMap.values())
      .map((c) => ({
        ...c,
        deployedPlansCount: c.planNames.size,
        targetComplianceRate: c.totalClasses > 0 ? Math.round((c.classesMeetingTarget / c.totalClasses) * 100) : 0,
        completionRate: c.totalAssigned > 0 ? Math.round((c.completedCount / c.totalAssigned) * 100) : 0,
        studentEvalRate: c.totalStudents > 0 ? Math.round((c.evaluatedStudents / c.totalStudents) * 100) : 0,
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'vi', { numeric: true }));

    const sysTotalClasses = campusRows.reduce((s, r) => s + r.totalClasses, 0);
    const sysMeetingTarget = campusRows.reduce((s, r) => s + r.classesMeetingTarget, 0);
    const sysTotalAssigned = campusRows.reduce((s, r) => s + r.totalAssigned, 0);
    const sysCompleted = campusRows.reduce((s, r) => s + r.completedCount, 0);
    const sysInProgress = campusRows.reduce((s, r) => s + r.inProgressCount, 0);
    const sysNotStarted = campusRows.reduce((s, r) => s + r.notStartedCount, 0);
    const sysTotalStudents = campusRows.reduce((s, r) => s + r.totalStudents, 0);
    const sysEvaluatedStudents = campusRows.reduce((s, r) => s + r.evaluatedStudents, 0);

    return {
      campusSummaryReport: campusRows,
      systemSummaryTotals: {
        totalCampuses: campusRows.length,
        totalClasses: sysTotalClasses,
        classesMeetingTarget: sysMeetingTarget,
        targetComplianceRate: sysTotalClasses > 0 ? Math.round((sysMeetingTarget / sysTotalClasses) * 100) : 0,
        deployedPlansCount: systemPlansSet.size,
        totalAssigned: sysTotalAssigned,
        completedCount: sysCompleted,
        inProgressCount: sysInProgress,
        notStartedCount: sysNotStarted,
        completionRate: sysTotalAssigned > 0 ? Math.round((sysCompleted / sysTotalAssigned) * 100) : 0,
        totalStudents: sysTotalStudents,
        evaluatedStudents: sysEvaluatedStudents,
        studentEvalRate: sysTotalStudents > 0 ? Math.round((sysEvaluatedStudents / sysTotalStudents) * 100) : 0,
      },
      classPlansMap: plansByClass,
    };
  }, [stats?.classSummary, stats?.classProgress, resolveCampusInfo]);

  // Filtered Detail Progress
  const filteredClassProgress = useMemo(() => {
    let list: any[] = stats?.classProgress || [];
    if (selectedClassId !== 'ALL') {
      list = list.filter(item => item.classId === selectedClassId || item.className === selectedClassId);
    }
    if (selectedMonth !== 'ALL') {
      const targetM = Number(selectedMonth.replace(/\D/g, ''));
      list = list.filter(item => item.monthNumber === targetM);
    }
    if (selectedEvalStatus !== 'ALL') {
      list = list.filter(item => item.evalStatus === selectedEvalStatus);
    }
    if (detailSearch.trim()) {
      const q = detailSearch.toLowerCase().trim();
      list = list.filter(item =>
        item.activityName?.toLowerCase().includes(q) ||
        item.className?.toLowerCase().includes(q) ||
        item.homeroomTeacherName?.toLowerCase().includes(q) ||
        item.subjectTeacherName?.toLowerCase().includes(q) ||
        item.themeName?.toLowerCase().includes(q) ||
        item.integratedSubjects?.toLowerCase().includes(q) ||
        item.location?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [stats?.classProgress, selectedClassId, selectedMonth, selectedEvalStatus, detailSearch]);

  // Export Excel
  const handleExportExcel = () => {
    if (!stats || !stats.classProgress || stats.classProgress.length === 0) {
      toast.error('Không có dữ liệu để xuất Excel');
      return;
    }
    try {
      // Sheet 1: Chi tiết từng hoạt động theo lớp
      const detailExport = stats.classProgress.map((cp: any, idx: number) => ({
        'STT': idx + 1,
        'Tháng': cp.month || '',
        'Cơ sở': cp.campusName || cp.campusCode || '',
        'Khối': cp.grade || '',
        'Lớp': cp.className || '',
        'GVCN (Chủ nhiệm)': cp.homeroomTeacherName || '',
        'GVBM / TCM Phụ trách': cp.subjectTeacherName || '',
        'Tên Hoạt động': cp.activityName || '',
        'Chủ đề giáo dục': cp.themeName || '',
        'Môn phối hợp': cp.integratedSubjects || '',
        'Địa điểm': cp.location || '',
        'Sĩ số HS': cp.totalStudents || 0,
        'Đã đánh giá': cp.evaluatedStudents || 0,
        'Tỷ lệ hoàn thành': `${cp.progressPercent || 0}%`,
        'Tình trạng đánh giá':
          cp.evalStatus === 'DA_DANH_GIA'
            ? 'Đã hoàn thành (100%)'
            : cp.evalStatus === 'CHUA_TRIEN_KHAI'
            ? 'Chưa triển khai (GVCN báo)'
            : cp.evalStatus === 'DANG_DANH_GIA'
            ? 'Đang đánh giá'
            : 'Chưa đánh giá',
        'Lý do chưa triển khai': cp.notDeployedReason || '',
        'Hình thức đánh giá': cp.evalMode || 'Bảng kiểm quan sát'
      }));

      // Sheet 2: Tổng hợp theo từng lớp
      const summaryExport = (stats.classSummary || []).map((cs: any, idx: number) => ({
        'STT': idx + 1,
        'Cơ sở': cs.campusName || cs.campusCode || '',
        'Khối': cs.grade || '',
        'Lớp': cs.className || '',
        'GVCN': cs.homeroomTeacherName || '',
        'GVBM Phụ trách': cs.subjectTeachersText || '',
        'Số HĐ đã gán': cs.totalAssigned || 0,
        'Định mức chuẩn': cs.target || 2,
        'Trạng thái định mức': cs.isTargetMet ? 'Đạt chuẩn' : `Thiếu ${cs.missingCount} HĐ`,
        'HĐ Đã hoàn thành (100%)': cs.completedCount || 0,
        'HĐ Đang đánh giá': cs.inProgressCount || 0,
        'HĐ Chưa đánh giá': cs.notStartedCount || 0,
        'HĐ Chưa triển khai': cs.notDeployedCount || 0,
        'Tỷ lệ hoàn thành chung': `${cs.overallProgressPercent || 0}%`
      }));

      const wb = XLSX.utils.book_new();

      // Sheet 0: Tổng hợp Toàn Hệ thống & Kế hoạch triển khai
      const sysRows = [
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Số cơ sở triển khai', 'Giá trị': systemSummaryTotals.totalCampuses, 'Ghi chú': 'Cơ sở có lớp tham gia' },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Số kế hoạch đã triển khai', 'Giá trị': systemSummaryTotals.deployedPlansCount, 'Ghi chú': `Trên tổng ${kpis.totalActivities} danh mục` },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Tổng số lớp triển khai', 'Giá trị': systemSummaryTotals.totalClasses, 'Ghi chú': `${systemSummaryTotals.classesMeetingTarget} lớp đạt định mức (${systemSummaryTotals.targetComplianceRate}%)` },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Tổng lượt gán (Lớp × Kế hoạch)', 'Giá trị': systemSummaryTotals.totalAssigned, 'Ghi chú': '' },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Đã hoàn thành đánh giá (100%)', 'Giá trị': systemSummaryTotals.completedCount, 'Ghi chú': `${systemSummaryTotals.completionRate}% tổng lượt gán` },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Đang đánh giá (1-99%)', 'Giá trị': systemSummaryTotals.inProgressCount, 'Ghi chú': '' },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Chưa đánh giá (0%)', 'Giá trị': systemSummaryTotals.notStartedCount, 'Ghi chú': '' },
        { 'Chỉ tiêu tổng hợp Toàn hệ thống': 'Tiến độ chấm học sinh', 'Giá trị': `${systemSummaryTotals.evaluatedStudents}/${systemSummaryTotals.totalStudents}`, 'Ghi chú': `${systemSummaryTotals.studentEvalRate}% lượt học sinh` },
      ];
      const wsSystem = XLSX.utils.json_to_sheet(sysRows);

      // Sheet 1: Tổng hợp theo Cơ sở
      const campusExport = [
        ...campusSummaryReport.map((c: any, idx: number) => ({
          'STT': idx + 1,
          'Cơ sở': c.campusName,
          'Số lớp triển khai': c.totalClasses,
          'Lớp đạt định mức': `${c.classesMeetingTarget}/${c.totalClasses} (${c.targetComplianceRate}%)`,
          'Số KH đã triển khai': c.deployedPlansCount,
          'Tổng lượt gán (Lớp × KH)': c.totalAssigned,
          'Đã hoàn thành (100%)': c.completedCount,
          'Đang đánh giá': c.inProgressCount,
          'Chưa đánh giá': c.notStartedCount,
          'HS đã chấm / Tổng HS': `${c.evaluatedStudents}/${c.totalStudents} (${c.studentEvalRate}%)`,
          'Tỷ lệ hoàn thành chung': `${c.completionRate}%`,
        })),
        {
          'STT': 'TỔNG',
          'Cơ sở': 'TOÀN HỆ THỐNG',
          'Số lớp triển khai': systemSummaryTotals.totalClasses,
          'Lớp đạt định mức': `${systemSummaryTotals.classesMeetingTarget}/${systemSummaryTotals.totalClasses} (${systemSummaryTotals.targetComplianceRate}%)`,
          'Số KH đã triển khai': systemSummaryTotals.deployedPlansCount,
          'Tổng lượt gán (Lớp × KH)': systemSummaryTotals.totalAssigned,
          'Đã hoàn thành (100%)': systemSummaryTotals.completedCount,
          'Đang đánh giá': systemSummaryTotals.inProgressCount,
          'Chưa đánh giá': systemSummaryTotals.notStartedCount,
          'HS đã chấm / Tổng HS': `${systemSummaryTotals.evaluatedStudents}/${systemSummaryTotals.totalStudents} (${systemSummaryTotals.studentEvalRate}%)`,
          'Tỷ lệ hoàn thành chung': `${systemSummaryTotals.completionRate}%`,
        }
      ];
      const wsCampus = XLSX.utils.json_to_sheet(campusExport);

      const wsDetail = XLSX.utils.json_to_sheet(detailExport);
      const wsSummary = XLSX.utils.json_to_sheet(summaryExport);

      XLSX.utils.book_append_sheet(wb, wsSystem, '1_Tong_Hop_He_Thong');
      XLSX.utils.book_append_sheet(wb, wsCampus, '2_Tong_Hop_Co_So');
      XLSX.utils.book_append_sheet(wb, wsSummary, '3_Tong_Hop_Theo_Lop');
      XLSX.utils.book_append_sheet(wb, wsDetail, '4_Chi_Tiet_Lop_Ke_Hoach');
      XLSX.writeFile(wb, `Bao_Cao_Tong_Hop_HDTN_3_Cap_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Đã xuất Báo cáo Tổng hợp Excel 4 Sheet (Hệ thống · Cơ sở · Lớp · Chi tiết)!');
    } catch {
      toast.error('Lỗi khi xuất file Excel');
    }
  };

  // Printable Formal A4 3-Tier Summary Report (Hệ thống · Cơ sở · Kế hoạch · Lớp)
  const handlePrint3TierSummaryReport = () => {
    const curYear = academicYears.find((y: any) => y.id === selectedYearId);
    const yrName = curYear?.name || props?.activeYearName || currentSchoolYearLabel();
    const todayStr = new Date().toLocaleDateString('vi-VN');
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const campusRowsHtml = campusSummaryReport
      .map(
        (c: any, idx: number) => `
        <tr>
          <td style="text-align:center">${idx + 1}</td>
          <td><strong>${esc(c.campusName)}</strong></td>
          <td style="text-align:center">${c.totalClasses}</td>
          <td style="text-align:center">${c.classesMeetingTarget}/${c.totalClasses} (${c.targetComplianceRate}%)</td>
          <td style="text-align:center">${c.deployedPlansCount}</td>
          <td style="text-align:center">${c.totalAssigned}</td>
          <td style="text-align:center;color:#059669;font-weight:700">${c.completedCount}</td>
          <td style="text-align:center;color:#0284C7">${c.inProgressCount}</td>
          <td style="text-align:center;color:#D97706">${c.notStartedCount}</td>
          <td style="text-align:center;font-weight:700">${c.completionRate}%</td>
        </tr>`
      )
      .join('');

    const planRowsHtml = deployedPlansSummary
      .map(
        (p: any, idx: number) => `
        <tr>
          <td style="text-align:center">${idx + 1}</td>
          <td><strong>${esc(p.activityName)}</strong></td>
          <td style="text-align:center">${esc(p.month)}</td>
          <td style="text-align:center">${p.totalClasses} lớp</td>
          <td style="text-align:center;color:#059669;font-weight:700">${p.completedClasses}</td>
          <td style="text-align:center;color:#D97706">${p.inProgressClasses + p.notStartedClasses}</td>
          <td style="text-align:center">${p.evaluatedStudents}/${p.totalStudents}</td>
          <td style="text-align:center;font-weight:700">${p.completionRate}%</td>
        </tr>`
      )
      .join('');

    const classRowsHtml = groupedClassesByCampus
      .map((grp) => {
        const groupHeader = `
          <tr class="campus-group-row">
            <td colspan="8" style="background:#f0fdfa;color:#003B3A;font-weight:800;padding:7px 10px;border-top:2px solid #003B3A">
              ${esc(grp.campusName)} — ${grp.classes.length} lớp • Đạt định mức: ${grp.meetingTargetCount}/${grp.classes.length} lớp • Hoàn thành đánh giá: ${grp.completedCount}/${grp.totalAssigned} lượt (${grp.completionRate}%)
            </td>
          </tr>`;
        const rows = grp.classes
          .map((cs: any, idx: number) => {
            const clsPlans = classPlansMap.get(cs.className) || [];
            const planText = clsPlans
              .map((p: any) =>
                p.evalStatus === 'CHUA_TRIEN_KHAI'
                  ? `${esc(p.activityName)} (Chưa triển khai${p.notDeployedReason ? `: ${esc(p.notDeployedReason)}` : ''})`
                  : `${esc(p.activityName)} (${p.evalStatus === 'DA_DANH_GIA' ? '100%' : p.progressPercent + '%'})`
              )
              .join('; ');
            return `
            <tr>
              <td style="text-align:center">${idx + 1}</td>
              <td style="text-align:center"><strong>${esc(cs.className)}</strong><div style="font-size:9px;color:#64748b">Khối ${esc(cs.grade)}</div></td>
              <td>${esc(cs.homeroomTeacherName || '—')}</td>
              <td style="text-align:center">${cs.totalAssigned}/${cs.target}</td>
              <td style="text-align:center;color:#059669;font-weight:700">${cs.completedCount}</td>
              <td style="text-align:center;color:#D97706">${cs.inProgressCount + cs.notStartedCount}</td>
              <td style="text-align:center;font-weight:700">${cs.overallProgressPercent}%</td>
              <td style="font-size:10px;color:#334155">${planText || '—'}</td>
            </tr>`;
          })
          .join('');
        return groupHeader + rows;
      })
      .join('');

    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"/>
      <title>Báo cáo Tổng hợp Tiến độ HĐTN - Năm học ${esc(yrName)}</title>
      <style>
        @page { size: A4 landscape; margin: 10mm 12mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; font-size: 11px; background: #f1f5f9; }
        .sheet { max-width: 277mm; margin: 0 auto; background: #ffffff; padding: 16px 20px; border-radius: 10px; box-shadow: 0 2px 12px rgba(15,23,42,0.08); }
        .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #003B3A; padding-bottom: 8px; margin-bottom: 12px; }
        h1 { font-size: 16px; color: #003B3A; margin: 0 0 3px; }
        h2 { font-size: 12.5px; color: #003B3A; margin: 14px 0 6px; border-left: 4px solid #00A19A; padding-left: 8px; break-after: avoid; page-break-after: avoid; }
        .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
        .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 10px; background: #f8fafc; }
        .kpi-label { font-size: 10px; color: #475569; }
        .kpi-val { font-size: 16px; font-weight: 800; color: #003B3A; margin-top: 2px; font-variant-numeric: tabular-nums; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; font-variant-numeric: tabular-nums; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        th { background: #003B3A; color: #fff; padding: 5px 7px; border: 1px solid #003B3A; text-align: left; font-weight: 700; }
        td { padding: 4.5px 7px; border: 1px solid #cbd5e1; vertical-align: top; }
        tr:nth-child(even) td { background: #f8fafc; }
        .campus-group-row td { background: #f0fdfa !important; color: #003B3A !important; font-weight: 800; }
        .total-row td { background: #f0fdfa !important; font-weight: 800; color: #003B3A; }
        .no-print { max-width: 277mm; margin: 0 auto 10px; display: flex; justify-content: space-between; align-items: center; }
        .btn { background: #003B3A; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 12px; }
        .btn:hover { background: #005854; }
        @media print {
          body { background: #ffffff; padding: 0; margin: 0; }
          .sheet { max-width: none; padding: 0; margin: 0; border-radius: 0; box-shadow: none; }
          .no-print { display: none !important; }
        }
      </style>
    </head><body>
      <div class="no-print">
        <span style="font-size:11px;color:#475569;font-weight:600">Khổ giấy chuẩn: A4 Ngang (Landscape • 297 × 210 mm)</span>
        <button class="btn" onclick="window.print()">In / Lưu PDF (A4 Ngang)</button>
      </div>
      <div class="sheet">
      <div class="header">
        <div>
          <div style="font-size:11px;font-weight:700;color:#00736E">HỆ THỐNG GIÁO DỤC SKY-LINE • BAN KT&amp;ĐBCL / TỔ CTHS</div>
          <h1>BÁO CÁO TỔNG HỢP TIẾN ĐỘ THỰC HIỆN KẾ HOẠCH HĐTN &amp; NGOẠI KHÓA</h1>
          <div style="font-size:11px;color:#475569">Năm học: <strong>${esc(yrName)}</strong> • Ngày xuất: ${todayStr}</div>
        </div>
      </div>
      <h2>I. Tổng hợp Toàn hệ thống</h2>
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Cơ sở / Lớp triển khai</div><div class="kpi-val">${systemSummaryTotals.totalCampuses} CS • ${systemSummaryTotals.totalClasses} lớp</div></div>
        <div class="kpi"><div class="kpi-label">Kế hoạch đã triển khai</div><div class="kpi-val">${systemSummaryTotals.deployedPlansCount} kế hoạch</div></div>
        <div class="kpi"><div class="kpi-label">Hoàn thành đánh giá</div><div class="kpi-val">${systemSummaryTotals.completedCount}/${systemSummaryTotals.totalAssigned} (${systemSummaryTotals.completionRate}%)</div></div>
        <div class="kpi"><div class="kpi-label">Lớp đạt chuẩn định mức</div><div class="kpi-val">${systemSummaryTotals.classesMeetingTarget}/${systemSummaryTotals.totalClasses} (${systemSummaryTotals.targetComplianceRate}%)</div></div>
      </div>
      <h2>II. Báo cáo Tổng hợp theo Cơ sở</h2>
      <table>
        <thead><tr><th style="text-align:center;width:36px">STT</th><th>Cơ sở</th><th style="text-align:center">Số lớp</th><th style="text-align:center">Đạt định mức</th><th style="text-align:center">Số KH</th><th style="text-align:center">Lượt gán</th><th style="text-align:center">Hoàn thành</th><th style="text-align:center">Đang ĐG</th><th style="text-align:center">Chưa ĐG</th><th style="text-align:center">Tiến độ</th></tr></thead>
        <tbody>
          ${campusRowsHtml}
          <tr class="total-row">
            <td colspan="2" style="text-align:center">TỔNG CỘNG TOÀN HỆ THỐNG</td>
            <td style="text-align:center">${systemSummaryTotals.totalClasses}</td>
            <td style="text-align:center">${systemSummaryTotals.classesMeetingTarget}/${systemSummaryTotals.totalClasses} (${systemSummaryTotals.targetComplianceRate}%)</td>
            <td style="text-align:center">${systemSummaryTotals.deployedPlansCount}</td>
            <td style="text-align:center">${systemSummaryTotals.totalAssigned}</td>
            <td style="text-align:center">${systemSummaryTotals.completedCount}</td>
            <td style="text-align:center">${systemSummaryTotals.inProgressCount}</td>
            <td style="text-align:center">${systemSummaryTotals.notStartedCount}</td>
            <td style="text-align:center">${systemSummaryTotals.completionRate}%</td>
          </tr>
        </tbody>
      </table>
      <h2>III. Tiến độ theo từng Kế hoạch đã triển khai</h2>
      <table>
        <thead><tr><th style="text-align:center;width:36px">STT</th><th>Tên kế hoạch / Hoạt động</th><th style="text-align:center">Thời gian</th><th style="text-align:center">Phạm vi</th><th style="text-align:center">Lớp xong</th><th style="text-align:center">Chưa xong</th><th style="text-align:center">HS đã chấm</th><th style="text-align:center">Tiến độ</th></tr></thead>
        <tbody>${planRowsHtml}</tbody>
      </table>
      <h2>IV. Báo cáo Tổng hợp theo Lớp (Gom theo Cơ sở)</h2>
      <table>
        <thead><tr><th style="text-align:center;width:32px">STT</th><th style="text-align:center;width:82px">Lớp</th><th style="width:130px">GVCN</th><th style="text-align:center;width:68px">Gán/Chuẩn</th><th style="text-align:center;width:44px">Xong</th><th style="text-align:center;width:44px">Chưa</th><th style="text-align:center;width:54px">Tiến độ</th><th>Các kế hoạch đã triển khai</th></tr></thead>
        <tbody>${classRowsHtml}</tbody>
      </table>
      </div>
    </body></html>`;

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
    } else {
      toast.error('Trình duyệt đang chặn cửa sổ bật lên (popup). Vui lòng cho phép popup để in báo cáo.');
    }
  };

  const handleExportGvcnTracking = () => {
    let url = `/api/admin/experiential-activities/export-gvcn-tracking?format=xlsx`;
    if (selectedYearId) url += `&academicYearId=${selectedYearId}`;
    if (selectedCampusId !== 'ALL') url += `&campusId=${selectedCampusId}`;
    toast.success('Đang tạo và tải file Excel theo dõi kế hoạch theo GVCN (3 Sheet)...');
    window.open(url, '_blank');
  };

  const handleExportGvcnPdf = () => {
    const curYear = academicYears.find((y: any) => y.id === selectedYearId);
    const yr = curYear?.title || curYear?.name || currentSchoolYearLabel();
    let url = `/api/admin/experiential-activities/export-gvcn-pdf?academicYear=${encodeURIComponent(yr)}`;
    if (selectedCampusId && selectedCampusId !== 'ALL') url += `&campusId=${encodeURIComponent(selectedCampusId)}`;
    if (selectedGrade && selectedGrade !== 'ALL') url += `&grade=${encodeURIComponent(selectedGrade)}`;
    if (selectedClassId && selectedClassId !== 'ALL') url += `&classId=${encodeURIComponent(selectedClassId)}`;
    window.open(url, '_blank');
  };

  const handleExportMonthlyPdf = (overrideMonth?: string) => {
    const curYear = academicYears.find((y: any) => y.id === selectedYearId);
    const yr = curYear?.title || curYear?.name || currentSchoolYearLabel();
    const targetMonth = overrideMonth !== undefined ? overrideMonth : selectedMonth;
    let url = `/api/admin/experiential-activities/export-monthly-pdf?academicYear=${encodeURIComponent(yr)}`;
    if (targetMonth && targetMonth !== 'ALL') url += `&month=${encodeURIComponent(targetMonth)}`;
    if (selectedCampusId && selectedCampusId !== 'ALL') url += `&campusId=${encodeURIComponent(selectedCampusId)}`;
    if (selectedGrade && selectedGrade !== 'ALL') url += `&grade=${encodeURIComponent(selectedGrade)}`;
    if (selectedEvalStatus && selectedEvalStatus !== 'ALL') url += `&evalStatus=${encodeURIComponent(selectedEvalStatus)}`;
    window.open(url, '_blank');
  };

  const kpis = stats?.kpis || { 
    totalActivities: 0, 
    totalClassesAssigned: 0, 
    totalStudentsEvaluated: 0, 
    overallCompletionRate: 0,
    totalCompletedAssignments: 0,
    totalInProgressAssignments: 0,
    totalNotStartedAssignments: 0
  };

  const evalStats = stats?.evaluationStats || {
    completed: 0,
    inProgress: 0,
    notStarted: 0,
    notDeployed: 0,
    total: 0,
    completedRate: 0,
    inProgressRate: 0,
    notStartedRate: 0,
    notDeployedRate: 0
  };

  const evalPieData = [
    { name: 'Đã hoàn thành (100%)', value: evalStats.completed, color: EVAL_COLORS.COMPLETED },
    { name: 'Đang đánh giá', value: evalStats.inProgress, color: EVAL_COLORS.IN_PROGRESS },
    { name: 'Chưa đánh giá', value: evalStats.notStarted, color: EVAL_COLORS.NOT_STARTED },
    ...(evalStats.notDeployed > 0
      ? [{ name: 'Chưa triển khai', value: evalStats.notDeployed, color: EVAL_COLORS.NOT_DEPLOYED }]
      : [])
  ];

  // Sort monthlyChartData in true school-year order: T8 -> T9 -> T10 -> T11 -> T12 -> T1 -> T2 -> T3 -> T4 -> T5
  const SCHOOL_MONTH_ORDER = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7];
  const monthlyChartData = [...(stats?.monthlyStats || [])]
    .sort((a: any, b: any) => {
      const ia = SCHOOL_MONTH_ORDER.indexOf(Number(a.monthNumber));
      const ib = SCHOOL_MONTH_ORDER.indexOf(Number(b.monthNumber));
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((m: any) => ({
      name: m.month,
      shortName: `T${m.monthNumber}`,
      monthNumber: m.monthNumber,
      'Đã hoàn thành': m.completedCount,
      'Đang đánh giá': m.inProgressCount,
      'Chưa đánh giá': m.notStartedCount,
      'Chưa triển khai': m.notDeployedCount || 0,
      'Tổng số gán': m.totalClassesAssigned,
      rate: m.completionRate
    }));

  const activeMonthsSummary = monthlyChartData.filter((m: any) => m['Tổng số gán'] > 0 || selectedMonth === String(m.monthNumber));

  const themeAxisData = (stats?.themeAxisDistribution || []).map((t: any) => ({
    name: t.name,
    count: t.count,
    color: t.color
  }));

  const handleDrilldownClass = (className: string) => {
    setSelectedClassId(className);
    setActiveTab('ACTIVITY_DETAIL');
    toast(`Đang hiển thị hoạt động của lớp ${className}`);
  };

  const handleDrilldownPlan = (activityName: string) => {
    setSelectedClassId('ALL');
    setDetailSearch(activityName);
    setActiveTab('ACTIVITY_DETAIL');
    toast(`Đang hiển thị các lớp triển khai: ${activityName}`);
  };

  const handleResetFilters = () => {
    setSelectedCampusId('ALL');
    setSelectedLevel('ALL');
    setSelectedGrade('ALL');
    setSelectedMonth('ALL');
    setSelectedEvalStatus('ALL');
    setSelectedClassId('ALL');
    setSelectedCampusDrillCode('ALL');
    setClassSearch('');
    setPlanSearch('');
    setDetailSearch('');
    toast.success('Đã làm mới các bộ lọc');
  };

  const hasActiveFilters =
    selectedCampusId !== 'ALL' ||
    selectedLevel !== 'ALL' ||
    selectedGrade !== 'ALL' ||
    selectedMonth !== 'ALL' ||
    selectedEvalStatus !== 'ALL' ||
    selectedClassId !== 'ALL';

  return (
    <div className="min-h-screen bg-[#F8FAFC] pt-3 pb-14 px-4 sm:px-6 font-sans text-slate-800">
      <div className="max-w-[1600px] mx-auto space-y-5">

        {/* HERO BANNER — Unified Sky-Line Campus Gradient (matching Sổ điểm & Danh mục HĐTN) */}
        <div className="relative rounded-3xl bg-gradient-to-r from-[#003B3A] via-[#005B58] to-[#48BFE3] p-6 text-white shadow-xl">
          <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
            <SkylineBannerOverlay />
          </div>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-medium text-teal-200">
                <BarChart3 className="w-3.5 h-3.5 text-teal-300" />
                <span>Giám sát Toàn diện HĐTN &amp; Ngoại khóa Sky-Line</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
                Dashboard Giám sát Tiến độ &amp; Tình trạng Đánh giá
              </h1>
              <p className="text-xs md:text-sm text-teal-100 max-w-3xl">
                Theo dõi trực quan các kế hoạch đã triển khai theo tháng (T8 – T5), định mức gán lớp (MN ≥ 5, K12 ≥ 2) và tiến độ chấm đánh giá của từng lớp.
              </p>
            </div>

            {/* Streamlined Actions: Academic Year + Export Dropdown + Primary Excel */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <select
                value={selectedYearId}
                onChange={e => setSelectedYearId(e.target.value)}
                aria-label="Chọn năm học"
                className="bg-white/15 border border-white/25 text-white rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-300 backdrop-blur-md cursor-pointer"
              >
                <option value="" className="text-slate-800">-- Chọn năm học --</option>
                {academicYears.map(y => (
                  <option key={y.id} value={y.id} className="text-slate-800">
                    Năm học: {y.name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExportMenu(prev => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-teal-200" />
                  <span>Báo cáo PDF / GVCN</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-teal-200 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
                </button>

                {showExportMenu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowExportMenu(false)} />
                    <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-[#E2E8F0] py-1.5 z-40 text-slate-700 animate-in fade-in slide-in-from-top-1 duration-150">
                      <button
                        type="button"
                        onClick={() => {
                          setShowExportMenu(false);
                          handlePrint3TierSummaryReport();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer border-b border-[#F1F5F9]"
                      >
                        <BarChart3 className="w-4 h-4 text-[#003B3A] shrink-0" />
                        <div>
                          <div className="text-[#003B3A] font-bold">In / PDF Tổng hợp 3 cấp (A4)</div>
                          <div className="text-[11px] font-normal text-slate-400">Hệ thống • Cơ sở • Kế hoạch • Lớp</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleExportGvcnTracking();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-[#00736E] shrink-0" />
                        <div>
                          <div className="text-slate-800">Theo dõi theo GVCN (Excel 3 Sheet)</div>
                          <div className="text-[11px] font-normal text-slate-400">Số KH gán, tiến độ &amp; HS chưa chấm</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleExportMonthlyPdf();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Calendar className="w-4 h-4 text-[#00A19A] shrink-0" />
                        <div>
                          <div className="text-slate-800">Xuất PDF {selectedMonth !== 'ALL' ? `Tháng ${selectedMonth}` : 'Theo Tháng'} (A4)</div>
                          <div className="text-[11px] font-normal text-slate-400">Báo cáo triển khai theo tháng &amp; lớp</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleExportGvcnPdf();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Printer className="w-4 h-4 text-[#059669] shrink-0" />
                        <div>
                          <div className="text-slate-800">Xuất PDF Theo GVCN (A4)</div>
                          <div className="text-[11px] font-normal text-slate-400">Bản in theo dõi tiến độ từng GVCN</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#003B3A] bg-white hover:bg-teal-50 shadow-md transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#00A19A]" />
                <span>Xuất Excel đầy đủ</span>
              </button>
            </div>
          </div>
        </div>

        <ExperientialTabs activeTab="reports" />

        {/* UNIFIED 5-COLUMN ACADEMIC LEDGER KPI STRIP */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] overflow-hidden tabular-nums">
          <button
            type="button"
            onClick={() => setActiveTab('DEPLOYED_PLANS')}
            className="px-4 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Kế hoạch đã triển khai</span>
              <Layers className="w-4 h-4 text-[#00A19A]" />
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-extrabold text-[#003B3A]">{deployedPlansSummary.length}</span>
              <span className="text-xs text-slate-500">/ {kpis.totalActivities} danh mục</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedEvalStatus('ALL');
              setActiveTab('CLASS_SUMMARY');
            }}
            className="px-4 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Lượt gán theo lớp</span>
              <Building2 className="w-4 h-4 text-[#00736E]" />
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-extrabold text-[#00736E]">{kpis.totalClassesAssigned}</span>
              <span className="text-xs text-slate-500">{stats?.targetCompliance?.totalClasses || 0} lớp tham gia</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedEvalStatus(selectedEvalStatus === 'DA_DANH_GIA' ? 'ALL' : 'DA_DANH_GIA')}
            className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative ${
              selectedEvalStatus === 'DA_DANH_GIA' ? 'bg-emerald-50/80' : 'hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Đã hoàn thành (100%)</span>
              <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-extrabold text-[#059669]">{evalStats.completed}</span>
              <span className="text-xs font-semibold text-[#059669]">({evalStats.completedRate}%)</span>
            </div>
            {selectedEvalStatus === 'DA_DANH_GIA' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#059669]" />}
          </button>

          <button
            type="button"
            onClick={() => setSelectedEvalStatus(selectedEvalStatus === 'CHUA_DANH_GIA' ? 'ALL' : 'CHUA_DANH_GIA')}
            className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative ${
              selectedEvalStatus === 'CHUA_DANH_GIA' ? 'bg-amber-50/80' : 'hover:bg-[#F8FAFC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Đang / Chưa đánh giá</span>
              <Clock className="w-4 h-4 text-[#D97706]" />
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-extrabold text-[#D97706]">{evalStats.inProgress + evalStats.notStarted}</span>
              <span className="text-xs text-slate-500">{kpis.totalStudentsEvaluated} HS đã chấm</span>
            </div>
            {selectedEvalStatus === 'CHUA_DANH_GIA' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#D97706]" />}
          </button>

          <button
            type="button"
            onClick={() => setShowAtRiskDrawer(prev => !prev)}
            className="px-4 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer col-span-2 sm:col-span-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">Đạt chuẩn định mức</span>
              <GraduationCap className="w-4 h-4 text-[#003B3A]" />
            </div>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-extrabold text-[#003B3A]">{stats?.targetCompliance?.targetComplianceRate || 0}%</span>
              <span className="text-xs text-slate-500">
                ({stats?.targetCompliance?.classesMeetingTarget || 0}/{stats?.targetCompliance?.totalClasses || 0} lớp)
              </span>
            </div>
          </button>
        </div>

        {/* COMPACT 1-ROW FILTER BAR */}
        <div className="bg-white p-3.5 rounded-2xl border border-[#E2E8F0] shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#003B3A] pr-1">
              <Filter className="w-4 h-4 text-[#00A19A]" />
              <span>Bộ lọc:</span>
            </div>

            <select
              value={selectedCampusId}
              onChange={e => setSelectedCampusId(e.target.value)}
              aria-label="Lọc theo cơ sở"
              className="py-1.5 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] cursor-pointer"
            >
              <option value="ALL">Tất cả cơ sở</option>
              {campuses.map(c => (
                <option key={c.id} value={c.id}>{c.campusName || c.campusCode}</option>
              ))}
            </select>

            <select
              value={selectedLevel}
              onChange={e => setSelectedLevel(e.target.value)}
              aria-label="Lọc theo cấp học"
              className="py-1.5 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] cursor-pointer"
            >
              <option value="ALL">Tất cả cấp học</option>
              <option value="Tieu hoc">Tiểu học</option>
              <option value="THCS">THCS</option>
              <option value="THPT">THPT</option>
              <option value="Mam non">Mầm non</option>
            </select>

            <select
              value={selectedGrade}
              onChange={e => setSelectedGrade(e.target.value)}
              aria-label="Lọc theo khối"
              className="py-1.5 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] cursor-pointer"
            >
              <option value="ALL">Tất cả khối</option>
              {[1,2,3,4,5,6,7,8,9,10,11,12].map(g => (
                <option key={g} value={String(g)}>Khối {g}</option>
              ))}
            </select>

            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              aria-label="Lọc theo tháng"
              className="py-1.5 px-3 bg-[#F0FDFA] border border-[#99F6E4] rounded-xl text-xs font-semibold text-[#003B3A] outline-none focus:border-[#00A19A] cursor-pointer"
            >
              <option value="ALL">Tất cả các tháng (T8 – T5)</option>
              <option value="8">Tháng 8</option>
              <option value="9">Tháng 9</option>
              <option value="10">Tháng 10</option>
              <option value="11">Tháng 11</option>
              <option value="12">Tháng 12</option>
              <option value="1">Tháng 1</option>
              <option value="2">Tháng 2</option>
              <option value="3">Tháng 3</option>
              <option value="4">Tháng 4</option>
              <option value="5">Tháng 5</option>
            </select>

            <select
              value={selectedEvalStatus}
              onChange={e => setSelectedEvalStatus(e.target.value)}
              aria-label="Lọc theo tình trạng đánh giá"
              className="py-1.5 px-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-[#00A19A] cursor-pointer"
            >
              <option value="ALL">Tất cả tình trạng ĐG</option>
              <option value="DA_DANH_GIA">Đã hoàn thành (100%)</option>
              <option value="DANG_DANH_GIA">Đang đánh giá (1-99%)</option>
              <option value="CHUA_DANH_GIA">Chưa đánh giá (0%)</option>
              <option value="CHUA_TRIEN_KHAI">Chưa triển khai (GVCN báo)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ml-auto text-xs font-semibold text-[#00736E] hover:bg-[#F0FDFA] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#99F6E4] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>

          {selectedClassId !== 'ALL' && (
            <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5F9]">
              <span className="text-xs text-slate-500">Đang xem chi tiết lớp:</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F0FDFA] text-[#003B3A] border border-[#99F6E4]">
                <span>{selectedClassId}</span>
                <button
                  type="button"
                  onClick={() => setSelectedClassId('ALL')}
                  className="hover:text-[#00A19A] cursor-pointer"
                  title="Bỏ lọc lớp"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          )}
        </div>

        {/* NOT-DEPLOYED NOTICE STRIP (When GVCN reports plans not yet deployed) */}
        {(evalStats.notDeployed || 0) > 0 && (
          <div className="bg-slate-50 rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <PauseCircle className="w-4 h-4 text-slate-600 shrink-0" />
              <p className="text-xs font-semibold text-slate-800 tabular-nums">
                Ghi nhận từ GVCN: <strong>{evalStats.notDeployed} lượt lớp</strong> đang đánh dấu <strong>Chưa triển khai</strong> ({evalStats.notDeployedRate}% tổng lượt gán).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedEvalStatus('CHUA_TRIEN_KHAI');
                setActiveTab('ACTIVITY_DETAIL');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold text-[#003B3A] bg-white hover:bg-teal-50 border border-[#E2E8F0] hover:border-[#00A19A] transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#00A19A]" />
              <span>Xem danh sách &amp; lý do</span>
            </button>
          </div>
        )}

        {/* COMPACT AT-RISK CLASSES ALERT STRIP (Collapsible so charts & tables stay above the fold) */}
        {stats?.targetCompliance?.atRiskClasses && stats.targetCompliance.atRiskClasses.length > 0 && (
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 px-4 py-3 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0" />
                <p className="text-xs font-semibold text-amber-950 tabular-nums">
                  Cảnh báo định mức: <strong>{stats.targetCompliance.atRiskClassesCount} lớp</strong> chưa đạt đủ định mức hoạt động (MN &lt; 5, K12 &lt; 2).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAtRiskDrawer(prev => !prev)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold text-amber-900 bg-white hover:bg-amber-100/60 border border-amber-300 transition-colors cursor-pointer"
              >
                <span>{showAtRiskDrawer ? 'Thu gọn danh sách' : `Xem ${stats.targetCompliance.atRiskClasses.length} lớp thiếu định mức`}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAtRiskDrawer ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showAtRiskDrawer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-2 border-t border-amber-200/70 tabular-nums">
                {stats.targetCompliance.atRiskClasses.map((cls: any, idx: number) => (
                  <div
                    key={idx}
                    onClick={() => handleDrilldownClass(cls.className)}
                    className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1 cursor-pointer hover:border-amber-400 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{cls.className}</span>
                      <span className="text-[11px] font-medium text-slate-400">{cls.campusCode}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">GVCN: {cls.homeroomTeacherName || '—'}</div>
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-amber-700">{cls.totalAssigned}/{cls.target} HĐ</span>
                      <span className="text-[#E11D48]">Thiếu {cls.missingCount}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VISUAL ANALYTICS ROW: MONTHLY TIMELINE (T8 -> T5) + DONUT WITH CENTER KPI */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* CHART 1: MONTHLY PROGRESS (Properly ordered T8 -> T5) */}
          <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs space-y-4 lg:col-span-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#00A19A]" />
                  <span>Tiến độ triển khai &amp; đánh giá theo tháng năm học (T8 – T5)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bấm vào tháng bên dưới để lọc nhanh danh sách kế hoạch và lớp của tháng đó.
                </p>
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="shortName" tick={{ fontSize: 11, fontWeight: 600 }} stroke="#64748B" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748B" allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    formatter={(val: any, name: any) => [`${val} lượt lớp`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 600, paddingTop: '6px' }} />
                  <Bar dataKey="Đã hoàn thành" fill={EVAL_COLORS.COMPLETED} stackId="a" radius={[0, 0, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="Đang đánh giá" fill={EVAL_COLORS.IN_PROGRESS} stackId="a" radius={[0, 0, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="Chưa đánh giá" fill={EVAL_COLORS.NOT_STARTED} stackId="a" radius={[0, 0, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="Chưa triển khai" fill={EVAL_COLORS.NOT_DEPLOYED} stackId="a" radius={[6, 6, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Active Months Quick Filter Strip (only months with data, no empty 0-count clutter) */}
            {activeMonthsSummary.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9] tabular-nums">
                <span className="text-xs font-semibold text-slate-500">Tháng có triển khai:</span>
                {activeMonthsSummary.map((m: any) => {
                  const isSel = selectedMonth === String(m.monthNumber);
                  return (
                    <button
                      key={m.monthNumber}
                      type="button"
                      onClick={() => setSelectedMonth(isSel ? 'ALL' : String(m.monthNumber))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        isSel
                          ? 'bg-[#003B3A] text-white border-[#003B3A]'
                          : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:border-[#00A19A]'
                      }`}
                    >
                      <span>{m.name}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${isSel ? 'bg-[#5EEAD4] text-[#003B3A]' : 'bg-white text-[#00736E] border border-[#E2E8F0]'}`}>
                        {m['Tổng số gán']} lượt • {m.rate}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* CHART 2: EVALUATION STATUS DONUT WITH CENTER PERCENTAGE */}
          <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col justify-between space-y-4 lg:col-span-4 tabular-nums">
            <div className="border-b border-[#F1F5F9] pb-3">
              <h3 className="text-sm font-bold text-[#003B3A] flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#059669]" />
                <span>Tỷ lệ hoàn thành đánh giá</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tổng cộng <strong className="text-slate-800">{evalStats.total} lượt gán</strong> hoạt động cho các lớp
              </p>
            </div>

            <div className="h-48 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={evalPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {evalPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => [`${val} lượt gán`, 'Số lượng']} />
                </PieChart>
              </ResponsiveContainer>
              {/* Centered Completion Metric inside Donut */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-extrabold text-[#003B3A]">{evalStats.completedRate}%</span>
                <span className="text-[11px] font-medium text-slate-500">Hoàn thành</span>
              </div>
            </div>

            {/* Interactive Status Breakdown */}
            <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setSelectedEvalStatus(selectedEvalStatus === 'DA_DANH_GIA' ? 'ALL' : 'DA_DANH_GIA')}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  selectedEvalStatus === 'DA_DANH_GIA'
                    ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-emerald-50/40'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
                  <span>Đã hoàn thành (100%)</span>
                </span>
                <span className="text-xs font-bold text-[#059669]">
                  {evalStats.completed} <span className="font-medium text-slate-500">({evalStats.completedRate}%)</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedEvalStatus(selectedEvalStatus === 'DANG_DANH_GIA' ? 'ALL' : 'DANG_DANH_GIA')}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  selectedEvalStatus === 'DANG_DANH_GIA'
                    ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-sky-50/40'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                  <span>Đang đánh giá (1–99%)</span>
                </span>
                <span className="text-xs font-bold text-[#0284C7]">
                  {evalStats.inProgress} <span className="font-medium text-slate-500">({evalStats.inProgressRate}%)</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedEvalStatus(selectedEvalStatus === 'CHUA_DANH_GIA' ? 'ALL' : 'CHUA_DANH_GIA')}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  selectedEvalStatus === 'CHUA_DANH_GIA'
                    ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-amber-50/40'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
                  <span>Chưa đánh giá (0%)</span>
                </span>
                <span className="text-xs font-bold text-[#D97706]">
                  {evalStats.notStarted} <span className="font-medium text-slate-500">({evalStats.notStartedRate}%)</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = selectedEvalStatus === 'CHUA_TRIEN_KHAI' ? 'ALL' : 'CHUA_TRIEN_KHAI';
                  setSelectedEvalStatus(next);
                  if (next === 'CHUA_TRIEN_KHAI') setActiveTab('ACTIVITY_DETAIL');
                }}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                  selectedEvalStatus === 'CHUA_TRIEN_KHAI'
                    ? 'bg-slate-100 border-slate-400 ring-1 ring-slate-300'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-slate-100/70'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#64748B]" />
                  <span>Chưa triển khai (GVCN báo)</span>
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {evalStats.notDeployed || 0} <span className="font-medium text-slate-500">({evalStats.notDeployedRate || 0}%)</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* OPERATIONAL LEDGER TABS (Báo cáo Tổng hợp 3 cấp | Kế hoạch đã triển khai | Theo Lớp | Chi tiết | Tổ TLHN) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('SUMMARY_REPORT')}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'SUMMARY_REPORT'
                ? 'bg-[#003B3A] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            <BarChart3 className={`w-4 h-4 ${activeTab === 'SUMMARY_REPORT' ? 'text-[#5EEAD4]' : 'text-[#00A19A]'}`} />
            <span>Báo cáo Tổng hợp (Hệ thống · Cơ sở · Lớp)</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-bold ${activeTab === 'SUMMARY_REPORT' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-slate-600'}`}>
              {campusSummaryReport.length} CS
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CLASS_SUMMARY')}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'CLASS_SUMMARY'
                ? 'bg-[#003B3A] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            <Building2 className={`w-4 h-4 ${activeTab === 'CLASS_SUMMARY' ? 'text-[#5EEAD4]' : 'text-[#00A19A]'}`} />
            <span>Tình trạng đánh giá theo Lớp</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-bold ${activeTab === 'CLASS_SUMMARY' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-slate-600'}`}>
              {filteredClassSummary.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('DEPLOYED_PLANS')}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'DEPLOYED_PLANS'
                ? 'bg-[#003B3A] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            <ClipboardList className={`w-4 h-4 ${activeTab === 'DEPLOYED_PLANS' ? 'text-[#5EEAD4]' : 'text-[#00A19A]'}`} />
            <span>Kế hoạch đã triển khai</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-bold ${activeTab === 'DEPLOYED_PLANS' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-slate-600'}`}>
              {deployedPlansSummary.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ACTIVITY_DETAIL')}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'ACTIVITY_DETAIL'
                ? 'bg-[#003B3A] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            <Eye className={`w-4 h-4 ${activeTab === 'ACTIVITY_DETAIL' ? 'text-[#5EEAD4]' : 'text-[#00A19A]'}`} />
            <span>Chi tiết Lớp × Kế hoạch</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-bold ${activeTab === 'ACTIVITY_DETAIL' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-slate-600'}`}>
              {filteredClassProgress.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('CAMPUS_TLHN')}
            className={`px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer tabular-nums ${
              activeTab === 'CAMPUS_TLHN'
                ? 'bg-[#003B3A] text-white shadow-sm'
                : 'bg-white text-slate-700 border border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            <Users className={`w-4 h-4 ${activeTab === 'CAMPUS_TLHN' ? 'text-[#5EEAD4]' : 'text-[#00A19A]'}`} />
            <span>Tiến độ Tổ TLHN Cơ sở</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-bold ${activeTab === 'CAMPUS_TLHN' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-slate-600'}`}>
              {(stats?.campusTLHNProgress || []).length}
            </span>
          </button>
        </div>

        {/* TAB 0: BÁO CÁO TỔNG HỢP 3 CẤP (HỆ THỐNG · CƠ SỞ · LỚP) */}
        {activeTab === 'SUMMARY_REPORT' && (
          <div className="space-y-4">
            {/* Report Header & Scope Switcher + Direct Export Actions */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setSummaryScope('SYSTEM_CAMPUS')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      summaryScope === 'SYSTEM_CAMPUS'
                        ? 'bg-[#003B3A] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Toàn Hệ thống &amp; Theo Cơ sở ({campusSummaryReport.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryScope('BY_CLASS')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      summaryScope === 'BY_CLASS'
                        ? 'bg-[#003B3A] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tổng hợp theo Lớp &amp; Kế hoạch ({filteredClassSummary.length})
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint3TierSummaryReport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-teal-100/70 border border-[#99F6E4] transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#00A19A]" />
                  <span>In / Lưu PDF Tổng hợp (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#005854] transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  <span>Xuất Excel 4 Sheet (3 cấp)</span>
                </button>
              </div>
            </div>

            {summaryScope === 'SYSTEM_CAMPUS' ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      Báo cáo Tổng hợp Tiến độ Thực hiện Kế hoạch theo Cơ sở &amp; Toàn Hệ thống
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Đối sánh tỷ lệ đạt định mức, số kế hoạch triển khai và tiến độ hoàn thành đánh giá giữa các cơ sở.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-3 px-3 text-center w-12 text-white">STT</th>
                        <th className="py-3 px-3 min-w-[160px] text-white">Cơ sở</th>
                        <th className="py-3 px-3 text-center min-w-[95px] text-teal-100">Số lớp</th>
                        <th className="py-3 px-3 text-center min-w-[130px] text-teal-100">Đạt định mức</th>
                        <th className="py-3 px-3 text-center min-w-[100px] text-teal-100">Số KH triển khai</th>
                        <th className="py-3 px-3 text-center min-w-[95px] text-teal-100">Lượt gán</th>
                        <th className="py-3 px-3 text-center min-w-[95px] text-teal-100">Hoàn thành</th>
                        <th className="py-3 px-3 text-center min-w-[95px] text-teal-100">Chưa xong</th>
                        <th className="py-3 px-3 min-w-[165px] text-[#5EEAD4]">Tiến độ đánh giá</th>
                        <th className="py-3 px-3 text-center min-w-[105px] text-white">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {campusSummaryReport.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-10 text-center text-slate-400">
                            Chưa có dữ liệu tổng hợp theo cơ sở.
                          </td>
                        </tr>
                      ) : (
                        <>
                          {campusSummaryReport.map((c: any, idx: number) => (
                            <tr key={c.campusId || idx} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                              <td className="py-3 px-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                              <td className="py-3 px-3 font-bold text-slate-900">{c.campusName}</td>
                              <td className="py-3 px-3 text-center font-semibold text-slate-800">{c.totalClasses} lớp</td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  c.targetComplianceRate >= 80
                                    ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                    : 'bg-amber-50 text-[#D97706] border-amber-200'
                                }`}>
                                  {c.classesMeetingTarget}/{c.totalClasses} ({c.targetComplianceRate}%)
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center font-semibold text-[#003B3A]">{c.deployedPlansCount} KH</td>
                              <td className="py-3 px-3 text-center font-semibold text-slate-700">{c.totalAssigned}</td>
                              <td className="py-3 px-3 text-center">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#059669] border border-emerald-200">
                                  {c.completedCount}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-[#D97706] border border-amber-200">
                                  {c.inProgressCount + c.notStartedCount}
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px] font-bold">
                                    <span className={c.completionRate === 100 ? 'text-[#059669]' : 'text-[#00736E]'}>{c.completionRate}%</span>
                                    <span className="text-slate-400 font-medium">{c.evaluatedStudents}/{c.totalStudents} HS</span>
                                  </div>
                                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${c.completionRate === 100 ? 'bg-[#059669]' : 'bg-[#00A19A]'}`}
                                      style={{ width: `${c.completionRate}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCampusDrillCode(c.campusCode || c.campusId || 'ALL');
                                    setSummaryScope('BY_CLASS');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-teal-100 border border-[#99F6E4] transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#00A19A]" />
                                  <span>Xem lớp</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                          {/* GRAND TOTAL SYSTEM ROW */}
                          <tr className="bg-[#F0FDFA] font-bold text-[#003B3A] border-t-2 border-[#003B3A]/20">
                            <td colSpan={2} className="py-3.5 px-3 text-sm font-extrabold text-[#003B3A]">
                              Tổng cộng Toàn Hệ thống ({systemSummaryTotals.totalCampuses} cơ sở)
                            </td>
                            <td className="py-3.5 px-3 text-center">{systemSummaryTotals.totalClasses} lớp</td>
                            <td className="py-3.5 px-3 text-center">
                              {systemSummaryTotals.classesMeetingTarget}/{systemSummaryTotals.totalClasses} ({systemSummaryTotals.targetComplianceRate}%)
                            </td>
                            <td className="py-3.5 px-3 text-center">{systemSummaryTotals.deployedPlansCount} KH</td>
                            <td className="py-3.5 px-3 text-center">{systemSummaryTotals.totalAssigned}</td>
                            <td className="py-3.5 px-3 text-center text-[#059669]">{systemSummaryTotals.completedCount}</td>
                            <td className="py-3.5 px-3 text-center text-[#D97706]">{systemSummaryTotals.inProgressCount + systemSummaryTotals.notStartedCount}</td>
                            <td className="py-3.5 px-3">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span>{systemSummaryTotals.completionRate}%</span>
                                  <span className="font-medium text-slate-600">{systemSummaryTotals.evaluatedStudents}/{systemSummaryTotals.totalStudents} HS</span>
                                </div>
                                <div className="w-full bg-white rounded-full h-1.5 overflow-hidden border border-[#99F6E4]">
                                  <div className="h-full bg-[#003B3A] rounded-full" style={{ width: `${systemSummaryTotals.completionRate}%` }} />
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-center text-[11px] text-[#00736E]">Toàn hệ thống</td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* SUMMARY BY CLASS WITH DEPLOYED PLANS STATUS PILLS */
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#003B3A]">
                      Báo cáo Tổng hợp theo Lớp &amp; Trạng thái từng Kế hoạch đã triển khai
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Xem nhanh từng lớp đã triển khai những kế hoạch nào và trạng thái hoàn tất chấm điểm của từng kế hoạch.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {selectedCampusDrillCode !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCampusDrillCode('ALL')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#F0FDFA] text-[#003B3A] border border-[#99F6E4] hover:bg-teal-100/70 transition-colors cursor-pointer"
                      >
                        <span>Đang lọc: {selectedCampusDrillCode}</span>
                        <X className="w-3.5 h-3.5 text-[#00736E]" />
                      </button>
                    )}
                    <div className="relative min-w-[260px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Tìm lớp, cơ sở, GVCN..."
                        value={classSearch}
                        onChange={e => setClassSearch(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-[#00A19A]"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-3 px-3 text-center w-12 text-white">STT</th>
                        <th className="py-3 px-3 min-w-[120px] text-white">Lớp / Cơ sở</th>
                        <th className="py-3 px-3 min-w-[140px] text-teal-100">GVCN</th>
                        <th className="py-3 px-3 text-center min-w-[100px] text-teal-100">Định mức</th>
                        <th className="py-3 px-3 min-w-[280px] text-teal-100">Các kế hoạch đã triển khai &amp; Tình trạng</th>
                        <th className="py-3 px-3 min-w-[140px] text-[#5EEAD4]">Tiến độ chung</th>
                        <th className="py-3 px-3 text-center min-w-[95px] text-white">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {groupedClassesByCampus.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            Không có lớp nào phù hợp bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        groupedClassesByCampus.map((grp) => (
                          <React.Fragment key={grp.campusKey}>
                            {/* Campus Group Header Row */}
                            <tr className="bg-[#F0FDFA] border-t-2 border-[#003B3A]/20">
                              <td colSpan={7} className="py-2.5 px-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <Building2 className="w-4 h-4 text-[#00736E]" />
                                    <span className="font-bold text-[#003B3A] text-xs">{grp.campusName}</span>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-[#003B3A] border border-[#99F6E4]">
                                      {grp.classes.length} lớp
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
                                    <span>Đạt định mức: <strong className="text-[#003B3A]">{grp.meetingTargetCount}/{grp.classes.length}</strong> lớp</span>
                                    <span>•</span>
                                    <span>Hoàn thành: <strong className="text-[#059669]">{grp.completedCount}/{grp.totalAssigned}</strong> lượt ({grp.completionRate}%)</span>
                                  </div>
                                </div>
                              </td>
                            </tr>
                            {grp.classes.map((cs: any, idx: number) => {
                              const clsPlans = classPlansMap.get(cs.className) || [];
                              const isComplete = cs.overallProgressPercent === 100 && cs.totalAssigned > 0;
                              return (
                                <tr key={cs.classId || `${grp.campusKey}-${idx}`} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                                  <td className="py-3 px-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                                  <td className="py-3 px-3 whitespace-nowrap">
                                    <div className="font-bold text-slate-900">{cs.className}</div>
                                    <div className="text-[11px] text-slate-500">Khối {cs.grade}</div>
                                  </td>
                                  <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">
                                    {cs.homeroomTeacherName || '—'}
                                  </td>
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                      cs.isTargetMet
                                        ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                        : 'bg-amber-50 text-[#D97706] border-amber-200'
                                    }`}>
                                      {cs.totalAssigned}/{cs.target} HĐ
                                    </span>
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="flex flex-wrap gap-1.5">
                                      {clsPlans.length === 0 ? (
                                        <span className="text-slate-400 italic">Chưa gán kế hoạch</span>
                                      ) : (
                                        clsPlans.map((p: any, pIdx: number) => {
                                          const done = p.evalStatus === 'DA_DANH_GIA';
                                          const inProg = p.evalStatus === 'DANG_DANH_GIA';
                                          const notDep = p.evalStatus === 'CHUA_TRIEN_KHAI';
                                          return (
                                            <span
                                              key={pIdx}
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border ${
                                                done
                                                  ? 'bg-emerald-50 text-[#059669] border-emerald-200'
                                                  : notDep
                                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                                  : inProg
                                                  ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                                                  : 'bg-amber-50/80 text-[#D97706] border-amber-200'
                                              }`}
                                              title={
                                                notDep
                                                  ? `${p.activityName} (${p.month}) — Chưa triển khai${p.notDeployedReason ? `: ${p.notDeployedReason}` : ''}`
                                                  : `${p.activityName} (${p.month}) — ${p.evaluatedStudents}/${p.totalStudents} HS (${p.progressPercent}%)`
                                              }
                                            >
                                              <span className="truncate max-w-[180px]">{p.activityName}</span>
                                              <strong className="shrink-0">
                                                {done ? '100%' : notDep ? 'Chưa TK' : `${p.progressPercent}%`}
                                              </strong>
                                            </span>
                                          );
                                        })
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="space-y-1">
                                      <div className="flex items-center justify-between text-[11px] font-bold">
                                        <span className={isComplete ? 'text-[#059669]' : 'text-[#00736E]'}>{cs.overallProgressPercent}%</span>
                                        <span className="text-slate-400 font-medium">{cs.completedCount}/{cs.totalAssigned} xong</span>
                                      </div>
                                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full ${isComplete ? 'bg-[#059669]' : 'bg-[#00A19A]'}`}
                                          style={{ width: `${cs.overallProgressPercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => handleDrilldownClass(cs.className)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-teal-100 border border-[#99F6E4] transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-[#00A19A]" />
                                      <span>Chi tiết</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB NEW: DEPLOYED PLANS SUMMARY TABLE */}
        {activeTab === 'DEPLOYED_PLANS' && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#003B3A]">
                  Danh sách các kế hoạch / hoạt động đã triển khai cho các lớp
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tổng hợp phạm vi triển khai, số lớp đã hoàn tất chấm đánh giá và tỷ lệ học sinh được đánh giá của từng kế hoạch.
                </p>
              </div>
              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm tên kế hoạch, chủ đề, địa điểm..."
                  value={planSearch}
                  onChange={e => setPlanSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-[#00A19A]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                    <th className="py-3 px-3 text-center w-12 text-white">STT</th>
                    <th className="py-3 px-3 min-w-[240px] text-white">Tên kế hoạch / Hoạt động</th>
                    <th className="py-3 px-3 min-w-[110px] text-teal-100">Thời gian</th>
                    <th className="py-3 px-3 min-w-[130px] text-teal-100">Phạm vi triển khai</th>
                    <th className="py-3 px-3 text-center min-w-[100px] text-teal-100">Đã xong</th>
                    <th className="py-3 px-3 text-center min-w-[100px] text-teal-100">Chưa xong</th>
                    <th className="py-3 px-3 min-w-[160px] text-[#5EEAD4]">Tiến độ đánh giá</th>
                    <th className="py-3 px-3 text-center min-w-[110px] text-white">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {deployedPlansSummary.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400 font-medium">
                        Chưa có kế hoạch nào được triển khai theo bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    deployedPlansSummary.map((plan: any, idx: number) => {
                      const isDone = plan.completionRate === 100 && plan.totalClasses > 0;
                      return (
                        <tr key={plan.key} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900">{plan.activityName}</div>
                            {(plan.themeName || plan.location) && (
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                {[plan.themeName, plan.location].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F0FDFA] text-[#003B3A] border border-[#99F6E4] font-semibold">
                              {plan.month}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-800">{plan.totalClasses} lớp</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                              {plan.campusesList.join(', ') || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#059669] border border-emerald-200">
                              {plan.completedClasses} lớp
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-[#D97706] border border-amber-200">
                              {plan.inProgressClasses + plan.notStartedClasses} lớp
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className={isDone ? 'text-[#059669]' : 'text-[#00736E]'}>{plan.completionRate}%</span>
                                <span className="text-slate-400 font-medium">{plan.evaluatedStudents}/{plan.totalStudents} HS</span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${isDone ? 'bg-[#059669]' : 'bg-[#00A19A]'}`}
                                  style={{ width: `${plan.completionRate}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleDrilldownPlan(plan.activityName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-teal-100 border border-[#99F6E4] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#00A19A]" />
                              <span>Xem các lớp</span>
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

        {/* TAB 1: CLASS SUMMARY TABLE */}
        {activeTab === 'CLASS_SUMMARY' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-md shadow-slate-200/40 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  <h3 className="text-sm font-black text-slate-800">
                    Bảng Thống Kê Tổng Hợp Số Hoạt Động Đã Gán &amp; Tình Trạng Đánh Giá Theo Từng Lớp
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  So sánh số lượng HĐ đã gán với định mức chuẩn (MN ≥ 5, K12 ≥ 2), tỷ lệ hoàn thành đánh giá và danh sách GV phụ trách
                </p>
              </div>

              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm lớp, GVCN, GVBM..."
                  value={classSearch}
                  onChange={e => setClassSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-[#00A19A]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="border-b text-[11px] font-semibold">
                    <th className="py-3.5 px-4 text-center w-12 font-semibold">#</th>
                    <th className="py-3.5 px-4 min-w-[120px] font-semibold">Cơ sở / Khối</th>
                    <th className="py-3.5 px-4 min-w-[110px] font-semibold">Lớp</th>
                    <th className="py-3.5 px-4 min-w-[150px] font-semibold">GVCN (Chủ nhiệm)</th>
                    <th className="py-3.5 px-4 min-w-[180px] font-semibold">GVBM / TCM Phụ trách</th>
                    <th className="py-3.5 px-4 text-center min-w-[130px] font-semibold">Số HĐ Đã Gán / Chuẩn</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Đã Hoàn Thành</th>
                    <th className="py-3.5 px-4 text-center min-w-[110px] font-semibold">Đang ĐG</th>
                    <th className="py-3.5 px-4 text-center min-w-[110px] font-semibold">Chưa ĐG</th>
                    <th className="py-3.5 px-4 min-w-[150px] font-semibold">Tiến độ ĐG (%)</th>
                    <th className="py-3.5 px-4 text-center min-w-[110px] font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] font-semibold text-slate-700">
                  {filteredClassSummary.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400 font-bold">
                        Không có lớp nào phù hợp với bộ lọc hiện tại
                      </td>
                    </tr>
                  ) : (
                    filteredClassSummary.map((cs: any, idx: number) => {
                      const isComplete = cs.overallProgressPercent === 100 && cs.totalAssigned > 0;
                      return (
                        <tr key={idx} className="hover:bg-teal-50/20 transition-colors">
                          <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-bold text-slate-800">{cs.campusName || cs.campusCode}</span>
                            <span className="text-[11px] text-slate-400 block">Khối {cs.grade}</span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              {cs.className}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                              <span className="font-bold text-teal-800">{cs.homeroomTeacherName || '—'}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-[11px] font-semibold text-slate-600 line-clamp-2">
                              {cs.subjectTeachersText || '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <span className="text-sm font-black text-slate-900">{cs.totalAssigned}</span>
                              <span className="text-slate-400">/{cs.target} HĐ</span>
                              {cs.isTargetMet ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Đạt
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                                  Thiếu {cs.missingCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {cs.completedCount} HĐ
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200">
                              {cs.inProgressCount} HĐ
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
                                {cs.notStartedCount} HĐ
                              </span>
                              {(cs.notDeployedCount || 0) > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                  {cs.notDeployedCount} chưa TK
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-black">
                                <span className={isComplete ? 'text-emerald-700' : 'text-[#00A19A]'}>
                                  {cs.overallProgressPercent}%
                                </span>
                                <span className="text-[10px] text-slate-400">{cs.completedCount}/{cs.totalAssigned} hoàn tất</span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${isComplete ? 'bg-emerald-500' : 'bg-[#00A19A]'}`}
                                  style={{ width: `${cs.overallProgressPercent}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              onClick={() => handleDrilldownClass(cs.className)}
                              className="px-2.5 py-1 text-[11px] font-bold text-[#003B3A] hover:bg-[#00A19A]/15 rounded-lg border border-[#00A19A]/30 transition-all flex items-center gap-1 mx-auto"
                            >
                              <Eye className="w-3 h-3 text-[#00A19A]" />
                              <span>Xem HĐ</span>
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

        {/* TAB 2: ACTIVITY DETAIL TABLE (DRILL-DOWN) */}
        {activeTab === 'ACTIVITY_DETAIL' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-md shadow-slate-200/40 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                  <h3 className="text-sm font-black text-slate-800">
                    Bảng Chi Tiết Hoạt Động Trải Nghiệm Theo Từng Lớp
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Hiển thị đầy đủ Tháng, Tên hoạt động, Chủ đề giáo dục, Môn phối hợp, Địa điểm, GVCN &amp; GVBM và tình trạng đánh giá
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Tìm tên HĐ, môn, GV..."
                    value={detailSearch}
                    onChange={e => setDetailSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-[#00A19A]"
                  />
                </div>
                {selectedClassId !== 'ALL' && (
                  <button
                    onClick={() => setSelectedClassId('ALL')}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors flex items-center gap-1 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Xem tất cả lớp</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="border-b text-[11px] font-semibold">
                    <th className="py-3.5 px-4 text-center w-12 font-semibold">#</th>
                    <th className="py-3.5 px-4 min-w-[100px] font-semibold">Tháng</th>
                    <th className="py-3.5 px-4 min-w-[120px] font-semibold">Lớp (Cơ sở)</th>
                    <th className="py-3.5 px-4 min-w-[220px] font-semibold">Tên Hoạt Động Trải Nghiệm</th>
                    <th className="py-3.5 px-4 min-w-[180px] font-semibold">Chủ Đề &amp; Môn Phối Hợp</th>
                    <th className="py-3.5 px-4 min-w-[140px] font-semibold">Địa Điểm</th>
                    <th className="py-3.5 px-4 min-w-[140px] font-semibold">GVCN</th>
                    <th className="py-3.5 px-4 min-w-[160px] font-semibold">GVBM / TCM Phụ trách</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Tiến Độ HS</th>
                    <th className="py-3.5 px-4 min-w-[140px] font-semibold">Tình Trạng Đánh Giá</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] font-semibold text-slate-700">
                  {filteredClassProgress.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400 font-bold">
                        Không có dữ liệu hoạt động chi tiết phù hợp với điều kiện tìm kiếm
                      </td>
                    </tr>
                  ) : (
                    filteredClassProgress.map((cp: any, idx: number) => {
                      const isCompleted = cp.evalStatus === 'DA_DANH_GIA';
                      const isInProgress = cp.evalStatus === 'DANG_DANH_GIA';
                      const isNotDeployed = cp.evalStatus === 'CHUA_TRIEN_KHAI';

                      return (
                        <tr key={idx} className={`transition-colors ${isNotDeployed ? 'bg-slate-50/70 hover:bg-slate-100/60' : 'hover:bg-teal-50/20'}`}>
                          <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-teal-50 text-[#003B3A] border border-[#00A19A]/30">
                              <Calendar className="w-3 h-3 text-[#00A19A]" />
                              {cp.month || 'Trong năm'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              {cp.className}
                            </span>
                            <span className="text-[11px] text-slate-400 block mt-0.5">{cp.campusCode} - K{cp.grade}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-black text-slate-900 text-[13px]">{cp.activityName}</div>
                            {cp.educationalContent && (
                              <p className="text-[11px] text-slate-500 font-normal line-clamp-1 mt-0.5">{cp.educationalContent}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-amber-50 text-amber-900 border border-amber-200 mb-1">
                              {cp.themeName || 'Chủ đề giáo dục'}
                            </span>
                            <div className="text-[11px] text-teal-800 font-bold flex items-center gap-1">
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="line-clamp-1">{cp.integratedSubjects || 'Liên môn'}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-slate-700 font-medium text-[11px] line-clamp-1">
                              {cp.location || 'Tại trường'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-slate-800">{cp.homeroomTeacherName || '—'}</div>
                            <span className="text-[10px] text-slate-400 font-semibold">Chủ nhiệm</span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-extrabold text-teal-800">{cp.subjectTeacherName || '—'}</div>
                            <span className="text-[10px] text-teal-700 font-semibold">GVBM / TCM Phụ trách</span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="space-y-1">
                              <div className="font-black text-slate-800 text-xs">
                                <span>{cp.evaluatedStudents}</span> / <span className="text-slate-500">{cp.totalStudents} HS</span>
                              </div>
                              <div className="w-24 bg-slate-100 rounded-full h-1.5 overflow-hidden mx-auto">
                                <div
                                  className={`h-full rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-[#00A19A]'}`}
                                  style={{ width: `${cp.progressPercent}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-bold text-slate-400">{cp.progressPercent}%</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {isCompleted ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                Đã hoàn thành (100%)
                              </span>
                            ) : isNotDeployed ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">
                                  <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                                  Chưa triển khai
                                </span>
                                {cp.notDeployedReason && (
                                  <div className="text-[11px] font-normal text-slate-600 max-w-[200px] leading-snug">
                                    Lý do: {cp.notDeployedReason}
                                  </div>
                                )}
                              </div>
                            ) : isInProgress ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200 whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5 text-sky-600" />
                                Đang đánh giá ({cp.progressPercent}%)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                Chưa đánh giá (0%)
                              </span>
                            )}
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

        {/* TAB 3: CAMPUS TLHN PROGRESS */}
        {activeTab === 'CAMPUS_TLHN' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-md shadow-slate-200/40 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00A19A]" />
                  <h3 className="text-sm font-black text-slate-800">
                    Giám Sát Tiến Độ Tiếp Nhận &amp; Triển Khai Của Cán Bộ Tổ TLHN Theo Cơ Sở
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Theo dõi tình trạng tiếp nhận hoạt động được phân bổ và tiến độ gán lớp tại từng cơ sở
                </p>
              </div>
              <span className="text-xs font-bold text-[#003B3A] bg-[#00A19A]/10 px-3 py-1 rounded-full border border-[#00A19A]/20">
                Tổng: {(stats?.campusTLHNProgress || []).length} cơ sở
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                  <tr className="border-b text-[11px] font-semibold">
                    <th className="py-3.5 px-4 text-center w-12 font-semibold">#</th>
                    <th className="py-3.5 px-4 min-w-[160px] font-semibold">Cơ sở</th>
                    <th className="py-3.5 px-4 min-w-[160px] font-semibold">Cán bộ Tổ TLHN</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Tổng HĐ phân bổ</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Chưa tiếp nhận</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Đã tiếp nhận</th>
                    <th className="py-3.5 px-4 text-center min-w-[120px] font-semibold">Đã triển khai</th>
                    <th className="py-3.5 px-4 min-w-[160px] font-semibold">Tỷ lệ triển khai lớp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] font-semibold text-slate-700">
                  {(stats?.campusTLHNProgress || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                        Chưa có dữ liệu phân bổ hoạt động về cơ sở nào trong năm học được chọn
                      </td>
                    </tr>
                  ) : (
                    (stats?.campusTLHNProgress || []).map((cp: any, idx: number) => {
                      const isFullyDeployed = cp.deployRate === 100 && cp.totalDispatched > 0;
                      return (
                        <tr key={idx} className="hover:bg-teal-50/20 transition-colors">
                          <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-extrabold text-slate-800 text-[13px]">{cp.campusName || cp.campusCode}</span>
                            <span className="text-[11px] text-slate-400 font-mono block">Mã: {cp.campusCode}</span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-bold text-[#003B3A]">{cp.tlhnTeacherName || 'GV Tổ TLHN'}</span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="font-black text-slate-800 text-[13px]">{cp.totalDispatched}</span> hoạt động
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              {cp.pendingCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              {cp.receivedCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {cp.deployedCount} ({cp.totalClassesDeployed} lớp)
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-black">
                                <span className={isFullyDeployed ? 'text-emerald-700' : 'text-[#00A19A]'}>{cp.deployRate}%</span>
                                <span className="text-[10px] text-slate-400">{cp.deployedCount}/{cp.totalDispatched} HĐ</span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${isFullyDeployed ? 'bg-emerald-500' : 'bg-[#00A19A]'}`}
                                  style={{ width: `${cp.deployRate}%` }}
                                />
                              </div>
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

      </div>
    </div>
  );
}

export default ExperientialReportsClient;
