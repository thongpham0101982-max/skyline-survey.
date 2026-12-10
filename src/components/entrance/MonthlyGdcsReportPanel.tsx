"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Calendar,
  Download,
  Mail,
  Settings2,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  UserCheck,
  Clock,
  Building2,
  GraduationCap,
  Send,
  Eye,
  Monitor,
  Smartphone,
  X,
  History,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

type CampusCodeKey = "CS1" | "CS2" | "CS3" | "CS4" | "CS5";

interface MonthlyReportStudentRow {
  id: string;
  source: "K12" | "PRESCHOOL";
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  campusCode: CampusCodeKey | "OTHER";
  campusLabel: string;
  levelCode: "MN" | "TH" | "THCS" | "THPT";
  levelLabel: string;
  grade: string;
  surveySystem: string;
  monthKey: string;
  periodName: string;
  batchName: string;
  outcomeCategory: "PASSED" | "FAILED" | "PENDING" | "ABSENT";
  outcomeDetail: string;
  rawAdmissionResult: string;
  isEnrolled: boolean;
  enrollmentStatusCode: "ENROLLED" | "PENDING" | "NOT_ENROLLED";
  enrollmentStatusLabel: string;
  enrollmentClassName: string;
  enrollmentDate: string | null;
}

interface MonthlyReportSummary {
  total: number;
  evaluated: number;
  passed: number;
  passedStandard: number;
  passedCommitted: number;
  failed: number;
  pending: number;
  absent: number;
  passedEnrolled: number;
  passedNotEnrolled: number;
  passedPendingEnrollment: number;
  passRate: number;
  enrollmentRate: number;
}

interface BreakdownRow extends MonthlyReportSummary {
  key: string;
  label: string;
}

interface MonthlyGdcsReportPayload {
  month: string;
  academicYearId: string | null;
  academicYearName: string;
  campusFilter: string;
  levelFilter: string;
  systemFilter: string;
  availableMonths: string[];
  availableSystems: string[];
  rows: MonthlyReportStudentRow[];
  summary: MonthlyReportSummary;
  byCampus: BreakdownRow[];
  byLevel: BreakdownRow[];
  bySystem: BreakdownRow[];
  generatedAt: string;
}

interface ScheduleConfig {
  enabled: boolean;
  scheduleDay: "LAST_DAY" | "FIRST_DAY_NEXT_MONTH";
  includeCampusSupportCc: boolean;
  skipEmptyCampus: boolean;
  extraKtdbclEmails: string;
  lastSentMonth: string;
  lastSentAt: string;
  lastLog: string;
}

interface SendHistoryItem {
  id: string;
  createdAt: string;
  userName: string;
  month: string;
  targetScope: string;
  to: string[];
  cc: string[];
  totalStudents: number;
  passed: number;
  passedEnrolled: number;
  status: string;
  trigger: string;
}

interface MonthlyGdcsReportPanelProps {
  initialMonth?: string;
  initialCampus?: string;
  initialAcademicYearId?: string;
}

