"use client";
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";

import React, { useState, useMemo } from "react";
import {
  FileSpreadsheet,
  Printer,
  Calendar,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Award,
  BookOpen,
  GraduationCap,
  Eye,
  Star,
  Layers,
  Sparkles,
  School,
  TrendingUp,
  User,
  Clock,
  Check,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Table2
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from "recharts";
import * as XLSX from "xlsx";
import { getSlotCategoryInfo } from "../client";

export interface MonthlyTeacherStatItem {
  monthKey: string;
  monthStr: string;
  year: number;
  month: number;
  taughtCount: number;
  totalTaughtSlots: number;
  observedCount: number;
  totalObservedSlots: number;
  pendingObservedCount: number;
  avgScore: string | null;
  receivedEvalCount: number;
  surpriseTaughtCount?: number;
  surpriseObservedCount?: number;
  // Multi-category Breakdown
  k12Taught?: number;
  mamNonTaught?: number;
  eslTaught?: number;
  k12Observed?: number;
  mamNonObserved?: number;
  eslObserved?: number;
  k12Pending?: number;
  mamNonPending?: number;
  eslPending?: number;
  // Target & Status
  targetObserved?: number;
  targetTaught?: number;
  isTargetMet?: boolean;
  slotsInMonth?: any[];
}

interface TeacherObservationReportTabProps {
  currentTeacher: any;
  academicYearName: string;
  personalSlots: any[];
  myTaughtSlots: any[];
  myObservedSlots: any[];
  myTaughtCount: number;
  myObservedCount: number;
  taughtTarget: number;
  obsTarget: number;
  avgScore?: string | number | null;
  totalReceivedEvalCount: number;
  myPendingEvaluationsCount: number;
  monthlyStatsList?: MonthlyTeacherStatItem[];
  availableMonths?: string[];
  isPreschool?: boolean;
}

export function TeacherObservationReportTab({
  currentTeacher,
  academicYearName,
  personalSlots = [],
  myTaughtSlots = [],
  myObservedSlots = [],
  myTaughtCount = 0,
  myObservedCount = 0,
  taughtTarget = 2,
  obsTarget = 10,
  avgScore = null,
  totalReceivedEvalCount = 0,
  myPendingEvaluationsCount = 0,
  monthlyStatsList = [],
  availableMonths = [],
  isPreschool = false
}: TeacherObservationReportTabProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<"ALL" | "MAM_NON" | "K12" | "GVNN_ESL">("ALL");
  const [expandedMonthKey, setExpandedMonthKey] = useState<string | null>(null);
  const [drillDownCategory, setDrillDownCategory] = useState<"ALL" | "K12" | "MAM_NON" | "GVNN_ESL" | "TAUGHT">("ALL");
  const [monthlyViewMode, setMonthlyViewMode] = useState<"BOTH" | "CHART" | "TABLE">("BOTH");

  // Chronological monthly chart data (oldest -> newest from left to right)
  const monthlyChartData = useMemo(() => {
    return [...(monthlyStatsList || [])]
      .sort((a, b) => (a.year - b.year) || (a.month - b.month))
      .map((st) => {
        const parsedScore = st.avgScore ? Number(st.avgScore) : null;
        return {
          monthKey: st.monthKey,
          shortLabel: `T${st.month}/${String(st.year).slice(-2)}`,
          monthStr: st.monthStr,
          taughtCount: st.taughtCount || 0,
          observedCount: st.observedCount || 0,
          pendingCount: st.pendingObservedCount || 0,
          targetObserved: st.targetObserved || 1,
          avgScore: parsedScore !== null && !Number.isNaN(parsedScore) ? parsedScore : null,
          k12Taught: st.k12Taught || 0,
          mamNonTaught: st.mamNonTaught || 0,
          eslTaught: st.eslTaught || 0,
          k12Observed: st.k12Observed || 0,
          mamNonObserved: st.mamNonObserved || 0,
          eslObserved: st.eslObserved || 0
        };
      });
  }, [monthlyStatsList]);

  const monthlyChartSummary = useMemo(() => {
    const totalMonths = monthlyChartData.length;
    const metMonths = monthlyChartData.filter((m) => m.observedCount >= m.targetObserved && m.pendingCount === 0).length;
    const totalTaught = monthlyChartData.reduce((s, m) => s + m.taughtCount, 0);
    const totalObserved = monthlyChartData.reduce((s, m) => s + m.observedCount, 0);
    const totalPending = monthlyChartData.reduce((s, m) => s + m.pendingCount, 0);
    const scoredMonths = monthlyChartData.filter((m) => m.avgScore !== null);
    const bestMonth = scoredMonths.reduce<typeof monthlyChartData[number] | null>(
      (best, cur) => (!best || (cur.avgScore ?? 0) > (best.avgScore ?? 0) ? cur : best),
      null
    );
    const hasPending = totalPending > 0;
    const commonTarget = monthlyChartData[0]?.targetObserved || 1;
    return { totalMonths, metMonths, totalTaught, totalObserved, totalPending, bestMonth, hasPending, commonTarget };
  }, [monthlyChartData]);

  // Filter slots based on selected month & category
  const filteredTaughtSlots = useMemo(() => {
    return myTaughtSlots.filter(slot => {
      if (selectedMonth !== "all") {
        if (!slot.date) return false;
        const d = new Date(slot.date);
        if (isNaN(d.getTime())) return false;
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        if (`${y}-${m}` !== selectedMonth) return false;
      }
      if (selectedCategory !== "ALL") {
        const cat = getSlotCategoryInfo(slot);
        if (cat.key !== selectedCategory) return false;
      }
      return true;
    });
  }, [myTaughtSlots, selectedMonth, selectedCategory]);

  const filteredObservedSlots = useMemo(() => {
    return myObservedSlots.filter(slot => {
      if (selectedMonth !== "all") {
        if (!slot.date) return false;
        const d = new Date(slot.date);
        if (isNaN(d.getTime())) return false;
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        if (`${y}-${m}` !== selectedMonth) return false;
      }
      if (selectedCategory !== "ALL") {
        const cat = getSlotCategoryInfo(slot);
        if (cat.key !== selectedCategory) return false;
      }
      return true;
    });
  }, [myObservedSlots, selectedMonth, selectedCategory]);

  // Breakdown statistics across categories
  const categoryBreakdown = useMemo(() => {
    const res = {
      mamNonTaught: 0,
      mamNonObserved: 0,
      k12Taught: 0,
      k12Observed: 0,
      eslTaught: 0,
      eslObserved: 0,
      cthsTaught: 0,
      cthsObserved: 0,
      surpriseTaught: 0,
      surpriseObserved: 0,
      planTaught: 0,
      planObserved: 0
    };

    myTaughtSlots.forEach(slot => {
      const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
      const hasEval = (slot.registrations || []).some((r: any) => r.isApproved && r.evaluation && r.evaluation.reEvaluationStatus !== "DRAFT");
      if (!hasEval) return;
      const weight = slot.isDoublePeriod ? 2 : 1;
      const cat = getSlotCategoryInfo(slot);
      if (cat.key === "CTHS_WORK") res.cthsTaught += weight;
      else if (cat.key === "MAM_NON") res.mamNonTaught += weight;
      else if (cat.key === "GVNN_ESL") res.eslTaught += weight;
      else res.k12Taught += weight;

      if (isSurprise) res.surpriseTaught += weight;
      else res.planTaught += weight;
    });

    myObservedSlots.forEach(slot => {
      const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
      const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
      if (!myReg || !myReg.isApproved || !myReg.evaluation || myReg.evaluation.reEvaluationStatus === "DRAFT") return;
      const weight = slot.isDoublePeriod ? 2 : 1;
      const cat = getSlotCategoryInfo(slot);
      if (cat.key === "CTHS_WORK") res.cthsObserved += weight;
      else if (cat.key === "MAM_NON") res.mamNonObserved += weight;
      else if (cat.key === "GVNN_ESL") res.eslObserved += weight;
      else res.k12Observed += weight;

      if (isSurprise) res.surpriseObserved += weight;
      else res.planObserved += weight;
    });

    return res;
  }, [myTaughtSlots, myObservedSlots, currentTeacher?.id]);

  const taughtProgress = taughtTarget > 0 ? Math.min(100, Math.round((myTaughtCount / taughtTarget) * 100)) : 0;
  const obsProgress = obsTarget > 0 ? Math.min(100, Math.round((myObservedCount / obsTarget) * 100)) : 0;

  const numAvgScore = avgScore ? Number(avgScore) : null;
  const maxScore = isPreschool ? 10 : 20;

  const scoreRating = numAvgScore
    ? numAvgScore >= (isPreschool ? 9 : 17)
      ? "Xuất sắc"
      : numAvgScore >= (isPreschool ? 8 : 14)
      ? "Tốt"
      : numAvgScore >= (isPreschool ? 7 : 10)
      ? "Đạt"
      : "Chưa đạt"
    : "Chưa có";

  // Handle Export Excel
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Tổng quan
    const overviewData = [
      ["BÁO CÁO THỐNG KÊ DỰ GIỜ & TIẾT DẠY CỦA GIÁO VIÊN"],
      [`Họ và tên: ${currentTeacher?.teacherName || ""}`, `Mã GV: ${currentTeacher?.teacherCode || ""}`],
      [`Tổ chuyên môn: ${currentTeacher?.departmentRel?.name || ""}`, `Năm học: ${academicYearName || ""}`],
      [],
      ["CHỈ TIÊU & TIẾN ĐỘ THỰC HIỆN"],
      ["Hạng mục", "Thực tế đạt", "Chỉ tiêu giao", "Tỷ lệ hoàn thành", "Mầm non", "Phổ thông K-12", "GVNN (ESL)", "Kế hoạch", "Đột xuất"],
      [
        "Tiết trực tiếp giảng dạy",
        myTaughtCount,
        taughtTarget,
        `${taughtProgress}%`,
        categoryBreakdown.mamNonTaught,
        categoryBreakdown.k12Taught,
        categoryBreakdown.eslTaught,
        categoryBreakdown.planTaught,
        categoryBreakdown.surpriseTaught
      ],
      [
        "Tiết tham gia dự giờ",
        myObservedCount,
        obsTarget,
        `${obsProgress}%`,
        categoryBreakdown.mamNonObserved,
        categoryBreakdown.k12Observed,
        categoryBreakdown.eslObserved,
        categoryBreakdown.planObserved,
        categoryBreakdown.surpriseObserved
      ],
      [],
      ["ĐÁNH GIÁ CHẤT LƯỢNG"],
      ["Điểm trung bình nhận được", numAvgScore !== null ? `${numAvgScore.toFixed(2)}/${maxScore}đ` : "Chưa có"],
      ["Xếp loại chất lượng tiết dạy", scoreRating],
      ["Số phiếu nhận xét nhận được", totalReceivedEvalCount],
      ["Số phiếu dự giờ chưa nộp", myPendingEvaluationsCount]
    ];
    const wsOverview = XLSX.utils.aoa_to_sheet(overviewData);
    XLSX.utils.book_append_sheet(wb, wsOverview, "Tổng quan");

    // Sheet 2: Tổng hợp theo tháng (gộp 3 danh mục)
    const monthlyHeaders = [
      "STT",
      "Tháng",
      "Tổng tiết dạy",
      "Dạy K-12",
      "Dạy Mầm non",
      "Dạy GVNN (ESL)",
      "Tổng tiết dự (Đã nộp)",
      "Dự K-12",
      "Dự Mầm non",
      "Dự GVNN (ESL)",
      "Chỉ tiêu dự tháng",
      "Tỷ lệ hoàn thành",
      "Phiếu nợ chưa nộp",
      "Điểm TB dạy",
      "Đánh giá tháng"
    ];
    const monthlyDataRows = (monthlyStatsList || []).map((st, idx) => {
      const target = st.targetObserved || 1;
      const pct = Math.round((st.observedCount / target) * 100);
      const evalStatus = st.pendingObservedCount > 0
        ? `Nợ ${st.pendingObservedCount} phiếu`
        : st.observedCount >= target * 1.5
        ? "Vượt chỉ tiêu"
        : st.observedCount >= target
        ? "Đạt chỉ tiêu"
        : (st.taughtCount > 0 || st.observedCount > 0 ? "Chưa đạt chỉ tiêu" : "Chưa có tiết");

      return [
        idx + 1,
        st.monthStr,
        st.taughtCount,
        st.k12Taught || 0,
        st.mamNonTaught || 0,
        st.eslTaught || 0,
        st.observedCount,
        st.k12Observed || 0,
        st.mamNonObserved || 0,
        st.eslObserved || 0,
        target,
        `${pct}%`,
        st.pendingObservedCount || 0,
        st.avgScore ? `${st.avgScore}đ` : "-",
        evalStatus
      ];
    });
    const wsMonthly = XLSX.utils.aoa_to_sheet([
      ["BẢNG TỔNG HỢP THEO DÕI KẾT QUẢ DỰ GIỜ & TIẾT DẠY THEO TỪNG THÁNG"],
      [`Giáo viên: ${currentTeacher?.teacherName || ""} (${currentTeacher?.teacherCode || ""})`, `Năm học: ${academicYearName || ""}`],
      [],
      monthlyHeaders,
      ...monthlyDataRows
    ]);
    XLSX.utils.book_append_sheet(wb, wsMonthly, "Tổng hợp theo tháng");

    // Sheet 2: Chi tiết tiết dạy
    const taughtRows = filteredTaughtSlots.map((slot, idx) => {
      const cat = getSlotCategoryInfo(slot);
      const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
      const evals = (slot.registrations || []).filter((r: any) => r.evaluation).map((r: any) => r.evaluation);
      const avg = evals.length > 0 ? (evals.reduce((a: number, b: any) => a + (b.totalScore || 0), 0) / evals.length).toFixed(2) : "-";

      return {
        STT: idx + 1,
        "Ngày dạy": slot.date ? new Date(slot.date).toLocaleDateString("vi-VN") : "",
        "Tiết": slot.startTime || "",
        "Lớp": slot.className || "",
        "Cơ sở": slot.campusName || slot.campusId || "",
        "Môn học": slot.subjectName || "",
        "Tên bài dạy / Chủ đề": slot.topic || "",
        "Danh mục": cat.label,
        "Hình thức": isSurprise ? "Đột xuất" : "Kế hoạch",
        "Tiết đôi": slot.isDoublePeriod ? "Có (x2)" : "Không",
        "Số người dự": (slot.registrations || []).length,
        "Điểm TB": avg,
        "Trạng thái": evals.length > 0 ? "Đã có đánh giá" : "Chưa có đánh giá"
      };
    });
    const wsTaught = XLSX.utils.json_to_sheet(taughtRows);
    XLSX.utils.book_append_sheet(wb, wsTaught, "Tiết dạy của tôi");

    // Sheet 3: Chi tiết tiết đi dự
    const observedRows = filteredObservedSlots.map((slot, idx) => {
      const cat = getSlotCategoryInfo(slot);
      const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
      const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
      const score = myReg?.evaluation?.totalScore !== null && myReg?.evaluation?.totalScore !== undefined ? myReg.evaluation.totalScore : "-";

      return {
        STT: idx + 1,
        "Ngày dự": slot.date ? new Date(slot.date).toLocaleDateString("vi-VN") : "",
        "Tiết": slot.startTime || "",
        "Lớp": slot.className || "",
        "Cơ sở": slot.campusName || slot.campusId || "",
        "Giáo viên dạy": slot.teacher?.teacherName || "",
        "Môn học": slot.subjectName || "",
        "Tên bài dạy / Chủ đề": slot.topic || "",
        "Danh mục": cat.label,
        "Hình thức": isSurprise ? "Đột xuất" : "Kế hoạch",
        "Điểm đã chấm": score,
        "Xếp loại": myReg?.evaluation?.overallRating || "-",
        "Nhận xét chung": myReg?.evaluation?.generalComment || myReg?.evaluation?.strengths || "-",
        "Trạng thái phiếu": myReg?.evaluation ? "Đã nộp phiếu" : "Chưa nộp phiếu"
      };
    });
    const wsObserved = XLSX.utils.json_to_sheet(observedRows);
    XLSX.utils.book_append_sheet(wb, wsObserved, "Tiết tôi đi dự");

    const teacherCode = currentTeacher?.teacherCode || "GV";
    XLSX.writeFile(wb, `BaoCao_DuGio_${teacherCode}_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Printable Report Header (visible on print or screen) */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-teal-500/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="space-y-3 relative z-10">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-[#003B3A] text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Báo cáo dự giờ & tiết dạy</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-900 border border-teal-300 text-xs font-bold">
              {academicYearName || "Năm học 2026-2027"}
            </span>
          </div>

          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#003B3A] tracking-tight">
              Báo Cáo Thống Kê Hoạt Động Chuyên Môn Giáo Viên
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
              Thống kê đầy đủ tiết trực tiếp giảng dạy và tiết tham gia dự giờ xuyên suốt 3 danh mục: Mầm non, Khối Phổ thông, và GVNN (ESL).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-semibold text-slate-600 border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-teal-600" />
              <span>Giáo viên: <strong className="text-slate-900">{currentTeacher?.teacherName}</strong> ({currentTeacher?.teacherCode})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <School className="w-3.5 h-3.5 text-teal-600" />
              <span>Tổ CM: <strong className="text-slate-900">{currentTeacher?.departmentRel?.name || "Tổ chuyên môn"}</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-600" />
              <span>Cơ sở: <strong className="text-slate-900">{currentTeacher?.campus?.campusName || "Sky-Line"}</strong></span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 shrink-0 self-start md:self-center print:hidden">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-md shadow-emerald-700/20 transition-all cursor-pointer active:scale-95"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#002d2c] text-white font-black text-xs flex items-center gap-2 shadow-md shadow-teal-900/20 transition-all cursor-pointer active:scale-95"
          >
            <Printer className="w-4 h-4 text-cyan-300" />
            <span>In Báo Cáo</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Tiết Giảng Dạy */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-3 border-t-4 border-t-amber-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-amber-600" />
              Tiết Giảng Dạy
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${taughtProgress >= 100 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
              {taughtProgress}% chỉ tiêu
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{myTaughtCount}</span>
            <span className="text-sm font-bold text-slate-400">/ {taughtTarget} tiết</span>
            {myTaughtCount >= taughtTarget && (
              <span className="ml-auto text-emerald-600 text-xs font-black flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Đạt
              </span>
            )}
          </div>

          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div className="bg-amber-500 h-full rounded-full transition-all duration-500" style={{ width: `${taughtProgress}%` }} />
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 font-bold border border-amber-200">
              🍼 MN: {categoryBreakdown.mamNonTaught}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 font-bold border border-emerald-200">
              🏫 K12: {categoryBreakdown.k12Taught}
            </span>
            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 font-bold border border-sky-200">
              🌐 ESL: {categoryBreakdown.eslTaught}
            </span>
            <span className="text-slate-400 font-bold">•</span>
            <span className="text-slate-500 font-semibold">{categoryBreakdown.surpriseTaught} ĐX</span>
          </div>
        </div>

        {/* Card 2: Tiết Đi Dự Giờ */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-3 border-t-4 border-t-teal-600">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-teal-600" />
              Tiết Đi Dự Giờ
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${obsProgress >= 100 ? "bg-emerald-100 text-emerald-800" : "bg-teal-100 text-teal-800"}`}>
              {obsProgress}% chỉ tiêu
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{myObservedCount}</span>
            <span className="text-sm font-bold text-slate-400">/ {obsTarget} tiết</span>
            {myObservedCount >= obsTarget && (
              <span className="ml-auto text-emerald-600 text-xs font-black flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Đạt
              </span>
            )}
          </div>

          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div className="bg-teal-600 h-full rounded-full transition-all duration-500" style={{ width: `${obsProgress}%` }} />
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 font-bold border border-amber-200">
              🍼 MN: {categoryBreakdown.mamNonObserved}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 font-bold border border-emerald-200">
              🏫 K12: {categoryBreakdown.k12Observed}
            </span>
            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 font-bold border border-sky-200">
              🌐 ESL: {categoryBreakdown.eslObserved}
            </span>
            <span className="text-slate-400 font-bold">•</span>
            <span className="text-slate-500 font-semibold">{categoryBreakdown.surpriseObserved} ĐX</span>
          </div>
        </div>

        {/* Card 3: Điểm TB Nhận Được */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-3 border-t-4 border-t-violet-600">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-4 h-4 text-teal-800" />
              Điểm TB Nhận Được
            </span>
            <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-black">
              {scoreRating}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">
              {numAvgScore !== null ? numAvgScore.toFixed(2) : "---"}
            </span>
            <span className="text-sm font-bold text-slate-400">/ {maxScore}.00đ</span>
          </div>

          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-teal-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${numAvgScore ? Math.min(100, Math.round((numAvgScore / maxScore) * 100)) : 0}%` }}
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>Tổng cộng: <strong>{totalReceivedEvalCount}</strong> phiếu nhận</span>
            <span>Thang: {maxScore}.0đ</span>
          </div>
        </div>

        {/* Card 4: Trách Nhiệm Đánh Giá (Phiếu Dự Giờ) */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-3 border-t-4 border-t-rose-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-rose-600" />
              Trách Nhiệm Nộp Phiếu
            </span>
            {myPendingEvaluationsCount === 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">
                Hoàn tất
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-black animate-pulse">
                Thiếu {myPendingEvaluationsCount}
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">
              {myObservedSlots.filter(s => {
                const reg = (s.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
                return reg && reg.evaluation;
              }).length}
            </span>
            <span className="text-sm font-bold text-slate-400">/ {myObservedSlots.length} phiếu đã dự</span>
          </div>

          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-rose-500 h-full rounded-full transition-all duration-500"
              style={{
                width: `${myObservedSlots.length > 0 ? Math.round(((myObservedSlots.length - myPendingEvaluationsCount) / myObservedSlots.length) * 100) : 100}%`
              }}
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
            {myPendingEvaluationsCount > 0 ? (
              <span className="text-rose-600 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Có {myPendingEvaluationsCount} tiết chưa nộp phiếu!
              </span>
            ) : (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Đã nộp 100% phiếu dự giờ
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar for Details */}
      <div className="bg-slate-100/80 p-3 rounded-2xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter */}
          <div className="flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
            <Filter className="w-3.5 h-3.5 text-teal-600" />
            <span className="text-xs font-bold text-slate-500">Danh mục:</span>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value as any)}
              className="bg-transparent text-xs font-black text-slate-800 outline-none cursor-pointer pr-1"
            >
              <option value="ALL">🌟 Tất cả danh mục</option>
              <option value="K12">🏫 Khối Phổ thông</option>
              <option value="MAM_NON">🍼 Khối Mầm non</option>
              <option value="GVNN_ESL">🌐 Giáo viên nước ngoài</option>
              <option value="CTHS_WORK">🏢 Tổ Công tác Học sinh (CTHS)</option>
            </select>
          </div>

          {/* Month Filter */}
          <div className="flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <span className="text-xs font-bold text-slate-500">Xem tháng:</span>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs font-black text-slate-800 outline-none cursor-pointer pr-1"
            >
              <option value="all">🌟 Cả năm học ({academicYearName || currentSchoolYearLabel()})</option>
              {availableMonths.map(m => {
                if (!m || typeof m !== "string" || !m.includes("-")) return null;
                const [y, mon] = m.split("-");
                return (
                  <option key={m} value={m}>
                    📅 Tháng {mon}/{y}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="text-xs font-bold text-slate-500">
          Hiển thị: <strong className="text-slate-800">{filteredTaughtSlots.length}</strong> tiết dạy • <strong className="text-slate-800">{filteredObservedSlots.length}</strong> tiết dự
        </div>
      </div>

      {/* Monthly Breakdown Table - Unified 3 Categories */}
      {monthlyStatsList.length > 0 && selectedMonth === "all" && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00A19A] to-[#003B3A] text-white flex items-center justify-center font-black shadow-sm">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-slate-900 text-base uppercase tracking-tight">
                    Bảng Tổng Hợp Theo Dõi Kết Quả Dự Giờ & Tiết Dạy Theo Từng Tháng
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[11px] font-bold">
                    Hợp nhất 3 danh mục
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Theo dõi kết quả xuyên suốt giữa <strong>Khối Phổ thông</strong>, <strong>Mầm non</strong> và <strong>GVNN (ESL)</strong> theo tiến độ từng tháng.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-center shrink-0">
              <div className="inline-flex items-center bg-[#F8FAFC] p-1 rounded-xl border border-[#E2E8F0] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMonthlyViewMode("BOTH")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    monthlyViewMode === "BOTH"
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-600 hover:text-[#003B3A]"
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Biểu đồ & Bảng</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyViewMode("CHART")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    monthlyViewMode === "CHART"
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-600 hover:text-[#003B3A]"
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Biểu đồ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyViewMode("TABLE")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    monthlyViewMode === "TABLE"
                      ? "bg-[#003B3A] text-white shadow-2xs"
                      : "text-slate-600 hover:text-[#003B3A]"
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Bảng</span>
                </button>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-[#F8FAFC] px-3 py-1.5 rounded-xl border border-[#E2E8F0] tabular-nums">
                {monthlyStatsList.length} tháng trong năm
              </span>
            </div>
          </div>

          {/* Interactive Monthly Observation & Teaching Chart (Sky-Line Academic Ledger) */}
          {monthlyViewMode !== "TABLE" && monthlyChartData.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch print:hidden">
              {/* Left (8 cols): Composed Bar + Line Chart */}
              <div className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-xs font-bold text-[#003B3A]">
                      Biểu đồ tiến độ tiết dạy, dự giờ & điểm trung bình theo tháng
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Nhấn vào cột tháng để mở nhanh chi tiết các tiết học trong bảng bên dưới
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-[11px] font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" />
                      <span>Tiết dạy</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#00A19A]" />
                      <span>Tiết dự (đã nộp)</span>
                    </span>
                    {monthlyChartSummary.hasPending && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#E11D48]" />
                        <span>Nợ phiếu</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 bg-[#003B3A] rounded-full" />
                      <span>Điểm TB ({maxScore}đ)</span>
                    </span>
                  </div>
                </div>

                <div className="w-full h-[270px] tabular-nums">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={monthlyChartData}
                      margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                      onClick={(state: any) => {
                        const clickedKey = state?.activePayload?.[0]?.payload?.monthKey;
                        if (clickedKey) {
                          setExpandedMonthKey((prev) => (prev === clickedKey ? null : clickedKey));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="shortLabel"
                        tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                        axisLine={{ stroke: "#CBD5E1" }}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                        label={{
                          value: "Số tiết",
                          angle: -90,
                          position: "insideLeft",
                          offset: 20,
                          style: { fontSize: 10, fill: "#64748B", fontWeight: 600 }
                        }}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        domain={[0, maxScore]}
                        tick={{ fontSize: 11, fill: "#003B3A", fontWeight: 700 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `${v}đ`}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(0, 161, 154, 0.08)" }}
                        content={({ active, payload }: any) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const d = payload[0]?.payload;
                          if (!d) return null;
                          const pct = d.targetObserved > 0 ? Math.round((d.observedCount / d.targetObserved) * 100) : 0;
                          return (
                            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-lg overflow-hidden min-w-[215px] text-xs tabular-nums">
                              <div className="px-3 py-2 bg-[#003B3A] text-white font-bold flex items-center justify-between gap-2">
                                <span>{d.monthStr}</span>
                                <span className="text-[10px] font-semibold text-[#5EEAD4]">
                                  {pct}% chỉ tiêu
                                </span>
                              </div>
                              <div className="p-3 space-y-1.5">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-slate-600 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-xs bg-[#D97706]" />
                                    Tiết trực tiếp dạy
                                  </span>
                                  <strong className="text-slate-900">{d.taughtCount} tiết</strong>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-slate-600 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-xs bg-[#00A19A]" />
                                    Tiết đi dự (đã nộp)
                                  </span>
                                  <strong className="text-[#00736E]">
                                    {d.observedCount} / {d.targetObserved} tiết
                                  </strong>
                                </div>
                                {d.pendingCount > 0 && (
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-rose-700 flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-xs bg-[#E11D48]" />
                                      Nợ phiếu đánh giá
                                    </span>
                                    <strong className="text-[#E11D48]">{d.pendingCount} phiếu</strong>
                                  </div>
                                )}
                                <div className="pt-1.5 mt-1.5 border-t border-slate-100 flex items-center justify-between gap-3">
                                  <span className="text-slate-600">Điểm TB tiết dạy</span>
                                  <strong className="text-[#003B3A]">
                                    {d.avgScore !== null ? `${d.avgScore.toFixed(2)} / ${maxScore}đ` : "Chưa có"}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <ReferenceLine
                        yAxisId="left"
                        y={monthlyChartSummary.commonTarget}
                        stroke="#059669"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                        label={{
                          value: `Chỉ tiêu (${monthlyChartSummary.commonTarget} tiết)`,
                          position: "insideTopRight",
                          fill: "#059669",
                          fontSize: 10,
                          fontWeight: 700
                        }}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="taughtCount"
                        name="Tiết dạy"
                        fill="#D97706"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="observedCount"
                        name="Tiết dự (đã nộp)"
                        fill="#00A19A"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                      {monthlyChartSummary.hasPending && (
                        <Bar
                          yAxisId="left"
                          dataKey="pendingCount"
                          name="Nợ phiếu"
                          fill="#E11D48"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={22}
                        />
                      )}
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="avgScore"
                        name="Điểm TB dạy"
                        stroke="#003B3A"
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4.5, fill: "#FFFFFF", stroke: "#003B3A", strokeWidth: 2.5 }}
                        activeDot={{ r: 6, fill: "#00A19A", stroke: "#003B3A", strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Right (4 cols): Monthly Insight Summary Cards */}
              <div className="lg:col-span-4 flex flex-col justify-between gap-3 tabular-nums">
                {/* 1. Tỷ lệ tháng đạt chỉ tiêu */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-gradient-to-br from-[#003B3A] to-[#005854] p-4 text-white shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#CCFBF1]">Số tháng đạt chỉ tiêu</span>
                    <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold">{monthlyChartSummary.metMonths}</span>
                    <span className="text-xs text-teal-100/80">/ {monthlyChartSummary.totalMonths} tháng</span>
                  </div>
                  <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden mt-2.5">
                    <div
                      className="h-full bg-[#5EEAD4] rounded-full transition-all"
                      style={{
                        width: `${
                          monthlyChartSummary.totalMonths > 0
                            ? Math.round((monthlyChartSummary.metMonths / monthlyChartSummary.totalMonths) * 100)
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>

                {/* 2. Cơ cấu tiết dạy & tiết dự */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>Cơ cấu Dạy / Dự giờ năm học</span>
                    <span className="text-[#003B3A] font-bold">
                      {monthlyChartSummary.totalTaught + monthlyChartSummary.totalObserved} tiết
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                    {monthlyChartSummary.totalTaught + monthlyChartSummary.totalObserved > 0 && (
                      <>
                        <div
                          className="h-full bg-[#D97706]"
                          style={{
                            width: `${Math.round(
                              (monthlyChartSummary.totalTaught /
                                (monthlyChartSummary.totalTaught + monthlyChartSummary.totalObserved)) *
                                100
                            )}%`
                          }}
                        />
                        <div
                          className="h-full bg-[#00A19A]"
                          style={{
                            width: `${Math.round(
                              (monthlyChartSummary.totalObserved /
                                (monthlyChartSummary.totalTaught + monthlyChartSummary.totalObserved)) *
                                100
                            )}%`
                          }}
                        />
                      </>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-amber-800 font-semibold">
                      Dạy: {monthlyChartSummary.totalTaught} tiết
                    </span>
                    <span className="text-[#00736E] font-semibold">
                      Dự: {monthlyChartSummary.totalObserved} tiết
                    </span>
                  </div>
                </div>

                {/* 3. Điểm TB đỉnh & Nợ phiếu */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="text-[11px] font-semibold text-slate-500">Điểm TB cao nhất</div>
                    <div className="text-lg font-extrabold text-[#003B3A] mt-0.5">
                      {monthlyChartSummary.bestMonth?.avgScore != null
                        ? `${monthlyChartSummary.bestMonth.avgScore.toFixed(2)}đ`
                        : "—"}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {monthlyChartSummary.bestMonth?.monthStr || "Chưa có đánh giá"}
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl border p-3 ${
                      monthlyChartSummary.totalPending > 0
                        ? "border-rose-200 bg-rose-50/70"
                        : "border-emerald-200 bg-emerald-50/60"
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold ${
                        monthlyChartSummary.totalPending > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      Tình trạng phiếu
                    </div>
                    <div
                      className={`text-lg font-extrabold mt-0.5 ${
                        monthlyChartSummary.totalPending > 0 ? "text-[#E11D48]" : "text-[#059669]"
                      }`}
                    >
                      {monthlyChartSummary.totalPending > 0
                        ? `${monthlyChartSummary.totalPending} nợ`
                        : "Đủ 100%"}
                    </div>
                    <div className="text-[10px] text-slate-600 truncate mt-0.5">
                      {monthlyChartSummary.totalPending > 0 ? "Cần nộp bổ sung" : "Không có phiếu nợ"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {monthlyViewMode !== "CHART" && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/90 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="bg-[#003B3A] text-white text-[10.5px] text-[11px] font-semibold">
                  <th className="p-3 text-center w-12 border-r border-teal-900/40 font-semibold">TT</th>
                  <th className="p-3 border-r border-teal-900/40 font-semibold">Tháng</th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[200px] font-semibold">
                    <div className="flex items-center justify-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
                      <span>Tiết Trực Tiếp Dạy</span>
                    </div>
                    <div className="text-[9.5px] font-semibold text-teal-200/80 normal-case mt-0.5">
                      Tổng • K12 • MN • GVNN
                    </div>
                  </th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[220px] font-semibold">
                    <div className="flex items-center justify-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Tiết Đi Dự Giờ (Đã Nộp)</span>
                    </div>
                    <div className="text-[9.5px] font-semibold text-teal-200/80 normal-case mt-0.5">
                      Tổng • K12 • MN • GVNN
                    </div>
                  </th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[120px] font-semibold">
                    <span>Chỉ Tiêu Tháng</span>
                  </th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[90px] font-semibold">
                    <span>Nợ Phiếu</span>
                  </th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[100px] font-semibold">
                    <span>Điểm TB Dạy</span>
                  </th>
                  <th className="p-3 text-center border-r border-teal-900/40 min-w-[130px] font-semibold">
                    <span>Đánh Giá Tháng</span>
                  </th>
                  <th className="p-3 text-center w-24 font-semibold">
                    <span>Chi Tiết</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] font-semibold text-slate-700">
                {monthlyStatsList.map((st, idx) => {
                  const isExpanded = expandedMonthKey === st.monthKey;
                  const targetObs = st.targetObserved || 1;
                  const obsProgressPct = Math.round((st.observedCount / targetObs) * 100);
                  const hasActivity = st.taughtCount > 0 || st.observedCount > 0 || st.pendingObservedCount > 0;
                  
                  // Filter slots inside expanded row
                  const monthSlots = (st.slotsInMonth || []).filter((item: any) => {
                    if (drillDownCategory === "ALL") return true;
                    if (drillDownCategory === "TAUGHT") return item.role === "HOST";
                    if (drillDownCategory === "K12") return item.category?.key === "K12";
                    if (drillDownCategory === "MAM_NON") return item.category?.key === "MAM_NON";
                    if (drillDownCategory === "GVNN_ESL") return item.category?.key === "GVNN_ESL";
                    return true;
                  });

                  return (
                    <React.Fragment key={st.monthKey}>
                      <tr
                        onClick={() => {
                          setExpandedMonthKey(isExpanded ? null : st.monthKey);
                          setDrillDownCategory("ALL");
                        }}
                        className={`hover:bg-teal-50/40 transition cursor-pointer ${isExpanded ? "bg-teal-50/60 font-bold border-l-4 border-l-[#00A19A]" : ""}`}
                      >
                        <td className="p-3 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-3">
                          <span className="font-extrabold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <span>{st.monthStr}</span>
                          </span>
                        </td>

                        {/* Tiết dạy & breakdown 3 danh mục */}
                        <td className="p-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className={`px-2.5 py-0.5 rounded-full font-black text-xs ${st.taughtCount > 0 ? "bg-amber-100 text-amber-900 border border-amber-300" : "text-slate-400 bg-slate-50"}`}>
                              {st.taughtCount > 0 ? `${st.taughtCount} tiết` : "0 tiết"}
                              {st.surpriseTaughtCount ? ` (${st.surpriseTaughtCount} ĐX)` : ""}
                            </span>
                            {st.taughtCount > 0 && (
                              <div className="flex items-center gap-1 text-[10px] font-bold">
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200" title="Phổ thông K-12">
                                  🏫 {st.k12Taught || 0}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200" title="Mầm non">
                                  🍼 {st.mamNonTaught || 0}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-800 border border-sky-200" title="GVNN (ESL)">
                                  🌐 {st.eslTaught || 0}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Tiết dự & breakdown 3 danh mục */}
                        <td className="p-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className={`px-2.5 py-0.5 rounded-full font-black text-xs ${st.observedCount > 0 ? "bg-teal-100 text-teal-900 border border-teal-300" : "text-slate-400 bg-slate-50"}`}>
                              {st.observedCount > 0 ? `${st.observedCount} tiết` : "0 tiết"}
                              {st.surpriseObservedCount ? ` (${st.surpriseObservedCount} ĐX)` : ""}
                            </span>
                            {st.observedCount > 0 && (
                              <div className="flex items-center gap-1 text-[10px] font-bold">
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200" title="Dự Phổ thông K-12">
                                  🏫 {st.k12Observed || 0}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200" title="Dự Mầm non">
                                  🍼 {st.mamNonObserved || 0}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-800 border border-sky-200" title="Dự GVNN (ESL)">
                                  🌐 {st.eslObserved || 0}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Chỉ tiêu tháng */}
                        <td className="p-3 text-center">
                          <div className="flex flex-col items-center">
                            <span className="font-bold text-slate-800 text-xs">
                              {st.observedCount} / {targetObs} tiết
                            </span>
                            <div className="w-16 bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1">
                              <div
                                className={`h-full rounded-full ${obsProgressPct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`}
                                style={{ width: `${Math.min(100, obsProgressPct)}%` }}
                              />
                            </div>
                            <span className={`text-[10px] font-extrabold mt-0.5 ${obsProgressPct >= 100 ? "text-emerald-700" : "text-amber-700"}`}>
                              {obsProgressPct}%
                            </span>
                          </div>
                        </td>

                        {/* Nợ phiếu */}
                        <td className="p-3 text-center">
                          {st.pendingObservedCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-black text-[10.5px] animate-pulse border border-rose-300 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              <span>{st.pendingObservedCount} nợ</span>
                            </span>
                          ) : (
                            <span className="text-slate-300 font-bold">-</span>
                          )}
                        </td>

                        {/* Điểm TB dạy */}
                        <td className="p-3 text-center font-extrabold">
                          {st.avgScore ? (
                            <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                              ⭐ {st.avgScore}đ
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">-</span>
                          )}
                        </td>

                        {/* Đánh giá tháng */}
                        <td className="p-3 text-center">
                          {st.pendingObservedCount > 0 ? (
                            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-black inline-flex items-center gap-1">
                              🚨 Nợ {st.pendingObservedCount} phiếu
                            </span>
                          ) : st.observedCount >= targetObs * 1.5 ? (
                            <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 text-teal-800 border border-teal-200 text-[10.5px] font-black inline-flex items-center gap-1">
                              🌟 Vượt chỉ tiêu
                            </span>
                          ) : st.observedCount >= targetObs ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-black inline-flex items-center gap-1">
                              ✅ Đạt chỉ tiêu
                            </span>
                          ) : hasActivity ? (
                            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-black inline-flex items-center gap-1">
                              ⚠️ Chưa đạt
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">Chưa có tiết</span>
                          )}
                        </td>

                        {/* Nút Chi tiết */}
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedMonthKey(isExpanded ? null : st.monthKey);
                              setDrillDownCategory("ALL");
                            }}
                            className={`px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1 transition-all cursor-pointer ${
                              isExpanded
                                ? "bg-[#003B3A] text-white shadow-xs"
                                : "bg-slate-100 hover:bg-teal-100 text-slate-700 hover:text-teal-900"
                            }`}
                          >
                            <span>{(st.slotsInMonth || []).length}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Drill-down Accordion */}
                      {isExpanded && (
                        <tr className="bg-slate-50/95 border-b-2 border-teal-500/30">
                          <td colSpan={9} className="p-4 sm:p-5">
                            <div className="space-y-3 bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm animate-in fade-in duration-200">
                              {/* Sub-header inside accordion */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-1 rounded-lg bg-teal-800 text-white font-black text-xs">
                                    Chi tiết các tiết trong {st.monthStr}
                                  </span>
                                  <span className="text-xs text-slate-500 font-bold">
                                    (Tổng cộng: {(st.slotsInMonth || []).length} tiết)
                                  </span>
                                </div>

                                {/* Category filter pills inside accordion */}
                                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                                  <button
                                    type="button"
                                    onClick={() => setDrillDownCategory("ALL")}
                                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${drillDownCategory === "ALL" ? "bg-teal-700 text-white font-black shadow-2xs" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                                  >
                                    Tất cả ({(st.slotsInMonth || []).length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDrillDownCategory("K12")}
                                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${drillDownCategory === "K12" ? "bg-emerald-700 text-white font-black shadow-2xs" : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"}`}
                                  >
                                    🏫 Phổ thông ({(st.slotsInMonth || []).filter((x: any) => x.category?.key === "K12").length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDrillDownCategory("MAM_NON")}
                                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${drillDownCategory === "MAM_NON" ? "bg-amber-700 text-white font-black shadow-2xs" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}
                                  >
                                    🍼 Mầm non ({(st.slotsInMonth || []).filter((x: any) => x.category?.key === "MAM_NON").length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDrillDownCategory("GVNN_ESL")}
                                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${drillDownCategory === "GVNN_ESL" ? "bg-sky-700 text-white font-black shadow-2xs" : "bg-sky-50 text-sky-800 hover:bg-sky-100"}`}
                                  >
                                    🌐 GVNN ESL ({(st.slotsInMonth || []).filter((x: any) => x.category?.key === "GVNN_ESL").length})
                                  </button>
                                  {st.taughtCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setDrillDownCategory("TAUGHT")}
                                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${drillDownCategory === "TAUGHT" ? "bg-[#003B3A] text-white font-black shadow-2xs" : "bg-teal-50 text-teal-800 hover:bg-teal-50"}`}
                                    >
                                      🎓 Tiết tôi dạy ({st.taughtCount})
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Slots table inside accordion */}
                              {monthSlots.length === 0 ? (
                                <div className="py-6 text-center text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                                  Không có tiết nào trong danh mục đã chọn.
                                </div>
                              ) : (
                                <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                                  <table className="w-full text-left text-xs border-collapse">
                                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                                      <tr className="border-b text-[10px] font-semibold">
                                        <th className="p-2.5 text-center w-10 font-semibold">STT</th>
                                        <th className="p-2.5 font-semibold">Ngày & Tiết</th>
                                        <th className="p-2.5 text-center font-semibold">Vai Trò</th>
                                        <th className="p-2.5 font-semibold">Giáo Viên Liên Quan</th>
                                        <th className="p-2.5 font-semibold">Lớp & Cơ Sở</th>
                                        <th className="p-2.5 font-semibold">Môn & Tên Bài Dạy / Chủ Đề</th>
                                        <th className="p-2.5 text-center font-semibold">Danh Mục</th>
                                        <th className="p-2.5 text-center font-semibold">Điểm & Xếp Loại</th>
                                        <th className="p-2.5 text-center font-semibold">Trạng Thái</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0] font-medium text-slate-700">
                                      {monthSlots.map((item: any, slotIdx: number) => {
                                        const isHostRole = item.role === "HOST";
                                        const evalScore = isHostRole
                                          ? (item.evaluations?.length > 0 ? (item.evaluations.reduce((a: number, b: any) => a + (b.totalScore || 0), 0) / item.evaluations.length).toFixed(1) : null)
                                          : (item.evaluation?.totalScore != null ? item.evaluation.totalScore : null);
                                        const rating = isHostRole
                                          ? (item.evaluations?.[0]?.overallRating || "-")
                                          : (item.evaluation?.overallRating || "-");

                                        return (
                                          <tr key={item.id || slotIdx} className="hover:bg-slate-50 transition">
                                            <td className="p-2.5 text-center font-bold text-slate-400">{slotIdx + 1}</td>
                                            <td className="p-2.5 whitespace-nowrap">
                                              <span className="font-bold text-slate-900 block">
                                                {item.date ? new Date(item.date).toLocaleDateString("vi-VN") : ""}
                                              </span>
                                              <span className="text-[10.5px] text-teal-700 font-semibold">{item.startTime}</span>
                                            </td>
                                            <td className="p-2.5 text-center">
                                              {isHostRole ? (
                                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-black text-[10px] border border-amber-300">
                                                  🎓 Tôi giảng dạy
                                                </span>
                                              ) : (
                                                <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-900 font-black text-[10px] border border-teal-300">
                                                  👀 Tôi đi dự
                                                </span>
                                              )}
                                            </td>
                                            <td className="p-2.5">
                                              <span className="font-bold text-slate-800 block">{item.partnerName}</span>
                                              <span className="text-[10.5px] text-slate-400">
                                                {isHostRole ? "Người dự giờ" : "GV đứng lớp"}
                                              </span>
                                            </td>
                                            <td className="p-2.5 whitespace-nowrap">
                                              <span className="font-bold text-slate-900 block">{item.className || "Chưa xếp"}</span>
                                              <span className="text-[10px] text-slate-400">{item.campusName || "Sky-Line"}</span>
                                            </td>
                                            <td className="p-2.5">
                                              <span className="font-bold text-[#003B3A] block">{item.topic}</span>
                                              <span className="text-[10.5px] text-teal-700 font-semibold">{item.subjectName}</span>
                                            </td>
                                            <td className="p-2.5 text-center">
                                              <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black border ${item.category?.badgeClass || ""}`}>
                                                {item.category?.shortCode || item.category?.label}
                                              </span>
                                            </td>
                                            <td className="p-2.5 text-center whitespace-nowrap">
                                              {evalScore !== null ? (
                                                <div>
                                                  <span className="font-black text-slate-900 text-xs">{evalScore}đ</span>
                                                  {rating !== "-" && (
                                                    <span className="block text-[10px] font-bold text-emerald-700">{rating}</span>
                                                  )}
                                                </div>
                                              ) : (
                                                <span className="text-slate-400 text-xs">-</span>
                                              )}
                                            </td>
                                            <td className="p-2.5 text-center whitespace-nowrap">
                                              {item.hasEvaluation ? (
                                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                                                  <Check className="w-3 h-3" /> Đã nộp phiếu
                                                </span>
                                              ) : (
                                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black animate-pulse inline-flex items-center gap-1">
                                                  <AlertTriangle className="w-3 h-3" /> Chưa nộp phiếu
                                                </span>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* Section: Chi tiết các tiết giảng dạy */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-4 border-t-4 border-t-amber-500">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center font-black border border-amber-200">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-[#003B3A] text-sm uppercase tracking-wider">
                Danh Sách Tiết Giảng Dạy Của Tôi ({filteredTaughtSlots.length} tiết)
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Bao gồm các tiết mở ở Mầm non, Phổ thông K-12, và GVNN (ESL)
              </p>
            </div>
          </div>
        </div>

        {filteredTaughtSlots.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs font-medium border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            Không có tiết giảng dạy nào phù hợp với bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="border-b border-amber-200 text-[10.5px] text-[11px] font-semibold">
                  <th className="p-3.5 text-center w-12 font-semibold">TT</th>
                  <th className="p-3.5 font-semibold">Ngày & Tiết</th>
                  <th className="p-3.5 font-semibold">Lớp & Cơ sở</th>
                  <th className="p-3.5 font-semibold">Môn học & Tên bài dạy / Chủ đề</th>
                  <th className="p-3.5 text-center font-semibold">Danh mục</th>
                  <th className="p-3.5 text-center font-semibold">Hình thức</th>
                  <th className="p-3.5 text-center font-semibold">Người dự</th>
                  <th className="p-3.5 text-center font-semibold">Điểm TB</th>
                  <th className="p-3.5 text-center font-semibold">Đánh giá</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150 font-semibold text-slate-700">
                {filteredTaughtSlots.map((slot, idx) => {
                  const cat = getSlotCategoryInfo(slot);
                  const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
                  const evals = (slot.registrations || []).filter((r: any) => r.evaluation).map((r: any) => r.evaluation);
                  const avg = evals.length > 0 ? (evals.reduce((a: number, b: any) => a + (b.totalScore || 0), 0) / evals.length).toFixed(2) : null;

                  return (
                    <tr key={slot.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3.5 text-center font-black text-slate-400">{idx + 1}</td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-900">
                          {slot.date ? new Date(slot.date).toLocaleDateString("vi-VN") : ""}
                        </p>
                        <p className="text-[11px] text-teal-700 font-bold">{slot.startTime}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-800">Lớp {slot.className || "Chưa xếp"}</p>
                        <p className="text-[11px] text-slate-500">{slot.campusName || "Sky-Line"}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-black text-[#003B3A] text-xs">{slot.topic}</p>
                        <p className="text-[11px] text-teal-700 font-bold">{slot.subjectName}</p>
                      </td>
                      <td className="p-3.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cat.badgeClass}`}>
                          {cat.label}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        {isSurprise ? (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                            ⚡ Đột xuất
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                            Kế hoạch
                          </span>
                        )}
                        {slot.isDoublePeriod && (
                          <span className="block mt-0.5 text-[9px] text-amber-800 font-bold">Tiết đôi (x2)</span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-bold">
                        {(slot.registrations || []).length} người
                      </td>
                      <td className="p-3.5 text-center font-black text-slate-900">
                        {avg ? `${avg}đ` : <span className="text-slate-400 font-normal">Chưa có</span>}
                      </td>
                      <td className="p-3.5 text-center">
                        {evals.length > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                            Đã đánh giá ({evals.length} phiếu)
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                            Chờ đánh giá
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section: Chi tiết các tiết đi dự giờ */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-4 border-t-4 border-t-teal-600">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center font-black border border-teal-200">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-[#003B3A] text-sm uppercase tracking-wider">
                Danh Sách Tiết Tôi Đi Dự Giờ ({filteredObservedSlots.length} tiết)
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Bao gồm các tiết tham gia dự giờ ở Mầm non, Khối Phổ thông, và GVNN (ESL)
              </p>
            </div>
          </div>
        </div>

        {filteredObservedSlots.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs font-medium border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            Không có tiết dự giờ nào phù hợp với bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="border-b text-[10.5px] text-[11px] font-semibold">
                  <th className="p-3.5 text-center w-12 font-semibold">TT</th>
                  <th className="p-3.5 font-semibold">Ngày & Tiết</th>
                  <th className="p-3.5 font-semibold">Giáo viên dạy</th>
                  <th className="p-3.5 font-semibold">Môn & Bài dạy</th>
                  <th className="p-3.5 text-center font-semibold">Danh mục</th>
                  <th className="p-3.5 text-center font-semibold">Hình thức</th>
                  <th className="p-3.5 text-center font-semibold">Điểm chấm</th>
                  <th className="p-3.5 font-semibold">Nhận xét chung</th>
                  <th className="p-3.5 text-center font-semibold">Trạng thái phiếu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150 font-semibold text-slate-700">
                {filteredObservedSlots.map((slot, idx) => {
                  const cat = getSlotCategoryInfo(slot);
                  const isSurprise = slot.requestOrigin === "SURPRISE" || slot.requestOrigin === "MANAGEMENT_SURPRISE";
                  const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
                  const evalObj = myReg?.evaluation;

                  return (
                    <tr key={slot.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3.5 text-center font-black text-slate-400">{idx + 1}</td>
                      <td className="p-3.5">
                        <p className="font-bold text-slate-900">
                          {slot.date ? new Date(slot.date).toLocaleDateString("vi-VN") : ""}
                        </p>
                        <p className="text-[11px] text-teal-700 font-bold">{slot.startTime}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-black text-slate-800">{slot.teacher?.teacherName || "Giáo viên"}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{slot.teacher?.teacherCode}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-bold text-[#003B3A] text-xs">{slot.topic}</p>
                        <p className="text-[11px] text-slate-500">Lớp {slot.className} • {slot.subjectName}</p>
                      </td>
                      <td className="p-3.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cat.badgeClass}`}>
                          {cat.label}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        {isSurprise ? (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                            ⚡ Đột xuất
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                            Kế hoạch
                          </span>
                        )}
                        {slot.isDoublePeriod && (
                          <span className="block mt-0.5 text-[9px] text-amber-800 font-bold">Tiết đôi (x2)</span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-black text-slate-900">
                        {evalObj?.totalScore !== null && evalObj?.totalScore !== undefined ? (
                          <span>{evalObj.totalScore}đ</span>
                        ) : (
                          <span className="text-slate-400 font-normal">-</span>
                        )}
                      </td>
                      <td className="p-3.5 max-w-[240px] truncate text-[11px] text-slate-600">
                        {evalObj?.generalComment || evalObj?.strengths || <span className="text-slate-400 italic">Chưa có nhận xét</span>}
                      </td>
                      <td className="p-3.5 text-center">
                        {evalObj ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Đã nộp phiếu
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black animate-pulse inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Chưa nộp phiếu
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