function getDefaultMonthKey(): string {
  const now = new Date();
  return `${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
}

export function MonthlyGdcsReportPanel({
  initialMonth,
  initialCampus,
  initialAcademicYearId,
}: MonthlyGdcsReportPanelProps) {
  const [month, setMonth] = useState<string>(initialMonth || getDefaultMonthKey());
  const [academicYearId, setAcademicYearId] = useState<string>("");
  const [campusFilter, setCampusFilter] = useState<string>(initialCampus || "ALL");
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [systemFilter, setSystemFilter] = useState<string>("ALL");
  const [statusQuickFilter, setStatusQuickFilter] = useState<
    "ALL" | "PASSED" | "FAILED" | "PASSED_ENROLLED" | "PASSED_NOT_ENROLLED" | "PENDING"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [breakdownTab, setBreakdownTab] = useState<"level" | "system">("level");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<MonthlyGdcsReportPayload | null>(null);
  const [academicYears, setAcademicYears] = useState<Array<{ id: string; name: string; status: string }>>([]);
  const [routing, setRouting] = useState<{
    campuses: Record<CampusCodeKey, { gdcs: string[]; supportCc: string[] }>;
    ktdbclEmails: string[];
  } | null>(null);
  const [schedule, setSchedule] = useState<ScheduleConfig | null>(null);
  const [history, setHistory] = useState<SendHistoryItem[]>([]);
  const [accessScope, setAccessScope] = useState<{ isFullAccess: boolean; allowedCampusCode: string | null }>({
    isFullAccess: true,
    allowedCampusCode: null,
  });

  // Email preview & dispatch modal
  const [emailModalOpen, setEmailModalOpen] = useState<boolean>(false);
  const [emailTargetScope, setEmailTargetScope] = useState<string>("ALL");
  const [emailPreviewScope, setEmailPreviewScope] = useState<string>("KTDBCL_ONLY");
  const [emailNotes, setEmailNotes] = useState<string>("");
  const [emailIncludeSupportCc, setEmailIncludeSupportCc] = useState<boolean>(false);
  const [emailSkipEmpty, setEmailSkipEmpty] = useState<boolean>(true);
  const [emailViewport, setEmailViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<{
    subject: string;
    to: string[];
    cc: string[];
    html: string;
    totalStudents: number;
  } | null>(null);
  const [sendingEmail, setSendingEmail] = useState<boolean>(false);
  const [dispatchNotice, setDispatchNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Schedule modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false);
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleConfig | null>(null);
  const [savingSchedule, setSavingSchedule] = useState<boolean>(false);
  const [scheduleToast, setScheduleToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (month) qs.set("month", month);
      if (academicYearId) qs.set("academicYearId", academicYearId);
      if (campusFilter) qs.set("campus", campusFilter);
      if (levelFilter) qs.set("level", levelFilter);
      if (systemFilter) qs.set("system", systemFilter);

      const res = await fetch(`/api/admin/input-assessments/monthly-gdcs-report?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể tải dữ liệu báo cáo tháng");
      }
      setReport(json.report);
      setRouting(json.routing || null);
      setSchedule(json.schedule || null);
      setHistory(json.history || []);
      setAcademicYears(json.academicYears || []);
      if (json.accessScope) {
        setAccessScope(json.accessScope);
        if (json.accessScope.allowedCampusCode) {
          setCampusFilter(json.accessScope.allowedCampusCode);
        }
      }
      if (json.schedule) {
        setEmailIncludeSupportCc(Boolean(json.schedule.includeCampusSupportCc));
        setEmailSkipEmpty(Boolean(json.schedule.skipEmptyCampus));
      }
    } catch (err: any) {
      setError(err?.message || "Lỗi tải báo cáo");
    } finally {
      setLoading(false);
    }
  }, [month, academicYearId, campusFilter, levelFilter, systemFilter]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  useEffect(() => {
    setCurrentPage(1);
  }, [month, academicYearId, campusFilter, levelFilter, systemFilter, statusQuickFilter, searchQuery, pageSize]);

  // Filtered rows by quick status card & search text
  const visibleRows = useMemo(() => {
    const rows = report?.rows || [];
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusQuickFilter === "PASSED" && r.outcomeCategory !== "PASSED") return false;
      if (statusQuickFilter === "FAILED" && r.outcomeCategory !== "FAILED") return false;
      if (statusQuickFilter === "PASSED_ENROLLED" && !(r.outcomeCategory === "PASSED" && r.isEnrolled)) return false;
      if (statusQuickFilter === "PASSED_NOT_ENROLLED" && !(r.outcomeCategory === "PASSED" && !r.isEnrolled)) return false;
      if (statusQuickFilter === "PENDING" && r.outcomeCategory !== "PENDING") return false;

      if (q) {
        const hay = `${r.studentCode} ${r.fullName} ${r.enrollmentClassName} ${r.surveySystem} ${r.grade} ${r.batchName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report?.rows, statusQuickFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [visibleRows, currentPage, pageSize]);

  const handleExportExcel = () => {
    const qs = new URLSearchParams();
    if (month) qs.set("month", month);
    if (academicYearId) qs.set("academicYearId", academicYearId);
    if (campusFilter) qs.set("campus", campusFilter);
    if (levelFilter) qs.set("level", levelFilter);
    if (systemFilter) qs.set("system", systemFilter);
    window.open(`/api/admin/input-assessments/monthly-gdcs-report/export?${qs.toString()}`, "_blank");
  };

  const loadEmailPreview = useCallback(
    async (scopeToPreview: string, notesVal: string, supportCc: boolean) => {
      setPreviewLoading(true);
      try {
        const res = await fetch("/api/admin/input-assessments/monthly-gdcs-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "preview",
            month,
            academicYearId: academicYearId || null,
            targetScope: scopeToPreview,
            notes: notesVal,
            includeCampusSupportCc: supportCc,
          }),
        });
        const json = await res.json();
        if (json.success && json.preview) {
          setPreviewData(json.preview);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setPreviewLoading(false);
      }
    },
    [month, academicYearId]
  );

  const openEmailModal = () => {
    const defaultTarget = accessScope.allowedCampusCode
      ? accessScope.allowedCampusCode
      : campusFilter !== "ALL"
        ? campusFilter
        : "ALL";
    const defaultPreview = defaultTarget === "ALL" ? "KTDBCL_ONLY" : defaultTarget;
    setEmailTargetScope(defaultTarget);
    setEmailPreviewScope(defaultPreview);
    setDispatchNotice(null);
    setEmailModalOpen(true);
    loadEmailPreview(defaultPreview, emailNotes, emailIncludeSupportCc);
  };

  const handleSendEmailNow = async () => {
    setSendingEmail(true);
    setDispatchNotice(null);
    try {
      const res = await fetch("/api/admin/input-assessments/monthly-gdcs-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          month,
          academicYearId: academicYearId || null,
          targetScope: emailTargetScope,
          notes: emailNotes,
          includeCampusSupportCc: emailIncludeSupportCc,
          skipEmptyCampus: emailSkipEmpty,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể gửi email báo cáo");
      }
      const msg = `Đã gửi thành công ${json.sentCount || 0} email${
        json.skippedCount ? ` · Bỏ qua ${json.skippedCount} cơ sở không có hồ sơ` : ""
      }${json.failedCount ? ` · Lỗi ${json.failedCount}` : ""}.`;
      setDispatchNotice({ type: json.failedCount > 0 ? "err" : "ok", text: msg });
      fetchReport();
    } catch (err: any) {
      setDispatchNotice({ type: "err", text: err?.message || "Lỗi gửi email" });
    } finally {
      setSendingEmail(false);
    }
  };

  const openScheduleModal = () => {
    setScheduleDraft(
      schedule || {
        enabled: false,
        scheduleDay: "LAST_DAY",
        includeCampusSupportCc: false,
        skipEmptyCampus: true,
        extraKtdbclEmails: "",
        lastSentMonth: "",
        lastSentAt: "",
        lastLog: "",
      }
    );
    setScheduleToast(null);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async () => {
    if (!scheduleDraft) return;
    setSavingSchedule(true);
    setScheduleToast(null);
    try {
      const res = await fetch("/api/admin/input-assessments/monthly-gdcs-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_schedule",
          ...scheduleDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Không thể lưu cấu hình định kỳ");
      }
      setSchedule(json.schedule);
      setScheduleDraft(json.schedule);
      setScheduleToast({ type: "ok", text: "Đã lưu cấu hình gửi Báo cáo Tháng tự động thành công." });
    } catch (err: any) {
      setScheduleToast({ type: "err", text: err?.message || "Lỗi lưu cấu hình" });
    } finally {
      setSavingSchedule(false);
    }
  };

  const s = report?.summary;

  return (
    <div className="space-y-4 text-left">
      {/* Masthead & Primary Actions */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="border-l-4 border-[#003B3A] pl-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-[#003B3A]">
              Báo cáo Tháng cho GĐCS &amp; GĐBan KT&amp;ĐBCL
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] tabular-nums">
              Tháng {month}
            </span>
            {schedule?.enabled && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Tự động gửi định kỳ: Đang bật
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Tổng hợp kết quả khảo sát định hướng đầu vào (Mầm non &amp; Phổ thông K-12) và tiến độ nhập học theo từng tháng.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading || !report}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#008B85]/30 bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-[#00736E] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={openScheduleModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#008B85]" />
            Lịch gửi định kỳ
          </button>
          <button
            type="button"
            onClick={openEmailModal}
            disabled={loading || !report}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#004D4B] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5 text-[#5EEAD4]" />
            Xem trước &amp; gửi email GĐCS
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tháng báo cáo
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#008B85] tabular-nums"
            >
              {(report?.availableMonths?.length ? report.availableMonths : [month]).map((mk) => (
                <option key={mk} value={mk}>
                  Tháng {mk}
                  {mk === getDefaultMonthKey() ? " (Hiện tại)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Năm học
            </label>
            <select
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85] tabular-nums"
            >
              <option value="">-- Chọn năm học --</option>
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Cơ sở
            </label>
            <select
              value={campusFilter}
              disabled={Boolean(accessScope.allowedCampusCode)}
              onChange={(e) => setCampusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85] disabled:bg-slate-50"
            >
              {!accessScope.allowedCampusCode && <option value="ALL">Tất cả Cơ sở (CS1–CS5)</option>}
              <option value="CS1">CS1 · Riverside</option>
              <option value="CS2">CS2 · Central</option>
              <option value="CS3">CS3 · Global</option>
              <option value="CS4">CS4 · Hill</option>
              <option value="CS5">CS5 · Beach</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Bậc học
            </label>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85]"
            >
              <option value="ALL">Tất cả Bậc học</option>
              <option value="MN">Mầm non</option>
              <option value="TH">Tiểu học</option>
              <option value="THCS">THCS</option>
              <option value="THPT">THPT</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Hệ học
            </label>
            <select
              value={systemFilter}
              onChange={(e) => setSystemFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#008B85]"
            >
              <option value="ALL">Tất cả Hệ học</option>
              {(report?.availableSystems || []).map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tìm học sinh / Lớp
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tên, mã HS, lớp..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#008B85]"
              />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Unified KPI Ledger Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] tabular-nums">
          {/* 1. Đạt */}
          <button
            type="button"
            onClick={() => setStatusQuickFilter(statusQuickFilter === "PASSED" ? "ALL" : "PASSED")}
            className={`p-4 text-left transition-colors cursor-pointer ${
              statusQuickFilter === "PASSED" ? "bg-emerald-50/70" : "hover:bg-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Đạt</span>
              <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#059669]">{s?.passed ?? 0}</span>
              <span className="text-xs font-semibold text-emerald-700">
                {s?.passRate ?? 0}%
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {s?.passedStandard ?? 0} đạt chuẩn · {s?.passedCommitted ?? 0} cam kết / học thử
            </div>
          </button>

          {/* 2. Chưa đạt */}
          <button
            type="button"
            onClick={() => setStatusQuickFilter(statusQuickFilter === "FAILED" ? "ALL" : "FAILED")}
            className={`p-4 text-left transition-colors cursor-pointer ${
              statusQuickFilter === "FAILED" ? "bg-rose-50/70" : "hover:bg-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Chưa đạt</span>
              <XCircle className="w-4 h-4 text-[#E11D48]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#E11D48]">{s?.failed ?? 0}</span>
              <span className="text-xs font-semibold text-rose-700">
                {s && s.evaluated > 0 ? Math.round((s.failed / s.evaluated) * 1000) / 10 : 0}%
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Tính trên {s?.evaluated ?? 0} hồ sơ đã có kết quả
            </div>
          </button>

          {/* 3. Đạt đã nhập học */}
          <button
            type="button"
            onClick={() =>
              setStatusQuickFilter(statusQuickFilter === "PASSED_ENROLLED" ? "ALL" : "PASSED_ENROLLED")
            }
            className={`p-4 text-left transition-colors cursor-pointer ${
              statusQuickFilter === "PASSED_ENROLLED" ? "bg-[#F0FDFA]" : "hover:bg-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Đạt đã nhập học</span>
              <UserCheck className="w-4 h-4 text-[#008B85]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#008B85]">{s?.passedEnrolled ?? 0}</span>
              <span className="text-xs font-semibold text-[#00736E]">
                {s?.enrollmentRate ?? 0}%
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Tỷ lệ chuyển đổi nhập học trên tổng Đạt
            </div>
          </button>

          {/* 4. Đạt chưa nhập học */}
          <button
            type="button"
            onClick={() =>
              setStatusQuickFilter(
                statusQuickFilter === "PASSED_NOT_ENROLLED" ? "ALL" : "PASSED_NOT_ENROLLED"
              )
            }
            className={`p-4 text-left transition-colors cursor-pointer ${
              statusQuickFilter === "PASSED_NOT_ENROLLED" ? "bg-amber-50/70" : "hover:bg-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Đạt chưa nhập học</span>
              <Clock className="w-4 h-4 text-[#D97706]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#D97706]">{s?.passedNotEnrolled ?? 0}</span>
              <span className="text-xs font-semibold text-amber-700">
                {s && s.passed > 0 ? Math.round((s.passedNotEnrolled / s.passed) * 1000) / 10 : 0}%
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {s?.passedPendingEnrollment
                ? `Gồm ${s.passedPendingEnrollment} HS đang làm thủ tục`
                : "Cần GĐCS & Tư vấn bám sát nhập học"}
            </div>
          </button>
        </div>

        {/* Sub-ledger bar */}
        <div className="px-4 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
          <div className="flex items-center gap-4 flex-wrap">
            <span>
              Tổng hồ sơ Tháng {month}: <strong className="text-[#003B3A]">{s?.total ?? 0}</strong>
            </span>
            <button
              type="button"
              onClick={() => setStatusQuickFilter(statusQuickFilter === "PENDING" ? "ALL" : "PENDING")}
              className={`hover:underline cursor-pointer ${
                statusQuickFilter === "PENDING" ? "font-bold text-[#003B3A]" : ""
              }`}
            >
              Chờ duyệt: <strong>{s?.pending ?? 0}</strong>
            </button>
            <span>
              Vắng mặt: <strong>{s?.absent ?? 0}</strong>
            </span>
          </div>

          {statusQuickFilter !== "ALL" && (
            <button
              type="button"
              onClick={() => setStatusQuickFilter("ALL")}
              className="text-xs font-semibold text-[#00736E] hover:underline cursor-pointer"
            >
              Đang lọc nhóm · Xem tất cả ({s?.total ?? 0})
            </button>
          )}
        </div>
      </div>

      {/* Breakdown Tables: By Campus & By Level/System */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Breakdown by Campus */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#008B85]" />
              <h3 className="text-xs font-bold text-[#003B3A]">Tổng hợp theo Cơ sở</h3>
            </div>
            <span className="text-[11px] text-slate-500">Nhấp vào dòng để lọc cơ sở</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Cơ sở</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Tổng</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-[#5EEAD4] text-right whitespace-nowrap">Đạt</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Chưa đạt</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-[#5EEAD4] text-right whitespace-nowrap">Đạt đã NH</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Đạt chưa NH</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white text-right whitespace-nowrap">Tỷ lệ NH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                {(report?.byCampus || [])
                  .filter((c) => c.total > 0 || ["CS1", "CS2", "CS3", "CS4", "CS5"].includes(c.key))
                  .map((c) => {
                    const isSelected = campusFilter === c.key;
                    return (
                      <tr
                        key={c.key}
                        onClick={() => {
                          if (!accessScope.allowedCampusCode && c.key !== "OTHER") {
                            setCampusFilter(isSelected ? "ALL" : c.key);
                          }
                        }}
                        className={`transition-colors align-middle ${
                          !accessScope.allowedCampusCode && c.key !== "OTHER" ? "cursor-pointer" : ""
                        } ${isSelected ? "bg-[#F0FDFA]/80 hover:bg-[#F0FDFA]" : "hover:bg-[#F8FAFC]"}`}
                      >
                        <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">{c.label}</td>
                        <td className="py-2.5 px-2.5 text-right font-semibold text-slate-700">{c.total}</td>
                        <td className="py-2.5 px-2.5 text-right font-bold text-[#059669]">{c.passed}</td>
                        <td className="py-2.5 px-2.5 text-right font-semibold text-[#E11D48]">{c.failed}</td>
                        <td className="py-2.5 px-2.5 text-right font-bold text-[#008B85]">{c.passedEnrolled}</td>
                        <td className="py-2.5 px-2.5 text-right font-bold text-[#D97706]">{c.passedNotEnrolled}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#003B3A]">{c.enrollmentRate}%</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Breakdown by Level / System */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#008B85]" />
              <h3 className="text-xs font-bold text-[#003B3A]">
                {breakdownTab === "level" ? "Tổng hợp theo Bậc học" : "Tổng hợp theo Hệ học"}
              </h3>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setBreakdownTab("level")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  breakdownTab === "level" ? "bg-[#003B3A] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Theo Bậc
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("system")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  breakdownTab === "system" ? "bg-[#003B3A] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Theo Hệ học
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                    {breakdownTab === "level" ? "Bậc học" : "Hệ học"}
                  </th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Tổng</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-[#5EEAD4] text-right whitespace-nowrap">Đạt</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Chưa đạt</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-[#5EEAD4] text-right whitespace-nowrap">Đạt đã NH</th>
                  <th className="py-2.5 px-2.5 text-[11px] font-semibold text-teal-100 text-right whitespace-nowrap">Đạt chưa NH</th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold text-white text-right whitespace-nowrap">Tỷ lệ NH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                {(breakdownTab === "level" ? report?.byLevel || [] : report?.bySystem || []).map((item) => (
                  <tr key={item.key} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">{item.label}</td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-slate-700">{item.total}</td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-[#059669]">{item.passed}</td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-[#E11D48]">{item.failed}</td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-[#008B85]">{item.passedEnrolled}</td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-[#D97706]">{item.passedNotEnrolled}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#003B3A]">{item.enrollmentRate}%</td>
                  </tr>
                ))}
                {breakdownTab === "system" && (report?.bySystem || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 px-3 text-center text-slate-400">
                      Chưa có dữ liệu hệ học trong tháng {month}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Main Student Detail Ledger Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#008B85]" />
            <h3 className="text-xs font-bold text-[#003B3A]">
              Danh sách chi tiết học sinh khảo sát Tháng {month}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold tabular-nums">
              {visibleRows.length} hồ sơ
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Số dòng:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 tabular-nums"
            >
              <option value={15}>15 / trang</option>
              <option value={30}>30 / trang</option>
              <option value={50}>50 / trang</option>
              <option value={100}>100 / trang</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap w-12 text-center">STT</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Học sinh</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Cơ sở</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Bậc</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Hệ học</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Kết quả khảo sát</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">Nhập học</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">Lớp</th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">Đợt khảo sát</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
                      <span>Đang tổng hợp dữ liệu Tháng {month}...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Không có học sinh nào khớp bộ lọc trong Tháng {month}.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => {
                  const rowIndex = (currentPage - 1) * pageSize + idx + 1;
                  return (
                    <tr key={`${r.source}-${r.id}`} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3 text-center text-slate-500 font-medium">{rowIndex}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.studentCode}
                          {r.dateOfBirth ? ` · ${r.dateOfBirth}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          {r.campusCode === "OTHER" ? r.campusLabel : r.campusCode}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{r.levelLabel}</div>
                        {r.grade && r.grade !== r.levelLabel && (
                          <div className="text-[11px] text-slate-500">{r.grade}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">
                        {r.surveySystem}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {r.outcomeCategory === "PASSED" ? (
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.outcomeDetail.toLowerCase().includes("cam kết") ||
                              r.outcomeDetail.toLowerCase().includes("học thử")
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {r.outcomeDetail}
                          </span>
                        ) : r.outcomeCategory === "FAILED" ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            {r.outcomeDetail}
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                            {r.outcomeDetail}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {r.isEnrolled ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4]">
                            Đã nhập học
                          </span>
                        ) : r.enrollmentStatusCode === "PENDING" ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            Đang làm thủ tục
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-500 border border-slate-200">
                            Chưa nhập học
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-bold text-[#003B3A]">
                        {r.enrollmentClassName || "—"}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[200px] truncate" title={r.batchName || r.periodName}>
                        {r.batchName || r.periodName || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
          <div>
            Hiển thị{" "}
            <strong>
              {visibleRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, visibleRows.length)}
            </strong>{" "}
            / <strong>{visibleRows.length}</strong> hồ sơ
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Trước
            </button>
            <span className="px-2 font-semibold text-[#003B3A]">
              Trang {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Sau
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 1: Xem trước & Gửi Email Báo cáo Tháng */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#003B3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#5EEAD4]" />
                <h3 className="text-sm font-bold">
                  Xem trước &amp; gửi Email Báo cáo Tháng {month}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-teal-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đối tượng nhận email khi bấm Gửi
                  </label>
                  <select
                    value={emailTargetScope}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmailTargetScope(val);
                      const nextPrev = val === "ALL" ? "KTDBCL_ONLY" : val;
                      setEmailPreviewScope(nextPrev);
                      loadEmailPreview(nextPrev, emailNotes, emailIncludeSupportCc);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-800"
                  >
                    {!accessScope.allowedCampusCode && (
                      <>
                        <option value="ALL">
                          Tất cả GĐCS (CS1–CS5 theo từng cơ sở) + GĐBan KT&amp;ĐBCL (Toàn hệ thống)
                        </option>
                        <option value="KTDBCL_ONLY">Chỉ gửi GĐBan KT&amp;ĐBCL (Tổng hợp toàn hệ thống)</option>
                      </>
                    )}
                    <option value="CS1">Chỉ gửi GĐCS CS1 · Riverside</option>
                    <option value="CS2">Chỉ gửi GĐCS CS2 · Central</option>
                    <option value="CS3">Chỉ gửi GĐCS CS3 · Global</option>
                    <option value="CS4">Chỉ gửi GĐCS CS4 · Hill</option>
                    <option value="CS5">Chỉ gửi GĐCS CS5 · Beach</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đang xem trước mẫu email của
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={emailPreviewScope}
                      onChange={(e) => {
                        setEmailPreviewScope(e.target.value);
                        loadEmailPreview(e.target.value, emailNotes, emailIncludeSupportCc);
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-medium text-slate-800"
                    >
                      <option value="KTDBCL_ONLY">GĐBan KT&amp;ĐBCL (Toàn hệ thống)</option>
                      <option value="CS1">GĐCS CS1 · Riverside</option>
                      <option value="CS2">GĐCS CS2 · Central</option>
                      <option value="CS3">GĐCS CS3 · Global</option>
                      <option value="CS4">GĐCS CS4 · Hill</option>
                      <option value="CS5">GĐCS CS5 · Beach</option>
                    </select>
                    <div className="inline-flex rounded-xl border border-[#E2E8F0] p-0.5 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => setEmailViewport("desktop")}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          emailViewport === "desktop" ? "bg-[#003B3A] text-white" : "text-slate-500"
                        }`}
                        title="Xem Desktop"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailViewport("mobile")}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          emailViewport === "mobile" ? "bg-[#003B3A] text-white" : "text-slate-500"
                        }`}
                        title="Xem Mobile"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghi chú đầu thư (tùy chọn)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={emailNotes}
                      onChange={(e) => setEmailNotes(e.target.value)}
                      placeholder="Ví dụ: Kính đề nghị các cơ sở đôn đốc nhập học nhóm Đạt chưa nhập học..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => loadEmailPreview(emailPreviewScope, emailNotes, emailIncludeSupportCc)}
                      className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pb-1.5 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailIncludeSupportCc}
                      onChange={(e) => {
                        setEmailIncludeSupportCc(e.target.checked);
                        loadEmailPreview(emailPreviewScope, emailNotes, e.target.checked);
                      }}
                      className="rounded border-slate-300 text-[#008B85]"
                    />
                    CC Tổ Tư vấn &amp; Giáo vụ cơ sở
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailSkipEmpty}
                      onChange={(e) => setEmailSkipEmpty(e.target.checked)}
                      className="rounded border-slate-300 text-[#008B85]"
                    />
                    Bỏ qua cơ sở có 0 hồ sơ
                  </label>
                </div>
              </div>

              {/* Recipient metadata */}
              {previewData && (
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-1">
                  <div>
                    <span className="font-semibold text-slate-500">Tiêu đề: </span>
                    <span className="font-bold text-slate-900">{previewData.subject}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">To: </span>
                    <span className="text-[#00736E] font-medium">
                      {previewData.to.join(", ") || "(Chưa cấu hình)"}
                    </span>
                  </div>
                  {previewData.cc.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-500">CC: </span>
                      <span className="text-slate-700">{previewData.cc.join(", ")}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Đính kèm tự động file Excel (.xlsx) tổng hợp &amp; danh sách chi tiết học sinh.
                  </div>
                </div>
              )}

              {dispatchNotice && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    dispatchNotice.type === "ok"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {dispatchNotice.type === "ok" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{dispatchNotice.text}</span>
                </div>
              )}

              {/* HTML Preview Frame */}
              <div className="border border-[#E2E8F0] rounded-xl bg-slate-100 p-3 flex justify-center">
                {previewLoading ? (
                  <div className="py-16 flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
                    <span>Đang tạo bản xem trước email...</span>
                  </div>
                ) : (
                  <iframe
                    title="Email Preview"
                    srcDoc={previewData?.html || ""}
                    className={`bg-white rounded-lg border border-slate-200 transition-all ${
                      emailViewport === "mobile" ? "w-[390px] h-[500px]" : "w-full h-[500px]"
                    }`}
                  />
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={handleSendEmailNow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#004D4B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {sendingEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#5EEAD4]" />
                )}
                {sendingEmail ? "Đang gửi email..." : "Xác nhận gửi Email ngay"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Cấu hình Lịch gửi định kỳ & Lịch sử gửi */}
      {scheduleModalOpen && scheduleDraft && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#003B3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-[#5EEAD4]" />
                <h3 className="text-sm font-bold">Cấu hình gửi Báo cáo Tháng tự động &amp; Lịch sử</h3>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-teal-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Auto-send toggle */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#003B3A] text-sm">
                    Tự động gửi Báo cáo Tháng định kỳ
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Hệ thống tự động tổng hợp và gửi email kèm file Excel cho GĐCS từng cơ sở và GĐBan KT&amp;ĐBCL vào lúc 08:30 sáng (GMT+7).
                  </div>
                </div>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scheduleDraft.enabled}
                    onChange={(e) =>
                      setScheduleDraft({ ...scheduleDraft, enabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-slate-300 text-[#008B85]"
                  />
                  <span className="ml-2 font-bold text-slate-800">
                    {scheduleDraft.enabled ? "Đang bật" : "Đang tắt"}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Thời điểm gửi hàng tháng
                  </label>
                  <select
                    value={scheduleDraft.scheduleDay}
                    onChange={(e) =>
                      setScheduleDraft({
                        ...scheduleDraft,
                        scheduleDay:
                          e.target.value === "FIRST_DAY_NEXT_MONTH"
                            ? "FIRST_DAY_NEXT_MONTH"
                            : "LAST_DAY",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white font-medium text-slate-800"
                  >
                    <option value="LAST_DAY">Ngày cuối cùng của tháng (Tổng kết tháng hiện tại)</option>
                    <option value="FIRST_DAY_NEXT_MONTH">Ngày 01 đầu tháng sau (Tổng kết trọn vẹn tháng trước)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email nhận bổ sung Ban KT&amp;ĐBCL (cách nhau dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={scheduleDraft.extraKtdbclEmails}
                    onChange={(e) =>
                      setScheduleDraft({ ...scheduleDraft, extraKtdbclEmails: e.target.value })
                    }
                    placeholder="Ví dụ: gd.ktdbcl@skylineschool.edu.vn"
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5">
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={scheduleDraft.includeCampusSupportCc}
                    onChange={(e) =>
                      setScheduleDraft({
                        ...scheduleDraft,
                        includeCampusSupportCc: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-[#008B85]"
                  />
                  Tự động CC Tổ Tư vấn &amp; Giáo vụ của từng cơ sở
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={scheduleDraft.skipEmptyCampus}
                    onChange={(e) =>
                      setScheduleDraft({ ...scheduleDraft, skipEmptyCampus: e.target.checked })
                    }
                    className="rounded border-slate-300 text-[#008B85]"
                  />
                  Bỏ qua không gửi email cho cơ sở có 0 hồ sơ trong tháng
                </label>
              </div>

              {/* Current routing summary */}
              {routing && (
                <div className="p-3.5 rounded-xl border border-[#E2E8F0] bg-white space-y-1.5">
                  <div className="font-bold text-[#003B3A]">
                    Danh bạ nhận báo cáo hiện hành (đồng bộ từ Cấu hình Email Xét duyệt)
                  </div>
                  <div className="text-slate-600">
                    <strong>GĐBan KT&amp;ĐBCL:</strong> {routing.ktdbclEmails.join(", ")}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-slate-600">
                    {(["CS1", "CS2", "CS3", "CS4", "CS5"] as CampusCodeKey[]).map((cs) => (
                      <div key={cs}>
                        <strong>GĐCS {cs}:</strong> {routing.campuses[cs]?.gdcs.join(", ") || "—"}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {scheduleDraft.lastLog && (
                <div className="p-3 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E]">
                  <strong>Lần chạy tự động gần nhất:</strong> {scheduleDraft.lastLog}
                </div>
              )}

              {scheduleToast && (
                <div
                  className={`p-3 rounded-xl font-semibold ${
                    scheduleToast.type === "ok"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {scheduleToast.text}
                </div>
              )}

              {/* Send history */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-[#003B3A]">
                  <History className="w-4 h-4 text-[#008B85]" />
                  <span>Lịch sử gửi Báo cáo Tháng {month}</span>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] overflow-hidden">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="bg-[#003B3A] text-white">
                        <th className="py-2 px-3 text-[11px] font-semibold">Thời gian</th>
                        <th className="py-2 px-3 text-[11px] font-semibold text-teal-100">Phạm vi</th>
                        <th className="py-2 px-3 text-[11px] font-semibold text-teal-100">Người nhận</th>
                        <th className="py-2 px-3 text-[11px] font-semibold text-[#5EEAD4] text-right">Hồ sơ</th>
                        <th className="py-2 px-3 text-[11px] font-semibold text-white">Nguồn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {history.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-5 text-center text-slate-400">
                            Chưa có lịch sử gửi email cho Tháng {month}.
                          </td>
                        </tr>
                      ) : (
                        history.map((h) => (
                          <tr key={h.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                              {new Date(h.createdAt).toLocaleString("vi-VN")}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {h.targetScope === "ALL" ? "Toàn hệ thống" : h.targetScope}
                            </td>
                            <td className="py-2 px-3 text-slate-600 max-w-[220px] truncate" title={h.to.join(", ")}>
                              {h.to.join(", ")}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-[#003B3A]">
                              {h.totalStudents}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {h.trigger === "CRON" ? "Tự động" : h.userName}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={savingSchedule}
                onClick={handleSaveSchedule}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#004D4B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSchedule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Lưu cấu hình định kỳ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
